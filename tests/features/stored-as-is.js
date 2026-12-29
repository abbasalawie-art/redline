// What is stored of a drawing is what it is, also when that changes at an odd moment: while its pages are still on their way into the store, while it lies in
// the half that is not in hand, or while letters go into a note.
//   node tests/drive.mjs tests/features/stored-as-is.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id);
const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const calm = async () => { await until(() => $('busy').hidden && !app.opening() && app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working)); await T.wait(80); };
const pdf = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const rect = (id, x = 50) => ({ id, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x, y: 50, w: 80, h: 60 } });
const add = m => { app.pushUndo(); app.markups.push(m); app.changed(); };
const stored = async id => ((await store.getDoc(id)) || { markups: [] }).markups.map(m => m.id);
/** The store is busy with something long, as with the pages of a very large drawing. */
async function busy(ms) {
  const d = await new Promise((yes, no) => { const q = indexedDB.open('redline'); q.onsuccess = () => yes(q.result); q.onerror = no; });
  const docs = d.transaction(['docs', 'files'], 'readwrite').objectStore('docs'), end = Date.now() + ms, on = () => { if (Date.now() < end) docs.count().onsuccess = on; else d.close(); };
  on();
}
let zip = null; app.ui.deliver = async blob => { zip = blob; };
const halves = !!app.split.ready && !app.look.phone;

await T.fresh('/tests/test-2page.pdf', 'A.pdf'); await calm(); const a = app.doc.id;
await app.openBytes('B.pdf', await pdf('/tests/test-2page.pdf')); await calm(); const b = app.doc.id;
add(rect('BONEAAAAAAAAAAAA')); await app.saveNow();

// ---- changed while its pages are on their way, and then not in hand any more ----
/** Its pages go into the store, which is busy, and something is drawn on it meanwhile. */
async function onTheirWay(id, x) {
  await app.saveNow(); await busy(1800); app.doc.loose = true; app.saveSoon();
  await until(() => app.doc.sending);
  add(rect(id, x)); app.saveNow(); ok(app.doc.sending && app.doc.next, 'something is drawn while its pages are on their way');
}
if (halves) {
  await app.split.beside({ id: a }); await calm();
  ok(app.doc.id === a, 'the drawing beside is in hand');
  await onTheirWay('AONEAAAAAAAAAAAA', 50);
  ok(app.split.take(1 - app.split.act), 'the other half is taken');
  await app.tabs.close(a); await T.wait(300);
  ok(!app.drawings().some(r => r.doc.id === a) && (await stored(a)).join() === 'AONEAAAAAAAAAAAA', `what was drawn while its pages were on their way is there after its tab is closed (${await stored(a)})`);
}
await app.openStored(a); await calm(); await app.saveNow();
await onTheirWay('ATWOAAAAAAAAAAAA', 200);
await app.removeStored(a); await T.wait(600); await app.saveNow();
ok(!(await store.getDoc(a)), 'one that is taken off this device meanwhile does not come back');

// ---- a backup that was made with two side by side ----
await app.openBytes('C.pdf', await pdf('/tests/test-2page.pdf')); await calm(); const c = app.doc.id;
add(rect('CONEAAAAAAAAAAAA')); await app.saveNow();
if (halves) { await app.split.beside({ id: b }); await calm(); }
await app.backup.make(); await until(() => zip); await calm(); app.ui.closeSheet();
if (halves) app.split.take(app.views.findIndex(v => v.id === c)); else await app.openStored(c);
await calm(); ok(app.doc.id === c, 'the one that was not in hand is taken');
add(rect('CTWOAAAAAAAAAAAA', 200)); await app.saveNow();
ok(((await store.getDoc(c)).synced || []).length === 1, `that it is in the backup is known after the next change too (${JSON.stringify((await store.getDoc(c)).synced)})`);

if (halves) {
  // ---- turned along with the other one ----
  app.split.keepTogether('same'); await app.goPage(1); await calm(); await T.wait(500);
  ok(app.split.other.doc.id === b && app.split.other.page === 1 && (await store.getDoc(b)).pageIndex === 1, `the sheet that the half beside was turned to is stored (${(await store.getDoc(b)).pageIndex})`);
  app.split.end(); await calm(); await app.saveNow();
  const there = await store.getDoc(b);          // a backup brings a newer state of it, as another window may
  await store.saveBoth({ ...there, markups: [...there.markups, rect('BTWOAAAAAAAAAAAA', 300)], updated: Date.now() + 5, changedAt: Date.now() + 5 }, await store.loadFile(b));
  await app.openStored(b); await calm(); await app.saveNow();
  ok(app.markups.length === 2 && (await stored(b)).length === 2, `and what came in since is not written over (${app.markups.length}, ${(await stored(b)).length})`);
}

// ---- a backup that is begun while another drawing is on its way into view ----
await app.openBytes('D.pdf', await pdf('/tests/test-2page.pdf')); await calm(); const d = app.doc.id; add(rect('DONEAAAAAAAAAAAA')); await app.saveNow(); await app.tabs.close(d); await calm();
zip = null; app.openStored(d); await app.backup.make(); await until(() => zip); await calm(); app.ui.closeSheet();
ok(app.doc.id === d, 'it is in view'); add(rect('DTWOAAAAAAAAAAAA', 200)); await app.saveNow();
const many = (await store.listDocs()).length; await app.backup.restore(new File([zip], 'backup.zip')); await calm(); app.ui.closeSheet();
ok((await store.listDocs()).length === many && (await stored(d)).length === 2, `that backup brings no second copy of it (${(await store.listDocs()).map(x => x.name).join(', ')})`);
await app.tabs.close(d); await calm();

// ---- a sheet that is turned, and the page left before the turned sheet is stored ----
const late = id => { const t = localStorage.getItem(`redline.late.${id}`); return t ? JSON.parse(t.replace(/^\S+ \S+ /, '')) : null; }, at = l => { const m = l.find(x => x.type === 'rect'); return [m.rect.w, m.rect.h].join('x'); };
await app.openBytes('E.pdf', await pdf('/tests/test-2page.pdf')); await calm(); const e = app.doc.id; add(rect('EONEAAAAAAAAAAAA')); await app.saveNow(); await T.wait(200);
await busy(1500); const going = app.pagesTool.turn(1); await until(() => at(app.markups) === '60x80'); await T.wait(30);
window.dispatchEvent(new Event('pagehide')); await T.wait(200);
ok(!late(e) || at(late(e).markups) === '80x60', `what is put down as the page goes is not turned while the sheet it lies on is not (${late(e) ? at(late(e).markups) : 'nothing'})`);
await going; await calm(); await app.saveNow();
{ const p = await app.PDFLib.PDFDocument.load(new Uint8Array(await store.loadFile(e))); ok(p.getPage(0).getRotation().angle === 90 && at((await store.getDoc(e)).markups) === '60x80', 'and once it is stored both are turned'); }
await app.tabs.close(e); await calm();

if (halves) {
  // ---- drawn on one half, the other one taken, and the page left in the same moment ----
  await app.openStored(c); await calm(); await app.split.beside({ id: b }); await calm(); app.split.take(app.views.findIndex(v => v.id === c)); await calm(); await app.saveNow(); await T.wait(200);
  await busy(1200); add(rect('CLATEAAAAAAAAAAA', 300)); app.split.take(1 - app.split.act); window.dispatchEvent(new Event('pagehide'));
  ok(app.doc.id === b && !!late(c) && late(c).markups.some(m => m.id === 'CLATEAAAAAAAAAAA'), `what was drawn on the half that has just gone out of hand is put down as the page goes (${late(c) ? late(c).markups.length : 'nothing'})`);
  await T.wait(1500); await app.saveNow(); ok(!late(c) && (await stored(c)).includes('CLATEAAAAAAAAAAA'), 'and if it stays after all, it is stored as ever');
  app.split.end(); await calm();
}

// ---- an option of a note changed between two letters, and the letters taken out again ----
add({ id: 'NOTEAAAAAAAAAAAA', type: 'text', page: app.doc.pageIndex, k: 1, color: '#e11d2a', textColor: '#e11d2a', width: 1, opacity: 1, fontSize: 12, border: false, fill: null, text: 'Tube', box: { ax: 100, ay: 100, align: 'l', w: null } });
const note = () => app.getMarkup('NOTEAAAAAAAAAAAA'), type = v => { app.el.editor.value = v; app.el.editor.dispatchEvent(new InputEvent('input', { bubbles: true })); };
const saved = async () => { app.markSaved(); await app.saveNow(); ok(!app.doc.dirty, 'it is as it is in its file'); app.select(note().id); app.startEdit(note()); type('Tubes'); };
await saved(); type('Tube'); app.commitEdit(); ok(!app.doc.dirty && note().text === 'Tube', 'a letter typed and taken out again is no change');
await saved(); app.setProp('textColor', '#1d4ed8'); type('Tube'); app.commitEdit(); await app.saveNow();
ok(note().textColor === '#1d4ed8' && app.doc.dirty && (await store.getDoc(app.doc.id)).dirty, `but another colour chosen in between is one (${note().textColor}, ${app.doc.dirty})`);
app.undo(); ok(note().textColor === '#e11d2a', 'which Undo takes back');
