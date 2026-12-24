// A shared PDF with an overlay in it, on a device that has not got the overlay: no room for it, its PDF gone from the store, a password nobody gives,
// an error while it was read. Save must not take it out of the file unasked: it is gone for everybody else who opens that. The files are real ones, in
// the browser's own folder, and every drawing is invented (tests/overlay-pair.js).
//   node tests/drive.mjs tests/features/overlay-save.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), P = await import('/tests/overlay-pair.js'), { loadDoc } = await import('/js/pdf-export.js'), $ = id => document.getElementById(id), L = app.PDFLib, ov = app.overlay, box = $('sheet');
const tag = `overlay-save-${app.look.name}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(80); };
const go = async i => { await app.goPage(i); await ready(); await ov.idle(); await T.wait(150); };
const words = () => ($('overbar').querySelector('.over-said') || {}).textContent || '', toast = () => ($('toast').hidden ? '' : $('toast').textContent), asks = () => (box.hidden ? '' : box.innerText.replace(/\s+/g, ' ').trim());
const answer = async t => { [...box.querySelectorAll('button')].find(b => b.textContent === t).click(); await T.wait(60); };
const overKeys = async () => (await store.fileKeys()).filter(k => String(k).startsWith('over.'));
const wipe = async () => { app.ui.closeSheet({ soft: true }); for (const d of await store.listDocs()) await app.removeStored(d.id); for (const k of await overKeys()) await store.dropFile(k, () => false); await T.wait(120); };
const part = async (what, fn) => { log('## ' + what); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closePop(); app.ui.closeSheet({ soft: true }); } };
const dir = await navigator.storage.getDirectory(), put = async (name, bytes) => { const h = await dir.getFileHandle(name, { create: true }), w = await h.createWritable(); await w.write(bytes); await w.close(); return h; };
const bytesOf = async h => new Uint8Array(await (await h.getFile()).arrayBuffer());
/** Pages in all, those with an overlay, markups. */
const inIt = async b => { const d = await loadDoc(L, b instanceof Uint8Array ? b : await bytesOf(b)), N = L.PDFName.of, all = d.getPages(); return `${all.length} pages, ${all.filter(p => p.node.get(N('RedlineOver'))).length} with an overlay, ${all.reduce((n, p) => n + (p.node.Annots() ? p.node.Annots().size() : 0), 0)} markups`; };
const draw = async () => { app.pushUndo(); app.markups.push({ id: `B${app.markups.length}`, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 100 + 90 * app.markups.length, y: 100, w: 60, h: 40 } }); app.changed(); await T.wait(40); };
/** The device is full for overlays, or reads them badly, while `fn` runs. */
const put0 = IDBObjectStore.prototype.put, failing = async (name, fn) => { IDBObjectStore.prototype.put = function (v, k) { if (String(k).startsWith('over.')) throw new DOMException('x', name); return put0.call(this, v, k); }; const { warn } = console; console.warn = () => {}; try { return await fn(); } finally { IDBObjectStore.prototype.put = put0; console.warn = warn; } };
T.snaps(false);

await wipe(); await app.openBytes('Example lighting.pdf', await P.elec(L)); await ready(); await go(1); await ov.add('Example architect.pdf', await P.arch(L)); await ov.idle(); await until(() => ov.placeOf(ov.layers()[0]));
const SHARED = (await ov.build()).bytes, WITH = '4 pages, 1 with an overlay', OUT = '3 pages, 0 with an overlay'; ok((await inIt(SHARED)).startsWith(WITH), `the shared PDF: ${await inIt(SHARED)}`);

await part('no room for it when the file is opened', async () => {
  await wipe(); await failing('QuotaExceededError', async () => { await app.openBytes('Shared.pdf', SHARED.slice()); await ready(); });
  ok(/^There was no room on this device for the overlay in it: that is only in the file/.test(toast()) && !ov.layers().length && app.doc.pageCount === 3, `it is said: ${toast()}`);
  app.ui.exportSheet(); await T.wait(60); ok(/The overlay is not in the file\./.test(asks()), 'and the Export box says that a copy goes without it'); await shot(`${tag}-export`); app.ui.closeSheet();
  ok((await app.saveNow()) && (await store.getDoc(app.doc.id)).overIn.join() === 'Example architect.pdf', 'it is kept with the drawing that its file has one');
  // With room again the file is simply opened once more.
  await app.openBytes('Shared.pdf', SHARED.slice()); await ready(); await go(1); ok(ov.layers().length === 1 && !app.doc.overIn && await until(() => ov.pics.ready(ov.layers()[0])), `opened once more with room: the overlay is there (${words()})`); ok((await store.listDocs()).length === 1 && toast() === 'Opened again, with the overlay that was missing here', `in the place of the one that was here (${toast()})`);
  await failing('DataError', async () => { await wipe(); await app.openBytes('Shared.pdf', SHARED.slice()); await ready(); }); ok(/^The overlay in it would not open here: that is only in the file/.test(toast()), `any other error: ${toast()}`);
});

if (!app.files.canPick || !app.look.pc) { await wipe(); log('the rest left out: files are written back on a PC only'); return; }

const pick0 = window.showSaveFilePicker; let where = null; window.showSaveFilePicker = async () => { if (!where) throw new DOMException('x', 'AbortError'); return where; };
/** Save asks; Cancel, a new file and without are all as they say. `ask`: how the question reads. */
const asked = async (h, ask) => {
  const was = await inIt(h); await draw(); let done = false; const save = app.files.save().then(r => { done = true; return r; }); await until(() => done || asks());
  ok(!done && ask.test(asks()), `Save asks: ${asks()}`); ok(await inIt(h) === was, 'and nothing is written yet');
  if (done) return false;
  await answer('Cancel'); ok(!(await save) && await inIt(h) === was && app.doc.dirty, `Cancel leaves the file as it is (${await inIt(h)})`);
  // As a new file: the shared one keeps its overlay, and the new one is saved from then on without a question.
  const n = await put('New.pdf', new Uint8Array()); where = n; const two = app.files.save(); await until(asks); await answer('Save as a new file'); ok(await two && await inIt(h) === was && (await inIt(n)).startsWith(OUT), `as a new file: the shared one is as it was (${await inIt(h)}), the new one ${await inIt(n)}`); ok(/^Saved to New\.pdf\. The overlay is not in it: Example architect/.test(toast()), toast());
  await draw(); ok(await app.files.save() && !asks() && app.doc.handle.name === 'New.pdf', 'saved again: no question, there is none in it');
};
const shared = async (name, how = f => f()) => { await wipe(); const h = await put(name, SHARED); await how(async () => { await app.files.openHandle(h); await ready(); }); return h; };
/** Closed and opened again from the device, after `fn` has done something to the store. */
const again = async (page, fn) => { await app.saveNow(); const { id } = app.doc; await app.tabs.close(id); await T.wait(150); await fn(); await app.openStored(id); await ready(); if (app.doc.pageIndex !== page) await go(page); };
const lose = async () => { for (const k of await overKeys()) await store.dropFile(k, () => false); };

await part('no room for it, then Save', async () => {
  const h = await shared('Shared.pdf', f => failing('QuotaExceededError', f)); await shot(`${tag}-room`);
  await draw(); const save = app.files.save(); await until(asks, 6000); await shot(`${tag}-asks`); await answer('Cancel'); await save;
  await asked(h, /^Saving takes an overlay out of this file Shared\.pdf has Example architect over it, and Redline cannot get at that on this device\..* Save as a new file Save without the overlay Cancel$/);
  const g = await shared('Shared.pdf', f => failing('QuotaExceededError', f)); await draw(); const go2 = app.files.save(); await until(asks); await answer('Save without the overlay'); ok(await go2 && (await inIt(g)).startsWith(OUT) && !app.doc.dirty, `without: ${await inIt(g)}`); await draw(); ok(await app.files.save() && !asks(), 'and then it does not ask again');
  // The same file chosen under Save as is that file all the same.
  const s = await shared('Shared.pdf', f => failing('QuotaExceededError', f)); where = await dir.getFileHandle('Shared.pdf'); const as = app.files.save({ as: true }); await until(asks); ok(/^Saving takes an overlay/.test(asks()), 'Save as over the same file asks as well'); where = null; await answer('Save as a new file'); ok(!(await as) && (await inIt(s)).startsWith(WITH), 'and calling it off leaves that as it is');
  // What is saved when the program closes goes the same way.
  await draw(); const all = app.tabs.save([app.doc.id], { back: false }); await until(asks); ok(/^Saving takes an overlay/.test(asks()), 'Save all asks too'); await answer('Cancel'); ok(!(await all) && (await inIt(s)).startsWith(WITH), 'and the program stays open');
});
await part('its PDF has gone from this device, and its sheet was looked at', async () => {
  const h = await shared('Shared.pdf'); await go(1); ok(ov.layers().length === 1 && app.doc.over.filed, 'it came with the file'); await draw(); ok(await app.files.save() && (await inIt(h)).startsWith(WITH), `there it stays in without a word (${toast()})`);
  await again(1, lose); await until(() => /no longer/.test(words())); ok(/no longer on this device/.test(words()), words()); await asked(h, /^Saving takes an overlay out of this file/);
  // Chosen again it goes in again.
  await ov.add('Example architect.pdf', await P.arch(L), { instead: ov.layers()[0] }); await ov.idle(); await draw(); ok(await app.files.save() && (await inIt(app.doc.handle)).startsWith(WITH), `its PDF chosen again: Save puts it in again (${await inIt(app.doc.handle)})`);
});
await part('the same, and its sheet was never looked at', async () => { const h = await shared('Shared.pdf'); await go(0); await again(0, lose); ok(!ov.layers()[0].lost, 'nobody knows yet'); await asked(h, /^Saving takes an overlay out of this file/); });
await part('its PDF needs a password', async () => {
  const prompt = window.prompt, pdf = await loadDoc(L, await P.arch(L)); await pdf.flush(); pdf.encrypt({ algorithm: 'AES-128', ownerPassword: 'owner-example', userPassword: 'open-example', allowWeakCryptography: true }); const locked = await pdf.save(), says = []; let gives = null; window.prompt = t => { says.push(t); return gives; };
  // A locked PDF under the overlay, and a program that was started again: it does not know the password.
  const lock = async () => { for (const k of await overKeys()) await store.saveFile(k, locked.buffer.slice(locked.byteOffset, locked.byteOffset + locked.byteLength)); };
  try {
    const h = await shared('Shared.pdf'); await go(0); await again(0, lock); says.length = 0; gives = 'open-example'; await draw(); ok(await app.files.save() && !asks() && (await inIt(h)).startsWith(WITH), `given: it stays in the file (${await inIt(h)}; ${asks()})`); ok(says.length === 1 && says[0] === 'Example architect needs a password:', `asked once, by name: ${says}`);
    const g = await shared('Shared2.pdf'); await go(0); for (const k of await overKeys()) await store.dropFile(k, () => false); says.length = 0; gives = null; await app.saveNow(); const [l] = ov.layers(); l.key = 'over.other'; await store.saveFile(l.key, locked.buffer.slice(locked.byteOffset, locked.byteOffset + locked.byteLength)); await app.saveNow();
    await asked(g, /^Saving takes an overlay out of this file/); ok(says.length > 0, 'refused: after it was asked for'); says.length = 0; await draw(); await app.files.save(); ok(!says.length, 'and once the file is without it, not with every Save'); await shot(`${tag}-refused`);
  } finally { window.prompt = prompt; }
});
await part('it cannot be put together at all', async () => {
  const h = await shared('Shared.pdf'), { buildPdf } = app, { error } = console; console.error = () => {}; app.buildPdf = async () => { throw new Error('no'); }; await draw();
  try { ok(!(await app.files.save()), 'not saved'); } finally { app.buildPdf = buildPdf; console.error = error; } ok(/^That did not save Redline could not put the PDF together, so the file is as it was/.test(asks()) && !/another program/.test(asks()), `and no other program is blamed: ${asks()}`); app.ui.closeSheet(); ok((await inIt(h)).startsWith(WITH), 'the file is as it was');
});
window.showSaveFilePicker = pick0; await wipe(); for (const n of ['Shared.pdf', 'Shared2.pdf', 'New.pdf']) await dir.removeEntry(n).catch(() => {});
