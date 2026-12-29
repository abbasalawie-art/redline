// Keeping work safe while the app is used: a file somebody else changed, backups going back and forth between two and three devices,
// what the page tools leave in the file and what they take out, locked PDFs, and markups going to a copy that is on the device already.
// Every drawing in here is made on the spot and invented.
const store = await import('/js/store.js'), { importPdf } = await import('/js/pdf-export.js'), { measureOf } = await import('/js/shapes.js');
const L = app.PDFLib, N = L.PDFName.of, S = L.PDFString.of, PT = 0.0254 / 72, $ = id => document.getElementById(id);
const phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `keep${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const idle = async () => { await until(() => $('busy').hidden); await T.wait(80); };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); };
const open = async (name, bytes) => { app.setTool('select'); app.ui.closeSheet(); await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name && app.doc.pageInfo); await T.wait(60); return app.doc.id; };
const draw = async (tool, x, y, x2 = x + 90, y2 = y + 60) => { app.setTool(tool); T.drag(x, y, x2, y2); await T.wait(60); app.setTool('select'); return app.markups.at(-1); };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.message}`); } app.carry.stop(); app.ui.closeSheet(); };
// The questions the app asks, what it says, and the files it hands over.
const asked = [], told = [], ui0 = { choose: app.ui.choose, alert: app.ui.alert, deliver: app.ui.deliver }, ask0 = window.prompt;
let answer = -1, given = null;
const answers = on => { app.ui.choose = on ? async title => { asked.push(title); return answer; } : ui0.choose; };
answers(true); app.ui.alert = (a, b) => { told.push(`${a}: ${b}`); }; app.ui.deliver = async b => { given = b; }; window.confirm = () => true;

/** Sheets with words on them, 600 by 800 unless a `size` is given: [[text, x, y, size], ...] each, y from the top. `more(pdf, pages)` adds the rest. */
async function make(sheets, { id = 'ab', size: [w, h] = [600, 800], more = () => {} } = {}) {
  const pdf = await L.PDFDocument.create(), ctx = pdf.context, font = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' }));
  const pages = sheets.map(words => { const p = pdf.addPage([w, h]); p.node.set(N('Resources'), ctx.obj({ Font: { F1: font } })); p.node.set(N('Contents'), ctx.register(ctx.stream(words.map(([t, x, y, z = 14]) => `BT /F1 ${z} Tf ${x} ${h - y} Td (${t}) Tj ET`).join('\n')))); return p; });
  ctx.trailerInfo.ID = ctx.obj([1, 2].map(() => L.PDFHexString.of(id.repeat(16))));
  await more(pdf, pages, ctx);
  return pdf;
}
const plain = { useObjectStreams: false }, note = (pdf, p, o) => p.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', F: 4, T: S('Colleague'), M: S("D:20261101090000+11'00'"), C: [1, 0, 0], ...o })));
/** One sheet with a square of a colleague's at x. */
const square = async (x, id) => (await make([[['E101 LIGHTING', 60, 60]]], { id, more: (pdf, [p]) => note(pdf, p, { Subtype: 'Square', NM: S('SQUAREXXXXXXXXXX'), Rect: [x, 300, x + 60, 340] }) })).save(plain);

// ---- going from one device to the other -------------------------------------------------------------------
let zip = null;
const pack = async () => { await app.saveNow(); await app.backup.make(); zip = given; await T.wait(15); return zip; };
const restore = async b => { told.length = 0; await app.backup.restore(new File([b], 'backup.zip')); await T.wait(40); return told.join(' '); };
/** All that is on this device, to be put back later: that is how one browser is two devices. */
const leave = async () => { await app.saveNow(); return Promise.all((await store.listDocs()).map(async d => [d, await store.loadFile(d.id)])); };
const goTo = async (device, id) => { await wipe(); for (const [d, f] of device) await store.saveBoth(structuredClone(d), f.slice(0)); await app.openStored(id); await T.wait(60); };
const here = async () => (await store.listDocs()).map(d => `${d.name} ${d.pageCount}p ${d.markups.length}m${Object.keys(d.form || {}).length ? ' form' : ''}`).sort().join(', ');

// ---- a file somebody else changed --------------------------------------------------------------------------
const write = async (h, b) => { const w = await h.createWritable(); await w.write(b); await w.close(); }, folder = await navigator.storage.getDirectory();
const inFile = async h => (await importPdf(L, new Uint8Array(await (await h.getFile()).arrayBuffer()))).foreign.markups.map(m => Math.round(m.rect.x)).join();
if (app.files.canPick) await part('a file somebody else changed', async () => {
  const h = await folder.getFileHandle('E101.pdf', { create: true }), save = async () => { asked.length = 0; answer = 2; await app.files.save(); return asked.join() || 'nothing'; };
  await wipe(); await write(h, await square(100)); await app.files.openHandle(h); const id = app.doc.id;
  await pack(); const pc = await leave();
  await wipe(); await restore(zip); await app.openStored(id); await draw('ellipse', 200, 200); const ipad = await pack();
  await goTo(pc, id); await restore(ipad);
  ok(app.markups.length === 2 && app.doc.handle, 'the PC is brought up to date from the iPad, and still knows its file');
  await T.wait(1050); await write(h, await square(200));                                                            // a colleague moves the square
  let q = await save();
  ok(/has changed/.test(q) && await inFile(h) === '201', `Save asks before it writes over what a colleague did meanwhile (asked: ${q}; in the file: ${await inFile(h)})`);

  await write(h, await square(100)); await app.files.openHandle(h); await draw('rect', 200, 200); await app.saveNow();
  await T.wait(1050); await write(h, await square(200)); answer = 1; await app.files.openHandle(h);                // "Carry on with my copy"
  ok(Math.round(app.markups[0].rect.x) === 101, 'my copy was carried on with, not the changed file');
  q = await save();
  ok(/has changed/.test(q) && await inFile(h) === '201', `Save asks then as well (asked: ${q}; in the file: ${await inFile(h)})`);
  answer = 0; await app.files.save(); await draw('rect', 200, 400); q = await save();
  ok(q === 'nothing' && !app.doc.dirty && await inFile(h) === '101', `once it has written its own, it asks no more (asked: ${q})`);
});

// ---- backups: nothing done here is lost, and nothing comes twice ----------------------------------------------
await part('backups', async () => {
  const fill = async () => { app.doc.form = { ...app.doc.form, Name: 'Site visit' }; app.touch(); }, blank = async () => { app.pagesTool.blank(); await until(() => app.doc.pageCount === 2); await idle(); };
  const box = () => draw('rect', 60, 100), undone = async () => { await draw('rect', 60, 300); app.undo(); }, FROM = 'E101 (from the backup).pdf';
  /** Something is done here and something there since both had the same drawing; then the backup from there comes in. */
  const both = async (mine, theirs, want, what) => {
    await wipe(); const id = await open('E101.pdf', await (await make([[['E101', 60, 60]]])).save()); await pack(); const start = await leave();
    await mine(); const ours = await leave(); await goTo(start, id); await theirs(); const from = await pack(); await goTo(ours, id);
    const said = await restore(from), got = await here();
    ok(want.includes(got), `${what}: ${got}`);
    await restore(from); ok(await here() === got, '  and the same backup again changes nothing');
    return said;
  };
  const said = await both(box, undone, [`E101.pdf 1p 1m`, `${FROM} 1p 0m, E101.pdf 1p 1m`], 'marked up here, drawn and undone there: my markup stays');
  ok(/both/.test(said) || !/updated/.test(said), `  and it does not say that mine was updated (${said.slice(17, 90)})`);
  await both(fill, box, [`${FROM} 1p 1m, E101.pdf 1p 0m form`], 'a form filled in here, marked up there: both are kept');
  await both(box, fill, [`${FROM} 1p 0m form, E101.pdf 1p 1m`], 'and the other way round');
  await both(blank, box, [`${FROM} 1p 1m, E101.pdf 2p 0m`], 'a page added here, marked up there: both are kept');
  await both(undone, box, ['E101.pdf 1p 1m'], 'drawn and undone here, marked up there: one drawing, theirs');

  // Two backups from the PC, the later one restored first; then both devices go on, and the next one comes in.
  await wipe(); const id = await open('E101.pdf', await (await make([[['E101', 60, 60]]])).save()); await pack(); const start = await leave();
  await box(); const p1 = await pack(); await draw('rect', 60, 200); const p2 = await pack(), pc = await leave();
  await goTo(start, id); await draw('ellipse', 300, 100); await app.saveNow(); await restore(p2); await restore(p1);
  ok(await here() === `${FROM} 1p 2m, E101.pdf 1p 1m`, `changed on both, then an older backup from there: not a third drawing (${await here()})`);
  const mine = await leave(); await goTo(pc, id); await draw('rect', 60, 400); const p3 = await pack(); await goTo(mine, id); await restore(p3);
  ok(await here() === `${FROM.replace('.pdf', ' 2.pdf')} 1p 3m, ${FROM} 1p 2m, E101.pdf 1p 1m`, `gone on with there: the next copy has a name of its own (${await here()})`);

  // The app is put away just as the newer copy has been stored and is not on the screen yet.
  await goTo(start, id); await app.goPage(0); let gone = 0;
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a); if (!gone && this.name === 'docs' && a[0].id === id && a[0].markups.length === 2) { gone = 1; this.transaction.addEventListener('complete', () => window.dispatchEvent(new Event('pagehide'))); } return r; };
  const s = await restore(p2); IDBObjectStore.prototype.put = put; await T.wait(300);
  ok(gone && app.markups.length === 2 && (await store.getDoc(id)).markups.length === 2 && /1 updated/.test(s), `the app is left while a backup comes in: ${app.markups.length} markups on screen and ${(await store.getDoc(id)).markups.length} stored, of 2`);
  await box(); await app.saveNow();
  ok((await store.getDoc(id)).markups.length === 3, 'and what is drawn after that is stored');
});

// ---- backups: what is set by hand counts as work, and a second copy is not the drawing itself ---------------------
await part('backups, more', async () => {
  const FROM = 'E101 (from the backup)', first = async () => { await wipe(); return open('E101.pdf', await (await make([[['E101', 60, 60]]])).save()); };
  const box = (y = 100) => draw('rect', 60, y), undone = async () => { await box(300); app.undo(); }, nothing = async () => {};
  const scale = to => async () => app.setScale(to * PT, false), turned = async () => { const was = app.doc.bytes; app.pagesTool.turn(1); await until(() => app.doc.bytes !== was); await idle(); };
  /** In the sheet where it is typed: that puts it in the store, and nothing says that the drawing has changed. */
  const job = no => async () => { app.report.details(); await T.wait(40); $('rep-job').value = no; [...$('sheet').querySelectorAll('button')].find(b => b.textContent === 'Done').click(); await T.wait(40); app.ui.closeSheet(); await app.saveNow(); };
  /** Every drawing here, by what is on it. */
  const got = async () => (await Promise.all((await store.listDocs()).map(async d => [d.markups.length ? `${d.markups.length} drawn` : '', d.scale.pages[0] ? `1:${Math.round(d.scale.pages[0] / PT)}` : '', d.job.number, (await L.PDFDocument.load(await store.loadFile(d.id), { updateMetadata: false })).getPage(0).getRotation().angle ? 'turned' : ''].filter(Boolean).join(' ') || 'as it was'))).sort().join(', ');
  const apart = async (here, there, want, what, later = 'there') => {
    const id = await first(); await pack(); const start = await leave(), did = {};
    for (const [who, act] of later === 'there' ? [['here', here], ['there', there]] : [['there', there], ['here', here]]) { await goTo(start, id); await act(); did[who] = [await pack(), await leave()]; await T.wait(5); }
    await goTo(did.here[1], id); await restore(did.there[0]); const now = await got(); await restore(did.there[0]);
    ok(now === want && await got() === now, `${what}: ${now}`);
  };
  await apart(scale(100), box, '1 drawn, 1:100', 'a scale set here, a box drawn there: both are kept');
  await apart(scale(100), undone, '1:100', 'a scale set here, drawn and undone there: the scale stays, and one drawing');
  await apart(undone, scale(100), '1:100', 'drawn and undone here (later), a scale set there: the scale comes in', 'here');
  await apart(job('J-100'), box, '1 drawn J-100', 'a job number typed here, a box drawn there: one drawing with both');
  await apart(turned, box, '1 drawn, turned', 'the sheet turned here, a box drawn there: both are kept');
  await apart(nothing, turned, 'turned', 'only turned there: one drawing, turned');

  // Changed on both. The iPad gets the PC's as a second copy, and that copy is taken off the iPad again.
  const id = await first(); await pack(); const start = await leave(); await box(); const from = await pack(), pc = await leave(), mine = app.markups[0].id;
  await goTo(start, id); await draw('ellipse', 300, 100); await app.saveNow(); await restore(from); const drop = async () => { for (const d of await store.listDocs()) if (d.name.startsWith(FROM)) await app.removeStored(d.id); };
  await drop(); let said = await restore(from);
  ok(await here() === `${FROM}.pdf 1p 1m, E101.pdf 1p 1m`, `the second copy was removed: the same backup brings it back (${said.slice(17, 60)})`);
  await drop(); const ipad = await pack(); await goTo(pc, id); said = await restore(ipad);
  const all = (await store.listDocs()).flatMap(d => d.markups);
  ok(all.some(m => m.id === mine) && all.some(m => m.type === 'ellipse'), `and the iPad's backup, made without that copy, does not take the PC's own box away (${await here()})`);
  said = await here(); await restore(ipad); await restore(ipad);
  ok(await here() === said, `the same backup twice more brings no further copy (${await here()})`);

  // The same on both devices: each takes the second copy off again, and the PC goes on twice.
  await goTo(start, id); await draw('ellipse', 300, 100); const theirs = app.markups[0].id, i1 = await pack(), pad = await leave(), on = async who => (await store.listDocs()).some(d => d.markups.some(m => m.id === who));
  await goTo(pc, id); await restore(i1); await drop(); await app.openStored(id); await box(200); const p2 = await pack(); await box(300); const p3 = await pack();
  await goTo(pad, id); await restore(p2); await restore(p3);
  ok(await on(theirs) && await on(mine), `the PC took the iPad's copy off and went on, the iPad brings in two backups of it: the iPad's own ellipse is still there (${await here()})`);
  // A third device had the iPad's drawing and went on with it. The iPad had taken the PC's copy off by then.
  await goTo(start, id); await restore(i1); await app.openStored(id); await draw('line', 60, 500); const l1 = await pack();
  await goTo(pad, id); await restore(from); await drop(); await restore(l1); const i2 = await pack(); await goTo(pc, id); await restore(i2);
  ok(await on(mine) && await on(theirs), `the iPad brings in the laptop's, and the PC the iPad's: the PC's own box is still there (${await here()})`);

  // A PDF is opened just as the newer copy of the drawing on screen has been stored.
  await goTo(start, id); let opened = null; const put = IDBObjectStore.prototype.put, other = await (await make([[['E205', 60, 60]]], { id: 'ef' })).save();
  IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a); if (!opened && this.name === 'docs' && a[0].id === id && a[0].markups.length === 1) opened = new Promise(done => { this.transaction.addEventListener('complete', () => done(app.openBytes('E205.pdf', other))); }); return r; };
  await restore(from); IDBObjectStore.prototype.put = put; await opened; await T.wait(500);
  ok(opened && (await store.getDoc(id)).markups.length === 1, `a PDF opened while a backup comes in: ${(await store.getDoc(id)).markups.length} of 1 markups of E101 are there`);
});

// ---- backups: Undo back to what is in the file, and a device that is full ------------------------------------------
await part('backups, undone and full', async () => {
  // Saved and backed up; one more box, backed up as well; that box undone, backed up. The other device brings in the three, one after the other.
  const boxAt = y => draw('rect', 60, y), first = async () => { await wipe(); const id = await open('E101.pdf', await (await make([[['E101', 60, 60]]])).save()); await boxAt(100); app.markSaved(); return id; };
  let id = await first(); const at = app.doc.changedAt, z1 = await pack(); await boxAt(200); const z2 = await pack(); app.undo(); await T.wait(20); ok(!app.doc.dirty && app.doc.changedAt === at, 'undone: nothing to save, and it is as old as its file'); const z3 = await pack(), a = await leave();
  await wipe(); await restore(z1); await restore(z2); ok(await here() === 'E101.pdf 1p 2m', 'the other device has the second box'); let said = await restore(z3); ok(await here() === 'E101.pdf 1p 1m' && /1 updated/.test(said), `and the backup made after the Undo takes it off there (${await here()}; ${said})`); await restore(z2); await restore(z1); ok(await here() === 'E101.pdf 1p 1m', 'the older ones do not bring it back');
  await goTo(a, id); await restore(z2); ok(await here() === 'E101.pdf 1p 1m', 'nor on the first device'); await restore(z3); ok(await here() === 'E101.pdf 1p 1m', 'which has the last one already');
  // Undone and done again, twice: each backup has what was on the sheet when it was made.
  id = await first(); await pack(); const all = [], want = []; await boxAt(200); for (const f of [null, app.undo, app.redo, app.undo, app.redo]) { if (f) f(); await T.wait(20); all.push(await pack()); want.push(app.markups.length); } await wipe(); const got = []; for (const z of all) { await restore(z); got.push((await store.listDocs())[0].markups.length); } ok(got.join() === want.join() && got.join() === '2,1,2,1,2', `undone and done again with a backup each time: ${got} of ${want}`);
  // Undone with no backup in between: it is still the state that both have.
  id = await first(); await pack(); const b0 = await leave(); await boxAt(200); app.undo(); await T.wait(20); const z = await pack(); await goTo(b0, id); await boxAt(300); said = await restore(z); ok(await here() === 'E101.pdf 1p 2m' && /1 already up to date/.test(said), `drawn and undone there between two backups, marked up here: no second drawing (${await here()})`);
  // The clock of the other device is behind, and what is drawn there is drawn soon after the Undo here: by the clock it is older than that, and it is something new all the same.
  { const clock = Date.now; let off = 0; Date.now = () => clock() + off;
    try {
      id = await first(); await boxAt(200); await pack(); app.undo(); await T.wait(20); const undone = await pack(), mine = await leave(); await boxAt(300); const next = await pack();
      off = -10000; await wipe(); await restore(undone); await app.openStored(id); await idle(); await boxAt(400); await app.saveNow(); const theirs = await pack(); said = await restore(next); ok((await store.listDocs()).length === 2 && (await store.listDocs()).every(d => d.markups.length === 2), `drawn there with a clock that is behind, then the next backup from here: both are kept (${await here()}; ${said})`);
      off = 60000; await goTo(mine, id); said = await restore(theirs); ok(await here() === 'E101.pdf 1p 2m' && /1 updated/.test(said), `and here the backup from there brings it (${await here()}; ${said})`);
    } finally { Date.now = clock; } }

  // Full: what finds no room is named, the rest comes, and the same backup brings the rest later.
  const ov = app.overlay, plan = async (t, more = 0) => (await make([[[t, 60, 60], ['OFFICE 12', 200, 300], ['STORE 7', 300, 500], ['x'.repeat(more), 60, 700]]], { id: t.slice(0, 1).toLowerCase() + '1' })).save(), keys = async () => (await store.fileKeys()).filter(k => String(k).startsWith('over.')).length;
  await wipe(); id = await open('E101.pdf', await plan('E101')); await boxAt(100); await ov.add('Example architect.pdf', await plan('A101')); await ov.idle(); await app.saveNow(); await open('E102.pdf', await plan('F102')); await boxAt(100); const packed = await pack(); await wipe(); await ov.sweep();
  const put = IDBObjectStore.prototype.put, { warn } = console; let full = () => false; IDBObjectStore.prototype.put = function (v, k) { if (full(this.name, v, k)) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, ...(k === undefined ? [v] : [v, k])); }; console.warn = () => {};
  try {
    full = (s, v, k) => String(k).startsWith('over.'); said = await restore(packed); ok(await here() === 'E101.pdf 1p 1m, E102.pdf 1p 1m' && !(await keys()), `no room for the overlay: the drawings are here all the same (${await here()})`);
    ok(/^Not all of the backup is here yet: 2 drawings added\. There was no room on this device for the overlay Example architect\. .*restore the same backup again/.test(said), said);
    await app.openStored(id); await until(() => app.doc.id === id && app.doc.pageInfo); await until(() => (ov.layers()[0] || {}).lost); full = () => false; said = await restore(packed); ok(/^Backup restored: /.test(said) && await keys() === 1 && await until(() => ov.layers()[0] && !ov.layers()[0].lost && ov.pics.ready(ov.layers()[0])), `with room the same backup brings it, on the drawing in view as well (${said.slice(0, 60)})`);
    await wipe(); await ov.sweep(); full = (s, v) => s === 'docs' && v.name === 'E101.pdf'; said = await restore(packed); ok(await here() === 'E102.pdf 1p 1m' && !(await keys()) && /no room on this device for E101\.pdf\./.test(said), `no room for one drawing: the other comes (${await here()}; ${said})`);
    full = () => false; await restore(packed); ok(await here() === 'E101.pdf 1p 1m, E102.pdf 1p 1m' && await keys() === 1, 'and with room it comes too, with its overlay');
  } finally { IDBObjectStore.prototype.put = put; console.warn = warn; }
  await wipe();
});

// ---- a drawing whose file the web engine keeps no link to ----------------------------------------------------------
await part('no link kept', async () => {
  // WebView2 gives back none for a PDF opened from a mail, and takes back all that is stored together with one: DataError, "Failed to write blobs".
  await wipe(); const from = await folder.getFileHandle('From a mail.pdf', { create: true }), id = await open('From a mail.pdf', await (await make([[['E301', 60, 60]]], { id: 'c1' })).save()); await draw('rect', 100, 100); app.doc.handle = from; await app.saveNow();
  await open('E302.pdf', await (await make([[['E302', 60, 60]]], { id: 'c2' })).save()); await draw('rect', 100, 100); await app.saveNow(); const { put } = IDBObjectStore.prototype, { warn } = console; let refused = 0;
  IDBObjectStore.prototype.put = function (v, k) { const r = put.call(this, ...(k === undefined ? [v] : [v, k])), t = this.transaction; if (this.name === 'docs' && v.handle) { refused++; r.addEventListener('success', () => { Object.defineProperty(t, 'error', { get: () => new DOMException('Failed to write blobs (Error)', 'DataError') }); t.abort(); }); } return r; };
  console.warn = () => {}; told.length = 0; given = null; try { await pack(); } finally { IDBObjectStore.prototype.put = put; console.warn = warn; }
  ok(refused && given && !told.length, `a backup is made all the same (${told.join() || `refused ${refused} times`})`); if (!given) return;
  const [a, b] = [(await store.getDoc(id)).synced, (await store.getDoc(app.doc.id)).synced]; ok(a && a.length === 1 && b && b.length === 1, 'and noted with both drawings'); await wipe(); await restore(zip); ok(await here() === 'E302.pdf 1p 1m, From a mail.pdf 1p 1m', `both are in it (${await here()})`);
});

// ---- backups: many rounds between three devices ------------------------------------------------------------------
await part('rounds', async () => {
  // Only the store is used, so it is quick. Everybody only ever adds something; second copies are removed now and then. Then nothing may be missing after a backup was
  // brought in: neither what was here nor what is in it.
  const { unzip } = await import('/js/office.js'), enc = t => new TextEncoder().encode(t).buffer, dec = b => new TextDecoder().decode(b), home = app.ui.showHome; app.ui.showHome = () => {};
  let seed = 7, t = Date.now() - 1e9, restores = 0, copies = 0, most = 0; const missing = [], tick = () => (t += 1000);
  const rnd = n => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % n; };
  const facts = l => new Set(l.flatMap(([d, f]) => [...d.markups.map(m => m.id), ...Object.keys(d.form), ...Object.values(d.scale.pages).map(v => `scale ${v}`), ...dec(f).split(' ').slice(1)])), read = async () => Promise.all((await store.listDocs()).map(async d => [d, await store.loadFile(d.id)]));
  await wipe();
  for (let run = 0; run < 24; run++) {
    const s = tick(), start = [[{ id: 'dROUNDS', name: 'E101.pdf', updated: s, changedAt: s, synced: [s], pageCount: 1, pageIndex: 0, markups: run % 2 ? [{ id: 'first' }] : [], form: {}, scale: { def: null, pages: {} }, job: { number: '', address: '' }, dirty: false }, enc('%PDF')]];
    const devices = [start, start, start], backups = [], story = [];
    for (let step = 1; step <= 24; step++) {
      const i = rnd(3), what = rnd(9);
      for (const d of await store.listDocs()) await store.removeDoc(d.id);
      for (const [d, f] of devices[i]) await store.saveBoth(structuredClone(d), f.slice(0));
      const l = await read(), [d, f] = l[rnd(l.length)];
      if (what < 4) {
        const kind = rnd(5), had = dec(f); if (kind < 2) d.markups.push({ id: `m${step}` }); else if (kind === 2) d.form[`q${step}`] = 'yes'; else if (kind === 3) d.scale.pages[step] = step;
        if (what === 3 && !d.job.number) d.job.number = `J-${step}`;
        d.changedAt = d.updated = tick(); d.dirty = true; await store.saveBoth(d, kind === 4 ? enc(`${had} turned${step}`) : f); story.push(`${i}:${kind < 2 ? 'm' : kind === 2 ? 'q' : kind === 3 ? 'scale' : 'turned'}${step}`);
      } else if (what === 4) { const two = l.find(([x]) => /from the backup/.test(x.name)); if (two) { await store.removeDoc(two[0].id); story.push(`${i}:copy removed`); } }
      else if (what < 7 || !backups.length) { tick(); await app.backup.make(); backups.push(given); story.push(`${i}:backup ${backups.length}`); }
      else {
        const b = rnd(3) ? backups.length - 1 : rnd(backups.length), z = unzip(new Uint8Array(await backups[b].arrayBuffer())), inIt = JSON.parse(dec(z.get('backup.json'))).docs.map(x => [x, z.get(`drawings/${x.id}.pdf`).slice().buffer]);
        await app.backup.restore(new File([backups[b]], 'b.zip')); const now = await read(), has = facts(now); restores++; copies += now.length - l.length; most = Math.max(most, now.length); story.push(`${i}:restored ${b + 1}`);
        const gone = [...new Set([...facts(l), ...facts(inIt)])].filter(x => !has.has(x)); if (l.some(([x]) => x.job.number && !now.some(([y]) => y.id === x.id && y.job.number))) gone.push('a job number');
        if (gone.length) missing.push(`${gone.join(', ')} after ${story.join(', ')}`);
      }
      devices[i] = await read();
    }
  }
  app.ui.showHome = home; await wipe();
  ok(!missing.length && restores > 60, `three devices, ${restores} backups brought in, second copies removed in between: ${missing.length ? `${missing.length} times something was gone: ${missing[0]}` : `nothing was ever gone (at most ${most} drawings on a device)`}`);
});

// ---- the page tools: a sheet that goes takes its drawing along, and nothing else goes ---------------------------
const { loadDoc, saveDoc } = await import('/js/pdf-export.js');
/** Three sheets, the first with something on it that is nobody else's business, in a PDF with all that a PDF can carry. */
const full = async () => make([[['SECRET PRICES', 60, 60]], [['E102 POWER', 60, 60]], [['E103 DATA', 60, 60]]], { more: (pdf, pages, ctx) => {
  const reg = o => ctx.register(ctx.obj(o)), hex = t => L.PDFHexString.fromText(t);
  const image = ctx.register(ctx.stream('SECRET PICTURE', { Type: 'XObject', Subtype: 'Image', Width: 14, Height: 1, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));
  pages[0].node.Resources().set(N('XObject'), ctx.obj({ P: image }));
  const form = pdf.getForm(), f = form.createTextField('checked.by'); f.setText('J. Example'); f.addToPage(pages[1], { x: 60, y: 600, width: 200, height: 24 });
  const layers = ['Lighting', 'Power'].map(n => reg({ Type: 'OCG', Name: hex(n) })), set = reg({ Type: 'OCMD', OCGs: layers, P: 'AnyOn' });
  pages[1].node.Resources().set(N('Properties'), ctx.obj({ L1: layers[0], L2: set }));
  pages[1].node.Contents().push(ctx.register(ctx.stream('/OC /L1 BDC 60 300 100 5 re f EMC /OC /L2 BDC 60 320 100 5 re f EMC')));
  pdf.catalog.set(N('OCProperties'), ctx.obj({ OCGs: layers, D: { Order: layers, OFF: [layers[1]] } }));
  const file = ctx.register(ctx.stream('board,load\nDB1,40', { Type: 'EmbeddedFile' }));
  pdf.catalog.set(N('Names'), reg({ EmbeddedFiles: { Names: [hex('loads.csv'), reg({ Type: 'Filespec', F: S('loads.csv'), UF: hex('loads.csv'), EF: { F: file } })] }, Dests: { Names: [S('data'), [pages[2].ref, 'Fit']] } }));
  pdf.catalog.set(N('PageLabels'), reg({ Nums: [0, { P: S('E101') }, 1, { P: S('E102') }, 2, { P: S('E103') }] }));
  const top = ctx.nextRef(), marks = pages.slice(1).map(() => ctx.nextRef());
  marks.forEach((r, i) => ctx.assign(r, ctx.obj({ Title: hex(['Power', 'Data'][i]), Parent: top, Dest: i ? S('data') : [pages[1].ref, 'Fit'], ...(i ? { Prev: marks[0] } : { Next: marks[1] }) })));
  ctx.assign(top, ctx.obj({ Type: 'Outlines', First: marks[0], Last: marks[1], Count: 2 })); pdf.catalog.set(N('Outlines'), top);
} });
/** The same PDF saved once more by a program that only writes what is new at the end: here the list of what is in the file. */
const addedTo = async bytes => {
  const pdf = await L.PDFDocument.load(bytes, { updateMetadata: false }), info = pdf.context.trailerInfo, n = info.Root.objectNumber, old = new TextDecoder('latin1').decode(bytes);
  const at = bytes.length + 1, body = `\n${n} 0 obj\n${pdf.catalog.toString()}\nendobj\n`, x = bytes.length + body.length;
  const more = `${body}xref\n0 1\n0000000000 65535 f \n${n} 1\n${String(at).padStart(10, '0')} 00000 n \ntrailer\n<< /Size ${pdf.context.largestObjectNumber + 1} /Root ${n} 0 R /ID ${info.ID} /Prev ${/startxref\s+(\d+)\s+%%EOF\s*$/.exec(old)[1]} >>\nstartxref\n${x}\n%%EOF\n`;
  return Uint8Array.from([...bytes, ...new TextEncoder().encode(more)]);
};
/** What another reader (pdf.js) finds in a PDF, page by page and as a whole. */
const contents = async (bytes, password) => {
  const pdf = await app.loadPdfjs(bytes, password), pages = [];
  for (let i = 1; i <= pdf.numPages; i++) pages.push((await (await pdf.getPage(i)).getTextContent()).items.map(t => t.str).join(' ').trim());
  const marks = []; for (const m of (await pdf.getOutline()) || []) { const d = typeof m.dest === 'string' ? await pdf.getDestination(m.dest) : m.dest; marks.push(`${m.title} ${d ? await pdf.getPageIndex(d[0]).then(p => p + 1, () => 'nowhere') : 'nowhere'}`); }
  const lay = await pdf.getOptionalContentConfig(), names = []; for (const [, g] of lay) names.push(`${g.name}${g.visible ? '' : ' off'}`);
  const list = m => (m ? [...m.values()].flat() : []), files = [], fields = list(await pdf.getFieldObjects());
  for (const [id, a] of (await pdf.getAttachments()) || []) files.push(`${a.filename} ${new TextDecoder().decode(await pdf.getAttachmentContent(id)).replace('\n', ' / ')}`);
  const out = { pages, labels: await pdf.getPageLabels(), marks, layers: names, form: fields.filter(f => f.type === 'text').map(f => `${f.name}: ${f.value}`), files };
  app.closePdf(pdf); return out;
};
/** Is anything of the first sheet still in the file, seen or not? */
const secrets = async (bytes, password) => {
  const pdf = await loadDoc(L, bytes, password), found = [];
  for (const [, o] of pdf.context.enumerateIndirectObjects()) if (o instanceof L.PDFRawStream) { let t = ''; try { t = new TextDecoder('latin1').decode(L.decodePDFRawStream(o).decode()); } catch { t = new TextDecoder('latin1').decode(o.contents); } const m = /SECRET \w+/.exec(t); if (m) found.push(m[0]); }
  return found.sort().join(', ') || 'nothing';
};
const done = async f => { const was = app.doc.bytes; f(); await until(() => app.doc.bytes !== was); await idle(); };
await part('the page tools', async () => {
  const base = await full(), raw = await base.save(plain), kinds = { 'an ordinary PDF': raw, 'a compressed one': await base.save(), 'one that was added to': await addedTo(raw) };
  { const pdf = await full(); pdf.encrypt({ ownerPassword: 'owner-example', permissions: { modifying: true, copying: true, printing: 'highResolution' } }); kinds['a locked one'] = await pdf.save(); }
  const rest = { layers: ['Lighting', 'Power off'], form: ['checked.by: J. Example'], files: ['loads.csv board,load / DB1,40'] }, two = ['E102 POWER', 'E103 DATA'], text = o => JSON.stringify(o);
  const want = { turn: { pages: ['SECRET PRICES', ...two], labels: ['E101', 'E102', 'E103'], marks: ['Power 2', 'Data 3'], ...rest }, remove: { pages: two, labels: ['E102', 'E103'], marks: ['Power 1', 'Data 2'], ...rest } };
  for (const [what, bytes] of Object.entries(kinds)) {
    await wipe(); await open('SET.pdf', bytes);
    const was = await contents(app.doc.bytes, app.doc.password); if (text(was) !== text(want.turn)) { ok(false, `${what}: not what this test thinks it made: ${text(was)}`); continue; }
    await app.goPage(2); await done(() => app.pagesTool.turn(1)); const turned = await contents(app.doc.bytes, app.doc.password);
    ok(text(turned) === text(want.turn), `${what}, a page turned: form, bookmarks, layers, the attached file and the page labels are all there${text(turned) === text(want.turn) ? '' : `: ${text(turned)}`}`);
    given = null; window.prompt = () => '2, 3'; app.pagesTool.extract(); await until(() => given); await idle(); window.prompt = ask0;
    const out = await contents(given), left = await secrets(given);
    ok(text(out) === text(want.remove) && left === 'nothing', `  two sheets pulled out: all of theirs is there, and of the first sheet ${left}${text(out) === text(want.remove) ? '' : `: ${text(out)}`}`);
    await app.goPage(0); await done(() => app.pagesTool.remove()); const now = await contents(app.doc.bytes, app.doc.password), still = await secrets(app.doc.bytes, app.doc.password);
    ok(text(now) === text(want.remove) && still === 'nothing', `  the first sheet deleted: the same, and of it ${still}${text(now) === text(want.remove) ? '' : `: ${text(now)}`}`);
  }
});

// ---- the page tools, with something in the file that cannot be read, and with a lock on it ------------------------
await part('the page tools, odd files', async () => {
  /** How dark a sheet is where its title block is, as another reader (pdf.js) draws it. */
  const dark = async (b, n) => { const pdf = await app.loadPdfjs(b.slice()), p = await pdf.getPage(n), v = p.getViewport({ scale: 0.5 }), x = new OffscreenCanvas(v.width, v.height).getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, v.width, v.height); await p.render({ canvasContext: x, viewport: v }).promise; app.closePdf(pdf); const d = x.getImageData(40, 320, 200, 60).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) k++; return k; };
  // The list of what the title block of E101 is drawn with has a slip in it (0.0.5). Viewers step over it, pdf-lib cannot read the list at all.
  for (const [slip, what] of [['0.0.5', 'an object that cannot be read'], ['1.5e-05', 'a number written as 1.5e-05']]) {
    const bytes = await (await make([[], [['E102', 60, 60]]], { more: (pdf, [p], ctx) => {
      const image = ctx.register(ctx.stream('\x10', { Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, ColorSpace: 'DeviceGray', BitsPerComponent: 8 })), list = ctx.register(L.PDFInvalidObject.of(new TextEncoder().encode(`<< /XObject << /P ${image} >> /Slip ${slip} >>`)));
      p.node.Resources().set(N('XObject'), ctx.obj({ T: ctx.register(ctx.stream('q 300 0 0 100 100 50 cm /P Do Q', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 600, 800], Resources: list })) })); p.node.set(N('Contents'), ctx.register(ctx.stream('q /T Do Q')));
    } })).save(plain);
    await wipe(); await open('SET.pdf', bytes); const was = await dark(app.doc.bytes, 1); await app.goPage(1); await done(() => app.pagesTool.turn(1)); const now = await dark(app.doc.bytes, 1);
    ok(was > 4000 && now === was, `${what} in the title block of E101, the other sheet turned: the title block is still there (${was} dark dots, then ${now})`);
  }
  for (const algorithm of ['AES-256', 'AES-128']) {
    const pdf = await make([[['E101', 60, 60]], [['E102', 60, 60]], [['E103', 60, 60]]]); pdf.encrypt({ ownerPassword: 'owner-example', algorithm, permissions: { printing: 'highResolution' } });
    await wipe(); await open('LOCKED.pdf', await pdf.save()); await draw('rect', 100, 200); const out = await app.buildPdf({});
    await wipe(); await open('LOCKED.pdf', out); const had = app.markups.length; await draw('rect', 100, 300); const twice = await contents(await app.buildPdf({})).then(c => c.pages.join(), e => e.message);
    ok(had === 1 && twice === 'E101,E102,E103', `locked with ${algorithm}, marked up, saved and opened on another device: ${had} of 1 markups; saved there as well, the sheets are ${twice}`);
  }
});

// ---- a PDF added at the end ------------------------------------------------------------------------------------
const give = (picker, pdf, name) => T.choose(picker, URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' })), name, 'application/pdf');
await part('Add a PDF', async () => {
  // The other PDF: a box of mine grouped with a colleague's square, and a square that is in no group.
  const theirs = await make([[['E201', 60, 60]]], { id: 'cd', more: (pdf, [p]) => { for (const [i, x] of [[1, 100], [2, 400]]) note(pdf, p, { Subtype: 'Square', NM: S(`SQUARE${i}XXXXXXXXX`), Rect: [x, 300, x + 60, 340] }); } });
  await wipe(); await open('E201.pdf', await theirs.save()); const m = await draw('rect', 300, 200), one = app.markups.find(x => Math.round(x.rect.x) === 101);
  m.group = one.group = 'g1'; app.changed(); const pdf = await app.buildPdf({});
  await wipe(); await open('SET.pdf', await (await make([[['E101', 60, 60]]])).save()); await done(() => give('file-merge', pdf, 'E201.pdf'));
  const on = app.markups.filter(x => x.page === 1), tied = on.filter(x => x.group), said = on.map(x => `${x.type} at ${Math.round(x.rect.x)}: ${x.group ? 'grouped' : 'alone'}`).sort().join(', ');
  ok(on.length === 3 && tied.length === 2 && tied[0].group === tied[1].group, `mine and theirs that were one group still are (${said})`);
  const again = await importPdf(L, await app.buildPdf({})), all = [...again.markups, ...again.foreign.markups].filter(x => x.group);
  ok(all.length === 2 && all[0].group === all[1].group, 'in the saved file too');
});

// ---- a symbol this device has never seen --------------------------------------------------------------------------
await part('a symbol from elsewhere', async () => {
  // Placed on one device, put into another PDF by another program, which takes the page and not what the file says about its symbols.
  await wipe(); await open('E101.pdf', await (await make([[['E101', 60, 60]]])).save());
  await app.assets.put({ id: 'aEXAMPLEDISC', kind: 'vec', w: 20, h: 20, items: [{ t: 'path', d: [['M', 0, 0], ['L', 20, 0], ['L', 20, 20], ['L', 0, 20], ['Z']], fill: '#111111' }] });
  app.markups.push({ id: 'mEXAMPLEDISC0001', page: 0, k: 1, type: 'stamp', sym: 'aEXAMPLEDISC', name: 'Disc', rect: { x: 300, y: 300, w: 40, h: 40 }, nw: 20, nh: 20, rot: 0, tint: null, opacity: 1 }); app.changed();
  const from = await L.PDFDocument.load(await app.buildPdf({})), to = await L.PDFDocument.create(); for (const p of await to.copyPages(from, [0])) to.addPage(p); const pdf = await to.save();
  await wipe(); await store.deleteAssets(['aEXAMPLEDISC']);
  const dots = async b => { const doc = await app.loadPdfjs(b.slice()), p = await doc.getPage(1), v = p.getViewport({ scale: 1 }), c = new OffscreenCanvas(v.width, v.height), x = c.getContext('2d'); await p.render({ canvasContext: x, viewport: v }).promise; app.closePdf(doc); const d = x.getImageData(302, 302, 36, 36).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128 && d[i + 3] > 128) n++; return n; };
  ok(await dots(pdf) > 1000, 'the symbol is drawn in the file'); await open('elsewhere.pdf', pdf); await T.wait(300);
  const known = new Set(await store.assetKeys()), out = await app.buildPdf({}).catch(e => e.message);
  ok(app.markups.length === 1 && app.markups.every(m => m.type !== 'stamp' || known.has(m.sym)), `a symbol that is not on this device is not taken for one that is (${app.markups.map(m => m.type)})`);
  ok(typeof out !== 'string' && await dots(out) > 1000, 'and it is still drawn when the file has been saved here');
});

// ---- markups going to another PDF ------------------------------------------------------------------------------------
await part('markups going to another PDF', async () => {
  const sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ')), press = async label => { const b = [...$('sheet').querySelectorAll('button')].find(x => x.textContent.trim().startsWith(label)); if (!b) throw new Error(`no button "${label}" in "${sheet().slice(0, 120)}"`); b.click(); await T.wait(60); };
  const R = 100 * PT, rooms = Array.from({ length: 18 }, (_, i) => [`ROOM ${i + 1}`, 200 + (i % 6) * 200, 300 + Math.floor(i / 6) * 160, 12]);
  /** A1 sheets with a title block, each set with an ID of its own; `tag` is a large tag on the board of that floor. */
  let nth = 16;
  const set = async (list, more) => (await make(list.map(([no, tag]) => [['EXAMPLE ENGINEERS', 1990, 1300], ['SCALE', 1990, 1530, 9], ['1:100 @ A1', 2036, 1530, 12], [no, 2150, 1615], ...rooms, ...(tag ? [[tag, 1700, 260, 30]] : [])]), { id: (++nth).toString(16), size: [2384, 1684], more })).save(plain);
  const bring = async (name, pdf) => { await app.saveNow(); await give('carry-file', pdf, name); await until(() => sheet() && $('busy').hidden); return sheet(); }, over = async () => { await press('Bring over'); await until(() => app.carry.active && $('busy').hidden); await T.wait(100); };
  const cloud = () => draw('cloud', 600, 500, 800, 600), store1 = async name => { await app.openStored((await store.listDocs()).find(d => d.name === name).id); await T.wait(100); };
  answers(false);

  const four = await set([['E101'], ['E102'], ['E103'], ['E104']]), two = await set([['E102']]);
  await wipe(); await open('SET.pdf', four); await done(() => app.pagesTool.remove()); await draw('rect', 300, 900, 500, 1000); await app.saveNow();
  await open('two.pdf', two); await cloud(); await bring('SET.pdf', four); await over();
  const at = app.markups.find(m => m.type === 'cloud').page; await until(() => /^E10/.test(app.sheets.nameOf(at)), 4000);
  ok(app.doc.pageCount === 3 && /^E102/.test(app.sheets.nameOf(at)), `to a set on this device that has lost its first sheet: the markup on E102 is on ${app.sheets.nameOf(at)}`);

  await wipe(); await open('a.pdf', await set([['E101']])); app.setScale(R, false); await cloud(); await bring('b.pdf', await set([['E101']])); await over();
  const had = [app.markups.length, app.scales.label(0)].join(); app.undo(); await T.wait(60); const gone = [app.markups.length, app.scales.label(0)].join(); app.redo(); await T.wait(60);
  ok(had === '1,1:100' && gone === '0,not set' && [app.markups.length, app.scales.label(0)].join() === had, `Undo takes the scale that came along as well as the markups, Redo brings back both (${had}; ${gone})`);

  await wipe(); await open('two.pdf', await set([['2134-E101', 'DB1'], ['2134-E102', 'DB2']])); await cloud(); await bring('two-b.pdf', await set([['2134-E100', 'DB1'], ['2134-E101', 'DB2']]));
  ok(document.querySelector('.carry-row select').value === '1', 'the markup on E101 goes to E101, not to the sheet that shows the same board'); app.ui.closeSheet();

  // The same name, the same length and the same ID, and not the same file: a word in it is another one.
  const first = await set([['E102']], (pdf, [p]) => note(pdf, p, { Subtype: 'Square', NM: S('SQUAREXXXXXXXXXX'), Rect: [400, 900, 500, 980], Contents: S('FIRST') })), other = first.slice();
  other.set(new TextEncoder().encode('(OTHER)'), new TextDecoder('latin1').decode(first).indexOf('(FIRST)'));
  await wipe(); await open('SET.pdf', first); await app.saveNow(); await open('two.pdf', two); await cloud(); const says = await bring('SET.pdf', other);
  ok(/already on this device/.test(says), `another file of the same size is not taken for the one that is here: "${says.slice(0, 60)}"`);
  if (/already on this device/.test(says)) { await press('Open it as'); await until(() => /Bring markups/.test(sheet())); } await over();
  ok(app.markups.some(m => m.says === 'OTHER'), `and the file that was picked is the one that is used (${app.markups.map(m => m.says).filter(Boolean)})`);

  // Brought over by the version before this one, which did not write down where a markup came from.
  await wipe(); await open('one.pdf', await set([['E101']])); await cloud(); await bring('SET.pdf', four); await over(); for (const p of Object.values(app.doc.carried.place)) delete p.from; app.carry.stop(); await app.saveNow();
  await open('two.pdf', two); await cloud(); await bring('SET.pdf', four); await over(); app.carry.stop(); await app.saveNow(); await store1('one.pdf');
  ok(/brought over before/.test(await bring('SET.pdf', four)), 'markups that an older version brought over are recognised, after another drawing\'s have come as well');
  app.ui.closeSheet(); await shot(tag);
});
Object.assign(app.ui, ui0); window.prompt = ask0; app.setTool('select'); await wipe();
ok(!window.__errs.length, `no errors on the way${window.__errs.length ? `: ${window.__errs.join(' | ').slice(0, 300)}` : ''}`);
