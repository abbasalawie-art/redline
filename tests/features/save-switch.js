// Ctrl+S while another drawing is on its way into view. Each drawing goes into its own file and into no other, whatever is pressed in between.
// The files are real ones, in the browser's own folder; reading them can be made to take as long as it does from the server of an office.
//   node tests/drive.mjs tests/features/save-switch.js --size 1680x950
if (!app.look.pc) { log('left out: files are written back on a PC only'); return; }
const store = await import('/js/store.js'), $ = id => document.getElementById(id), L = app.PDFLib;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const dir = await navigator.storage.getDirectory(), key = m => new Promise(r => { hand.key(m).then(r); });
const made = async (word, pages, size) => { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); for (let i = 0; i < pages; i++) d.addPage(size).drawText(`${word} ${i + 1}`, { x: 60, y: size[1] - 90, size: 40, font: f }); return d.save(); };
const put = async (name, bytes) => { const h = await dir.getFileHandle(name, { create: true }), w = await h.createWritable(); await w.write(bytes); await w.close(); return h; };
const look = async h => { const d = await L.PDFDocument.load(new Uint8Array(await (await get.call(h)).arrayBuffer())); const p = d.getPage(0), a = p.node.Annots(); return `${d.getPageCount()} sheets of ${Math.round(p.getWidth())}, ${a ? a.size() : 0} markups`; };
const box = async (x, y) => { app.setTool('rect'); T.drag(x, y, x + 90, y + 60); await T.wait(60); app.setTool('select'); };
const told = [], toast0 = app.ui.toast; app.ui.toast = t => { told.push(t); return toast0(t); };

// A server that takes its time, for the one file.
const get = FileSystemFileHandle.prototype.getFile; let slow = {};
FileSystemFileHandle.prototype.getFile = async function () { if (slow[this.name]) await T.wait(slow[this.name]); return get.call(this); };
for (const d of await store.listDocs()) await app.removeStored(d.id);
const A = await put('E101 Power.pdf', await made('Power', 2, [842, 595])), B = await put('E102 Lighting.pdf', await made('Lighting', 5, [1684, 1191]));

const tries = [['at once', 0], ['a moment later', 40], ['a little later', 120], ['later still', 250]];
for (const [when, ms] of tries) {
  await app.files.openHandle(A); await ready(); await box(100 + ms, 100); const n = app.markups.length;
  slow = { 'E101 Power.pdf': 500 }; told.length = 0;
  const on = app.files.openHandle(B); await T.wait(ms); await hand.key('Ctrl+S'); await on; await ready(); await app.files.idle(); await T.wait(200); slow = {};
  const a = await look(A), b = await look(B), t = app.tabs.list.find(x => x.name === 'E101 Power.pdf');
  ok(a.startsWith('2 sheets of 842'), `Ctrl+S ${when} (${ms} ms) while another PDF opens: the first file still holds its own sheets (${a})`);
  ok(b === '5 sheets of 1684, 0 markups', `and the second its own (${b})`);
  ok(a.endsWith(`${n} markups`) ? !t.dirty : t.dirty, `the dot of the first says rightly whether its file has all ${n} markups (dot ${t.dirty}, ${a}; said: ${told.join(' / ')})`);
  if (app.doc.name !== 'E101 Power.pdf') { await app.tabs.show(t.id); await ready(); }
  await hand.key('Ctrl+S'); await until(() => !$('sheet').hidden || !app.doc.dirty, 3000); await ready();
  ok($('sheet').hidden && (await look(A)) === `2 sheets of 842, ${n} markups`, `back on it, Ctrl+S saves without a question (${await look(A)}${$('sheet').hidden ? '' : `; asked: ${$('sheet').innerText.slice(0, 90)}`})`);
  app.ui.closeSheet(); await app.files.idle();
  const other = app.tabs.list.find(x => x.name === 'E102 Lighting.pdf'); if (other) await app.tabs.close(other.id); await ready();
}

// The same with tabs that are open already: the key right behind the change of tab.
await app.files.openHandle(B); await ready(); await app.files.openHandle(A); await ready();
for (const ms of [0, 5, 15, 40]) {
  const id = n => app.tabs.list.find(x => x.name === n).id;
  if (app.doc.name !== 'E101 Power.pdf') { await app.tabs.show(id('E101 Power.pdf')); await ready(); }
  await box(140 + ms * 3, 300); slow = { 'E101 Power.pdf': 300 };
  const on = app.tabs.show(id('E102 Lighting.pdf')); await T.wait(ms); app.files.save(); setTimeout(() => { if (!$('sheet').hidden) app.ui.closeSheet(); }, 1500); await on; await ready(); await app.files.idle(); await T.wait(100); slow = {}; app.ui.closeSheet();
  const a = await look(A), b = await look(B); ok(a.startsWith('2 sheets of 842') && b.startsWith('5 sheets of 1684'), `Save ${ms} ms after a tab was pressed: each file holds its own sheets (${a}; ${b})`);
}
// And a tab pressed while Save is running: it waits, and both are right.
await app.tabs.show(app.tabs.list.find(x => x.name === 'E101 Power.pdf').id); await ready(); await box(500, 400); const n = app.markups.length;
slow = { 'E101 Power.pdf': 400 }; await hand.key('Ctrl+S'); await app.tabs.show(app.tabs.list.find(x => x.name === 'E102 Lighting.pdf').id); await ready(); slow = {};
ok(app.doc.name === 'E102 Lighting.pdf' && (await look(A)) === `2 sheets of 842, ${n} markups` && !app.tabs.list.find(x => x.name === 'E101 Power.pdf').dirty, `a tab pressed while Save is running waits for it (${await look(A)})`);
for (const h of [A, B]) await dir.removeEntry(h.name).catch(() => {});
