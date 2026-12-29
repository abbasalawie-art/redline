// Closing the Windows program while PDFs lack the last markups: asked once, in one box that names them. This is the page's half of it (js/desktop.js), with the
// program played by this script: what it is told is noted, and what it says is said here. The real program does the same in tests/desktop-test.ps1.
// The files are real ones, in the browser's own folder. Every drawing and name in here is invented.
//   node tests/drive.mjs tests/features/closing-program.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), { initDesktop } = await import('/js/desktop.js'), $ = id => document.getElementById(id), L = app.PDFLib;
const { pc, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `closing-program-${app.look.name}${dark ? '-dark' : ''}`;
if (!app.files.canPick) { log('left out: this browser writes into no files'); return; }
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const press = async e => { if (pc) await hand.click(e); else await hand.tap(e); await T.wait(60); };
const sheet = () => ($('sheet').hidden || !app.ui.boxOpen() ? '' : $('sheet').innerText.replace(/\s+/g, ' ').trim()), buttons = () => [...$('sheet').querySelectorAll('.row button')].map(b => b.textContent.trim());
const button = words => [...$('sheet').querySelectorAll('.row button')].find(b => b.textContent.trim() === words);
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closeSheet({ soft: true }); app.menu.close(); await T.wait(60); } };

const dir = await navigator.storage.getDirectory(), proto = FileSystemFileHandle.prototype, make = proto.createWritable;
const made = async (word, pages = 1) => { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); for (let i = 0; i < pages; i++) d.addPage([842, 595]).drawText(`${word} ${i + 1}`, { x: 60, y: 505, size: 40, font: f }); return d.save(); };
const write = async (h, bytes) => { const w = await make.call(h); await w.write(bytes); await w.close(); return h; };
const put = async (name, bytes) => write(await dir.getFileHandle(name, { create: true }), bytes);
const inFile = async h => { try { const a = (await L.PDFDocument.load(new Uint8Array(await (await h.getFile()).arrayBuffer()))).getPage(0).node.Annots(); return a ? a.size() : 0; } catch { return 'being written'; } };
const draw = async x => { app.setTool('rect'); T.drag(x, 150, x + 60, 200); await T.wait(60); app.setTool('select'); };
const idOf = name => app.tabs.list.find(t => t.name === name).id, current = () => (app.doc ? app.doc.name : 'none');
const show = async name => { app.tabs.show(idOf(name)); await until(() => current() === name); await ready(); };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); app.ui.closeSheet(); };
const A = 'E401 Power.pdf', B = 'E402 Data.pdf', C = 'E403 Fire.pdf';
/** Three from files, two of them with a markup that is not in the file; the third is in view, or `view`. */
const three = async (view = C) => {
  await wipe(); const hs = {};
  for (const n of [A, B, C]) { hs[n] = await put(n, await made(n.slice(5, -4))); await app.files.openHandle(hs[n]); await ready(); if (n !== C) await draw(150); }
  await show(view); return hs;
};

// The program: what it hears, and what it says.
const heard = [], ears = []; let n = 0;
Object.defineProperty(window, 'chrome', { configurable: true, value: { ...window.chrome, webview: { postMessage: m => heard.push(m), addEventListener: (type, f) => ears.push(f) } } });
window.redlineProgram = { version: app.version }; initDesktop(app);
const tell = (data, more = []) => { for (const f of ears) f({ data, additionalObjects: more }); }, answers = () => heard.filter(m => ['kept', 'asking', 'stay'].includes(m.type));
const cross = async ({ ask = true } = {}) => { heard.length = 0; tell({ type: 'closing', id: ++n, ...(ask && { ask }) }); await until(() => answers().length); await T.wait(120); return n; };
const last = () => answers().at(-1) || {}, is = (type, id) => { const m = last(); return m.type === type && m.id === id; }, said = () => JSON.stringify(answers());

await part('nothing to ask', async () => {
  const hs = await three(); let id = await cross({ ask: false });
  ok(is('kept', id) && last().ok === true && answers().length === 1 && !sheet(), `a program that cannot wait, Windows shutting down, a setup: answered at once, without a question (${said()})`);
  await wipe(); await app.files.openHandle(hs[C]); await ready(); await app.openBytes('E404 Site.pdf', await made('Site')); await ready(); await draw(150);
  id = await cross(); ok(is('kept', id) && last().ok === true && !sheet(), `changes only in one that never had a file: nothing to ask (${said()})`);
  await app.files.openHandle(hs[A]); await ready(); await draw(150); await app.tabs.close(app.doc.id); await ready(); id = await cross();
  ok(is('kept', id) && !sheet(), `one that was closed before has been told of then (${said()})`);
});

await part('one box for all of them', async () => {
  const hs = await three(); if (pc) { app.ui.togglePanel('files'); await T.wait(200); } let id = await cross();
  ok(is('asking', id) && /^Save before closing\?/.test(sheet()), `it says that it is asking, and asks (${said()})`);
  ok(sheet().includes(`These PDFs do not have the last markups yet: ${A}, ${B}.`) && !sheet().includes(C), `both are named, and only they (${sheet()})`); ok(buttons().join() === 'Save all,Close without saving,Go back', `three answers (${buttons()})`);
  await shot(`${tag}-two`);
  const at = buttons().map(b => button(b).getBoundingClientRect()); ok(at.every(r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && (pc || r.height >= 44)), 'all on the screen, and large enough');
  await press(button('Go back')); await until(() => is('stay', id)); ok(is('stay', id) && !sheet() && current() === C && app.tabs.list.length === 3, `Go back: the window stays, all as it was (${said()})`); if (pc) ok(app.ui.panel === 'files', `the panel beside the drawing too (${app.ui.panel})`);
  id = await cross(); await hand.key('Escape'); await until(() => is('stay', id)); ok(is('stay', id), 'so does Esc');
  id = await cross(); await press(button('Close without saving')); await until(() => is('kept', id)); ok(is('kept', id) && last().ok === true && await inFile(hs[A]) === 0 && await inFile(hs[B]) === 0, `Close without saving: it may close, the files are as they were (${said()})`);
  ok((await store.listDocs()).filter(d => d.markups.length === 1 && d.dirty).length === 2, 'and the markups are in Redline');
  id = await cross(); await press(button('Save all')); await until(() => is('kept', id)); ok(is('kept', id) && last().ok === true && await inFile(hs[A]) === 1 && await inFile(hs[B]) === 1 && await inFile(hs[C]) === 0, `Save all: each in its own file, and then it may close (${await inFile(hs[A])}, ${await inFile(hs[B])}; ${said()})`);
  ok(app.prefs.lastDoc === idOf(C) && store.loadPrefs().lastDoc === idOf(C) && (await store.listDocs()).every(d => !d.dirty), 'the drawing that was in view is the one of the next start');
  id = await cross(); ok(is('kept', id) && !sheet(), 'after that there is nothing to ask');
});

await part('one', async () => {
  const [h] = [await put(A, await made('Power'))]; await wipe(); await app.files.openHandle(h); await ready(); app.setTool('text'); T.tap(300, 300); await until(() => app.editing); const box = document.activeElement; box.value = 'Half a sentence'; box.dispatchEvent(new Event('input', { bubbles: true }));
  const id = await cross(); ok(is('asking', id) && sheet().includes(`${A} does not have the last markups yet.`) && buttons()[0] === 'Save', `a text that is being typed counts; one drawing: "Save" (${sheet()})`); await shot(`${tag}-one`);
  await press(button('Save')); await until(() => is('kept', id)); ok(is('kept', id) && await inFile(h) === 1, `saved (${await inFile(h)})`);
});

// ---- while the question is up -----------------------------------------------------------------------------------------
await part('the cross once more', async () => {
  const hs = await three(); const first = await cross(), again = await cross();
  ok(again !== first && is('asking', again) && !last().working && buttons().length === 3, `pressed again: the page says that it is still asking, and there is one box (${said()})`);
  await press(button('Close without saving')); await until(() => is('kept', again)); ok(is('kept', again), 'its answer is for the last time that was asked'); ok(await inFile(hs[A]) === 0, 'nothing written');
});
await part('somebody who cannot wait', async () => {
  const hs = await three(); await cross(); heard.length = 0; tell({ type: 'closing', id: ++n }); await until(() => is('kept', n)); await T.wait(300);
  ok(is('kept', n) && last().ok === true && answers().length === 1 && !sheet(), `Windows shuts down behind the box: it goes, and all is kept (${said()})`); ok(await inFile(hs[A]) === 0 && app.tabs.list.length === 3, 'no file is touched');
});
await part('files to open', async () => {
  const hs = await three(), h = await put('E405 New.pdf', await made('New')); await cross(); heard.length = 0; tell({ type: 'open', refused: [] }, [h]); await until(() => current() === 'E405 New.pdf'); await ready();
  ok(current() === 'E405 New.pdf' && !sheet() && !answers().length && app.tabs.list.length === 4, `another PDF comes by Open with: the question goes and it opens (${current()}; ${said()})`); ok(await inFile(hs[A]) === 0, 'nothing is saved by that');
});

// ---- Save all, and what may come between --------------------------------------------------------------------------------
await part('changed meanwhile', async () => {
  const hs = await three(); await T.wait(1050); const theirs = await made('By a colleague'); await write(hs[B], theirs); const id = await cross(); await press(button('Save all')); await until(() => /has changed/.test(sheet()));
  ok(/has changed since you opened it/.test(sheet()) && current() === B && answers().length === 1, `one was changed by somebody else: that is asked over that drawing (${sheet().slice(0, 50)})`);
  await press(button('Cancel')); await until(() => is('stay', id)); await T.wait(200); ok(is('stay', id) && current() === B && app.doc.dirty && (await hs[B].getFile()).size === theirs.length, `Cancel: the window stays, with that drawing in view (${current()})`); ok(await inFile(hs[A]) === 1, 'what was saved before it is saved');
});
await part('locked', async () => {
  const hs = await three(A), say = console.error; proto.createWritable = async function (...a) { if (this.name === B) throw new DOMException('locked', 'NoModificationAllowedError'); return make.apply(this, a); }; console.error = () => {}; const id = await cross();
  try { await press(button('Save all')); await until(() => is('stay', id)); } finally { proto.createWritable = make; console.error = say; }
  ok(is('stay', id) && /That did not save/.test(sheet()) && current() === B && await inFile(hs[A]) === 1, `Revu has one of them open: it says so, and the window stays (${sheet().slice(0, 50)})`);
});
await part('no hurry', async () => {
  // A server that takes its time: the second file is not begun once nobody waits for it any more.
  const hs = await three(A); let go = null; proto.createWritable = async function (...a) { await new Promise(r => { go = r; }); return make.apply(this, a); }; let id = await cross();
  try {
    await press(button('Save all')); await until(() => go); id = await cross(); ok(is('asking', id) && last().working === true && !sheet(), `the cross again while a file is being written: it says that it is working (${said()})`);
    heard.length = 0; tell({ type: 'closing', id: ++n }); await T.wait(200); ok(!answers().length, 'Windows shuts down meanwhile: the file that is being written is written to its end'); const first = go; go = null; first(); await until(() => is('kept', n)); await T.wait(300);
    ok(is('kept', n) && last().ok === true && answers().length === 1 && go === null, `and then all is kept, without the next (${said()})`);
  } finally { proto.createWritable = make; if (go) go(); }
  ok(await inFile(hs[A]) === 1 && await inFile(hs[B]) === 0, `(${await inFile(hs[A])}, ${await inFile(hs[B])})`);
});
await part('exported with an overlay that is not lined up, or not in it', async () => {
  await three(A); const ov = app.overlay, { deliver } = app.ui, own = { ui: { ...app.ui }, desktop: app.desktop }; (await import('/js/dialogs.js')).initDialogs(own); app.ui.deliver = own.ui.deliver;          // the app's own, which the harness puts another in place of
  let uri = ''; const caught = e => { if (e.target.download) { e.preventDefault(); uri = e.target.href; } }, toast = () => ($('toast').hidden ? '' : $('toast').innerText.replace(/\s+/g, ' ').trim());
  const send = async () => { uri = ''; app.ui.exportSheet(); await until(() => /With the overlay/.test($('sheet').innerText)); await press([...$('sheet').querySelectorAll('.choice')].find(b => /^With the overlay/.test(b.textContent))); await until(() => uri); $('toast').hidden = true; tell({ type: 'saved', uri, name: 'Copy.pdf' }); await T.wait(60); return toast(); };
  window.addEventListener('click', caught, true);
  try {
    await ov.add('Example architect.pdf', await made('Power')); await ov.idle(); const at = { page: 0, w: 842, h: 595, turn: 0, s: 1, dx: 0, dy: 0, by: 'hand' }, l = ov.layers()[0], [name] = [app.sheets.nameOf(0)];
    l.pages = { 0: { ...at, met: true } }; const good = await send(); ok(good === 'Saved to Copy.pdf', `lined up: ${good}`);
    l.pages = { 0: { ...at, met: false } }; const off = await send(); ok(off === `Saved to Copy.pdf. On ${name} it is not lined up.`, `not lined up: ${off}`); await shot(`${tag}-export`);
    l.pages = { 0: { ...at, met: true } }; await store.dropFile(l.key, () => false); const none = await send(); ok(/^Saved to Copy\.pdf\. Example architect would not open and is not in it\.$/.test(none), `not in it: ${none}`);
  } finally { window.removeEventListener('click', caught, true); app.ui.deliver = deliver; app.ui.closeSheet({ soft: true }); }
});
await part('started again with the same files', async () => {
  // The web engine gives no link back for a file under AppData, such as a PDF opened from a mail: the one that was stored never answers. The program hands the files over anew.
  const hs = await three(B); await app.saveNow(); app.savePrefs(); await T.wait(100);
  for (const k of Object.keys(localStorage)) { const v = JSON.parse(localStorage[k] || 'null'); if (v && v.lastDoc) localStorage[k] = JSON.stringify({ ...v, lastDoc: null }); }          // which one was in view did not get to the disk: the start page, with the tabs
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:999'; f.src = '/'; document.body.append(f);
  try {
    const W = () => f.contentWindow, R = () => W() && W().redline, lacking = async () => (await R().tabs.lacking()).map(t => t.name).sort().join();
    for (let i = 0; i < 4000 && !(W().location.pathname === '/' && W().FileSystemFileHandle && W().document.head); i++) await new Promise(r => setTimeout(r, 1));
    W().FileSystemFileHandle.prototype.queryPermission = () => new Promise(() => {});          // those of its own store; the ones handed over are this window's
    { const later = W().setTimeout.bind(W()); W().setTimeout = (f, ms, ...a) => later(f, ms === 1500 ? 5000 : ms, ...a); }          // given up only after both have been opened, as on a busy PC
    await until(() => R() && R().tabs && R().files && !!R().started); await R().started; for (const n of [A, B]) await R().files.openHandle(hs[n]);
    await until(() => R().doc && R().doc.name === B); await T.wait(5200); const l = await lacking(); ok(l === [A, B].join(), `both are open from their files again, and both are asked about at the end (${l})`);
    await R().files.openAll([A, C].map(n => ({ name: n, handle: hs[n] }))); await T.wait(300); ok(R().doc.name === A, 'two at once: the first is in view');
    R().tabs.show(R().tabs.list.find(t => t.name === C).id); await until(() => R().doc && R().doc.name === C, 6000); await T.wait(200); ok(!!R().doc.handle, 'one that was opened behind another is still open from its file when it comes into view');
  } finally { f.remove(); }
});
await part('in the browser', async () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); ok(!e.defaultPrevented && !window.onbeforeunload, 'closing the window of a browser asks nothing'); });

app.desktop = null; await wipe(); for await (const f of dir.keys()) await dir.removeEntry(f);
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
