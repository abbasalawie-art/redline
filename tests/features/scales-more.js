// Who is asked about a scale, and when: one scale for every sheet, a question closed or already answered, a scale that comes
// along with a revision or an added PDF, after pages have changed, on another device and from a backup, and what Undo says about it.
// Every drawing in here is made on the spot and invented.
//   node tests/drive.mjs tests/features/scales-more.js [--phone] [--dark]
const phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `scales-more${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const store = await import('/js/store.js'), L = app.PDFLib, N = L.PDFName.of, S = s => L.PDFString.of(s), W = 2384, H = 1684, R = 0.0254 / 72;
const $ = id => document.getElementById(id), sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ')), toast = () => ($('toast').hidden ? '' : $('toast').textContent);
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (f()) return true; await T.wait(40); } return false; };
const press = async label => { const b = [...$('sheet').querySelectorAll('button')].find(x => [x.textContent.trim(), x.getAttribute('aria-label')].includes(label)); if (!b) return ok(false, `a button "${label}" in "${sheet().slice(0, 200)}"`); b.click(); await T.wait(60); };
const is = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}${JSON.stringify(got) === JSON.stringify(want) ? '' : `, not ${JSON.stringify(want)}`}`);
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.message}`); } app.carry.stop(); app.ui.closeSheet(); };
window.confirm = () => true;

// ---- making drawings ----------------------------------------------------------
const PLAN = [80, 80, 1880, 1580], TWO = [[80, 80, 1200, 1580, 100], [1250, 80, 1880, 1580, 20]], at = ratio => [[...PLAN, ratio]];
const rooms = Array.from({ length: 12 }, (_, i) => [`ROOM ${i + 1}`, 200 + (i % 4) * 220, 400 + Math.floor(i / 4) * 200, 12]);
/** A sheet: its number, what its title block says about the scale, its views as [x0, y0, x1, y1, ratio], and how large the paper is (1 = A1). */
const page = (no, says, views, size = 1) => ({ views, size, words: [...(says ? [['SCALE', 1990, 1530, 9], [says, 2036, 1530, 12]] : []), ['DRAWING No.', 2150, 1590, 6], [no, 2150, 1615, 14], ...rooms] });
const make = (...sheets) => write(sheets);
/** `id`: what the file is known by, in every copy of it. `anew`: the pages have other numbers in the file, as after some programs have saved it. */
async function write(sheets, { id = null, anew = false } = {}) {
  const pdf = await L.PDFDocument.create(), ctx = pdf.context, font = await pdf.embedFont('Helvetica'), f = (U, C) => [{ U: S(U), C, D: 100 }], first = anew ? sheets.map(() => pdf.addPage([W, H])) : [];
  if (id) ctx.trailerInfo.ID = ctx.obj([L.PDFHexString.of(id), L.PDFHexString.of(id)]);
  for (const s of sheets) {
    const p = first.shift() || pdf.addPage([W, H]);
    for (const [t, x, y, size] of s.words) p.drawText(t, { x, y: H - y, size, font });
    if (s.views) p.node.set(N('VP'), ctx.obj(s.views.map(([x0, y0, x1, y1, r]) => ({ Type: 'Viewport', BBox: [x0, H - y1, x1, H - y0], Measure: { Type: 'Measure', Subtype: 'RL', X: f('m', r * R), D: f('m', 1), A: f('sq m', 1) } }))));
    if (s.size !== 1) p.scale(s.size, s.size);
  }
  return new Uint8Array(await pdf.save());
}

// ---- using the app --------------------------------------------------------------
const clear = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); };
const open = async (name, pdf) => { app.setTool('select'); app.ui.closeSheet(); await app.openBytes(name, pdf); await until(() => app.doc && app.doc.name === name && app.doc.pageInfo); await T.wait(100); };
const fresh = async (name, ...sheets) => { await clear(); await open(name, await make(...sheets)); };
const go = async i => { await app.goPage(i); await T.wait(100); };
/** Pick a scale from the list. What the app asks next, or nothing. */
const set = async (label, every) => { app.scales.open(); await until(() => !/Reading/.test(sheet())); await press(label); await press(every ? 'Use on every page' : 'Use on this page'); return app.ui.boxOpen() ? sheet() : (app.ui.closeSheet(), ''); };          // Drawing scale is a panel: beside the drawing it stays, and is no question
/** Pick Length. What the app asks, or nothing: then it says which scale it takes. */
const pick = async () => { app.setTool('select'); app.ui.closeSheet(); app.ui.toast(''); app.setTool('dim'); await until(() => sheet() || toast(), 1500); return sheet(); };
const draw = async (tool, a, b) => { app.setTool(tool); await T.wait(40); T.drag(...a, ...b); await T.wait(60); app.setTool('select'); return app.markups.at(-1); };
const length = () => draw('dim', [600, 500], [1000, 500]);
const long = m => { const d = app.getMarkup(m.id); return (Math.hypot(d.p2.x - d.p1.x, d.p2.y - d.p1.y) * d.mpp).toFixed(2); };
const labels = () => Array.from({ length: app.doc.pageCount }, (_, i) => app.scales.label(i));
const give = (picker, pdf, name) => T.choose(picker, URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' })), name, 'application/pdf');
const idle = async () => { await until(() => $('busy').hidden); await T.wait(120); };
const bring = async (name, pdf) => { await app.saveNow(); await give('carry-file', pdf, name); await until(() => /Bring over/.test(sheet()) && $('busy').hidden); $('sheet').querySelector('.btn.primary').click(); await until(() => app.carry.active && $('busy').hidden); await T.wait(120); };
const turn = async () => { const was = app.doc.bytes; app.setTool('select'); app.pagesTool.turn(); await until(() => app.doc.bytes !== was); await idle(); };
const step = async which => { app.ui.toast(''); $(`btn-${which}`).click(); await T.wait(120); return toast(); };

await part('a scale for every page changes other sheets', async () => {
  await fresh('every.pdf', page('E101', '1:100 @ A1', at(100)), page('E102', '1:50 @ A1', at(50)), page('E201', '1:200 @ A1', at(200)));
  await go(1); const m = await length(); await go(2);
  const says = await set('1:200', true);
  ok(/every sheet/.test(says) && /2 other sheets are at another scale/.test(says) && /already drawn/.test(says), `it asks before it changes the length on E102: "${says}"`);
  await shot(`${tag}-every`);
  is([long(m), labels()], ['7.06', ['1:100', '1:50', '1:200']], 'nothing has changed yet');
  if (says) await press('Close'); is([long(m), labels()], ['7.06', ['1:100', '1:50', '1:200']], 'nor when the question is closed');
  await set('1:200', true); if (sheet()) await press('Use 1:200');
  is([long(m), labels()], ['28.22', ['1:200', '1:200', '1:200']], 'yes: every sheet goes by it, the length too');
  await step('undo'); is([long(m), labels()], ['7.06', ['1:100', '1:50', '1:200']], 'and one Undo puts all of it back');
  app.markups = []; app.changed(); ok(!await set('1:200', true) && /^Scale 1:200 on every page\. 2 sheets are plotted at another scale\.$/.test(toast()), `with nothing drawn there it does not ask, but it says so: "${toast()}"`);
});

await part('and those with a scale set by hand', async () => {
  await fresh('scan.pdf', page('E101', null), page('E102', null), page('E103', null)); await set('1:100'); const m = await length(); await go(1);
  ok(/1 other sheet is at another scale now/.test(await set('1:50', true)), `a scan, 1:100 set on E101 and a length on it: "${sheet()}"`);
  if (sheet()) await press('Change nothing'); is([long(m), labels()], ['14.11', ['1:100', 'not set', 'not set']], 'nothing has changed'); ok(!await set('1:100', true), 'the scale it has already: nothing to ask');
  app.scales.calibrate(await length()); await T.wait(60); $('cal-len').value = '7'; await press('Set for every page'); ok(/2 other sheets/.test(sheet()), `calibrating for every page asks as well: "${sheet()}"`); is(long(m), '14.11', 'and nothing has changed yet');
  await fresh('hand.pdf', page('E101', '1:100 @ A1', at(100)), page('E102', '1:100 @ A1', at(100))); await set('1:20'); const n = await length(); await go(1);
  ok(/1 other sheet/.test(await set('1:100', true)), 'set by hand over the scale in the drawing'); is(long(n), '2.82', 'nothing has changed');
  await fresh('all.pdf', page('E101', null), page('E102', null)); await set('1:100', true); const q = await length(); await go(1);
  ok(/1 other sheet/.test(await set('1:200', true)), `every page at 1:100 and a length on E101, then 1:200 for every page: "${sheet()}"`); is([long(q), labels()], ['14.11', ['1:100', '1:100']], 'nothing has changed');
  if (sheet()) await press('Use 1:200'); is(long(q), '28.22', 'yes: the length goes by it'); await step('undo'); is([long(q), labels()], ['14.11', ['1:100', '1:100']], 'Undo'); await step('redo'); is([long(q), labels()], ['28.22', ['1:200', '1:200']], 'Redo');
  ok(!await set('1:200', true), 'at that scale already, all of it: no question');
});

await part('it says how many sheets are at another scale, not only those with something on them', async () => {
  await fresh('many.pdf', ...[100, 100, 100, 50, 100].map((r, i) => page(`E10${i + 1}`, null, at(r)))); await go(1); await length(); await go(0);
  ok(/3 other sheets are at another scale now/.test(await set('1:50', true)), `three of the other four are, with a length on one of them: "${sheet()}"`); if (sheet()) await press('Use 1:50');
  ok(/4 sheets are plotted at another scale/.test(toast()), `which goes with what is said after it, this sheet being one more: "${toast()}"`);
});

await part('one question about this sheet and the others', async () => {
  const answers = () => [...$('sheet').querySelectorAll('.row button')].map(b => b.textContent.trim());
  await fresh('both.pdf', page('E101', '1:100 @ A1', TWO), page('E102', '1:100 @ A1', TWO)); await set('1:50'); await press('Use 1:50');
  ok(/^Use one scale for every sheet\? 1 other sheet is/.test(await set('1:50', true)), `this sheet is at 1:50 already: it is about the other one: "${sheet()}"`); is(answers(), ['Change nothing', 'Use 1:50'], 'two different answers'); app.ui.closeSheet();
  ok(/This sheet has views at .*The same goes for 1 other sheet/.test(await set('1:200', true)), `both: "${sheet()}"`); await shot(`${tag}-both`); await press('Change nothing'); is(labels(), ['1:50', '1:100 and 1:20'], 'nothing has changed');
  await fresh('same.pdf', page('E101', '1:100 @ A1', at(100)), page('E102', '1:50 @ A1', at(50))); await go(1); await length(); await go(0); await set('1:200'); await set('1:200', true);
  is(answers(), ['Change nothing', 'Use 1:200'], 'this sheet is at 1:200 already, and a length on the other one is not: two different answers');
  await fresh('unasked.pdf', page('E101', '1:100 @ A1', at(50)), page('E102', '1:100 @ A1', TWO)); await set('1:200', true); if (sheet()) await press('Change nothing');
  ok(/title block says 1:100 @ A1/.test(await pick()), 'what the title block of this sheet says was not part of it, and is still asked');
  await fresh('unasked-too.pdf', page('E101', '1:50 @ A1', TWO), page('E102', '1:100 @ A1', TWO)); await set('1:200', true); await press('Change nothing');
  ok(app.scales.warn(0) && /title block says 1:50 @ A1/.test(await pick()), 'nor on a sheet with two views');
});

await part('the button says what is kept', async () => {
  await fresh('keep.pdf', page('E101', '1:100 @ A1', TWO));
  await set('1:50'); await press('Use 1:50'); await set('1:200');
  ok(/Keep 1:50/.test(sheet()) && !/Keep the drawing/.test(sheet()), `with 1:50 set by hand, that is what stays: "${sheet()}"`);
  if (/Keep 1:50/.test(sheet())) await press('Keep 1:50'); else app.ui.closeSheet();
  is(labels(), ['1:50'], 'and it does'); ok(!await set('1:50'), `picking the scale that is in use already asks nothing: "${sheet()}"`);
});

await part('calibrating twice', async () => {
  await fresh('calibrate.pdf', page('E101', '1:100 @ A1', TWO)); const m = await draw('dim', [1300, 500], [1500, 500]);
  const calibrate = async () => { app.ui.closeSheet(); app.scales.calibrate(app.getMarkup(m.id)); await T.wait(60); $('cal-len').value = '1.45'; await press('Set for this page'); return sheet(); };
  ok(/whole sheet/.test(await calibrate()), 'the first time it asks, because the plan changes too'); await press('Use 1:20.6'); is(long(m), '1.45', 'the length is as it was typed');
  ok(!await calibrate(), `the same figure again: no question: "${sheet()}"`);
});

await part('a question closed without an answer', async () => {
  await fresh('closed.pdf', page('E101', '1:50 @ A1', TWO));
  await pick(); await press('Use 1:50'); ok(/whole sheet/.test(sheet()), 'the title block says 1:50, the views say otherwise: using it for all of them is asked first');
  await press('Close'); is([labels(), app.scales.warn(0)], [['1:100 and 1:20'], true], 'closed: nothing is set, and the sheet is still in doubt');
  app.scales.open(); await T.wait(60); await press('Use 1:50'); await press('Close'); ok(app.scales.warn(0), 'the same from the scale sheet');
  app.scales.open(); await T.wait(60); await press('Use 1:50'); await press('Keep the drawing\'s scales'); is([labels(), app.scales.warn(0)], [['1:100 and 1:20'], false], 'kept: that is an answer');
});

await part('another question takes its place', async () => {
  await fresh('other.pdf', page('E101', '1:100 @ A1', at(50))); app.setScale(20 * R, false);
  ok(/set to 1:20 but this sheet is plotted at 1:50/.test(await pick()), 'set by hand against the drawing'); await press('Use 1:50');
  is([labels(), app.scales.warn(0)], [['1:50'], true], 'back at the drawing\'s own, what the title block says has not been asked yet');
  ok(/title block says 1:100 @ A1/.test(await pick()), `so it is asked now: "${sheet().slice(0, 100)}"`); await press('Keep 1:50');
  ok(!app.scales.warn(0) && !await pick(), 'and once answered, no more');
});

await part('a scale that comes along with the markups', async () => {
  await fresh('old.pdf', page('E101', '1:100 @ A1'), page('E102', '1:100 @ A1')); app.setScale(100 * R, true); await length();
  await bring('new.pdf', await make(page('E101', '1:100 @ A1', TWO), page('E102', '1:100 @ A1'))); app.carry.stop();
  ok(app.scales.warn(0) && /set to 1:100 but this sheet is plotted at 1:100 and 1:20/.test(await pick()), `to a sheet with a detail at 1:20: it is asked about: "${sheet().slice(0, 110)}"`);
  await shot(`${tag}-along`);
  if (sheet()) await press('Keep 1:100'); ok(!app.scales.warn(0) && !await pick(), 'once'); app.setTool('select');
  const id = app.doc.id; await app.saveNow(); await app.openStored(id); await T.wait(150); ok(!await pick(), 'and not when the drawing is opened again'); app.setTool('select');

  await fresh('old.pdf', page('E101', '1:100 @ A1')); app.setScale(100 * R, false); await draw('cloud', [600, 500], [800, 600]); await bring('new.pdf', await make(page('E101', '1:50 @ A1')));
  is([app.markups.length, labels()], [1, ['1:100']], 'a cloud and the scale are brought over');
  await step('undo'); is([app.markups.length, labels()], [0, ['not set']], 'Undo takes off both'); await step('redo'); is([app.markups.length, labels()], [1, ['1:100']], 'Redo puts both back');
});

await part('a scale that comes along with an added PDF', async () => {
  await fresh('theirs.pdf', page('H101', '1:100 @ A1', TWO)); app.setScale(100 * R, true); const theirs = await app.buildPdf({ photoPages: false });
  await fresh('ours.pdf', page('E101', '1:100 @ A1', at(50))); await pick(); await press('Keep 1:50'); app.setTool('select');
  await give('file-merge', theirs, 'theirs.pdf'); await until(() => app.doc.pageCount === 2); await idle();
  is([labels(), app.scales.warn(1)], [['1:50', '1:100'], true], 'one scale for a sheet with two views is in doubt here too');
  await go(1); ok(/plotted at 1:100 and 1:20/.test(await pick()), `and asked about: "${sheet().slice(0, 110)}"`); app.setTool('select');
  app.ui.closeSheet(); await go(0); ok(!await pick(), 'our own sheet was answered before, and is not asked about again');
});

await part('after a page is deleted', async () => {
  await fresh('pages.pdf', ...['E101', 'E102', 'E103'].map(no => page(no, '1:100 @ A1', at(50))));
  for (const i of [0, 1]) { await go(i); await pick(); await press('Keep 1:50'); app.setTool('select'); }
  await go(0); app.pagesTool.remove(); await until(() => app.doc.pageCount === 2); await idle();
  ok(!await pick(), 'E102, now the first page, has been answered: no question');
  app.setTool('select'); app.pagesTool.remove(); await until(() => app.doc.pageCount === 1); await idle();
  ok(/title block says 1:100 @ A1/.test(await pick()), `E103 has not, and is asked about: "${sheet().slice(0, 60)}"`);
});

await part('check every sheet, with a scale set by hand', async () => {
  await fresh('check.pdf', page('E101', '1:100 @ A1'), page('E102', '1:200 @ A1'), page('E103', null), page('E104', '1:50 @ A1', null, 0.5));
  app.setScale(100 * R, true); app.scales.check(); await until(() => /Printed is/.test(sheet()) && !/Reading/.test(sheet()));
  is([...document.querySelectorAll('.sc-line .sc-res')].slice(1).map(x => x.textContent), ['OK', 'Differs', 'None', 'OK'], 'the same as printed, another one, nothing printed, and 1:50 @ A1 on an A3 sheet, which is 1:100');
  ok(/1 of 4 sheets has scales that differ/.test(sheet()) && /1 could not be checked/.test(sheet()), `and above it the same in words: "${sheet().slice(0, 190)}"`); await shot(`${tag}-check`);
});

await part('a title block with two scales, and paper of an odd size', async () => {
  const results = async () => { app.setTool('select'); app.ui.closeSheet(); app.scales.check(); await until(() => /Printed is/.test(sheet()) && !/Reading/.test(sheet())); return [...document.querySelectorAll('.sc-line .sc-res')].slice(1).map(x => x.textContent); };
  await fresh('pair.pdf', page('E101', '1:100/1:200 @ A1/A3'), page('E102', '1:50 / 1:100 (A1/A3)', null, 0.5), page('E103', '1:100/1:200 @ A1/A3', at(200)));
  ok(/This sheet is A1, so that is 1:100 here\. Use it\? Use 1:100 Choose/.test(await pick()), `one scale for A1 and one for A3, written together: "${sheet()}"`); app.setTool('select'); app.ui.closeSheet(); app.setScale(100 * R, true);
  is(await results(), ['OK', 'OK', 'Differs'], '1:100 for every page is right on the first two, and the third is plotted at 1:200'); app.ui.closeSheet(); ok(!await pick(), `and nothing is asked on the first: "${sheet()}"`);
  await fresh('two.pdf', page('E101', '1:100 @ A1'), page('E102', '1:100, 1:20 @ A1'), page('E103', '1:100 @ A1, 1:200 @ A3'), page('E104', '1:100 @ A1', null, 0.87), page('E105', '1:100', null, 0.87));
  app.setScale(100 * R, true); is(await results(), ['OK', 'Differs', 'OK', 'None', 'OK'], 'two scales printed; one for each paper size; 1:100 @ A1 on 517 x 732 mm; 1:100 for whatever paper');
  app.ui.closeSheet(); await go(1); ok(/title block says 1:100 @ A1 and 1:20 @ A1/.test(await pick()), `the detail is asked about: "${sheet()}"`); ok(!/Use 1:100/.test(sheet()), 'the scale in use is not offered again');
  if (sheet()) await press('Use 1:20'); is(labels()[1], '1:20', 'the other one, for this sheet'); ok(!await pick(), 'and that is an answer');
});

await part('what Undo says', async () => {
  await fresh('undo.pdf', ...[100, 50, 100].map((r, i) => page(`E10${i + 1}`, `1:${r} @ A1`, at(r)))); await until(() => /E102/.test(app.sheets.nameOf(1)));
  await go(1); await set('1:200');
  is(await step('undo'), 'Scale 1:50 on this page', 'nothing on the sheet shows it, so it is said'); is(await step('redo'), 'Scale 1:200 on this page', 'Redo as well');
  await go(0); ok(/^Scale 1:50 on E102/.test(await step('undo')), `from another sheet it says which one: "${toast()}"`);
  await draw('rect', [300, 900], [500, 1000]); is(await step('undo'), '', 'an Undo that leaves the scale alone says nothing about it');
  await fresh('undo-all.pdf', page('E101', null), page('E102', null)); await set('1:50'); await set('1:50', true);
  const says = await step('undo'); is(labels(), ['1:50', 'not set'], 'a scale for every page is undone, this sheet keeps its own'); ok(says && !/this page/.test(says), `so it does not speak of this page: "${says}"`);
  is(await step('redo'), 'Scale 1:50 on every page', 'Redo');
  await fresh('old.pdf', ...['E101', 'E102', 'E103'].map(no => page(no, null))); for (const [i, r] of [[0, 100], [2, 50]]) { await go(i); app.setScale(r * R, false); await length(); }
  await bring('new.pdf', await make(...['E101', 'E102', 'E103'].map(no => page(no, 'NTS')))); app.carry.stop(); await go(1); await step('undo'); is(labels(), ['not set', 'not set', 'not set'], 'scales that were brought over to two sheets are undone');
  is([await step('redo'), labels()], ['The scale of every page is as it was before', ['1:100', 'not set', '1:50']], 'Redo, seen from the sheet between them');
});

await part('on another device', async () => {
  await fresh('there.pdf', page('E101', '1:100 @ A1', TWO), page('E102', '1:100 @ A1', at(100))); await set('1:100'); await press('Use 1:100');
  ok(!await pick(), 'answered here'); app.setTool('select'); const file = await app.buildPdf({ photoPages: false }); await clear(); await open('there.pdf', file);
  is(labels(), ['1:100', '1:100'], 'the scale is in the file'); ok(/set to 1:100 but this sheet is plotted at 1:100 and 1:20/.test(await pick()), `whoever opens it there is told: "${sheet().slice(0, 110)}"`);
  await press('Use the drawing\'s scales'); is([labels()[0], app.scales.warn(0), toast()], ['1:100 and 1:20', false, 'Scales 1:100 and 1:20, from the drawing'], 'and can go back to what the drawing says');
});

await part('and back again', async () => {
  /** Two sheets, both answered here; `there` is what is done on the other device. Then the file from there is opened here. */
  const trip = async there => {
    await fresh('trip.pdf', page('E101', '1:100 @ A1', TWO), page('E102', '1:100 @ A1', at(50))); await set('1:100'); await press('Use 1:100'); await go(1); await pick(); await press('Keep 1:50'); app.setTool('select');
    const file = await app.buildPdf({ photoPages: false }); app.markSaved(file); await app.saveNow();
    const mine = await store.getDoc(app.doc.id), kept = await store.loadFile(mine.id);
    await clear(); await open('trip.pdf', file); await there(); const newer = await app.buildPdf({ photoPages: false });
    await clear(); await store.saveFile(mine.id, kept); await store.saveDoc(mine); await app.openBytes('trip.pdf', newer, { modified: Date.now() + 5000 }); await T.wait(150);
    return app.doc.id !== mine.id;
  };
  ok(await trip(() => draw('rect', [300, 900], [500, 1000])) && app.markups.length === 1, `the newer copy is open: "${toast()}"`); ok(!await pick(), `E101 was answered here: "${sheet().slice(0, 100)}"`);
  app.setTool('select'); await go(1); ok(!await pick(), `and so was E102: "${sheet().slice(0, 100)}"`);
  ok(await trip(async () => { await turn(); await go(0); await set('1:50'); await press('Use 1:50'); }), 'and once more, with a sheet turned there and another scale set');
  ok(/set to 1:50 but this sheet is plotted at 1:100 and 1:20/.test(await pick()), `the other scale is new here, and is asked about: "${sheet().slice(0, 100)}"`); app.setTool('select'); app.ui.closeSheet(); await go(1); ok(!await pick(), `the turned sheet is not: "${sheet().slice(0, 100)}"`);
});

await part('sheets moved on the other device', async () => {
  const sheets = ['E101', 'E102', 'E103'].map(no => page(no, '1:100 @ A1', at(50))); await fresh('moved.pdf', ...sheets); await pick(); await press('Keep 1:50'); app.setTool('select');
  const file = await app.buildPdf({ photoPages: false }); app.markSaved(file); await app.saveNow(); const mine = await store.getDoc(app.doc.id), kept = await store.loadFile(mine.id);
  await clear(); await open('moved.pdf', file); const was = app.doc.bytes, bar = app.pagesTool.toolbar(() => {}); document.body.append(bar); [...bar.querySelectorAll('button')].find(b => /Later/.test(b.textContent)).click(); await until(() => app.doc.bytes !== was); await idle(); bar.remove(); const newer = await app.buildPdf({ photoPages: false });
  await clear(); await store.saveFile(mine.id, kept); await store.saveDoc(mine); await app.openBytes('moved.pdf', newer, { modified: Date.now() + 5000 }); await until(() => /E102/.test(app.sheets.nameOf(0)));
  const asks = []; for (const i of [0, 1, 2]) { app.setTool('select'); app.ui.closeSheet(); await go(i); asks.push(!!await pick()); }
  is(asks, [true, false, true], 'E102 is the first sheet now and has not been answered for; E101, the second, has');
});

await part('sheets moved on the other device, with a photo on a pin', async () => {
  const sheets = ['E101', 'E102', 'E103'].map(no => page(no, '1:100 @ A1', at(50))), id = '5AD0'.repeat(8), file = await write(sheets, { id }); await clear(); await open('photo.pdf', file); await pick(); await press('Keep 1:50'); app.setTool('select');
  await app.saveNow(); const mine = await store.getDoc(app.doc.id), kept = await store.loadFile(mine.id);
  await clear(); await open('photo.pdf', file); const was = app.doc.bytes, bar = app.pagesTool.toolbar(() => {}); document.body.append(bar); [...bar.querySelectorAll('button')].find(b => /Later/.test(b.textContent)).click(); await until(() => app.doc.bytes !== was); await idle(); bar.remove();
  const c = document.createElement('canvas'); c.width = c.height = 200; c.getContext('2d').fillRect(0, 0, 200, 200); const photo = await app.assets.fromFile(new File([await new Promise(r => c.toBlob(r, 'image/jpeg'))], 'photo.jpg', { type: 'image/jpeg' }), { max: 2000 });
  app.setTool('pin'); T.tap(600, 900); await until(() => /^Pin/.test(sheet())); app.ui.closeSheet(); app.markups.at(-1).photos = [photo.id]; const newer = await app.buildPdf(), pages = (await L.PDFDocument.load(newer)).getPageCount();
  await clear(); await store.saveFile(mine.id, kept); await store.saveDoc(mine); await app.openBytes('photo.pdf', newer, { modified: Date.now() + 5000 }); await until(() => /E102/.test(app.sheets.nameOf(0)));
  const asks = []; for (const i of [0, 1, 2]) { app.setTool('select'); app.ui.closeSheet(); await go(i); asks.push(!!await pick()); }
  is([pages, app.doc.pageCount, asks], [4, 3, [true, false, true]], 'the page with the photo at the back of the file makes no difference');
});

await part('pages numbered anew by another program', async () => {
  const sheets = ['E101', 'E102', 'E103', 'E104'].map(no => page(no, '1:100 @ A1', at(50))), id = '5AD1'.repeat(8), numbers = async () => { const all = []; for (let i = 1; i <= 4; i++) all.push((await app.doc.pdf.getPage(i)).ref.num); return all; };
  await clear(); await open('anew.pdf', await write(sheets, { id })); await go(1); await pick(); await press('Keep 1:50'); app.setTool('select'); await app.saveNow(); const first = app.doc.id, was = await numbers();
  await app.openBytes('anew.pdf', await write(sheets, { id, anew: true }), { modified: Date.now() + 5000 }); await T.wait(150); const nums = await numbers();
  ok(app.doc.id !== first && nums.indexOf(was[1]) > 1, `the newer copy is open, and the number E102 had is that of another sheet now (${was} and ${nums})`);
  const asks = []; for (const i of [0, 1, 2, 3]) { app.setTool('select'); app.ui.closeSheet(); await go(i); asks.push(!!await pick()); }
  is(asks, [true, false, true, true], 'the answer stays with E102, the others are still asked about');
});

await part('a backup from the other device', async () => {
  const ui = { alert: app.ui.alert, deliver: app.ui.deliver }; let zip = null; app.ui.alert = () => {}; app.ui.deliver = async b => { zip = b; };
  /** Something is done here and something there, to the same drawing; then the backup from there is restored here. */
  const both = async (here, there) => {
    await fresh('E101.pdf', page('E101', null), page('E102', null)); const id = app.doc.id; app.setScale(100 * R, true); await length(); await app.saveNow(); await app.backup.make(); const [start, pdf] = [await store.getDoc(id), await store.loadFile(id)];
    await there(); await app.saveNow(); await T.wait(15); await app.backup.make(); const theirs = zip; await store.saveBoth(start, pdf.slice(0)); await app.openStored(id, { replaced: true }); await T.wait(100);
    await here(); await app.saveNow(); await app.backup.restore(new File([theirs], 'backup.zip')); await T.wait(150);
    return (await store.listDocs()).map(d => [d.name, Math.round(d.scale.def / R), d.markups.map(m => (m.mpp ? Math.round(m.mpp / R) : m.type)).join()].join(' ')).sort();
  };
  try {
    is([await both(() => {}, () => app.setScale(200 * R, true)), labels()], [['E101.pdf 200 200'], ['1:200', '1:200']], 'another scale set there, nothing done here: the scale and the length follow');
    is([await both(() => app.setScale(50 * R, true), () => app.setScale(200 * R, true)), labels()], [['E101 (from the backup).pdf 200 200', 'E101.pdf 50 50'], ['1:50', '1:50']], 'a scale set on both: both are kept, and mine stays on the screen');
    is([await both(() => { app.markups = []; app.setScale(50 * R, true); }, () => draw('cloud', [600, 900], [800, 1000])), labels()], [['E101 (from the backup).pdf 100 100,cloud', 'E101.pdf 50 '], ['1:50', '1:50']], 'only a scale here, a cloud there: the scale set here is not lost');
  } finally { Object.assign(app.ui, ui); }
});

await part('a sheet turned', async () => {
  await fresh('turn.pdf', page('E101', '1:50 @ A1', TWO), page('E102', '1:100 @ A1', at(50))); await pick(); await press('Keep 1:100 and 1:20'); const m = await length(), n = await draw('dim', [1300, 500], [1500, 500]);
  await go(1); await set('1:20'); const k = await length(), all = () => [m, n, k].map(long); await turn(); await go(0); await turn();
  is([all(), labels()], [['14.11', '1.41', '2.82'], ['1:100 and 1:20', '1:20']], 'lengths and scales are what they were'); ok(!await pick(), `and so are the answers: "${sheet().slice(0, 100)}"`);
  ok(/This sheet has views at .* 1 other sheet /.test(await set('1:200', true)), `one scale for every sheet is asked first: "${sheet()}"`); await press('Change nothing'); is(all(), ['14.11', '1.41', '2.82'], 'nothing has changed');
  await set('1:200', true); await press('Use 1:200'); is(all(), ['28.22', '14.11', '28.22'], 'yes: all of them go by it'); await step('undo'); is([all(), labels()], [['14.11', '1.41', '2.82'], ['1:100 and 1:20', '1:20']], 'and one Undo puts all of it back');
});
await part('a sheet larger than the one its title block names', async () => {
  // "1:100 @ A1" on an A0 sheet: seldom enlarged from A1. Mostly it was drawn on A0 and the words were left in from another title block.
  const A0 = 2 ** 0.5, answers = () => [...$('sheet').querySelectorAll('.row button')].map(b => b.textContent.trim()), fine = async (says, views) => { await fresh('a0.pdf', page('E101', says, views, A0)); return pick(); };
  ok(/says 1:100 @ A1, but this sheet is A0\. If it was drawn on A0, that is 1:100\. If it was enlarged, it is 1:70\.7\./.test(await fine('1:100 @ A1')), `both are named: "${sheet()}"`);
  is(answers(), ['Use 1:100', 'Use 1:70.7', 'Choose another', 'Measure something known'], 'and offered, the printed one first');
  await shot(`${tag}-a0`);
  await press('Use 1:100'); is([labels(), app.scales.warn(0), await pick()], [['1:100'], false, ''], 'drawn on A0: taken, and not questioned again');
  app.scales.open(); await until(() => /1:100 @ A1/.test(sheet())); ok(/This sheet is A0: 1:100 if it was drawn on A0, 1:70\.7 if it was enlarged\./.test(sheet()), `Drawing scale says the same: "${sheet().slice(0, 260)}"`); app.ui.closeSheet();
  await fine('1:100 @ A1'); await press('Use 1:70.7'); is([labels(), app.scales.warn(0), await pick()], [['1:70.7'], false, ''], 'enlarged: the same');
  await fine('1:100, 1:20 @ A1'); is(answers().slice(0, 4), ['Use 1:100', 'Use 1:20', 'Use 1:70.7', 'Use 1:14.1'], 'two scales printed'); app.ui.closeSheet();
  is(await fine('1:100 @ A1', at(100)), '', 'plotted at the one printed: nothing to ask'); is(await fine('1:100 @ A1', at(70.7107)), '', 'plotted as enlarged: nor here');
  ok(/says 1:100 @ A1, which is 1:70\.7 on this A0 sheet if it was enlarged, but this sheet is plotted at 1:50/.test(await fine('1:100 @ A1', at(50))), `plotted at neither: asked "${sheet()}"`); is(answers(), ['Keep 1:50', 'Use 1:100', 'Use 1:70.7'], 'with both to choose from');
});
app.setTool('select');
