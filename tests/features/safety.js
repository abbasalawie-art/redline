// Work that must not get lost: a colleague's changes when saving, pictures and Undo, drawings on two devices, pages that are
// turned or added, measurements at a scale of their own. (tests/safety-test.mjs checks the file itself.) Everything is invented.
const store = await import('/js/store.js'), { importPdf } = await import('/js/pdf-export.js'), { zipParts, unzip } = await import('/js/office.js'), { measureOf } = await import('/js/shapes.js');
const { PDFDocument, PDFName, PDFString, PDFHexString } = app.PDFLib, N = PDFName.of, S = PDFString.of, PT = 0.0254 / 72;
const phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `safety${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const fileOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); };
const mm = m => Math.round(measureOf(m).length * 1000);
const draw = async (tool, x, y, x2 = x + 90, y2 = y + 60) => { app.setTool(tool); T.drag(x, y, x2, y2); await T.wait(80); app.setTool('select'); return app.markups[app.markups.length - 1]; };
const sorted = l => [...l].sort().join();
// The questions the app asks, and what it says.
const asked = [], told = [], ask0 = app.ui.choose, alert0 = app.ui.alert, deliver0 = app.ui.deliver;
let answer = -1;
app.ui.choose = async title => { asked.push(title); return answer; };
app.ui.alert = (a, b) => { told.push(`${a}: ${b}`); };
window.confirm = () => true;

/** A made-up sheet. squares: { name: x }, lengths: { name: ratio }, ratio: what the sheet is plotted at, id: the PDF's identity. */
async function sheet({ squares = {}, lengths = {}, ratio = 0, id = 'ab', crop = null, more = () => {} } = {}) {
  const pdf = await PDFDocument.create(), ctx = pdf.context, p = pdf.addPage([600, 800]), nf = (u, c) => ({ Type: 'NumberFormat', U: S(u), C: c, D: 100 });
  const at = r => ({ Type: 'Measure', Subtype: 'RL', R: S(`1:${r}`), X: [nf('m', PT * r)], D: [nf('m', 1)], A: [nf('sq m', 1)] });
  const put = o => { const ref = ctx.register(ctx.obj({ Type: 'Annot', F: 4, T: S('Colleague'), M: S("D:20261101090000+11'00'"), C: [1, 0, 0], BS: { W: 2, S: 'S' }, ...o })); p.node.addAnnot(ref); return ref; };
  p.drawText('Sheet', { x: 40, y: 40, size: 12 });
  ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(id.repeat(16)), PDFHexString.of(id.repeat(16))]);
  if (crop) p.node.set(N('CropBox'), ctx.obj(crop));
  if (ratio) p.node.set(N('VP'), ctx.obj([{ Type: 'Viewport', BBox: [0, 0, 600, 800], Name: S('Plan'), Measure: at(ratio) }]));
  for (const [name, x] of Object.entries(squares)) put({ Subtype: 'Square', NM: S(name), Rect: [x, 300, x + 60, 340] });
  for (const [name, r] of Object.entries(lengths)) put({ Subtype: 'Line', IT: 'LineDimension', NM: S(name), L: [100, 300, 300, 300], LE: ['None', 'None'], Rect: [95, 295, 305, 315], Measure: at(r) });
  more(pdf, put, ctx);
  return pdf.save({ useObjectStreams: false });
}
/** Where pdf.js shows the annotation `ref` on a page: { x, y, w, h } as on the screen. */
async function shownAt(bytes, page, ref) {
  const pdf = await app.loadPdfjs(bytes), p = await pdf.getPage(page + 1), t = p.getViewport({ scale: 1 }).transform, a = (await p.getAnnotations()).find(x => x.id === ref);
  app.closePdf(pdf);
  if (!a) return null;
  const at = (x, y) => [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]], [q, r] = [at(a.rect[0], a.rect[1]), at(a.rect[2], a.rect[3])];
  return { x: Math.min(q[0], r[0]), y: Math.min(q[1], r[1]), w: Math.abs(q[0] - r[0]), h: Math.abs(q[1] - r[1]) };
}
const sameBox = (a, b, t) => !!a && !!b && ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) <= t);
const boxText = b => (b ? ['x', 'y', 'w', 'h'].map(k => Math.round(b[k])).join(' ') : 'not there');

// ---- a file somebody else changes -------------------------------------------------------
const folder = await navigator.storage.getDirectory(), write = async (h, b) => { const w = await h.createWritable(); await w.write(b); await w.close(); };
const squareIn = async h => (await importPdf(app.PDFLib, new Uint8Array(await (await h.getFile()).arrayBuffer()))).foreign.markups.map(m => `${m.id.slice(0, 5)} ${Math.round(m.rect.x)}`).join();
if (app.files.canPick) {
  const drag = DataTransferItem.prototype.getAsFileSystemHandle;
  const before = await sheet({ squares: { FIRSTXXXXXXXXXXX: 100 } }), after = await sheet({ squares: { FIRSTXXXXXXXXXXX: 200 } });
  ok(before.length === after.length, 'two versions of a drawing with the same number of bytes');
  for (const how of ['opened', 'dropped on the window']) {
    await wipe();
    const h = await folder.getFileHandle('E101.pdf', { create: true });
    await write(h, before);
    if (how === 'opened') await app.files.openHandle(h);
    else {
      DataTransferItem.prototype.getAsFileSystemHandle = async () => h;
      const dt = new DataTransfer(), f = await h.getFile();
      dt.items.add(new File([f], 'E101.pdf', { type: 'application/pdf', lastModified: f.lastModified }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      await until(() => app.doc && app.doc.handle === h && app.doc.fileTime, 3000);
      DataTransferItem.prototype.getAsFileSystemHandle = drag;
    }
    await draw('rect', 200, 200);
    await T.wait(1100); await write(h, after);                       // a colleague moves the square and saves
    asked.length = 0; answer = 2;                                    // Cancel
    await app.files.save();
    ok(asked.length === 1 && /has changed/.test(asked[0]) && await squareIn(h) === 'FIRST 201', `${how}: Save asks before it writes over what a colleague did (asked: ${asked.join() || 'nothing'}; in the file: ${await squareIn(h)})`);
    answer = 0;                                                      // Save over it
    await app.files.save(); asked.length = 0;
    await draw('rect', 200, 400); await app.files.save();
    ok(!asked.length && !app.doc.dirty, `${how}: and does not ask about what it wrote itself`);
  }
}

// ---- the same drawing opened again --------------------------------------------------------
await wipe();
{
  const older = await sheet({ squares: { FIRSTXXXXXXXXXXX: 100 } }), newer = await sheet({ squares: { FIRSTXXXXXXXXXXX: 200 } }), now = Date.now();
  await app.openBytes('E101.pdf', older, { modified: now - 60000 }); await T.wait(100);
  const id = app.doc.id;
  await app.openBytes('E101.pdf', older, { modified: now - 60000 });
  ok(app.doc.id === id, 'the very same file: carried on with');
  await app.openBytes('E101.pdf', newer, { modified: now }); await T.wait(100);
  ok(Math.round(app.markups[0].rect.x) === 201 && (await store.listDocs()).length === 1, `a newer version with the same number of bytes is opened (square at ${app.markups[0].rect.x})`);
}

// ---- scales ---------------------------------------------------------------------------------
// A colleague measured at 1:20. The drawing is set to 1:100 by hand. The colleague's length is recoloured, exported and opened again.
await T.fresh('/tests/test-2page.pdf'); await wipe();
await app.openBytes('m.pdf', await sheet({ lengths: { THEIRLENGTHXXXXX: 20 } })); await T.wait(150);
app.setScale(PT * 100, true);
app.select('THEIRLENGTHXXXXX'); app.setProp('color', '#00aa00');
let out = await app.buildPdf({}); await wipe(); await app.openBytes('m.pdf', out); await T.wait(200);
ok(app.scaleOf(0) === PT * 100, `opened again: the scale is the one set by hand (${app.scales.label(0)})`);
ok(mm(await draw('dim', 100, 450, 300, 450)) === 7056, `a new length is measured with it (${mm(app.markups[app.markups.length - 1])} mm)`);
app.select('THEIRLENGTHXXXXX'); app.nudge(1, 0);
ok(mm(app.getMarkup('THEIRLENGTHXXXXX')) === 1411, `the colleague's length keeps its own scale when nudged (${mm(app.getMarkup('THEIRLENGTHXXXXX'))} mm)`);
app.setScale(PT * 50, true);
ok(mm(app.getMarkup('THEIRLENGTHXXXXX')) === 1411 && mm(app.markups[app.markups.length - 1]) === 3528, 'and when the drawing gets another scale, unlike the one made here');
app.select('THEIRLENGTHXXXXX'); app.duplicateSelected();
ok(mm(app.markups[app.markups.length - 1]) === 3528, 'a copy of it is a length of your own, at the drawing\'s scale');

// A sheet plotted at 1:100 with a colleague's length at 1:50: another scale by hand, and back again with the button.
await wipe(); await app.openBytes('m.pdf', await sheet({ ratio: 100, lengths: { THEIRLENGTHXXXXX: 50 } })); await T.wait(150);
await draw('dim', 100, 450, 300, 450);
app.setScale(PT * 200, false);
ok(mm(app.markups[1]) === 14111 && mm(app.markups[0]) === 3528, 'a scale set by hand is for the lengths made here');
app.ui.scaleSheet();
const back = () => [...document.querySelectorAll('#sheet button')].find(b => b.textContent.trim() === 'Use 1:100');
ok(await until(back), 'the way back to the drawing\'s scale is offered');
await shot(`${tag}-scale`);
if (back()) back().click();
await T.wait(200); app.ui.closeSheet();
ok(mm(app.markups[1]) === 7056 && mm(app.markups[0]) === 3528 && app.revu.isGhost(app.markups[0]), `back at 1:100: ours follows, theirs is untouched (${mm(app.markups[1])} and ${mm(app.markups[0])} mm)`);

// Scales by hand for all pages and for one: turned, moved, added to another drawing, stored, exported.
await T.fresh('/tests/test-2page.pdf', 'two.pdf'); await T.wait(200);
app.setScale(PT * 100, true); await app.goPage(1); app.setScale(PT * 33.3, false);
await app.pagesTool.turn(1); await T.wait(300);
out = await app.buildPdf({}); await wipe(); await app.openBytes('two.pdf', out); await T.wait(200);
ok(app.scaleOf(0) === PT * 100 && app.scaleOf(1) === PT * 33.3 && app.markups.length === 0, 'scales by hand come back, with nothing measured');
const addPdf = async (bytes, name) => { const n = app.doc.pageCount, dt = new DataTransfer(), i = document.getElementById('file-merge'); dt.items.add(new File([bytes], name, { type: 'application/pdf' })); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); await until(() => app.doc.pageCount > n); await T.wait(300); };
await wipe(); await app.openBytes('one.pdf', await sheet()); app.setScale(PT * 10, true);
await addPdf(out, 'two.pdf');
ok([0, 1, 2].map(i => Math.round(app.scaleOf(i) / PT * 10) / 10).join() === '10,100,33.3', `added to another drawing they stay with their sheets (${[0, 1, 2].map(i => app.scales.label(i))})`);

// ---- exporting while the colleague's markups are still being read -----------------------------
await T.fresh('/tests/revu-like.pdf'); await T.wait(300);
{
  // A drawing stored by an older version: opened, its markups are read a moment later. That moment is right after the export begins.
  const all = app.markups, read = app.doc.revu;
  app.markups = []; app.doc.revu = null;
  const building = app.buildPdf({});
  app.markups = all; app.doc.revu = read;
  const got = (await importPdf(app.PDFLib, await building)).foreign.markups.length;
  ok(got === all.length, `exported while they were being read: all of them are in the file (${got} of ${all.length})`);
}

// ---- turning a page ------------------------------------------------------------------------------
app.select('TEXTBOXPLAINXXXX'); app.nudge(15, 10); app.select(null);
for (const turned of [90, 180, 270]) {
  await app.pagesTool.turn(1); await T.wait(700);
  const m = app.getMarkup('TEXTBOXPLAINXXXX'), here = app.shapesOf(m).bbox, there = await shownAt(await app.buildPdf({}), 0, app.doc.revu[m.id].ref);
  ok(sameBox(here, there, 3), `a text box that was moved, page turned ${turned}: the file has it where the app shows it (${boxText(here)} | ${boxText(there)})`);
  if (turned === 90) await shot(`${tag}-turned`);
}

// A colleague's reply to one of Redline's own markups: it stays a reply when the page is turned or added to another drawing.
await wipe(); await app.openBytes('r.pdf', await sheet());
const mine = await draw('rect', 200, 200);
{
  const pdf = await PDFDocument.load(await app.buildPdf({}), { updateMetadata: false }), p = pdf.getPage(0), c = pdf.context, to = p.node.Annots().get(0);
  const reply = (name, on, text) => { const ref = c.register(c.obj({ Type: 'Annot', Subtype: 'Text', F: 28, NM: S(name), T: S('Colleague'), M: S("D:20261102090000+11'00'"), Contents: S(text), Rect: [200, 200, 220, 220], IRT: on })); p.node.addAnnot(ref); return ref; };
  reply('ANSWERXXXXXXXXXX', reply('REPLYXXXXXXXXXXX', to, 'Which one?'), 'The left one');
  out = await pdf.save();
}
const talk = b => importPdf(app.PDFLib, b).then(r => Object.values(r.foreign.registry).filter(e => e.own).map(e => e.notes.map(x => x.text).join(' / ')).join());
await wipe(); await app.openBytes('r.pdf', out); await T.wait(150);
await app.pagesTool.turn(1); await T.wait(600);
ok(app.markups.length === 1 && app.markups[0].id === mine.id, `page turned: a reply does not become a markup (${app.markups.map(m => m.id)})`);
ok(await talk(await app.buildPdf({})) === 'Which one? / The left one', 'page turned: and is still in the export');
await T.fresh('/tests/test-2page.pdf'); await T.wait(150); await addPdf(out, 'r.pdf');
ok(app.markups.length === 1 && app.doc.revu[app.markups[0].id] && await talk(await app.buildPdf({})) === 'Which one? / The left one', 'added to another drawing: the reply still belongs to its markup');

// A markup of a colleague's that was deleted stays deleted when a PDF with markups of the same names is added.
{
  const twice = await sheet({ squares: { FIRSTXXXXXXXXXXX: 100, SECONDXXXXXXXXXX: 300 } }), on = async p => (await importPdf(app.PDFLib, await app.buildPdf({}))).foreign.markups.filter(m => m.page === p).length;
  await wipe(); await app.openBytes('d.pdf', twice); await T.wait(100);
  app.select('FIRSTXXXXXXXXXXX'); app.deleteSelected();
  await addPdf(twice, 'other.pdf');
  ok(app.markups.length === 3 && await on(0) === 1 && await on(1) === 2, `deleted, then a PDF with the same names added: still deleted (${await on(0)} left on sheet 1, ${await on(1)} on the new one)`);
}

// ---- a sheet whose cut-out is larger than the paper --------------------------------------------------
await wipe(); await app.openBytes('c.pdf', await sheet({ squares: { FIRSTXXXXXXXXXXX: 200 }, crop: [-20, -30, 640, 900] })); await T.wait(200);
{
  const m = app.getMarkup('FIRSTXXXXXXXXXXX'), ref = app.doc.revu[m.id].ref, was = await shownAt(app.doc.bytes, 0, ref);
  ok(sameBox(m.rect, was, 2.1), `cut-out larger than the paper: the markup is read where it shows (${boxText(m.rect)} | ${boxText(was)})`);
  app.select(m.id); app.setProp('color', '#0000ff');
  ok(sameBox(await shownAt(await app.buildPdf({}), 0, ref), was, 1.5), 'and stays there when its colour is changed');
}

// ---- deleting a page: the PDF and what is said about it change together -----------------------------------
await T.fresh('/tests/revu-like.pdf'); await T.wait(300);
{
  const put = IDBObjectStore.prototype.put, seen = [];
  IDBObjectStore.prototype.put = function (...a) { seen.push({ store: this.name, t: this.transaction, pages: a[0] && a[0].pageCount }); return put.apply(this, a); };
  await app.goPage(0); const pages = app.doc.pageCount;
  app.pagesTool.remove(); await until(() => app.doc.pageCount === pages - 1); await T.wait(500);
  IDBObjectStore.prototype.put = put;
  const file = seen.find(x => x.store === 'files');
  ok(file && seen.some(x => x.store === 'docs' && x.t === file.t && x.pages === pages - 1), 'page deleted: the PDF and the markups are stored in one step, never one without the other');
}

// ---- a photo that only Undo still knows ---------------------------------------------------------------------
await T.fresh('/tests/test-2page.pdf', 'old job.pdf'); const oldJob = app.doc.id;
await app.openBytes('E101.pdf', await sheet());
{
  const cv = document.createElement('canvas'); cv.width = 60; cv.height = 40; cv.getContext('2d').fillRect(0, 0, 60, 40);
  const photo = await app.assets.fromFile(new File([await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9))], 'p.jpg', { type: 'image/jpeg' }));
  app.pushUndo(); app.markups.push({ id: 'PINXXXXXXXXXXXXX', type: 'pin', page: 0, k: 1, n: 1, p: { x: 300, y: 300 }, color: '#e11d2a', opacity: 1, size: 1, note: 'Cracked cover', photos: [photo.id] }); app.changed();
  app.select('PINXXXXXXXXXXXXX'); app.deleteSelected(); await app.saveNow();
  await app.removeStored(oldJob); await T.wait(300);
  app.undo(); await T.wait(100);
  const pages = (await PDFDocument.load(await app.buildPdf({}))).getPageCount();
  ok(app.getMarkup('PINXXXXXXXXXXXXX') && await store.getAsset(photo.id) && pages === 2, `a pin that Undo brings back still has its photo (${pages} pages in the export)`);
  app.select('PINXXXXXXXXXXXXX'); app.deleteSelected(); await app.saveNow();
  await app.openBytes('E102.pdf', await sheet({ id: 'cd' })); await T.wait(100);
  await app.tabs.close(app.tabs.list.find(t => t.name === 'E101.pdf').id);          // as long as its tab is open, Undo is there
  await app.assets.sweep();
  ok(!await store.getAsset(photo.id), 'once nothing can bring it back, the photo is cleared out');
}

// ---- a symbol that a colleague moved is still counted --------------------------------------------------------------
await wipe(); await app.openBytes('E101.pdf', await sheet());
await app.assets.put({ id: 'aTESTLIGHT', kind: 'vec', w: 20, h: 20, items: [{ t: 'path', d: [['M', 1, 1], ['L', 19, 1], ['L', 19, 19], ['L', 1, 19], ['Z']], stroke: '#1d4ed8', w: 1 }] });
app.pushUndo(); app.markups.push(...[1, 2, 3].map(i => ({ id: `LIGHT${i}XXXXXXXXXX`, page: 0, type: 'stamp', k: 1, sym: 'aTESTLIGHT', name: 'Downlight', nw: 20, nh: 20, rect: { x: 80 * i, y: 300, w: 20, h: 20 }, rot: 0, tint: null, opacity: 1 }))); app.changed();
app.legend.add(); await T.wait(150);
{
  const pdf = await PDFDocument.load(await app.buildPdf({}), { updateMetadata: false }), list = pdf.getPage(0).node.Annots();
  for (let i = 0; i < list.size(); i++) { const a = list.lookup(i), R = a.lookup(N('Rect')).asArray().map(v => v.asNumber()); if (a.get(N('NM')).decodeText() === 'LIGHT2XXXXXXXXXX') { a.set(N('Rect'), pdf.context.obj([R[0], R[1] - 90, R[2], R[3] - 90])); a.set(N('M'), S("D:20270101090000+11'00'")); } }
  const moved = await pdf.save(); await wipe(); await app.openBytes('E101.pdf', moved); await T.wait(300);
  const rows = app.markups.find(m => m.type === 'legend').rows, light = app.getMarkup('LIGHT2XXXXXXXXXX');
  ok(rows.length === 1 && rows[0].n === 3 && Math.abs(light.rect.y - 390) < 0.1, `a symbol was moved in another program: the legend still says three (${rows.map(r => `${r.label} ${r.n}`)})`);
}

// ---- one drawing on two devices, kept in step by backups ------------------------------------------------------------
let zip = null;
app.ui.deliver = async b => { zip = b; };
const make = async () => { await app.backup.make(); return zip; };
const restore = async b => { told.length = 0; await app.backup.restore(new File([b], 'backup.zip')); await T.wait(60); return told.join(' '); };
/** Go over to a device that has just what is in this backup, and open a drawing there. */
const device = async (b, id) => { await wipe(); await restore(b); if (id) { await app.openStored(id); await T.wait(60); } };
const here = async () => sorted((await store.listDocs()).map(d => `${d.name} ${d.markups.length}`));
await wipe(); await app.openBytes('E101.pdf', await sheet()); const id = app.doc.id;
await draw('rect', 60, 60); const first = await make();

// The PC only looks at it.
await T.wait(20); await draw('rect', 60, 160); await draw('rect', 60, 260); const ipad = await make();
await device(first, id); await app.goPage(0); await app.saveNow(); const looked = await make();
await device(ipad);
await restore(looked);
ok(await here() === 'E101.pdf 3', `only looked at on the PC: the later markups here stay (${await here()})`);

// To the PC, on with it there, and back. The drawing is open here: what is on screen is what came in.
await device(ipad, id); await draw('ellipse', 260, 60); await app.saveNow(); const fromPc = await make();
await device(ipad, id); const shown = app.markups.length;
let said = await restore(fromPc);
ok(await here() === 'E101.pdf 4' && shown === 3 && app.doc.id === id && app.markups.length === 4 && document.querySelectorAll('#marks [data-id]').length === 4, `gone on with on the PC: brought up to date, on the screen too (${await here()})`);
await app.saveNow(); await T.wait(500);
ok((await store.getDoc(id)).markups.length === 4 && /1 updated/.test(said), 'and what was on screen before does not come back over it');
said = await restore(fromPc);
ok(await here() === 'E101.pdf 4' && /1 already up to date/.test(said), 'the same backup again changes nothing');
await restore(first);
ok(await here() === 'E101.pdf 4', 'nor does an old one');
await draw('rect', 260, 260); await app.saveNow(); const further = await make();
await device(fromPc, id); await restore(further);
ok(await here() === 'E101.pdf 5' && app.markups.length === 5, 'and back to the PC: up to date there as well');

// Changed on both.
await device(ipad, id); await draw('ellipse', 260, 60); await draw('ellipse', 260, 160); await app.saveNow(); const pc = await make();
await device(ipad, id); await draw('rect', 60, 360); await app.saveNow();
said = await restore(pc);
ok(await here() === 'E101 (from the backup).pdf 5,E101.pdf 4' && app.doc.id === id && app.markups.length === 4, `changed on both: both are kept (${await here()})`);
ok(/E101\.pdf was changed here and in the backup/.test(said), 'and it says so');
await restore(pc);
ok((await store.listDocs()).length === 2, 'restored twice: not a third copy');
const settled = await make();
await device(pc); await restore(settled);
ok(await here() === 'E101 (from the backup).pdf 5,E101.pdf 4', `and on the PC the same two (${await here()})`);

// A backup made by an older version says nothing about where its drawings have been.
const plain = b => b.arrayBuffer().then(a => { const e = unzip(new Uint8Array(a)), m = JSON.parse(new TextDecoder().decode(e.get('backup.json'))); for (const d of m.docs) delete d.synced; return new Blob(zipParts([...e].map(([name, data]) => ({ name, data: name === 'backup.json' ? JSON.stringify(m) : data })))); });
await device(ipad, id); await draw('rect', 60, 360); await app.saveNow(); const mineNow = await make();
await T.wait(20); await device(ipad, id); await draw('ellipse', 260, 60); await app.saveNow(); const later = await plain(await make());
await device(mineNow); await restore(await plain(first));
ok(await here() === 'E101.pdf 4', 'a backup from an older version, older than what is here: what is here stays');
await restore(later);
ok(await here() === 'E101 (from the backup).pdf 4,E101.pdf 4', `a newer one, and there is work here that is in no file: both are kept (${await here()})`);
await device(mineNow, id); app.markSaved(); await app.saveNow(); await restore(later);
ok(await here() === 'E101.pdf 4' && app.markups.some(m => m.type === 'ellipse'), 'a newer one, and what is here has been exported: brought up to date');

app.ui.choose = ask0; app.ui.alert = alert0; app.ui.deliver = deliver0;
await wipe();
ok(!window.__errs.length, `no errors ${window.__errs}`);
