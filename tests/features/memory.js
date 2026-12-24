// What pdf.js keeps to draw a sheet again must not pile up: not when leafing, not when the Pages list draws its
// pictures, not for report pictures. An iPad closes the app when it does.
const drawn = async () => { for (let i = 0; i < 2000; i++) { if (!app.el.layer.classList.contains('loading')) return; await T.wait(5); } };
const N = 14, { PDFDocument, rgb } = app.PDFLib;
async function made(lines) {
  const d = await PDFDocument.create();
  for (let p = 0; p < N; p++) {
    const page = d.addPage([842, 595]), a = [];
    for (let i = 0; i < lines; i++) a.push(`${20 + ((i * 37 + p * 11) % 780)} ${20 + ((i * 53) % 540)} m ${30 + ((i * 41) % 780)} ${25 + ((i * 29 + p) % 540)} l S`);
    page.node.addContentStream(d.context.register(d.context.flateStream(a.join('\n'))));
    page.drawRectangle({ x: 40 + p * 50, y: 300, width: 40, height: 60, color: rgb(0.8, 0.1, 0.1) });
  }
  return d.save();
}
/** The pages pdf.js still holds the drawing steps of. */
const held = async () => {
  const out = [];
  for (let i = 0; i < app.doc.pageCount; i++) { const p = await app.doc.pdf.getPage(i + 1); if ([...p._intentStates.values()].some(s => s.operatorList)) out.push(i); }
  return out;
};
/** How many times pdf.js keeps the sheet in view: once is enough. */
const lists = async (i = app.doc.pageIndex, pdf = app.doc.pdf) => [...(await pdf.getPage(i + 1))._intentStates.values()].filter(s => s.operatorList).length;
const heldSoon = async most => { let k; for (let i = 0; i < 40; i++) { k = await held(); if (k.length <= most) break; await T.wait(50); } return k; };
const picture = () => { const c = app.el.base, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = c.width * 7 + c.height; for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) >>> 0; return s; };

// Canvases made on the side must be handed back too: Safari counts them against a limit of their own.
const real = document.createElement.bind(document), side = [];
document.createElement = (tag, ...a) => { const x = real(tag, ...a); if (tag === 'canvas') side.push(x); return x; };

const store = await import('/js/store.js');
for (const d of await store.listDocs()) await app.removeStored(d.id);
await app.openBytes('leaf.pdf', await made(300)); await drawn(); await T.wait(300);
const room = app.viewer.room;
ok(room && room.pages >= 1, 'the viewer says how many sheets it keeps ready');
const first = picture();
for (let i = 1; i < N; i++) { await app.goPage(i); await drawn(); }
let k = await heldSoon((room ? room.pages : 1) + 1);
ok(k.length <= (room ? room.pages : 1) + 1, `after leafing through ${N} sheets the steps of ${k.length} are kept`);
ok(k.includes(N - 1), 'the sheet in view is one of them');
await app.goPage(0); await drawn();
ok(picture() === first, 'a sheet that was let go is drawn the same again');
await app.goPage(1); await drawn(); await T.wait(100);
const one = picture();
await app.goPage(2); await drawn(); await T.wait(100);
await app.goPage(1);
ok(!app.el.layer.classList.contains('loading') && picture() === one, 'turning back shows the sheet at once');
await T.wait(300);
ok(picture() === one, 'and it is the same once it is drawn anew');

// A key held down: a turn comes while the sheet before is still on its way. The last one asked for is what shows.
let wrong = 0;
for (let r = 0; r < 4; r++) {
  const went = [3, 4, 5, 6, 1].map(i => app.goPage(i));
  await Promise.all(went); await drawn(); await T.wait(60);
  if (app.doc.pageIndex !== 1 || picture() !== one) wrong++;
}
ok(!wrong, `turning on before a sheet has come shows the last one asked for (${wrong} of 4 wrong)`);
// Something is drawn anew just then (a layer, a markup of Revu's): the turn must not get lost.
await app.goPage(4); await drawn();
const turn = app.goPage(1); app.viewer.refresh(); await turn; await drawn(); await T.wait(200);
ok(picture() === one && app.viewer.size.w === 842, 'a redraw in the middle of a turn does not stop the turn');

// Turning fast, so that sheets are left while they are still being drawn.
for (let i = 0; i < N; i++) app.goPage(i);
await app.goPage(5); await drawn(); await T.wait(400);
k = await heldSoon((room ? room.pages : 1) + 1);
ok(k.length <= (room ? room.pages : 1) + 1 && k.includes(5), `after turning fast: ${k.length} kept, the one in view among them`);
const five = picture();
await app.goPage(6); await drawn(); await app.goPage(5); await drawn();
ok(picture() === five, 'and it was drawn whole');

// The Pages list draws every sheet once.
app.ui.pagesSheet();
const tiles = () => [...document.querySelectorAll('#sheet .page-tile canvas')];
for (const t of tiles()) { t.scrollIntoView({ block: 'center' }); await T.wait(60); }
for (let i = 0; i < 100 && tiles().some(c => c.width <= 4); i++) await T.wait(50);
ok(tiles().length === N && tiles().every(c => c.width > 4), 'the Pages list has a picture of every sheet');
await T.wait(200);
k = await heldSoon((room ? room.pages : 1) + 1);
ok(k.length <= (room ? room.pages : 1) + 1 && k.includes(5), `with the list open: ${k.length} kept`);
const small = tiles();
ok(await lists() === 1, 'the sheet in view is not read a second time for it');
app.ui.closeSheet();
// Where the list takes room from the sheet (on an iPad), the sheet is drawn for what is left, and now for the whole room again: the same picture as before, dot by dot.
for (let i = 0; i < 100 && picture() !== five; i++) await T.wait(50);
ok(picture() === five, 'the sheet in view is untouched');
ok(await lists() === 1, 'and it was not read again for that');

// A picture of part of another sheet, as the report makes them.
const before = await held(), away = [...Array(N).keys()].find(i => !before.includes(i));
const c = await app.viewer.renderRegion(away, { x: 0, y: 0, w: 300, h: 200 }, 2, { background: '#ffffff' });
ok(c.width === 600, 'a picture of part of another sheet');
await T.wait(50);
ok(!(await held()).includes(away), 'that sheet is let go afterwards');
const c2 = await app.viewer.renderRegion(5, { x: 0, y: 0, w: 300, h: 200 }, 2);
ok((await held()).includes(5), 'the one in view is not let go when a picture of it is made');
ok(await lists() === 1, 'and it is kept once, not twice');

// Zoomed in: the sharp picture still comes, and no canvas is left lying about.
app.viewer.zoomAt(6, 300, 300); await T.wait(700);
ok(app.el.detail.style.display === 'block' && app.el.detail.width > 100, 'the sharp picture of the part in view');
app.viewer.fit(); await T.wait(400);
ok(app.el.detail.style.display === 'none' && app.el.detail.width === 1, 'its memory is handed back when it is not needed');
app.viewer.zoomAt(6, 300, 300); await T.wait(165); app.viewer.fit(); await T.wait(500);
ok(app.el.detail.style.display === 'none' && app.el.detail.width === 1, 'also when it was still on its way');
const left = side.filter(x => x !== c && x !== c2 && !small.includes(x) && !x.isConnected && x.width * x.height > 40000), kept = room ? room.pictures : 0;

document.createElement = real;
ok(left.length <= kept, `canvases on the side are handed back, but for the pictures of the last ${kept} sheets (${left.length} of ${side.length} left)`);

// Heavy sheets: only the one in view. `mb` is what may be held besides it.
if (room) {
  const was = room.mb; room.mb = 0;
  await app.goPage(8); await drawn(); await app.goPage(9); await drawn();
  k = await heldSoon(1);
  ok(k.length === 1 && k[0] === 9, `when the sheets are heavy only the one in view is kept (${k})`);
  room.mb = was;
}
// Comparing with another PDF: the same goes for its sheets.
const other = await app.loadPdfjs(await made(200));
app.viewer.setCompare(other); await T.wait(300);
for (const i of [10, 11, 12, 13]) { await app.goPage(i); await drawn(); await T.wait(50); }
let theirs = 0;
for (let i = 1; i <= N; i++) { const p = await other.getPage(i); if ([...p._intentStates.values()].some(s => s.operatorList)) theirs++; }
ok(theirs <= 1, `comparing: ${theirs} of the other PDF's sheets are kept`);
app.viewer.setCompare(null); await T.wait(300);
theirs = 0;
for (let i = 1; i <= N; i++) { const p = await other.getPage(i); if ([...p._intentStates.values()].some(s => s.operatorList)) theirs++; }
ok(!theirs, `after comparing none of them (${theirs})`);
app.closePdf(other);

// Scanned sheets: hardly any steps, but a large picture on each. Those count as well, also when a sheet is left before its picture has come.
{
  const d = await PDFDocument.create(), W = 2400, H = 1600;
  for (let p = 0; p < 6; p++) {
    const page = d.addPage([842, 595]), grey = new Uint8Array(W * H);
    for (let i = 0; i < grey.length; i++) grey[i] = (i * (p + 3)) >> 9;
    const ref = d.context.register(d.context.flateStream(grey, { Type: 'XObject', Subtype: 'Image', Width: W, Height: H, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));
    page.node.setXObject(app.PDFLib.PDFName.of('Scan'), ref);
    page.node.addContentStream(d.context.register(d.context.flateStream('q 842 0 0 595 0 0 cm /Scan Do Q')));
  }
  await app.openBytes('scans.pdf', await d.save()); await drawn(); await T.wait(200);
  const was = room.mb; room.mb = 10;
  await app.goPage(1); await drawn(); await app.goPage(2); await drawn();
  k = await heldSoon(1);
  ok(k.length === 1 && k[0] === 2, `scans: a heavy picture counts, only the sheet in view is kept (${k})`);
  for (const i of [3, 4, 5, 0]) { app.goPage(i); await T.wait(40); }
  await drawn(); await T.wait(600);
  k = await heldSoon(1);
  ok(k.length === 1 && k[0] === 0, `flicked through: the same (${k})`);
  room.mb = was;
}

// Markups that came with the PDF are hidden once they are changed here. pdf.js reads the sheet again for that: the old one must go.
{
  const d = await PDFDocument.load(await made(300)), { PDFName, PDFString } = app.PDFLib, page = d.getPages()[0];
  const boxes = [...Array(8).keys()].map(i => d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Square', Rect: [50 + i * 60, 60, 90 + i * 60, 100], C: [1, 0, 0], F: 4, NM: PDFString.of(`BOX${i}`), T: PDFString.of('Office') })));
  page.node.set(PDFName.of('Annots'), d.context.obj(boxes));
  await app.openBytes('office.pdf', await d.save()); await drawn(); await T.wait(1500);
  const theirsNow = app.markups.filter(m => app.revu.isGhost(m));
  ok(theirsNow.length === 8, `${theirsNow.length} markups came with the PDF`);
  for (const m of theirsNow.slice(0, 6)) { app.select(m.id); app.nudge(20, 0); await T.wait(120); }
  await drawn(); await T.wait(500);
  ok(app.markups.filter(m => !app.revu.isGhost(m)).length >= 6, 'six of them were moved');
  ok(await lists() === 1, `the sheet is still kept once (${await lists()} times)`);

  // Undone from another sheet: the sheet in view keeps its steps, the Layers list reads them.
  await app.goPage(1); await drawn(); await T.wait(200);
  app.undo(); await T.wait(300);
  ok(await lists() === 1, 'undoing on another sheet leaves the one in view as it is');
  app.viewer.zoomAt(6, 300, 300); await T.wait(700);
  ok(await lists() === 1, 'zoomed in afterwards it is still kept once');
  app.viewer.fit(); await T.wait(300);

  // Undo in the moment a turn is on its way: the small picture of the sheet that was left must not show how it was.
  await app.goPage(0); await drawn(); await T.wait(200);
  const shows = async () => { const c = real('canvas'); c.width = 260; c.height = 184; if (!app.viewer.copySmall(await app.doc.pdf.getPage(1), c)) return 'none'; const d = c.getContext('2d').getImageData(0, 0, 260, 184).data; let s = 0; for (let i = 0; i < d.length; i += 4) s = (s * 31 + d[i]) >>> 0; return s; };
  const then = await shows(), going = app.goPage(1); app.undo(); await going; await drawn();
  const kept = await shows();
  ok(kept === 'none' || kept !== then, 'undone while turning on, the picture kept of the sheet before is not the old one');

  // Several symbols cut out of one sheet: it is there already and need not be read again.
  await T.wait(300);
  const proto = Object.getPrototypeOf(await app.doc.pdf.getPage(1)), was = proto._pumpOperatorList; let reads = 0;
  proto._pumpOperatorList = function (...a) { reads++; return was.apply(this, a); };
  for (let i = 0; i < 3; i++) await app.viewer.renderRegion(1, { x: 20 * i, y: 0, w: 200, h: 100 }, 2);
  proto._pumpOperatorList = was;
  ok(!reads, `three symbols cut out of the sheet in view: read again ${reads} times`);

  // Removed from the device: nothing of it stays.
  const last = await app.doc.pdf.getPage(2);
  await app.removeStored(app.doc.id); await T.wait(200);
  ok(!app.doc && app.el.base.width <= 1 && ![...last._intentStates.values()].some(s => s.operatorList), 'a drawing that is removed is let go of at once');
}
// Two dense drawings, a tab each, and to and fro between them: what is kept must stay level. Besides the one in view a few PDFs may stay open (one on an
// iPad), with a picture of the sheet each; on a PC the steps of that sheet too, if they are light.
{
  const L = app.PDFLib, probe = await app.loadPdfjs(await made(5)), proto = Object.getPrototypeOf(probe); app.closePdf(probe);
  const destroy = proto.destroy, live = new Set(), get = proto.getPage; proto.getPage = function (...a) { live.add(this); return get.apply(this, a); }; proto.destroy = function (...a) { live.delete(this); return destroy.apply(this, a); };
  const steps = async () => { let n = 0; for (const p of live) for (let i = 1; i <= p.numPages; i++) if ([...(await get.call(p, i))._intentStates.values()].some(s => s.operatorList)) n++; return n; };
  for (const d of await store.listDocs()) await app.removeStored(d.id); live.clear();
  const aside = app.look.pc ? 2 : 1, dense = await made(6000); const from = side.length;
  document.createElement = (tag, ...a) => { const x = real(tag, ...a); if (tag === 'canvas') side.push(x); return x; };
  const big = () => { const px = side.slice(from).filter(x => !x.isConnected).reduce((n, x) => n + x.width * x.height, 0), one = app.el.base.width * app.el.base.height; return Math.round(px / one * 10) / 10; };          // in pictures of a whole sheet
  for (const n of ['one', 'two', 'three', 'four']) { const d = await L.PDFDocument.load(dense); d.setTitle(n); await app.openBytes(`${n}.pdf`, await d.save()); await drawn(); await app.goPage(2); await drawn(); await T.wait(150); }
  ok(live.size <= aside + 1, `four drawings open: ${live.size} PDFs are kept, the one in view and ${aside} at most`);
  const id = n => app.tabs.list.find(t => t.name === `${n}.pdf`).id, now = [], to = async n => { await app.tabs.show(id(n)); await drawn(); await T.wait(350); };
  await to('one'); await to('two');
  for (let i = 0; i < 5; i++) { await to('one'); await to('two'); now.push([live.size, await steps(), big()].join('/')); }
  const [pdfs, kept, pics] = now.at(-1).split('/').map(Number), least = now[0].split('/').map(Number);
  ok(pdfs <= aside + 1 && kept <= room.pages + 1 + (app.look.pc ? aside : 0) && pics <= room.pictures + (app.look.pc ? aside : 0) + 1, `five times to and fro: open PDFs / sheets with their steps / pictures of a sheet on the side: ${now.join('  ')}`);
  ok(pdfs <= least[0] && kept <= least[1] && pics <= least[2], 'and it does not grow');
  // Undo of a drawing with very many markups is long. Of those that wait it takes no more room together than that of one drawing may.
  const long = async n => { await to(n); app.setTool('rect'); T.drag(200, 200, 300, 300); app.setTool('select'); const s = app.undoStack.pop() + ' '.repeat(1e6); app.undoStack.push(...Array.from({ length: 30 }, (_, i) => `${s}${' '.repeat(i)}`)); };
  for (const n of ['one', 'two', 'three', 'four']) await long(n);
  const steps2 = []; for (const n of ['one', 'two', 'three', 'four']) { await to(n); steps2.push(app.undoStack.length); if (n === 'one') { app.undo(); ok(app.markups.length === 0, 'the last step is there all the same'); app.redo(); } }
  ok(steps2.every(s => s >= 10) && steps2.slice(0, 3).reduce((a, b) => a + b) <= 41, `Undo of four drawings with 30 long steps each: ${steps2} are left`); app.undoStack.length = 0;
  await app.tabs.closeOthers(id('one')); await T.wait(200); ok(live.size === 1, `the others closed: ${live.size} PDF is left`);
  proto.getPage = get; proto.destroy = destroy;
}
document.createElement = real;
ok(!window.__errs.length, `nothing went wrong on the way ${window.__errs.join(' | ')}`);
