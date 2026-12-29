// What is stored, and when: words are stored while they are typed and not only once somebody pauses; the pages of a drawing and what is said about them change in
// one moment; a backup takes nothing back that another window has stored meanwhile; and storage that the browser has let go of is opened again.
// (tests/heavy/kill-test.mjs does all of it with pages that really die.)
//   node tests/drive.mjs tests/features/stored.js [--ipad | --phone] [--dark] [--size 1180x820]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches;
const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening()); await T.wait(60); }, stored = () => store.getDoc(app.doc.id), seen = e => !!e && e.getClientRects().length > 0;
window.confirm = () => true;
/** Letters without a pause for 1.6 s. `kept()`: how many of them are stored. Gives the most that was missing for longer than half a second. */
async function typed(field, kept) {
  field.focus(); let n = 0, poor = 0; const at = [];
  for (const t = Date.now(); Date.now() - t < 1600; n++) { field.setRangeText('x', field.value.length, field.value.length, 'end'); field.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'x', inputType: 'insertText' })); at.push(Date.now()); await T.wait(60); const old = at.filter(x => x < Date.now() - 500).length, has = await kept(); if (has < old) poor = Math.max(poor, old - has); }
  return { n, poor };
}
const xs = s => (String(s || '').match(/x/g) || []).length;

// ---- words, while they are typed ------------------------------------------------------------------------------
await T.fresh('/tests/test-2page.pdf', 'E101.pdf'); await ready(); app.me.set({ name: 'M. Tester' });
// A finger that comes down as soon as the page is there counts. Fingers are only passed over next to a Pencil, and there has been none.
{ const mine = Object.getOwnPropertyDescriptor(performance, 'now'); performance.now = () => 200; app.setTool('text'); T.touch(300, 300); if (mine) Object.defineProperty(performance, 'now', mine); else delete performance.now; ok(await until(() => app.editing, 1500), 'a touch a moment after the start is taken'); if (app.editing) app.commitEdit(); app.setTool('select'); await T.wait(100); }
app.setTool('text'); (touch ? T.touch : T.tap).call(T, 300, 300); ok(await until(() => app.editing), 'a text box is open'); await T.wait(500);
let was = await stored(); ok(!was.markups.length, `with no words in it yet nothing of it is stored (${was.markups.length})`);
let r = await typed(app.el.editor, async () => xs(((await stored()).markups[0] || {}).text)); ok(r.n > 12 && !r.poor, `a text box: ${r.n} letters without a pause, and all but the last half second are stored (${r.poor} were missing)`);
app.commitEdit(); app.setTool('select'); await app.saveNow(); ok(app.undoStack.length === 1, 'and it is one step to undo');
app.pushUndo(); app.markups.push({ id: 'PINAAAAAAAAAAAAA', type: 'pin', page: 0, k: 1, n: 1, p: { x: 400, y: 400 }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: 'Tube' }); app.changed(); await app.saveNow();
let steps = app.undoStack.length; const pin = () => app.getMarkup('PINAAAAAAAAAAAAA'), box = () => document.querySelector('.pin-box .note-in');
app.pins.open(pin()); await until(() => seen(box())); r = await typed(box(), async () => xs((await stored()).markups.find(m => m.type === 'pin').note)); ok(r.n > 12 && !r.poor, `the note of a pin: ${r.n} letters, and all but the last half second are stored (${r.poor} were missing)`);
app.ui.closeSheet(); ok(app.undoStack.length === steps + 1 && xs(pin().note) === r.n, `one step to undo (${app.undoStack.length - steps})`); app.undo(); ok(pin().note === 'Tube', `Undo: the note is as it was (${pin().note})`); app.redo(); ok(xs(pin().note) === r.n, 'and Redo brings it back');
app.markSaved(); steps = app.undoStack.length; app.pins.open(pin()); await until(() => seen(box())); const note = box().value; box().value = `${note} no`; box().dispatchEvent(new Event('input', { bubbles: true })); box().value = note; box().dispatchEvent(new Event('input', { bubbles: true })); app.ui.closeSheet(); ok(app.undoStack.length === steps && !app.doc.dirty && pin().note === note, 'letters typed and taken out again: nothing has changed, and there is no step');
app.replies.open(pin()); await until(() => seen($('rp-text'))); r = await typed($('rp-text'), async () => xs(((await stored()).drafts || {})['reply:PINAAAAAAAAAAAAA']?.text)); ok(r.n > 12 && !r.poor, `a reply that is not sent: ${r.n} letters, and all but the last half second are stored (${r.poor} were missing)`);
app.ui.closeSheet(); app.drafts.drop('reply:PINAAAAAAAAAAAAA');
if (app.look.pc) {
  // The comment of a markup, in the panel beside the drawing.
  app.pushUndo(); app.markups.push({ id: 'BOXAAAAAAAAAAAAA', type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 300, y: 420, w: 60, h: 40 } }); app.changed(); app.select('BOXAAAAAAAAAAAAA'); if (app.ui.panel !== 'props') await app.ui.togglePanel('props'); const says = () => document.querySelector('.pp-says');
  if (await until(() => seen(says()), 4000)) { r = await typed(says(), async () => xs(((await stored()).markups.find(m => m.id === 'BOXAAAAAAAAAAAAA') || {}).says)); ok(r.n > 12 && !r.poor, `the comment of a markup: ${r.n} letters, and all but the last half second are stored (${r.poor} were missing)`); } else ok(false, 'the comment of a markup can be typed');
}
// Many markups set one after the other: the same.
app.select(null); r = 0; { const at = []; for (const t = Date.now(); Date.now() - t < 1500; await T.wait(50)) { app.pushUndo(); app.markups.push({ id: `R${at.length}AAAAAAAAAAAAAA`, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 20 + 9 * at.length, y: 500, w: 8, h: 8 } }); app.changed(); at.push(Date.now()); const old = at.filter(x => x < Date.now() - 500).length, has = (await stored()).markups.filter(m => m.type === 'rect').length; r = Math.max(r, old - has); } ok(at.length > 12 && !r, `${at.length} boxes drawn without a pause: all but the last half second are stored (${r} were missing)`); }
await T.fresh('/tests/test-form.pdf', 'Checklist.pdf'); await ready(); const field = (await app.forms.fieldsOf(0)).findIndex(f => f.type === 'text'), name = (await app.forms.fieldsOf(0))[field].name; await app.forms.tap(`0:${field}`); await until(() => seen($('sheet').querySelector('input, textarea')));
r = await typed($('sheet').querySelector('input, textarea'), async () => xs((await stored()).form[name])); ok(r.n > 12 && !r.poor, `an answer on a form: ${r.n} letters, and all but the last half second are stored (${r.poor} were missing)`); app.ui.closeSheet(); ok(xs(app.doc.form[name]) === r.n, 'and it is kept when the box is closed');

// ---- the pages, and what is said about them -------------------------------------------------------------------
await T.fresh('/tests/test-features.pdf', 'E102.pdf'); await ready(); const n = app.doc.pageCount; app.doc.scale.pages[n - 1] = 0.0176389; app.doc.lockedTalk = [{ ref: '9', page: n - 1, rect: { x: 1, y: 1, w: 5, h: 5 }, kind: 'Rectangle', by: 'A. Colleague', text: 'Locked', notes: [] }]; app.changed(); await app.saveNow();
let apart = 0, bad = ''; const look = setInterval(() => { const d = app.doc; if ((d.pageCount === n) !== (n - 1 in d.scale.pages) || (d.pageCount === n) !== (d.lockedTalk[0].page === n - 1)) { apart++; app.saveNow().then(stored).then(s => { if ((s.pageCount === n) !== (n - 1 in s.scale.pages)) bad = `${s.pageCount} pages and scales of ${Object.keys(s.scale.pages)}`; }); } });
app.pagesTool.remove(); await until(() => app.doc.pageCount === n - 1); await app.pagesTool.idle(); await T.wait(200); clearInterval(look); ok(!apart && !bad, `a sheet is deleted: its scales and what was said on it go in the same moment as the pages (${apart} times they did not go together${bad && `, stored so: ${bad}`})`);
ok(app.doc.scale.pages[n - 2] === 0.0176389 && app.doc.lockedTalk[0].page === n - 2, 'and they have gone with their sheet');
// New pages that cannot be read: all of it is as it was.
const { getDocument } = app.pdfjs, before = JSON.stringify([app.doc.scale, app.doc.lockedTalk, app.doc.pageCount]), swap = app.replaceBytes; app.replaceBytes = async () => { throw new Error('for the test'); }; const says = app.ui.alert; let told = ''; app.ui.alert = t => { told = t; }; const { error } = console; console.error = () => {};
app.pagesTool.remove(); await until(() => told); app.replaceBytes = swap; app.ui.alert = says; console.error = error; void getDocument; ok(JSON.stringify([app.doc.scale, app.doc.lockedTalk, app.doc.pageCount]) === before, `it did not work (${told}): the scales and what was said are as they were`);

// ---- a backup, and another window -------------------------------------------------------------------------------
await T.fresh('/tests/test-2page.pdf', 'E103.pdf'); await ready(); await app.openBytes('E104.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); await ready(); await app.saveNow();
const [mine, other] = [app.doc.id, (await store.listDocs()).find(d => d.name === 'E103.pdf').id], raw = await new Promise((y, no) => { const q = indexedDB.open('redline'); q.onsuccess = () => y(q.result); q.onerror = no; }), { get } = IDBObjectStore.prototype; let wrote = 0;
// The other window stores E103 while its pages are read for the backup.
IDBObjectStore.prototype.get = function (key, ...x) { if (this.name === 'files' && key === other && !wrote++) { const t = raw.transaction('docs', 'readwrite'), o = t.objectStore('docs'); get.call(o, other).onsuccess = e => o.put({ ...e.target.result, updated: Date.now(), changedAt: Date.now(), markups: [{ id: 'THEIRSAAAAAAAAAA', type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 50, y: 50, w: 80, h: 60 } }] }); } return get.call(this, key, ...x); };
let zip = null; app.ui.deliver = async b => { zip = b; }; await app.backup.make(); IDBObjectStore.prototype.get = get; const e103 = await store.getDoc(other); raw.close();
ok(zip && wrote && e103.markups.length === 1, `a backup is made while another window stores a drawing: what that stored is still there (${e103.markups.length})`); ok((e103.synced || []).length === 1 && ((await store.getDoc(mine)).synced || []).length === 1, 'and both know that they have been in a backup');

// A backup that has nothing new: a drawing that waits behind its tab keeps its steps, with something lying over it as well.
await T.fresh('/tests/test-symbols.pdf', 'E106.pdf'); await ready(); { const one = await app.PDFLib.PDFDocument.create(), [p] = await one.copyPages(await app.PDFLib.PDFDocument.load(await (await fetch('/tests/test-2page.pdf')).arrayBuffer()), [0]); one.addPage(p); app.overlay.add('Plan.pdf', await one.save()); await until(() => app.overlay.layers().length); await app.overlay.idle(); }
const under = app.doc.id; app.pushUndo(); app.markups.push({ id: 'OVERAAAAAAAAAAAA', type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 50, y: 50, w: 80, h: 60 } }); app.changed(); const had = app.undoStack.length;
await app.openBytes('E107.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); await ready(); zip = null; await app.backup.make(); await until(() => zip); const upd = (await store.getDoc(under)).updated; await app.backup.restore(new File([zip], 'b.zip')); await until(() => $('busy').hidden); app.ui.closeSheet(); ok((await store.getDoc(under)).updated === upd, 'a backup with nothing new in it leaves the drawing with an overlay alone');
await app.openStored(under); await ready(); ok(app.undoStack.length === had && had === 2 && app.overlay.layers().length === 1, `and what was done to it can still be undone (${app.undoStack.length} of ${had} steps)`);

// ---- the browser has let go of the storage -----------------------------------------------------------------------
let db = null; const { transaction } = IDBDatabase.prototype; IDBDatabase.prototype.transaction = function (...a) { if (this.name === 'redline') db = this; return transaction.apply(this, a); };
await app.saveNow(); IDBDatabase.prototype.transaction = transaction; ok(!!db, 'the app holds a connection'); db.close();
app.pushUndo(); app.markups.push({ id: 'AFTERAAAAAAAAAAA', type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 50, y: 50, w: 80, h: 60 } }); app.changed();
const { warn } = console; console.warn = () => {}; const kept = await app.saveNow(); console.warn = warn; ok(kept === true && (await stored().catch(() => ({ markups: [] }))).markups.some(m => m.id === 'AFTERAAAAAAAAAAA'), 'a connection that is gone is opened anew: the next change is stored');
await T.wait(1300); ok(await app.saveNow() === true && !app.ui.boxOpen(), 'and the one after it, and nothing is said');

// ---- pages that are on their way into the store ------------------------------------------------------------------
// The store is busy, a sheet is turned, and somebody goes on drawing: the pages go into it once, not once with every change.
await T.fresh('/tests/test-symbols.pdf', 'E105.pdf'); await ready(); await app.saveNow(); const again = await new Promise((y, no) => { const q = indexedDB.open('redline'); q.onsuccess = () => y(q.result); q.onerror = no; }), { put } = IDBObjectStore.prototype, id = app.doc.id; let sent = 0;
IDBObjectStore.prototype.put = function (v, k) { if (this.name === 'files' && k === id) sent++; return k === undefined ? put.call(this, v) : put.call(this, v, k); };
{ const t = again.transaction(['docs', 'files'], 'readwrite'), o = t.objectStore('docs'), end = Date.now() + 2500, on = () => { if (Date.now() < end) o.count().onsuccess = on; else again.close(); }; on(); }
app.doc.loose = true; app.saveSoon(); await T.wait(350); for (let i = 0; i < 12; i++) { app.pushUndo(); app.markups.push({ id: `Q${i}AAAAAAAAAAAAAA`, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 20 + 9 * i, y: 500, w: 8, h: 8 } }); app.changed(); await T.wait(120); }
await until(() => !app.doc.loose, 9000); await app.saveNow(); IDBObjectStore.prototype.put = put; const e105 = await stored(); ok(sent === 1, `the pages went into the store once (${sent})`); ok(e105.markups.filter(m => m.type === 'rect').length === 12, `and all that was drawn meanwhile is stored (${e105.markups.length})`);
