// What lies on top: of the drawing (stamps, notes and lines of Revu's and Redline's over each other, the legend, a layer
// that is off) and of the screen (messages, panels, the bar of a tapped-out run, the tap that opens a sheet), and typing
// with other things over the note. Everything is invented.   node tests/drive.mjs tests/features/on-top.js [--phone] [--dark]
const L = app.PDFLib, S = L.PDFString, N = L.PDFName, $ = id => document.getElementById(id), g = id => app.getMarkup(id);
const store = await import('/js/store.js'), stage = $('stage'), ta = $('editor');
const at = id => app.el.marks.querySelector(`[data-id="${id}"]`), drawn = id => !!at(id).querySelector(':is(path, rect, text, image):not(.hit)');
/** Is `top` drawn by Redline, over `under`? What it does not draw is in the picture of the page, below everything. */
const over = (top, under) => drawn(top) && !!(at(under).compareDocumentPosition(at(top)) & 4);
const type = text => { ta.value = text; ta.dispatchEvent(new Event('input')); }, box = e => e.getBoundingClientRect(), clear = (a, b) => a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left;
const until = async (f, ms = 6000) => { for (const t = performance.now(); performance.now() - t < ms; await T.wait(50)) if (f()) return true; return false; };
const YELLOW = [1, 1, 0.6], bytesOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
/** An A4 page with markups the way Revu stores them: [id, 'box' | 'words' | 'stamp' | 'pen' | 'cloud', [x, y, w, h], { fill, off, subj }]. */
const sheet = async list => {
  const pdf = await L.PDFDocument.create(), p = pdf.addPage([842, 595]), c = pdf.context, helv = await pdf.embedFont(L.StandardFonts.Helvetica);
  const layer = list.some(([, , , o]) => o && o.off) && c.register(c.obj({ Type: 'OCG', Name: S.of('NOTES') }));
  if (layer) pdf.catalog.set(N.of('OCProperties'), c.obj({ OCGs: [layer], D: { Order: [layer], OFF: [layer] } }));
  for (const [id, kind, [x, y, w, h], { fill, off, subj } = {}] of list) {
    const ground = fill ? `${fill.join(' ')} rg 0 0 ${w} ${h} re f ` : '';
    const [look, own] = {
      box: [`${ground}1 0 0 RG 2 w 1 1 ${w - 2} ${h - 2} re S`, { Subtype: 'Square', Subj: S.of('Rectangle'), C: [1, 0, 0], ...(fill ? { IC: fill } : {}), BS: { W: 2, S: 'S' } }],
      words: [`${ground}BT /Helv 14 Tf 0 0 1 rg 4 ${h - 17} Td (Isolate DB-3) Tj ET`, { Subtype: 'FreeText', Subj: S.of('Text Box'), Contents: S.of('Isolate DB-3'), DA: S.of('0 0 1 rg /Helv 14 Tf'), DS: S.of('font: 14pt Helvetica; color:#0000FF; margin:3pt'), BS: { W: 0, S: 'S' }, ...(fill ? { C: fill } : { IT: 'FreeTextTypeWriter' }) }],
      stamp: [`0 .5 0 rg 0 0 ${w} ${h} re f`, { Subtype: 'Stamp', Subj: S.of(subj || 'Checked') }],
      pen: [`1 0 0 RG 3 w 0 ${h / 2} m ${w} ${h / 2} l S`, { Subtype: 'Ink', Subj: S.of('Pen'), C: [1, 0, 0], BS: { W: 3, S: 'S' }, InkList: [[0, 1, 2, 3].flatMap(i => [x + (w * i) / 3, 595 - y - h / 2])] }],
      cloud: [`1 0 0 RG 2 w 5 5 ${w - 10} ${h - 10} re S`, { Subtype: 'Polygon', IT: 'PolygonCloud', Subj: S.of('Cloud'), C: [1, 0, 0], BE: { S: 'C', I: 2 }, BS: { W: 2, S: 'S' }, Vertices: [x + 8, 587 - y, x + w - 8, 587 - y, x + w - 8, 603 - y - h, x + 8, 603 - y - h] }],
    }[kind];
    const ap = c.register(c.stream(look, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h], Resources: { Font: { Helv: helv.ref } } }));
    p.node.addAnnot(c.register(c.obj({ Type: 'Annot', F: 4, T: S.of('A. Colleague'), NM: S.of(id), Rect: [x, 595 - y - h, x + w, 595 - y], ...own, ...(off ? { OC: layer } : {}), AP: { N: ap } })));
  }
  return pdf.save();
};
/** Opened on a device that has seen neither the drawing nor its pictures. */
const open = async (name, bytes) => { for (const d of await store.listDocs()) await app.removeStored(d.id); await store.deleteAssets(await store.assetKeys()); await app.openBytes(name, bytes); await T.wait(700); };
const draw = (tool, x1, y1, x2, y2, look = {}) => { Object.assign(app.prefs.tools[tool], look); app.setTool(tool); T.drag(x1, y1, x2, y2); app.setTool('select'); app.select(null); return app.markups.at(-1).id; };
const toBack = id => { app.select(id); app.reorder('back'); app.select(null); };

// ---- a stamp from Revu on a filled box drawn here ----
const picture = id => { const m = g(id); return drawn(id) && at(id).querySelector('image') && app.assets.get(m.pic) ? m.pic.split('.').pop() : ''; };
await open('stamp.pdf', await sheet([['STAMP', 'stamp', [300, 200, 120, 60]]]));
toBack(draw('rect', 260, 160, 460, 300, { fill: '#ffff00', fillOpacity: 1 }));
ok(await until(() => picture('STAMP')), 'a stamp from Revu on a filled box: its picture is over the box');
const stamped = await app.buildPdf({});
await open('other.pdf', await sheet([])); await app.pagesTool.turn(1); await T.wait(300);
await open('stamp.pdf', stamped);
ok(await until(() => picture('STAMP') === '0') && app.revu.isGhost(g('STAMP')), `opened on another device, after a drawing that lies on its side: the picture is there, the right way up (${picture('STAMP') || 'none'})`); await shot('on-top-stamp');
await app.pagesTool.turn(1); ok(await until(() => ['90', '270'].includes(picture('STAMP'))), `with the page turned the picture is made anew (${picture('STAMP')})`);
await app.pagesTool.turn(3); ok(await until(() => picture('STAMP') === '0'), `and turned back the first picture is there again (${picture('STAMP') || 'a crossed box'})`);

// ---- a line of ours under a filled note of theirs, and a cloud round it all ----
await open('under.pdf', await sheet([['NOTE', 'words', [200, 150, 200, 40], { fill: YELLOW }], ['FAR', 'words', [500, 400, 200, 40], { fill: YELLOW }]]));
const line = draw('line', 150, 170, 450, 170); toBack(line);
ok(over('NOTE', line) && !drawn('FAR'), 'a line sent to the back runs under the filled note, and a note it does not touch is left alone'); await shot('on-top-line');
app.undo(); app.undo(); ok(app.markups.length === 2 && !drawn('NOTE'), 'undone: the note is in the picture of the page again');
toBack(draw('cloud', 100, 80, 760, 520, { fill: null })); ok(!drawn('NOTE') && !drawn('FAR'), 'a cloud round them that touches neither changes nothing');

// ---- two markups of theirs change places ----
await open('order.pdf', await sheet([['BOX', 'box', [100, 100, 300, 120], { fill: YELLOW }], ['NOTE', 'words', [150, 140, 200, 30]]]));
const inFile = async () => { const pdf = await L.PDFDocument.load(await app.buildPdf({})); return pdf.getPage(0).node.Annots().asArray().map(r => pdf.context.lookup(r).get(N.of('NM')).decodeText()).join(' < '); };
app.select('BOX'); app.reorder('front'); app.select(null);
ok(over('BOX', 'NOTE') && await inFile() === 'NOTE < BOX', 'a filled box of theirs put in front of their note covers it on screen, as it does in the file'); await shot('on-top-order');
app.undo(); ok(!drawn('BOX') && !drawn('NOTE'), 'undone: both are in the picture of the page again');
app.redo(); ok(over('BOX', 'NOTE'), 'redone: the box covers the note again');
app.undo(); const again = async id => { app.select(id); app.setProp('color', '#16a34a'); app.select(null); await app.pagesTool.turn(1); app.revuPanel.putBack([g(id)]); await T.wait(300); };
await again('NOTE'); ok(!drawn('NOTE') && !drawn('BOX'), 'the note recoloured, the page turned, the note put back as it was: the page shows both, as in the file');
await open('order2.pdf', await sheet([['BOX', 'box', [100, 100, 300, 120], { fill: YELLOW }], ['NOTE', 'words', [150, 140, 200, 30]]])); for (const x of [500, 580, 660]) toBack(draw('rect', x, 60, x + 50, 100));
await open('order2.pdf', await app.buildPdf({})); app.select('BOX'); app.reorder('front'); app.select(null);
await again('BOX'); ok(over('BOX', 'NOTE') && (await inFile()).endsWith('NOTE < BOX'), 'the same with a box that was put in front, in a file with markups made here below it: it covers the note');

// ---- the same in a drawing kept on this device from before the place of each was noted ----
await open('kept.pdf', await sheet([['BOX', 'box', [100, 100, 300, 120], { fill: YELLOW }], ['NOTE', 'words', [150, 140, 200, 30]]]));
const kept = app.doc.id; for (const e of Object.values(app.doc.revu)) delete e.at; await app.saveNow(); await app.openBytes('else.pdf', await sheet([]));
await app.openStored(kept); await T.wait(300); ok(!drawn('BOX') && !drawn('NOTE') && !app.doc.dirty, 'kept from before: opened again, both are in the picture of the page and nothing counts as changed');
app.select('BOX'); app.reorder('front'); app.select(null); ok(over('BOX', 'NOTE') && await inFile() === 'NOTE < BOX', 'its filled box put in front of the note covers it, as in the file');
await app.openStored(kept); await T.wait(300); ok(over('BOX', 'NOTE'), 'and still does when it is opened the next time');
app.select('BOX'); app.reorder('back'); app.select(null); ok(!drawn('BOX') && !drawn('NOTE') && await inFile() === 'BOX < NOTE', 'put back under the note, both are in the picture of the page again');

// ---- a note on a layer that is off, over a box that is changed ----
await open('layer.pdf', await sheet([['BOX', 'box', [100, 100, 300, 120], { fill: YELLOW }], ['NOTE', 'words', [150, 140, 200, 30], { off: true }]]));
app.select('BOX'); app.setProp('color', '#16a34a'); app.select(null); await T.wait(500); ok(!drawn('NOTE'), 'a note on a layer that is off stays out of sight when the box under it is recoloured');
app.layers.open(); await T.wait(200); const flip = [...document.querySelectorAll('#layerpanel .lay-line')].find(e => /NOTES/.test(e.textContent)); (flip.matches('button') ? flip : flip.querySelector('.lay-flip')).click();
ok(await until(() => over('NOTE', 'BOX')), 'and is there, over the box, once the layer is on'); app.layers.close();

// ---- typing in a filled box of theirs with one of theirs over it ----
await open('typing.pdf', await sheet([['NOTE', 'words', [150, 150, 220, 60], { fill: YELLOW }], ['RING', 'box', [320, 130, 120, 60]]]));
app.select('NOTE'); app.startEdit(g('NOTE')); ok(over('RING', 'NOTE'), 'while a filled note is typed in, the box over it stays over it'); await shot('on-top-typing');
app.commitEdit(); ok(!drawn('NOTE') && !drawn('RING') && !app.undoStack.length && !app.doc.dirty, 'only looked at: all as it was, nothing to undo');

await open('typing2.pdf', await sheet([['NOTE', 'words', [150, 150, 220, 60], { fill: YELLOW }], ['STAMP', 'stamp', [320, 130, 120, 60]]]));
app.select('NOTE'); app.startEdit(g('NOTE')); ok(await until(() => picture('STAMP')), 'a stamp over the note keeps its picture while the note is typed in'); await shot('on-top-typing-stamp');
app.commitEdit(); ok(!drawn('STAMP') && !app.undoStack.length && !app.doc.dirty, 'and afterwards nothing has changed');

// ---- a pen stroke of theirs is rubbed out under a filled note ----
await open('rub.pdf', await sheet([['PEN', 'pen', [60, 100, 600, 40]], ['NOTE', 'words', [100, 100, 260, 40], { fill: YELLOW }]]));
app.setTool('eraser'); const [rx, ry] = T.c(500, 90), [, down] = T.c(500, 150); T.ev('pointerdown', rx, ry); for (let i = 1; i <= 4; i++) T.ev('pointermove', rx, ry + ((down - ry) * i) / 4);
const [bx, back] = T.c(300, 120); for (let i = 1; i <= 4; i++) T.ev('pointermove', rx + ((bx - rx) * i) / 4, down + ((back - down) * i) / 4);
const rest = app.markups.filter(m => m.type === 'pen').map(m => m.id); ok(rest.length > 1 && rest.every(id => over('NOTE', id)), 'with the finger still down the note is still there, over what is left of the stroke'); await shot('on-top-rub');
T.ev('pointerup', rx, down); app.setTool('select'); app.undo(); ok(app.markups.length === 2 && app.markups.every(app.revu.isGhost), 'one undo brings the whole stroke back');
await open('rubs.pdf', await sheet(Array.from({ length: 20 }, (_, i) => [`PEN${i}`, 'pen', [60, 100 + i * 8, 600, 6]]))); const syncOf = app.revu.sync; let syncs = 0; app.revu.sync = (...a) => { syncs++; return syncOf(...a); };
app.setTool('eraser'); const [qx, qy] = T.c(300, 90), [, qd] = T.c(300, 280); T.ev('pointerdown', qx, qy); syncs = 0; T.ev('pointermove', qx, qd); app.revu.sync = syncOf;
ok(app.markups.length === 40 && syncs === 1, `twenty strokes of theirs crossed in one move: the page is looked at once, not for each (${syncs})`); T.ev('pointerup', qx, qd); app.setTool('select');

// ---- options pressed while typing ----
const option = name => [...document.querySelectorAll('#props button')].find(b => b.getAttribute('aria-label') === name || b.textContent.trim() === name);
const press = name => { const b = option(name), down = new MouseEvent('mousedown', { bubbles: true, cancelable: true }), kept = !b.dispatchEvent(down); b.click(); return kept; };
await open('options.pdf', await sheet([])); app.setTool('text'); T.tap(200, 200); await T.wait(200);
ok(press('Bold') && app.editing && app.markups.length === 1, 'Bold pressed before the first word: the note is still there and still being typed');
type('Check this'); app.commitEdit(); app.setTool('select'); const note = app.markups[0];
ok(note.bold && note.text === 'Check this' && app.undoStack.length === 1, `the words are bold, in one step (${app.undoStack.length})`);
app.select(note.id); app.startEdit(note); press('Bold'); press('Border'); app.commitEdit();
const now = () => { const m = app.markups[0]; return m ? `${m.bold ? 'bold' : 'plain'}${m.border ? ', border' : ''}` : 'gone'; };
const steps = [now()]; for (let i = 0; i < 3; i++) { app.undo(); steps.push(now()); }
ok(steps.join(' > ') === 'plain, border > plain > bold > gone', `two options, the same words: one undo for each (${steps.join(' > ')})`);
for (const tool of ['text', 'cloudplus']) {
  await open(`${tool}.pdf`, await sheet([])); app.setTool(tool); if (tool === 'text') T.tap(200, 200); else { T.drag(200, 200, 320, 280); if (!app.editing) T.tap(400, 330); } await T.wait(200);
  press('Edit'); const there = app.editing && app.markups.length === 1; if (there) type('Move this light'); app.commitEdit(); app.setTool('select'); const m = app.markups[0];
  ok(there && m && m.type === tool && m.text === 'Move this light' && app.undoStack.length === 1, `${tool === 'text' ? 'a note' : 'a cloud with a note'}: Edit pressed before the first word, and the words typed next are kept (${m ? m.text || 'no words' : 'nothing left'})`);
}
await open('emptied.pdf', await sheet([])); Object.assign(app.prefs.tools.text, { bold: false, border: false }); app.setTool('text'); T.tap(200, 200); await T.wait(200); type('Check this'); app.commitEdit(); app.setTool('select');
app.select(app.markups[0].id); app.startEdit(app.markups[0]); type(''); press('Bold'); type('Check this'); app.commitEdit();
const way = [now()]; for (const go of [app.undo, app.undo, app.redo, app.redo]) { go(); way.push(now()); }
ok(way.join(' > ') === 'bold > plain > gone > plain > bold', `Bold pressed after all words were rubbed out, then the same words: a step of its own (${way.join(' > ')})`);
app.setTool('text'); T.tap(200, 300); await T.wait(200); type('Half a word'); app.ui.alert('Set the drawing scale?', 'Lengths are measured with it.'); ok(!app.editing && app.markups.at(-1).text === 'Half a word', 'a sheet that opens ends the typing and keeps the words'); app.ui.closeSheet(); app.setTool('select');

// ---- the browser scrolls the drawing area to show the caret ----
app.viewer.setView({ scale: 2, tx: -200, ty: -200 }, { settle: true }); await T.wait(100);
stage.scrollTop = 60; const moved = stage.scrollTop; await T.wait(200);
const r = box(stage), px = [r.left + 100, r.top + 80], p = [(px[0] - r.left - app.viewer.view.tx) / app.viewer.view.scale, (px[1] - r.top - app.viewer.view.ty) / app.viewer.view.scale];
const b = box(at(draw('rect', ...p, p[0] + 60, p[1] + 40)).querySelector('path'));
ok(moved > 0 && !stage.scrollTop && Math.hypot(b.left - px[0], b.top - px[1]) < 6, `after that a box still lands under the pointer (off by ${Math.round(b.left - px[0])}, ${Math.round(b.top - px[1])})`); app.viewer.fit();

// ---- a legend with a stamp from Revu ----
await open('legend.pdf', await sheet([['STAMP', 'stamp', [300, 200, 60, 60]]]));
const row = () => { const l = app.markups.find(m => m.type === 'legend'); return l && at(l.id).querySelectorAll('image').length; };
app.legend.add(); ok(await until(() => row() === 1) && app.undoStack.length === 1, 'the legend shows the stamp itself, without a step of its own'); await shot('on-top-legend');
const listed = await app.buildPdf({}); let images = 0;
for (const [, o] of (await L.PDFDocument.load(listed)).context.enumerateIndirectObjects()) if (o instanceof L.PDFRawStream && String(o.dict.get(N.of('Subtype'))) === '/Image') images++;
ok(images > 0, 'and so does the exported file');
await open('legend.pdf', listed); ok(await until(() => row() === 1) && !app.doc.dirty, 'opened on another device it is there again, and the drawing does not count as changed');

await open('stamps.pdf', await sheet(Array.from({ length: 40 }, (_, i) => [`ST${i}`, 'stamp', [20 + (i % 20) * 40, 100 + Math.floor(i / 20) * 60, 30, 30], { subj: i % 2 ? 'Downlight' : 'Outlet' }])));
app.legend.add(); await until(() => row() === 2, 15000); const made = (await store.assetKeys()).length; ok(row() === 2 && made === 2, `40 stamps under two names: two pictures are made, one for each row (${made})`);

await open('first.pdf', await sheet([['ST0', 'stamp', [100, 100, 30, 30]], ['ST1', 'stamp', [200, 100, 30, 30]]]));
app.legend.add(); app.select('ST0'); app.deleteSelected(); ok(await until(() => row() === 1), 'the first stamp of a row deleted while its picture was being made: the row gets the picture of the next one');

// ---- messages ----
const toast = $('toast'), seen = () => { toast.style.pointerEvents = 'auto'; const q = box(toast), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); toast.style.pointerEvents = ''; return toast.contains(top) && q.bottom <= innerHeight; };
app.ui.toast('Nothing to copy'); const low = box(toast).bottom;
await app.ui.settingsSheet(); app.ui.toast('Nothing to copy'); await T.wait(100); ok(seen(), 'a message is seen over an open sheet'); await shot('on-top-message'); app.ui.closeSheet();
ok(Math.abs(box(toast).bottom - low) < 1, 'and is back in its place when the sheet is closed');
app.ui.showHome(true); app.ui.toast('Nothing to copy'); await T.wait(100); ok(seen(), 'over the list of files as well'); app.ui.showHome(false);

// ---- a panel opened after the phone was turned upright ----
{
  const real = innerHeight, high = v => Object.defineProperty(window, 'innerHeight', { value: v, configurable: true }), tall = () => { const d = document.createElement('div'); d.style.cssText = 'width:200px;height:500px'; return d; }, button = top => ({ getBoundingClientRect: () => ({ top, bottom: top + 48, left: 100, width: 60, height: 48 }) });
  high(390); app.ui.openPop(button(330), tall()); app.ui.closePop(); high(800); app.ui.openPop(button(740), tall());
  const q = box($('pop')); ok(q.bottom <= 740 && q.height > 450, `it is as tall as it can be and clear of its button (${Math.round(q.top)} to ${Math.round(q.bottom)}, button at 740)`); app.ui.closePop(); high(real);
}

// ---- the name of the file ----
{
  const name = $('doc-name'), tight = async text => { app.doc.name = text; app.ui.refresh(); await T.wait(100); return name.classList.contains('tight'); };
  name.style.cssText = 'flex:none;width:60px'; ok(!await tight('E1.pdf') && await tight('Level 3 lighting.pdf'), 'little room at the top: a short name is shown, a long one is left out'); name.style.cssText = ''; app.ui.refresh();
}

// ---- the tap that opens a sheet does not press it as well ----
const pressed = (how, first = stage) => {
  app.ui.alert('Set the drawing scale?', 'Lengths are measured with it.'); first = first === stage ? stage : $('sheet').querySelector('.btn.primary');
  for (const step of ['pointerdown', 'pointercancel']) first.dispatchEvent(new PointerEvent(step, { bubbles: true, pointerId: 77, pointerType: how.pointerType || 'touch' }));
  $('sheet').querySelector('.btn.primary').dispatchEvent(how.pointerType ? new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, ...how }) : new MouseEvent('click', { bubbles: true, cancelable: true, ...how }));
  const shut = $('sheet').hidden; app.ui.closeSheet(); return shut;
};
ok(!pressed({ pointerType: 'pen' }) && !pressed({ pointerType: 'touch' }) && !pressed({ detail: 1 }), 'the end of the tap that opened a sheet presses nothing on it: Pencil, finger, or a browser that does not say which');
ok(pressed({ pointerType: 'pen' }, 'button') && pressed({ detail: 1 }, 'button') && pressed({ pointerType: 'mouse' }) && pressed({ detail: 0 }), 'the next tap does, and so do the mouse and the Enter key');

// ---- a run tapped out while two revisions are compared ----
await open('Set.pdf', await bytesOf('/tests/test-features.pdf'));
await app.compare.begin(new File([await bytesOf('/tests/test-features-b.pdf')], 'Example Apartments - Revision B.pdf', { type: 'application/pdf' })); await T.wait(300);
app.setTool('path'); await T.wait(300); { const { w, h } = app.viewer.size; T.tap(w * 0.3, h * 0.2); await T.wait(80); T.tap(w * 0.4, h * 0.2); await T.wait(150); }
const done = box([...$('polybar').querySelectorAll('button')].find(e => e.textContent === 'Done')), bar = box($('comparebar'));
ok(done.height > 0 && clear(done, bar), `Done is clear of the comparison bar (${Math.round(done.top)} to ${Math.round(done.bottom)}, bar from ${Math.round(bar.top)})`); await shot('on-top-compare');
app.tools.cancelPending({ discard: true }); app.setTool('select'); app.ui.toast('Nothing to copy'); ok(clear(box(toast), box($('comparebar'))), 'and so is a message');          // measured now: on a phone the bar comes down when the properties go
app.compare.stop();

// ---- a sheet with very many ----
{
  const list = []; for (let i = 0; i < 700; i++) list.push([`B${i}`, i % 2 ? 'box' : 'words', [20 + (i % 35) * 22, 20 + Math.floor(i / 35) * 26, 30, 30], i % 3 ? { fill: YELLOW } : {}]);
  await open('many.pdf', await sheet(list)); const from = app.markups.slice(), look = JSON.stringify({ ...app.prefs.tools.rect });
  for (let i = 0; i < 700; i++) { const m = from[i]; app.markups.splice(i * 2, 0, { id: `MINE${i}`, page: 0, k: 1, type: 'rect', color: '#dc2626', width: 1, fill: i % 2 ? '#ffff00' : null, fillOpacity: 1, opacity: 1, rect: { x: 25 + (i % 35) * 22, y: 25 + Math.floor(i / 35) * 26, w: 20, h: 20 } }); }
  app.changed(); await T.wait(300); const times = []; for (let i = 0; i < 5; i++) { const t = performance.now(); app.changed(); times.push(performance.now() - t); await T.wait(30); }
  const mid = times.sort((x, y) => x - y)[2]; ok(app.markups.length === 1400 && mid < 500, `1400 markups of both kinds, one over the other: a change takes ${Math.round(mid)} ms`);
}
{
  const list = [['BIG', 'cloud', [2, 2, 838, 591]]]; for (let i = 0; i < 700; i++) list.push([`B${i}`, i % 2 ? 'box' : 'words', [20 + (i % 35) * 22, 20 + Math.floor(i / 35) * 26, 18, 18], i % 3 ? { fill: YELLOW } : {}]);
  await open('round.pdf', await sheet(list)); const change = async () => { const times = []; for (let i = 0; i < 5; i++) { const t = performance.now(); app.changed(); times.push(performance.now() - t); await T.wait(30); } return times.sort((x, y) => x - y)[2]; };
  const first = await change(); app.select('BIG'); app.setProp('color', '#16a34a'); app.select(null); await T.wait(300); const then = await change();
  ok(then < first * 3 + 20, `a cloud round 700 markups is recoloured: a change after that takes no longer than before (${Math.round(first)} and ${Math.round(then)} ms)`);
}
