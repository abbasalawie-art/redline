// An overlay stays where it was put: when a newer copy of the drawing is opened, when it is taken off and wanted back, when another drawing comes
// into view half-way, in a file that goes out and comes back, in a backup. Every drawing in here is invented (tests/overlay-pair.js).
//   node tests/drive.mjs tests/features/overlay-stays.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), P = await import('/tests/overlay-pair.js'), { loadDoc } = await import('/js/pdf-export.js'), $ = id => document.getElementById(id), L = app.PDFLib, ov = app.overlay;
const { pc, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `stays-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(80); };
const press = async e => { if (!e) throw new Error('nothing to press'); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(80); };
const bar = $('overbar'), on = k => bar.querySelector(`[data-key="${k}"]`), row = t => [...document.querySelectorAll('#pop button, #sheet button')].find(b => b.textContent.trim().startsWith(t) && b.getClientRects().length);
const CHANGED = `This sheet has changed${phone ? '' : '. Line it up again.'}`, OTHER = CHANGED.replace('This sheet', 'The sheet laid over it');
const words = () => (bar.querySelector('.over-said') || {}).textContent || '', kind = () => (bar.querySelector('.over-said') || { className: '' }).className.replace('over-said', '').trim(), toast = () => ($('toast').hidden ? '' : $('toast').textContent);
const layer = (i = 0) => ov.layers()[i], place = (i = 0) => layer(i) && ov.placeOf(layer(i)), settled = async () => { await ov.idle(); await until(() => !bar.querySelector('.over-first[disabled]')); await until(() => !layer() || ov.pics.ready(layer()) || !place()); await T.wait(120); };
const out = (m, i = 0) => { const at = place(i); if (!at) return Infinity; const a = ov.matrixOf(layer(i)); return Math.max(...[[0, 0], [at.w, 0], [0, at.h], [at.w, at.h]].map(([x, y]) => Math.hypot(a[0] * x + a[2] * y + a[4] - m[0] * x - m[2] * y - m[4], a[1] * x + a[3] * y + a[5] - m[1] * x - m[3] * y - m[5]))); };
const FLOOR = [2, 0, 0, 2, -150, 10], ISSUE = [2, 0, 0, 2, -194, -18];
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (ov.hand.now) ov.hand.stop(false); app.ui.closePop(); app.ui.closeSheet({ soft: true }); app.menu.close(); } };
const files = async () => (await store.fileKeys()).filter(x => String(x).startsWith('over.')), docs = () => store.listDocs();
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };
const open = async (name, bytes, how = {}) => { await app.openBytes(name, bytes, how); await until(() => app.doc && app.doc.name === name); await ready(); };
const go = async i => { await app.goPage(i); await ready(); await settled(); };
const show = async name => { app.tabs.show(app.tabs.list.find(t => t.name === name).id); await until(() => app.doc && app.doc.name === name); await ready(); };
const SHEETS = { arch: await P.arch(L), next: await P.arch(L, { changed: true, move: [22, -14] }), elec: await P.elec(L), few: await P.few(L) };
const NAME = 'Example lighting.pdf';

/** The drawing with the ground floor of the architect over sheet 2 and level 1 over sheet 3, saved, as it is in its file. */
async function laid() {
  await wipe(); await open(NAME, SHEETS.elec); await go(1); await ov.add('Example architect.pdf', SHEETS.arch); await settled(); await go(2); await press(on('Lay it on this sheet')); await until(() => place()); await settled(); await go(1);
  if (out(FLOOR) > 1) throw new Error('not laid');
}
/** As another program saves the file Redline has written: everything written anew, with later markups of its own or other changes. */
async function saved(edit = () => {}) {
  const d = await loadDoc(L, await app.buildPdf({ flatten: false })); await edit(d); app.markSaved(); await app.saveNow(); return d.save({ useObjectStreams: false });
}
const later = () => ({ modified: Date.now() + 60000 });
/** Packed with another strength, as Revu does: not a byte of the page's drawing is the same, and it draws the same. */
const repack = d => { for (const p of d.getPages()) { const c = p.node.lookup(L.PDFName.of('Contents')), all = c instanceof L.PDFArray ? c.asArray().map(r => d.context.lookup(r)) : [c]; const text = all.map(s => (s instanceof L.PDFRawStream ? L.arrayAsString(L.decodePDFRawStream(s).decode()) : L.arrayAsString(s.getUnencodedContents()))).join('\n'); p.node.set(L.PDFName.of('Contents'), d.context.register(d.context.stream(`q\r\n${text}\r\nQ`))); } };
const wall = i => d => d.getPage(i).drawLine({ start: { x: 400, y: 400 }, end: { x: 900, y: 700 }, thickness: 3 });

T.snaps(false);

const undo = async () => { if (pc) await hand.key('Ctrl+Z'); else await press($('btn-undo')); await T.wait(80); }, redo = async () => { if (pc) await hand.key('Ctrl+Y'); else if ($('btn-redo').getClientRects().length) await press($('btn-redo')); else app.redo(); await T.wait(80); };
/** Another window of the browser starts, on the same device: it clears up what no stored drawing uses. */
const another = async fn => { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:700px;height:500px;border:0;z-index:999'; f.src = '/'; document.body.append(f); const A = () => f.contentWindow && f.contentWindow.redline; try { await until(() => A() && A().overlay && A().ui && !A().booting, 15000); await T.wait(500); return fn ? await fn(A(), f) : null; } finally { f.remove(); } };
/** What a PDF has of an overlay: its pages, those with an overlay, the layers. */
const inIt = async b => { const d = await loadDoc(L, b), N = L.PDFName.of, o = d.catalog.lookup(N('OCProperties')); return `${d.getPageCount()} ${d.getPages().filter(p => p.node.get(N('RedlineOver'))).length} ${o ? o.lookup(N('OCGs')).size() : 0}`; };
const send = (name, b) => fetch(`/__save?name=${tag}-${name}.pdf`, { method: 'POST', body: b });
const box = async () => { app.setTool('rect'); T.drag(...T.c(900, 600), ...(phone ? T.c(1800, 1300) : T.c(1200, 800))); app.setTool('select'); app.select(null); await T.wait(80); };

await part('a newer copy, the same sheets', async () => {
  await laid(); await box();
  const was = JSON.stringify(layer().pages), key = layer().key, id = app.doc.id;
  await open(NAME, await saved(repack), later()); const said = toast(); await settled();
  ok(app.doc.id !== id && (await docs()).length === 1 && app.markups.length === 1, 'the newer copy takes the place of the one that was here');
  ok(ov.layers().length === 1 && JSON.stringify(layer().pages) === was, `saved again by another program: the overlay lies where it lay (${ov.layers().length})`);
  await go(1); ok(out(FLOOR) < 1 && words() === 'Lined up by itself' && kind() === 'good', `on the first sheet: ${words()}`); await go(2); ok(out(FLOOR) < 1 && place().page === 1, `and on the second: ${words()}`);
  await ov.sweep(); ok((await files()).join() === key, 'its PDF is still here'); ok(said === 'Opened the newer copy of this drawing', `nothing more to say (${said})`); ok(!app.doc.dirty, 'and it is no change to the drawing');
});

await part('a newer copy with a sheet that has changed', async () => {
  await laid(); await open(NAME, await saved(d => { wall(1)(d); }), later()); const said = toast(); await settled();
  ok(/^Opened the newer copy of this drawing\. Page 2 has changed: line up the overlay there again\./.test(said) && /Show$/.test(said), said); await shot(`${tag}-toast`);
  await press($('toast').querySelector('button')); await until(() => app.doc.pageIndex === 1); await ready(); await settled(); ok(app.doc.pageIndex === 1, 'Show goes there');
  ok(place() && out(FLOOR) < 1 && kind() === 'warn' && words() === CHANGED && on('Line up').classList.contains('primary'), `it lies where it lay, and says: ${words()}`); await shot(`${tag}-changed`); ok(bar.scrollWidth <= bar.clientWidth + 1, 'nothing of the bar is cut off');
  const box2 = [...bar.querySelectorAll('.over-said span')].map(e => e.getBoundingClientRect()), b = bar.getBoundingClientRect(); ok(box2.every(r => r.right <= b.right + 1 && r.width > 40), 'and the words are there to be read');
  await go(2); ok(out(FLOOR) < 1 && words() === 'Lined up by itself', 'the other sheet is as it was'); await go(1);
  await app.saveNow(); await app.openStored(app.doc.id); await ready(); await settled(); ok(words() === CHANGED, 'it still says so when the drawing is opened again');
  await press(on('Line up')); await press(row('Line up by itself again')); await T.wait(100); await settled(); ok(words() === 'Lined up by itself' && out(FLOOR) < 1, `lined up again it is good (${words()})`);
  // Looked at, and right as it lies: Done says so.
  layer().pages[1].check = 'sheet'; ov.setMode(null); await press(on('Line up')); await press(row('Drag it')); await press(on('Done')); ok(words() === 'Placed by hand' && out(FLOOR) < 1, `Done without a move: ${words()}`);
});

await part('sheets that went, came and moved', async () => {
  await laid(); await open(NAME, await saved(async d => { const [p] = await d.copyPages(d, [2]); d.insertPage(0, [500, 500]); d.insertPage(1, p); d.removePage(4); }), later()); await settled();
  // Before: cover, ground floor, level 1. Now: something new, level 1, cover, ground floor.
  ok(app.doc.pageCount === 4 && Object.keys(layer().pages).join() === '1,3' && layer().pages[1].page === 1 && layer().pages[3].page === 0 && !layer().pages[1].check && !layer().pages[3].check, `the overlays go with their sheets (${JSON.stringify(Object.fromEntries(Object.entries(layer().pages).map(([i, at]) => [i, at.page])))})`);
  await go(3); ok(out(FLOOR) < 1 && words() === 'Lined up by itself', words());
  await open(NAME, await saved(d => { d.removePage(3); }), { modified: Date.now() + 120000 }); const said = toast(); await settled(); ok(/A sheet with an overlay is not in it any more\.$/.test(said), said); ok(ov.layers().length === 1 && Object.keys(layer().pages).join() === '1', 'the place on it has gone, the overlay is in the list');
  await open(NAME, await saved(d => { d.removePage(1); }), { modified: Date.now() + 180000 }); await settled(); ok(ov.layers().length === 1 && !place() && words() === 'The sheet it was on has gone' && !!on('Lay it on this sheet'), `none of its sheets is left: ${words()}`); await shot(`${tag}-gone`);
});

await part('a sheet turned or cropped in another program', async () => {
  await laid(); const turned = m => { const [a, b, c, d, e, f] = m; return [-b, a, -d, c, 1684 - f, e]; };
  await open(NAME, await saved(d => { d.getPage(1).setRotation(L.degrees(90)); d.getPage(2).setCropBox(100, 60, 2184, 1564); }), later()); await settled(); ok(!Object.values(layer().pages).some(at => at.check), 'the drawing on it is the same');
  await go(1); ok(out(turned(FLOOR)) < 1 && words() === 'Lined up by itself', `turned, and the overlay with it (${out(turned(FLOOR)).toFixed(2)})`); await shot(`${tag}-turned`); await go(2); ok(out([2, 0, 0, 2, -250, -50]) < 1, `cropped: the overlay keeps to the lines (${out([2, 0, 0, 2, -250, -50]).toFixed(2)})`);
});

await part('beside a copy that has unsaved work, and behind another', async () => {
  await laid(); const bytes = await saved(wall(1)); await box(); await app.saveNow(); const first = app.doc.id;
  const asked = open(NAME, bytes, later()); await until(() => row('Open the file')); await press(row('Open the file')); await asked; await settled();
  ok(app.doc.id !== first && (await docs()).length === 2 && ov.layers().length === 1 && /^Page 2 has changed/.test(toast()), `Open the file: the overlay lies over it too (${toast()})`); await go(1); ok(words() === CHANGED, words());
  const second = app.doc.id; await app.openStored(first); await ready(); await go(1); ok(ov.layers().length === 1 && out(FLOOR) < 1 && words() === 'Lined up by itself', 'and over the copy that stays, as it was');
  await app.removeStored(second); await T.wait(300); ok((await files()).length === 1, 'one of the two is removed: the PDF of the overlay stays for the other');
  await app.markSaved(); await app.saveNow(); await open('Ceiling plan.pdf', SHEETS.few); await app.openBytes(NAME, bytes, { ...later(), behind: true }); await until(() => $('busy').hidden); ok(app.doc.name === 'Ceiling plan.pdf' && !ov.layers().length, 'opened behind another drawing');
  await show(NAME); ok(await until(() => /^Page 2 has changed/.test(toast())), `it says so when it is looked at (${toast()})`); await go(1); ok(ov.layers().length === 1 && out(FLOOR) < 1 && words() === CHANGED, words());
  await app.removeStored(app.doc.id); await until(async () => !(await files()).length); ok(!(await files()).length, 'with the last drawing that has it the PDF goes too');
});

await part('a sheet of the set over another', async () => {
  await wipe(); await open(NAME, SHEETS.elec); await go(1); await ov.put({ name: NAME, key: 'self', pdf: app.doc.pdf }, 2); await settled(); const was = ov.matrixOf(layer());
  await open(NAME, await saved(d => { d.insertPage(0, [500, 500]); }), later()); await settled(); await go(2); ok(layer().key === 'self' && place().page === 3 && !place().check && out(was) < 0.1, `both have moved on by one (${place().page})`);
  await open(NAME, await saved(wall(3)), { modified: Date.now() + 120000 }); const said = toast(); await settled(); await go(2); ok(/^Opened the newer copy of this drawing\. Page 3 has changed/.test(said) || /Page 3/.test(said), said); ok(kind() === 'warn' && words() === OTHER, words());
});

await part('Undo', async () => {
  await laid(); const steps = app.undoStack.length; layer().fade = 0.35; layer().color = '#0891b2'; layer().under = false; ov.setMode(null); const was = JSON.stringify(ov.layers().map(l => ({ ...l }))), key = layer().key;
  await press(on('Take the overlay off')); ok(!ov.layers().length && bar.hidden && app.undoStack.length === steps + 1 && !$('btn-undo').disabled, 'it is off, and Undo has a step for it'); ok(!app.doc.dirty, 'which is no change to the drawing');
  app.ui.toast('Something else'); await app.saveNow(); await ov.sweep(); await another(); ok((await files()).join() === key, 'its PDF stays as long as Undo can bring it back, whoever clears up');
  await undo(); ok(ov.layers().length === 1 && JSON.stringify(ov.layers().map(l => ({ ...l }))) === was, `Undo brings it back as it was: place, fade, colour (${toast()})`); ok(await until(() => ov.pics.ready(layer())) && !bar.hidden && out(FLOOR) < 1, 'and it is on the sheet'); await go(2); ok(out(FLOOR) < 1, 'on the other sheet too'); await go(1);
  await redo(); ok(!ov.layers().length && bar.hidden, `Redo takes it off again (${toast()})`); await undo(); ok(ov.layers().length === 1 && JSON.stringify(ov.layers().map(l => ({ ...l }))) === was, 'and Undo brings it back again'); ok(!app.doc.dirty, 'still no change to the drawing');
  // In one row with the markups, each step only what it is about.
  await press(on('Take the overlay off')); await box(); ok(app.markups.length === 1, 'a markup is drawn'); await undo(); ok(!app.markups.length && !ov.layers().length, 'Undo: first the markup'); await undo(); ok(ov.layers().length === 1 && !app.markups.length, 'then the overlay'); await redo(); await redo(); ok(!ov.layers().length && app.markups.length === 1, 'and Redo the same way'); await undo(); await undo(); ok(ov.layers().length === 1 && !app.markups.length, 'and back');
  await app.saveNow(); const kept = (await docs())[0]; ok(kept.over.layers.length === 1 && !(kept.over.out || []).length, 'and so it is stored');
});

await part('Undo from the message', async () => {
  await laid();
  await press(on('Take the overlay off')); const n = app.undoStack.length; await press($('toast').querySelector('button')); ok(ov.layers().length === 1 && app.undoStack.length === n - 1 && out(FLOOR) < 1, 'Undo in the message brings it back, and leaves no step');
  // The sheets change under it before it is pressed.
  await press(on('Take the overlay off')); await app.pagesTool.turn(1); await ready(); const b = $('toast').querySelector('button'); if (b) { await press(b); await settled(); const [x, y, , , e, f] = FLOOR; ok(ov.layers().length === 1 && out([-y, x, -2, 0, 1684 - f, e]) < 1, `the sheet was turned meanwhile: it comes back turned (${out([-y, x, -2, 0, 1684 - f, e]).toFixed(2)})`); } else log('the message had gone');
});

await part('Undo of a place, and of a new overlay', async () => {
  await laid(); const was = JSON.stringify(place()), steps = app.undoStack.length;
  await press(on('Line up')); await press(row('Drag it')); const [x, y] = T.c(1200, 900); T.finger('pointerdown', x, y, $('over-glass')); for (let i = 1; i < 5; i++) { T.finger('pointermove', x + i * 25, y + i * 15, $('over-glass')); await T.wait(16); } T.finger('pointerup', x + 100, y + 60, $('over-glass')); await T.wait(700); await press(on('Done')); const far = JSON.stringify(place());
  ok(out(FLOOR) > 20 && app.undoStack.length === steps + 1, `dragged away and Done (${out(FLOOR).toFixed(0)} points): one step`); await undo(); ok(JSON.stringify(place()) === was && words() === 'Lined up by itself', `Undo puts it back where it lay (${toast()})`); await redo(); ok(JSON.stringify(place()) === far && /^(Placed by|By) hand\. The lines do not meet\.$/.test(words()), `Redo where it was put: ${words()}`);
  await press(on('Line up')); await press(row('Line up by itself again')); await T.wait(100); await settled(); ok(out(FLOOR) < 1, 'lined up by itself again'); await undo(); ok(JSON.stringify(place()) === far, 'and Undo takes that back');
  await press(on('Line up')); await press(row('Drag it')); await press(on('Cancel')); ok(app.undoStack.length === steps + 1, 'Cancel leaves no step');
  await ov.add('Next issue.pdf', SHEETS.next); await settled(); ok(ov.layers().length === 2, 'a second one'); const two = JSON.stringify(place()); await undo(); ok(ov.layers().length === 1 && layer().name === 'Example architect.pdf', `Undo takes it off (${toast()})`); await redo(); await settled(); ok(ov.layers().length === 2 && layer().name === 'Next issue.pdf' && JSON.stringify(place()) === two, 'Redo lays it on again'); await undo();
  const id = app.doc.id; ok((await files()).length === 2, 'both PDFs are here while it is open'); await app.tabs.close(id); await until(async () => (await files()).length === 1); ok((await files()).join() === (await store.getDoc(id)).over.layers[0].key, 'closed: the one that is not on it any more is cleared away, the other stays');
});

await part('another window clears up while one is on its way in', async () => {
  await wipe(); await open(NAME, SHEETS.elec); await go(1); const adding = ov.add('Next issue.pdf', await P.arch(L, { note: 'NOTHING CLEAR' }).then(async b => { const d = await loadDoc(L, b); for (let i = 0; i < 2; i++) d.addPage([300, 300]); d.removePage(0); d.removePage(0); return d.save(); })); await adding;
  ok(!$('sheet').hidden && /Which page of/.test($('sheet').innerText), 'the pages are up to choose from'); const had = await files(); ok(had.length === 1 && !(await docs()).some(d => d.over && d.over.layers.length), 'the PDF is here, and no drawing names it yet'); await another(); ok((await files()).join() === had.join(), 'another window that starts now leaves it alone');
  app.ui.closeSheet(); ok(await until(async () => !(await files()).length), 'called off, it goes');
});

await part('another drawing comes into view half-way', async () => {
  await wipe(); await open('Ceiling plan.pdf', SHEETS.few); await open(NAME, SHEETS.elec); await go(1);
  const none = () => !ov.layers().length && !(app.doc.over && app.doc.over.layers.length) && bar.hidden;
  // At once: nothing is on the sheet yet.
  let adding = ov.add('Example architect.pdf', SHEETS.arch); await until(() => ov.layers().length); await app.tabs.show(app.tabs.list.find(t => !t.current).id); await until(() => app.doc.name === 'Ceiling plan.pdf'); await ready(); await adding; await T.wait(600);
  ok(none() && !(await docs()).some(d => d.name === 'Ceiling plan.pdf' && d.over && d.over.layers.length), 'nothing lands on the drawing that came'); await show(NAME); ok(ov.layers().length === 1 && words() !== 'Not on this sheet', `back again it goes on by itself: ${words()}`); await shot(`${tag}-goes-on`);
  ok(await until(() => words() === 'Lined up by itself') && out(FLOOR) < 1 && !layer().next, `and lies where it belongs (${words()}, ${out(FLOOR).toFixed(2)})`);
  // In the middle of lining up, twice, and with another sheet in between.
  layer().fade = 0.5; delete layer().pages[1]; const again = ov.nextPage ? null : ov.fitOn(layer(), 0); await until(() => /Lining|usual/.test(words())); const mid = JSON.stringify(place()); await show('Ceiling plan.pdf'); await show(NAME); await T.wait(30); await show('Ceiling plan.pdf'); await again; ok(none(), 'nor half-way'); await show(NAME); ok(place() && (place().sure || words() !== 'Could not line this up'), `it does not say that it could not (${words()})`);
  ok(await until(() => words() === 'Lined up by itself') && out(FLOOR) < 1 && mid !== JSON.stringify(place()), `there it goes on again (${out(FLOOR).toFixed(2)})`); ok(app.undoStack.filter(x => x.startsWith('{"over":')).length === 2, 'laid on once, lined up again once: two steps of Undo, however often it was left');
  await go(2); const p2 = press(on('Lay it on this sheet')); await until(() => /Lining|Opening|usual/.test(words())); await app.goPage(1); const at1 = words(); await ready(); const then = words(); await p2; ok(at1 === 'Lined up by itself' && then === at1 && words() === at1, `another sheet comes into view: this one is as it was (${at1}, ${then}, ${words()})`); await app.goPage(2); await ready(); ok(await until(() => words() === 'Lined up by itself') && out(FLOOR) < 1 && place().page === 1, `back on that one it goes on (${words()})`);
});

await part('the sheet is turned half-way', async () => {
  await laid(); delete layer().pages[1]; const f = ov.fitOn(layer(), 0); await until(() => /Lining|usual/.test(words())); await app.pagesTool.turn(1); await ready(); await f; await until(() => words() === 'Lined up by itself'); const [a, , , , e, g] = FLOOR; ok(out([0, a, -a, 0, 1684 - g, e]) < 1, `it lies right on the turned sheet (${out([0, a, -a, 0, 1684 - g, e]).toFixed(2)})`);
});

await part('left while the pages are up to choose from, and a file that comes late', async () => {
  await wipe(); await open('Ceiling plan.pdf', SHEETS.few); await open(NAME, SHEETS.elec); await go(0); const chooser = () => !$('sheet').hidden && /Which page of Example architect\?/.test($('sheet').innerText);
  await ov.add('Example architect.pdf', SHEETS.arch); ok(chooser(), 'no page fits the cover: they are up to choose from'); await app.openStored(app.tabs.list.find(t => t.name === 'Ceiling plan.pdf').id); await ready(); ok(app.doc.name === 'Ceiling plan.pdf' && $('sheet').hidden && !ov.layers().length, 'another drawing comes: they are away'); await T.wait(300); ok((await files()).length === 1, 'its PDF is kept');
  await show(NAME); ok(await until(chooser), 'back again they are up once more'); await shot(`${tag}-choose`); await press($('sheet').querySelector('.page-tile')); await until(() => ov.layers().length); await settled(); ok(ov.layers().length === 1 && !!place() && app.doc.name === NAME, 'and it is laid on this drawing');
  // The file is read while another drawing opens.
  const doc = app.doc; await go(1); await show('Ceiling plan.pdf'); await ov.add('Next issue.pdf', SHEETS.next, { doc }); ok(!ov.layers().length && /^The overlay waits on Example lighting\.pdf$/.test(toast()), toast()); await show(NAME); ok(await until(() => ov.layers().length === 2) && await until(() => words() === 'Lined up by itself') && out(ISSUE) < 1, 'it goes on there');
});

await part('the app is ended half-way', async () => {
  await laid(); delete layer().pages[1]; const f = ov.fitOn(layer(), 0); await until(() => /Lining|usual/.test(words())); const noted = localStorage.getItem('redline.overlay'); await app.saveNow(); const kept = await store.getDoc(app.doc.id); ok(kept.over.layers[0].next && kept.over.layers[0].next[1] === 0 && noted === app.doc.id && (await f, localStorage.getItem('redline.overlay') === null), 'it is noted what was going on, and nothing once it is done');
  // As the next start finds it.
  await store.saveDoc(kept); const id = app.doc.id; localStorage.removeItem('redline.overlay');
  await another(async a => { await a.openStored(id); ok(await until(() => a.overlay.layers()[0].pages[1] && a.overlay.layers()[0].pages[1].sure === 2 && !a.overlay.layers()[0].next, 20000), 'after a restart it goes on by itself'); });
  await store.saveDoc(kept); localStorage.setItem('redline.overlay', id);
  await another(async (a, frame) => { await a.openStored(id); await T.wait(1500); ok(!a.overlay.on && !!a.overlay.layers()[0].next && !(a.overlay.layers()[0].pages[1] || {}).sure, 'ended by the browser in the middle of it: it does not start again unasked'); const b = [...frame.contentDocument.querySelectorAll('button')].find(x => x.textContent === 'Show' && x.getClientRects().length); b.click(); ok(await until(() => (a.overlay.layers()[0].pages[1] || {}).sure === 2, 20000), 'Show goes on with it'); });
});

await part('a backup, and a drawing that is here already', async () => {
  let zip = null, said = ''; const { deliver, alert } = app.ui, make = async () => { app.ui.deliver = async b => { zip = b; }; await app.backup.make(); app.ui.deliver = deliver; return zip; }, restore = async (z, id) => { app.ui.alert = (t, w) => { said = `${t}: ${w}`; }; await app.backup.restore(new File([z], 'b.zip')); app.ui.alert = alert; app.ui.closeSheet({ soft: true }); if (id && !(app.doc && app.doc.id === id)) await app.openStored(id); await ready(); await T.wait(150); };
  // Laid over it here since the backup was made: nothing of that goes.
  await wipe(); await open(NAME, SHEETS.elec); await go(1); await box(); await app.saveNow(); const bare = await make(), id = app.doc.id;
  await ov.add('Example architect.pdf', SHEETS.arch); await settled(); await restore(bare, id); await go(1); ok(ov.layers().length === 1 && out(FLOOR) < 1 && app.undoStack.length > 0, 'a backup from before it was laid on leaves it alone');
  const one = await make(), was = JSON.stringify(layer().pages); await ov.add('Next issue.pdf', SHEETS.next); await settled(); layer(1).fade = 0.2; ov.setMode(null); await restore(one, id); ok(ov.layers().length === 2 && layer(1).fade === 0.2, `one more was laid on since, and the other faded: both stay so (${ov.layers().length}, ${layer(1).fade})`);
  await press(on('Take the overlay off')); await restore(one, id); ok(ov.layers().length === 1 && layer().name === 'Example architect.pdf' && JSON.stringify(layer().pages) === was, 'and what was taken off stays off');
  // Changed on another device, and here something was laid over it: the markups of the other, the overlays of both.
  const two = await make(); await ov.add('Next issue.pdf', SHEETS.next); await settled(); await app.saveNow(); const mine = await store.getDoc(id);
  const other = async (z, fn) => { const { unzip, zipParts } = await import('/js/office.js'), e = unzip(new Uint8Array(await z.arrayBuffer())), m = JSON.parse(new TextDecoder().decode(e.get('backup.json'))), put = [...e].filter(([n]) => n !== 'backup.json').map(([name, data]) => ({ name, data: data.slice() })); await fn(m.docs.find(d => d.id === id), put); return new Blob(zipParts([{ name: 'backup.json', data: JSON.stringify(m) }, ...put])); };
  const there = await other(two, d => { d.synced = [...(d.synced || []), d.changedAt]; d.changedAt = d.updated = Date.now() + 5000; d.markups[0].color = '#123456'; }); await restore(there, id); await go(1);
  ok(app.markups[0].color === '#123456' && ov.layers().length === 2 && ov.layers().map(l => l.name).join() === 'Next issue.pdf,Example architect.pdf', `the markups come from there, both overlays stay (${ov.layers().map(l => l.name)})`); await until(() => ov.pics.ready(layer())); ok(!layer().lost && !layer(1).lost && (await files()).length === 2, 'with their PDFs');
  // A page was put in on the other device: the overlay that only lies here moves on with its sheet, and one whose sheet has changed says so.
  const e2 = await make(), moved = async (z, edit) => other(z, async (d, put) => { const f = put.find(x => x.name === `drawings/${id}.pdf`), pdf = await loadDoc(L, f.data); await edit(pdf); f.data = await pdf.save(); d.pageCount = pdf.getPageCount(); d.synced = [...(d.synced || []), d.changedAt]; d.changedAt = d.updated = Date.now() + 9000; d.over = null; d.markups = []; });
  await restore(await moved(e2, pdf => { pdf.insertPage(0, [500, 500]); wall(3)(pdf); }), id); ok(app.doc.pageCount === 4 && ov.layers().length === 2, 'the sheets come from there'); await go(2); ok(out(ISSUE) < 1 && !place().check, `the overlay went on with its sheet (${out(ISSUE).toFixed(2)})`); ok(!/has changed/.test(said), said);
  await restore(await moved(await make(), wall(2)), id); await go(2); ok(/a sheet with an overlay has changed: line that up again\./.test(said) && words() === CHANGED, said);
  // Kept twice: each copy has its own, and the PDF stays until both have gone.
  app.ui.alert = alert; ok(mine.over.layers.length === 2, 'done');
});

await part('taken over from another window', async () => {
  await laid(); await app.saveNow(); const id = app.doc.id, before = await store.getDoc(id);
  // The other window had it, and has laid something else on it while this one was asleep: an overlay is no change to the drawing, so only its own date tells.
  const other = JSON.parse(JSON.stringify(before.over)); other.at = Date.now() + 5000; other.layers.push({ ...other.layers[0], id: 'THERE', name: 'There.pdf' }); await store.saveDoc({ ...before, over: other, updated: before.updated + 50 }); layer().fade = 0.11;
  await app.handOver(id); const now = await store.getDoc(id); ok(!app.doc && now.over.layers.map(l => l.name).join() === 'Example architect.pdf,There.pdf', `what was laid on there is still there (${now.over.layers.map(l => l.name)})`);
  await app.openStored(id); await ready(); await go(1); ok(ov.layers().length === 2 && out(FLOOR) < 1 && words() === 'Lined up by itself', 'and here it lies as it did');
});

await part('sheets taken out and turned by 0.7.0, which still ran in another window', async () => {
  // It keeps what it does not know of a drawing as it was, and changes the pages under it.
  const old = async (kept, edit, count) => { const d = await loadDoc(L, SHEETS.elec); edit(d); await store.saveBoth({ ...kept, pageCount: count, pageIndex: 1, updated: Date.now() }, (await d.save()).buffer); await app.openStored(kept.id); await ready(); await settled(); }, MAYBE = phone ? 'This sheet may have changed' : 'This sheet may have changed. Check its place.';
  await laid(); await app.saveNow(); const id = app.doc.id, kept = await store.getDoc(id), shut = async () => { await app.tabs.close(id); await until(() => !app.doc || app.doc.id !== id); }; await shut();
  await old(kept, () => {}, 3); ok(words() === 'Lined up by itself' && out(FLOOR) < 1, `the same sheets: ${words()}`); await go(2); ok(words() === 'Lined up by itself', `and the other one: ${words()}`); await shut();
  await old(kept, d => d.removePage(0), 2); ok(app.doc.pageCount === 2 && words() === MAYBE && kind() === 'warn', `a sheet less: ${words()}`); await go(0); await go(1); ok(words() === MAYBE, `still, when it comes into view again: ${words()}`); await app.saveNow(); await shut(); await app.openStored(id); await ready(); await settled(); ok(words() === MAYBE, `and after it was closed: ${words()}`); await shut();
  await old(kept, d => d.getPage(1).setRotation(L.degrees(90)), 3); ok(words() === MAYBE, `a sheet turned: ${words()}`); await shot(`${tag}-maybe`); await go(2); ok(words() === 'Lined up by itself', `the one that was not: ${words()}`); await shut();
  // Taken out here, the overlay goes with its sheet, and nothing is in doubt, now or later.
  await old(kept, () => {}, 3); { const ask = window.confirm; window.confirm = () => true; app.pagesTool.remove(0); await until(() => app.doc.pageCount === 2); await app.pagesTool.idle(); window.confirm = ask; } await ready(); await go(0); ok(words() === 'Lined up by itself', `taken out here: ${words()}`); await app.saveNow(); await shut(); await app.openStored(id); await ready(); await go(0); ok(app.doc.pageCount === 2 && words() === 'Lined up by itself', `and opened again: ${words()}`);
});

await part('brought to a new revision with the markups', async () => {
  await laid(); await box(); await app.saveNow(); const old = app.doc.id, was = JSON.stringify(app.doc.over.layers);
  const bring = async (bytes, name = NAME) => { const dt = new DataTransfer(), f = $('carry-file'); dt.items.add(new File([bytes], name, { type: 'application/pdf' })); f.files = dt.files; f.dispatchEvent(new Event('change')); ok(await until(() => !$('sheet').hidden && !!$('sheet').querySelector('.carry-rows')), 'the sheets are up'); };
  const go_ = async () => { const b = [...$('sheet').querySelectorAll('button')].find(x => /^Bring over/.test(x.textContent)); await press(b); await until(() => app.carry.active); await ready(); await T.wait(200); };
  const rev = async edit => { const d = await loadDoc(L, SHEETS.elec); await edit(d); return d.save(); };
  // A sheet is put in before, and the first of the two with an overlay has changed.
  const b = await rev(d => { d.insertPage(1, [500, 500]); wall(2)(d); }); await bring(b); ok(/The overlay goes along too\./.test($('sheet').innerText), 'the list of sheets says that the overlay goes along'); await shot(`${tag}-carry-sheets`); await go_();
  const said = toast(); ok(app.doc.id !== old && app.markups.length === 1 && ov.layers().length === 1, `the new revision has it too: ${said}`); ok(/^1 markup brought over\. Check its place\. .+ has changed: line up the overlay there again\.$/.test(said), 'and the message says where to look'); await shot(`${tag}-carry`);
  await go(2); ok(words() === CHANGED && out(FLOOR) < 1, words()); await go(3); ok(!place().check && words() === 'Lined up by itself' && out(FLOOR) < 1, `the sheet that is the same: ${words()}`); await until(() => ov.pics.ready(layer())); ok(!layer().lost, 'its PDF is there');
  ok(JSON.stringify((await store.getDoc(old)).over.layers) === was, 'the old revision keeps its own'); ok(!app.doc.over.filed, 'the new file has nothing of it, and Save leaves it so'); ok((await files()).length === 1, 'one PDF for both'); const fresh = app.doc.id; await app.saveNow(); ok((await store.getDoc(fresh)).over.layers.length === 1, 'and so it is stored');
  // Taken off the new one, and brought there once more: it stays off.
  await press(on('Take the overlay off')); app.carry.stop && app.carry.stop(); await app.saveNow(); await app.openStored(old); await ready(); const f = $('carry-file'), dt = new DataTransfer(); dt.items.add(new File([b], NAME, { type: 'application/pdf' })); f.files = dt.files; f.dispatchEvent(new Event('change'));
  await until(() => !$('sheet').hidden && [...$('sheet').querySelectorAll('button')].some(x => /Bring them again/.test(x.textContent))); await press([...$('sheet').querySelectorAll('button')].find(x => /Bring them again/.test(x.textContent))); await until(() => !!$('sheet').querySelector('.carry-rows')); ok(!/goes along too/.test($('sheet').innerText), 'a second time nothing is said of it'); await go_(); ok(app.doc.id === fresh && !ov.layers().length && !/overlay/.test(toast()), `and it stays off (${toast()})`);
  // The new revision was laid over the old one, to see what changed: it does not go over itself.
  await laid(); await box(); const c = await rev(wall(1)); await ov.add('Next revision.pdf', c); await settled(); ok(ov.layers().length === 2, 'the new revision lies over the old one'); await bring(c, 'Next revision.pdf'); await go_(); ok(ov.layers().map(l => l.name).join() === 'Example architect.pdf' && (phone || !bar.hidden), `only the other one goes along (${ov.layers().map(l => l.name)})`);
});

await part('in the exported file, and out of it again', async () => {
  await laid(); await box(); await app.saveNow(); const id = app.doc.id; let got = null, name = ''; const { deliver } = app.ui, give = async fn => { app.ui.deliver = async (b, n) => { got = b instanceof Uint8Array ? b : new Uint8Array(await new Blob([b]).arrayBuffer()); name = n; }; try { await fn(); } finally { app.ui.deliver = deliver; } };
  const plain = await app.buildPdf({}); ok(await inIt(plain) === '3 0 0' && !new TextDecoder('latin1').decode(plain).includes('RedlineOver'), 'an ordinary export has nothing of it'); await send('plain', plain);
  await give(async () => { app.ui.exportSheet(); await T.wait(100); await press([...$('sheet').querySelectorAll('.choice')].find(b => /^With the overlay/.test(b.textContent))); await until(() => got); }); app.ui.closeSheet({ soft: true });
  const file = got; ok(name === 'Example lighting (with overlay).pdf' && await inIt(file) === '5 2 1', `with it: ${name}, ${await inIt(file)}`); await send('with', file);
  // Opened again here, as a drawing of its own.
  await open(name, file); await go(1); ok(app.doc.id !== id && app.doc.pageCount === 3 && ov.layers().length === 1 && app.markups.length === 1, 'opened again: three sheets, the markup, and the overlay is an overlay'); ok(await until(() => ov.pics.ready(layer())) && out(FLOOR) < 1 && words() === 'Lined up by itself' && layer().color === '#ce5400' && !layer().was, `where it lay (${words()})`); ok((await files()).length === 1, 'from the PDF that is here already');
  await give(() => ov.build().then(r => { got = r.bytes; })); ok(await inIt(got) === '5 2 1', `exported with it again: there once (${await inIt(got)})`); name = ''; await give(async () => { await press(on('Overlay options')); await press(row('Export with the overlay')); await until(() => name); }); ok(name === 'Example lighting (with overlay).pdf', `and its name does not grow: ${name}`); ok(await inIt(await app.buildPdf({})) === '3 0 0', 'exported without it: nothing');
  // Saved into its file: that keeps what it had.
  const h = { name: app.doc.name, kind: 'file', data: file, time: 1000, isSameEntry: async o => o === h, queryPermission: async () => 'granted', getFile: async () => new File([h.data], h.name, { lastModified: h.time }), createWritable: async () => ({ write: async b => { h.data = new Uint8Array(await new Blob([b]).arrayBuffer()); }, close: async () => { h.time += 1000; } }) };
  if (app.files.canPick) { app.doc.handle = h; app.doc.fileTime = 1000; await box(); await app.files.save(); ok(await inIt(h.data) === '5 2 1' && /^Saved to/.test(toast()), `Save: the file still has it once (${await inIt(h.data)}, ${toast()})`); await app.files.save(); ok(await inIt(h.data) === '5 2 1', 'and once more, once'); await send('saved', h.data);
    layer().on = false; await app.files.save(); const o = (await loadDoc(L, h.data)).catalog.lookup(L.PDFName.of('OCProperties')).lookup(L.PDFName.of('D')).lookup(L.PDFName.of('OFF')); ok(await inIt(h.data) === '5 2 1' && o && o.size() === 1, 'hidden here: in the file it is a layer that is switched off'); layer().on = true;
    await press(on('Take the overlay off')); await app.files.save(); ok(await inIt(h.data) === '3 0 0', 'taken off here: the file has it no more'); await undo(); }
  // The file of the drawing itself never had it: Save leaves it out.
  await show(NAME); if (app.files.canPick) { app.doc.handle = { ...h, name: NAME }; const g = app.doc.handle; g.getFile = async () => new File([g.data], NAME, { lastModified: g.time }); g.createWritable = async () => ({ write: async b => { g.data = new Uint8Array(await new Blob([b]).arrayBuffer()); }, close: async () => { g.time += 1000; } }); g.data = plain; g.time = 1000; app.doc.fileTime = 1000; await app.files.save(); ok(await inIt(g.data) === '3 0 0', 'Save of a drawing whose file never had it leaves it out'); app.doc.handle = null; }
  // The same name and newer: the drawing that is here gets it, and what lies over it is there once.
  await app.openBytes(NAME, file, { modified: Date.now() + 60000 }); if (!$('sheet').hidden) await press([...$('sheet').querySelectorAll('button')].find(b => /Open the file/.test(b.textContent))).catch(() => {}); await ready(); await go(1); ok(ov.layers().length === 1 && app.doc.pageCount === 3 && out(FLOOR) < 1, `opened over the drawing itself: once (${ov.layers().length})`);

  // On another device, which has not got the PDF of the overlay.
  await wipe(); await open('Example lighting (with overlay).pdf', file); await go(1); ok(ov.layers().length === 1 && app.doc.pageCount === 3 && await until(() => ov.pics.ready(layer())) && !layer().lost && out(FLOOR) < 1, 'on a device without its PDF it lies there too'); ok(words() === 'Lined up by itself' && (await files()).length === 1, words()); await shot(`${tag}-from-file`);
  await go(2); ok(await until(() => ov.pics.ready(layer())) && out(FLOOR) < 1, 'on the other sheet as well'); await go(1);
  const second = (await ov.build()).bytes; ok(await inIt(second) === '5 2 1', `given on from there: once (${await inIt(second)})`); await send('second', second);
  await press(on('Line up')); await press(row('Line up by itself again')); await T.wait(100); await settled(); ok(words() === 'Lined up by itself' && out(FLOOR) < 1, `it can be lined up there like any other (${words()}, ${out(FLOOR).toFixed(2)})`);
  // No room for it: the drawing opens all the same, and it is said.
  await wipe(); const { put } = IDBObjectStore.prototype; IDBObjectStore.prototype.put = function (v, k) { if (String(k).startsWith('over.')) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, v, k); };
  try { await open('Example lighting (with overlay).pdf', file); } finally { IDBObjectStore.prototype.put = put; } ok(app.doc.pageCount === 3 && app.markups.length === 1 && !ov.layers().length && /^There was no room on this device for the overlay in it/.test(toast()), `without room for it: ${toast()}`);
  // And home again, where the PDF is.
  await wipe(); await laid(); await open('Back.pdf', second); await go(1); ok(ov.layers().length === 1 && layer().color === '#ce5400' && !layer().was && (await files()).length === 1, 'back home it is the one it was');
  // Its pages added to another drawing: the sheets come, the pages with the overlay do not, and it is said.
  await wipe(); await open(NAME, plain); const n = app.doc.pageCount, dt = new DataTransfer(), input = $('file-merge'); dt.items.add(new File([file], 'With.pdf', { type: 'application/pdf' })); input.files = dt.files; input.dispatchEvent(new Event('change')); await until(() => app.doc.pageCount > n && /added at the end/.test(toast())); ok(app.doc.pageCount === n + 3 && !ov.layers().length && toast() === '3 pages added at the end. The overlay in that file was left out', `added to another drawing: ${app.doc.pageCount - n} sheets. ${toast()}`);
});
await wipe();
