// A device that is full, or that cannot store anything: the person hears of it at once, nothing is said to be kept that is not, and a drawing whose
// pages found no room can be opened again. Then what Save asks before it writes over a file: a lock that would be lost, and a change made meanwhile.
//   node tests/drive.mjs tests/features/no-room.js [--phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), sheet = $('sheet');
const phone = innerWidth < 720, tag = `no-room${phone ? '-phone' : ''}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const file = async name => new Uint8Array(await (await fetch(`/tests/${name}`)).arrayBuffer());
const open = async (name, bytes) => { await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name && app.doc.pageInfo && $('busy').hidden); };
const cloud = async (x, y) => { const n = app.markups.length; app.setTool('cloud'); T.drag(x, y, x + 260, y + 160); await T.wait(60); app.setTool('select'); return app.markups.length === n + 1; };
const says = words => until(() => !sheet.hidden && sheet.textContent.includes(words), 5000);
const press = words => [...sheet.querySelectorAll('button')].find(b => b.textContent.includes(words)).click();
for (const d of await store.listDocs()) await app.removeStored(d.id);

// Full: what is large finds no room, what is small still does. Or `all`: nothing does.
const put = IDBObjectStore.prototype.put;
let full = '';
IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a); if (full === 'all' || (full && this.name === 'files')) this.transaction.abort(); return r; };

const bytes = await file('test-a1.pdf');
full = 'files';
await open('E101.pdf', bytes);
ok(await says('Your changes are not being kept'), 'no room for the pages: it is said with the drawing just opened');
ok(sheet.textContent.includes(app.files.canPick ? 'Ctrl+S' : 'Export it'), `with what helps here: ${sheet.innerText.replace(/\s+/g, ' ')}`);
await shot(`${tag}-said`);
app.ui.closeSheet();
const whole = app.doc.pageCount; ok(await cloud(500, 500), 'it can be marked up all the same');
ok(await app.saveNow() === false, 'saveNow says that it is not kept');
await T.wait(1600); ok(sheet.hidden, 'the message does not come back with every change');
ok(!(await store.listDocs()).length, 'and there is no entry under Files that could not be opened');
full = '';
ok(await cloud(900, 500) && await app.saveNow() === true, 'with room again the next change is kept');
const id = app.doc.id;
ok(await store.hasFile(id) && (await store.getDoc(id)).markups.length === 2, 'with the pages');
full = 'all'; await cloud(1300, 500);
ok(await says('Your changes are not being kept'), 'no room once more: it is said once more'); app.ui.closeSheet(); full = ''; await app.saveNow();

// What earlier versions left behind: markups without pages
await open('E102.pdf', await file('test-2page.pdf'));
const lose = async id => { const raw = await new Promise((y, n) => { const r = indexedDB.open('redline'); r.onsuccess = () => y(r.result); r.onerror = n; });
  await new Promise((y, n) => { const t = raw.transaction('files', 'readwrite'); t.objectStore('files').delete(id); t.oncomplete = y; t.onerror = n; }); raw.close(); };
await lose(id); ok(!(await store.hasFile(id)) && (await store.getDoc(id)).markups.length === 3, 'its pages are gone from the device, its markups are there');
// While its tab is open it is whole in memory, and that is where it comes from: pages and markups, and it is stored again.
await app.openStored(id); await until(() => app.doc.id === id && app.doc.pageInfo && $('busy').hidden);
ok(app.doc.id === id && app.doc.pageCount === whole && app.markups.length === 3 && sheet.hidden, `its tab still open: it is back as it was, and nothing is said (${app.doc.name}, ${app.doc.pageCount} of ${whole} pages, ${app.markups.length} markups ${sheet.innerText})`);
ok(await until(() => store.hasFile(id)) && new Uint8Array(await store.loadFile(id)).length === bytes.length, 'and its pages are stored again');
// With its tab closed nothing but the markups is left.
await app.tabs.close(id); ok(app.doc.name === 'E102.pdf' && !app.tabs.list.some(t => t.id === id), 'its tab is closed'); await lose(id);
const err = console.error; console.error = () => {};          // it goes to the console as well, as it should
await app.openStored(id); console.error = err;
ok(await says('Open the PDF it came from'), `opened from the list it says what helps: ${sheet.innerText.replace(/\s+/g, ' ')}`); app.ui.closeSheet();
await open('E101.pdf', bytes);
ok(app.doc.id === id && app.markups.length === 3, 'the PDF is opened again: its markups are on it');
await app.saveNow(); ok(await store.hasFile(id), 'and from here on it is whole');

// A drawing whose pages were edited while there was no room
full = 'files'; await app.replaceBytes(await file('test-2page.pdf'), [], 0); ok(await says('Your changes are not being kept'), 'edited pages that find no room: said as well'); app.ui.closeSheet();
full = ''; ok(await app.saveNow() && new Uint8Array(await store.loadFile(id)).length === (await file('test-2page.pdf')).length, 'and kept with the next change');

// ---- over a file ------------------------------------------------------------------------------------------
/** A file on the PC, as the browser hands it over. */
const onDisk = (name, data) => {
  const f = { name, data, time: 1000, writes: 0, kind: 'file' };
  return Object.assign(f, { queryPermission: async () => 'granted', getFile: async () => new File([f.data], name, { lastModified: f.time }),
    createWritable: async () => ({ write: async b => { f.data = b; }, close: async () => { f.writes++; f.time += 1000; } }) });
};
if (app.files.canPick) {
  // A stand-in for a file cannot be stored as a link: the drawing itself is.
  const locked = onDisk('E120.pdf', await file('test-a1-secured.pdf'));
  await app.files.openHandle(locked); await until(() => app.doc.name === 'E120.pdf' && app.doc.pageInfo); app.ui.closeSheet(); await cloud(500, 500);
  app.files.save(); ok(await says('takes the protection off'), 'Save over a locked PDF asks first'); await shot(`${tag}-locked`);
  press('Cancel'); await app.files.idle(); ok(!locked.writes && app.doc.dirty, 'Cancel: nothing is written');
  app.files.save(); await says('takes the protection off'); press('Save without protection'); await app.files.idle(); ok(locked.writes === 1 && !app.doc.dirty, 'told to, it is written');
  await cloud(900, 500); await app.files.save(); ok(locked.writes === 2 && sheet.hidden, 'now it has no lock, and nothing is asked');

  const plain = onDisk('E121.pdf', bytes), build = app.buildPdf;
  await app.files.openHandle(plain); await until(() => app.doc.name === 'E121.pdf' && app.doc.pageInfo); await cloud(500, 500);
  await app.files.save(); ok(plain.writes === 1 && sheet.hidden, 'a file without a lock is saved to with no question');
  app.buildPdf = async o => { const r = await build(o); plain.time += 5000; return r; };
  await cloud(900, 500); app.files.save(); ok(await says('has changed since you opened it'), 'a file somebody saves while the PDF is being built: it asks'); press('Cancel'); await app.files.idle(); ok(plain.writes === 1, 'and does not write over it');
  app.buildPdf = build;
}
IDBObjectStore.prototype.put = put;
for (const d of await store.listDocs()) await app.removeStored(d.id);
