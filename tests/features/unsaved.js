// A PDF does not go out without the last markups by accident. Closing a drawing asks nothing and loses nothing; if it came from a file that does
// not have its last markups yet, that is said, with a button that puts them in. The dot, its words and the list under Files tell the same about a
// drawing with a file, one that never had one, and one whose PDF cannot be written to. The files are real ones, in the browser's own folder.
// Every drawing and name in here is invented.
//   node tests/drive.mjs tests/features/unsaved.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), L = app.PDFLib;
const { pc, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `unsaved-${app.look.name}${dark ? '-dark' : ''}`;
if (!app.files.canPick) { log('left out: this browser writes into no files'); return; }
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const idle = () => until(() => $('busy').hidden && !app.opening());
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const press = async e => { if (pc) await hand.click(e); else await hand.tap(e); await T.wait(60); };
const sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ').trim());
const button = (words, at = $('sheet')) => [...at.querySelectorAll('button')].find(b => b.textContent.trim() === words);
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closeSheet({ soft: true }); app.menu.close(); } };

const dir = await navigator.storage.getDirectory(), proto = FileSystemFileHandle.prototype, get = proto.getFile;
const made = async (word, pages = 2) => { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); for (let i = 0; i < pages; i++) d.addPage([842, 595]).drawText(`${word} ${i + 1}`, { x: 60, y: 505, size: 40, font: f }); return d.save(); };
const write = async (h, bytes) => { const w = await h.createWritable(); await w.write(bytes); await w.close(); return h; };
const put = async (name, bytes) => write(await dir.getFileHandle(name, { create: true }), bytes);
/** How many markups a file has. */
const inFile = async h => {
  try { const a = (await L.PDFDocument.load(new Uint8Array(await (await get.call(h)).arrayBuffer()))).getPage(0).node.Annots(); return a ? a.size() : 0; }
  catch { return 'being written'; }
};
const draw = async x => { app.setTool('rect'); T.drag(x, 150, x + 60, 200); await T.wait(60); app.setTool('select'); };
const names = () => app.tabs.list.map(t => t.name).join(), current = () => (app.doc ? app.doc.name : 'none'), idOf = name => app.tabs.list.find(t => t.name === name).id;
const row = () => [...$('tablist').querySelectorAll('.tab')], tabOf = name => row().find(t => t.textContent.includes(name));
const show = async name => { app.tabs.show(idOf(name)); await until(() => current() === name); await ready(); };
/** Close one the way a person does: the cross on its tab. The phone has none; there it is the one in its row under Files. */
const close = async name => { const id = idOf(name); if (phone) app.tabs.close(id); else await press(tabOf(name).querySelector('.tab-x')); await until(() => !app.tabs.list.some(t => t.id === id)); await idle(); await T.wait(60); };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); app.ui.closeSheet(); app.ui.toast(' '); };
const kept = async name => (await store.listDocs()).find(d => d.name === name);
const toast = () => ($('toast').hidden ? '' : $('toast').innerText.replace(/\s+/g, ' ').trim()), offer = () => ($('toast').hidden ? null : $('toast').querySelector('button'));
const told = [], toast0 = app.ui.toast; app.ui.toast = (t, act) => { told.push(t); return toast0(t, act); };
const words = name => { const go = tabOf(name).querySelector('.tab-go'), dot = go.querySelector('.tab-dot'); return dot.getClientRects().length ? `${dot.title} | ${go.getAttribute('aria-label')}` : 'no dot'; };
/** What the list under Files says about one: the words on its dot. */
const listed = async name => { await app.ui.showHome(true); await T.wait(80); const e = [...$('home').querySelectorAll('.doc')].find(d => d.textContent.includes(name)), dot = e && e.querySelector('.doc-dot'), said = !e ? 'not there' : dot ? `${dot.title} | ${dot.getAttribute('aria-label')}` : 'no dot'; if (app.doc) await app.ui.showHome(false); return said; };
/** Two drawings from two files, the first with a markup that its file does not have. */
const two = async (...more) => {
  await wipe(); const hs = [];
  for (const n of ['E201 Power.pdf', 'E202 Data.pdf', ...more]) { const h = await put(n, await made(n.slice(5, -4))); hs.push(h); await app.files.openHandle(h); await ready(); }
  await show('E201 Power.pdf'); await draw(150); await show('E202 Data.pdf'); told.length = 0;
  return hs;
};
const SAID = 'Still under Files. Its PDF does not have the last markups yet.';

// ---- closing one whose file does not have it all ----------------------------------------------------------------
await part('said, and put right', async () => {
  const [one, other] = await two();
  await close('E201 Power.pdf');
  ok(!sheet() && names() === 'E202 Data.pdf' && (await kept('E201 Power.pdf')).markups.length === 1, 'closing it asks nothing, and it is kept with its markup');
  ok(told.at(-1) === SAID && offer() && offer().textContent === 'Save', `it is said that its PDF does not have it, with a button (${toast()})`);
  await shot(`${tag}-offer`);
  const r = offer().getBoundingClientRect(), t = $('toast').getBoundingClientRect();
  ok(r.right <= innerWidth && t.left >= 0 && t.right <= innerWidth && (pc || r.height >= 44), `the button is on the screen and large enough (${Math.round(r.width)} x ${Math.round(r.height)})`);
  ok(await inFile(one) === 0, 'until then the file is as it was');
  await press(offer()); await until(async () => await inFile(one) === 1); await until(() => current() === 'E202 Data.pdf' && names() === 'E202 Data.pdf'); await ready();
  ok(await inFile(one) === 1 && await inFile(other) === 0, `Save writes it into its own file and no other (${await inFile(one)} and ${await inFile(other)})`);
  ok(current() === 'E202 Data.pdf' && names() === 'E202 Data.pdf' && !sheet(), `and the drawing on screen is the one that was there (${current()}; ${names()})`);
  ok(told.includes('Saved to E201 Power.pdf') && !(await kept('E201 Power.pdf')).dirty, `it says so (${told.join(' / ')})`);
  ok(await listed('E201 Power.pdf') === 'no dot', 'and it has no dot under Files');
  told.length = 0; await show('E202 Data.pdf'); await close('E202 Data.pdf'); ok(!told.includes(SAID) && !offer(), `one whose file has everything: nothing of the kind (${told})`);
});

await part('from wherever it is closed', async () => {
  const [one] = await two();
  await show('E201 Power.pdf'); await close('E201 Power.pdf'); await until(() => current() === 'E202 Data.pdf');
  ok(told.at(-1) === SAID && current() === 'E202 Data.pdf', `the one in view: the other comes, and the word (${toast()})`);
  await app.ui.showHome(true); await T.wait(60); const top = document.elementFromPoint(...(r => [r.left + r.width / 2, r.top + r.height / 2])(offer().getBoundingClientRect()));
  ok(offer().contains(top), 'over the start page it can be pressed as well');
  await press(offer()); await until(async () => await inFile(one) === 1); await until(() => names() === 'E202 Data.pdf'); await idle(); await T.wait(60);
  ok(await inFile(one) === 1 && names() === 'E202 Data.pdf' && !$('home').hidden, `and one is on the start page again afterwards (${names()})`);
  // The last one.
  await app.ui.showHome(false); await draw(300); await close('E202 Data.pdf'); ok(!app.doc && !$('home').hidden && told.at(-1) === SAID && offer(), 'the last one that was open: the start page, and the word');
  if (!pc) await shot(`${tag}-offer-start`);
  const h = await dir.getFileHandle('E202 Data.pdf'); await press(offer()); await until(async () => await inFile(h) === 1); await until(() => !app.doc && !app.tabs.list.length); await idle();
  ok(await inFile(h) === 1 && !app.doc && !app.tabs.list.length && !$('home').hidden, 'saved from there, and the start page is back');
});

await part('several', async () => {
  const hs = await two('E203 Fire.pdf'); await show('E203 Fire.pdf'); await draw(150); await draw(300); await show('E202 Data.pdf');
  await close('E201 Power.pdf'); await close('E203 Fire.pdf');
  ok(told.at(-1) === 'Still under Files. 2 PDFs do not have the last markups yet.', `one closed after another: one word for both (${told.at(-1)})`);
  await press(offer()); await until(async () => await inFile(hs[2]) === 2 && await inFile(hs[0]) === 1); await until(() => names() === 'E202 Data.pdf'); await ready();
  ok(await inFile(hs[0]) === 1 && await inFile(hs[1]) === 0 && await inFile(hs[2]) === 2 && names() === 'E202 Data.pdf' && current() === 'E202 Data.pdf', `Save writes both (${await inFile(hs[0])}, ${await inFile(hs[2])})`);
  ok(told.at(-1) === '2 PDFs are saved', `and says it of both (${told.at(-1)})`);
  // "Close the others" with one of each kind.
  const [a, , c] = await two('E203 Fire.pdf'); await app.tabs.closeOthers(idOf('E202 Data.pdf')); await idle();
  ok(told.at(-1) === 'Still under Files. E201 Power.pdf does not have the last markups yet.' && offer(), `the others closed together: the one is named (${told.at(-1)})`);
  await press(offer()); await until(async () => await inFile(a) === 1); await until(() => names() === 'E202 Data.pdf'); await ready(); ok(await inFile(a) === 1 && await inFile(c) === 0, 'and saved');
});

// ---- the rules of Save hold ---------------------------------------------------------------------------------------
await part('changed meanwhile', async () => {
  const [one] = await two(); await close('E201 Power.pdf'); await T.wait(1050); const theirs = await made('Power by a colleague'); await write(one, theirs);
  await press(offer()); await until(() => /has changed/.test(sheet()));
  ok(/has changed since you opened it/.test(sheet()) && current() === 'E201 Power.pdf', `changed by somebody else: Save asks, over the drawing it is about (${sheet().slice(0, 60)})`);
  await shot(`${tag}-question`);
  await press(button('Cancel')); await T.wait(400); await idle();
  ok((await get.call(one)).size === theirs.length && current() === 'E201 Power.pdf' && names() === 'E202 Data.pdf,E201 Power.pdf' && app.doc.dirty, `Cancel: the file is left alone, and the drawing stays open with its dot (${names()})`);
  await close('E201 Power.pdf'); await press(offer()); await until(() => /has changed/.test(sheet())); await press(button('Save over it')); await until(async () => await inFile(one) === 1); await until(() => names() === 'E202 Data.pdf'); await ready();
  ok(await inFile(one) === 1 && current() === 'E202 Data.pdf', '"Save over it": written, and closed again');
});
await part('locked by another program', async () => {
  const [one] = await two(); await close('E201 Power.pdf'); const was = proto.createWritable, say = console.error; proto.createWritable = async function () { throw new DOMException('locked', 'NoModificationAllowedError'); }; console.error = () => {};
  try { await press(offer()); await until(() => /did not save/.test(sheet())); } finally { proto.createWritable = was; console.error = say; }
  ok(/That did not save/.test(sheet()) && /Revu/.test(sheet()) && current() === 'E201 Power.pdf' && app.doc.dirty && await inFile(one) === 0, `locked: it says so, and the drawing stays open (${sheet().slice(0, 40)})`);
  await press(button('OK')); await T.wait(300); ok(current() === 'E201 Power.pdf' && names().includes('E201'), 'also after OK');
});
await part('protected', async () => {
  const [one] = await two(); await close('E201 Power.pdf'); const locked = new Uint8Array(await (await fetch('/tests/test-a1-secured.pdf')).arrayBuffer()); await T.wait(1050); await write(one, locked);
  await press(offer()); await until(() => /has changed/.test(sheet())); await press(button('Save over it')); await until(() => /protection/.test(sheet()));
  ok(/Saving takes the protection off/.test(sheet()), `protected by now: that is asked too (${sheet().slice(0, 50)})`); await press(button('Cancel')); await T.wait(300);
  ok((await get.call(one)).size === locked.length && current() === 'E201 Power.pdf', 'Cancel leaves the file alone');
});
await part('not allowed', async () => {
  const [one] = await two(); await close('E201 Power.pdf'); const q = proto.queryPermission, r = proto.requestPermission; let asked = 0, fresh = null;
  proto.queryPermission = async o => (o && o.mode === 'readwrite' ? 'prompt' : 'granted'); proto.requestPermission = async () => { asked++; fresh = navigator.userActivation.isActive; return 'denied'; };
  try { await press(offer()); await until(() => asked); await T.wait(300); await idle(); } finally { proto.queryPermission = q; proto.requestPermission = r; }
  ok(asked === 1 && fresh, `the browser is asked for leave to write while the press still counts (${asked}, ${fresh})`);
  ok(told.at(-1) === 'E201 Power.pdf is not saved: Redline was not allowed to write to it' && current() === 'E202 Data.pdf' && names() === 'E202 Data.pdf' && await inFile(one) === 0, `not allowed: it says so, and nothing else happens (${told.at(-1)})`);
});

// ---- the dot, and its words ------------------------------------------------------------------------------------------
await part('a PDF from a mail', async () => {
  // The browser gives no link back that has been stored if the file lies under AppData, as one opened from a mail does: it never answers. As long as Redline is
  // open it still has the link it was given. Played here: only that one answers.
  const q = proto.queryPermission, [ha, hb] = [await put('E351 Mail.pdf', await made('Mail')), await put('E352 Mail.pdf', await made('Other'))]; await wipe();
  proto.queryPermission = function (o) { return this === ha || this === hb ? q.call(this, o) : new Promise(() => {}); };
  try {
    await app.files.openHandle(ha); await ready(); await draw(150); await app.files.openHandle(hb); await ready(); await draw(150);
    await close('E351 Mail.pdf'); ok(offer(), `closed: its PDF lacks the markup (${toast()})`); await press(offer()); await until(async () => await inFile(ha) === 1, 5000); await idle();
    ok(await inFile(ha) === 1 && !sheet() && current() === 'E352 Mail.pdf' && names() === 'E352 Mail.pdf', `Save saves it into that file (${await inFile(ha)}; ${sheet()}; ${current()})`);
    ok((await app.tabs.lacking()).map(t => t.name).join() === 'E352 Mail.pdf' && await app.tabs.save([idOf('E352 Mail.pdf')], { back: false }) && await inFile(hb) === 1, `and so does saving the one in view (${await inFile(hb)})`);
    await app.ui.showHome(true); await T.wait(80); await press([...$('home').querySelectorAll('.doc-open')].find(b => b.textContent.includes('E351'))); await until(() => current() === 'E351 Mail.pdf'); await ready(); await draw(300); await app.files.save();
    ok(await inFile(ha) === 2, `opened again from the list, Save still knows the file (${await inFile(ha)})`);
  } finally { proto.queryPermission = q; }
});

const FILE = 'Changes that are not in the file yet', NONE = 'Changes that are not in a PDF yet', ONLY = 'This PDF cannot be changed: the markups are only in Redline';
await part('what the dot says', async () => {
  await two(); if (!phone) ok(words('E201 Power.pdf') === `${FILE} | E201 Power.pdf, with changes that are not in the file yet`, `with a file (${words('E201 Power.pdf')})`);
  ok(await listed('E201 Power.pdf') === `${FILE} | ${FILE}`, `the same under Files (${await listed('E201 Power.pdf')})`);
  await close('E201 Power.pdf'); ok(await listed('E201 Power.pdf') === `${FILE} | ${FILE}`, `also when it is closed (${await listed('E201 Power.pdf')})`); if (!pc) { await app.ui.showHome(true); await T.wait(80); await shot(`${tag}-files`); await app.ui.showHome(false); }
  // One that never had a file: there is nothing to save into.
  await wipe(); app.prefs.tabClosed = false; await app.openBytes('E301 Site.pdf', await made('Site')); await ready(); await draw(150);
  if (!phone) ok(words('E301 Site.pdf') === `${NONE} | E301 Site.pdf, with changes that are not in a PDF yet`, `without a file (${words('E301 Site.pdf')})`);
  told.length = 0; await close('E301 Site.pdf'); ok(told.at(-1) === 'Still under Files, with its markups.' && !offer(), `closed: no word of a PDF, and no button (${toast()})`);
  ok(await listed('E301 Site.pdf') === `${NONE} | ${NONE}`, `under Files (${await listed('E301 Site.pdf')})`);
  // A PDF that can only be looked at. What is drawn on it stays in Redline.
  const h = await put('E302 Old.pdf', await made('Old')); await app.files.openHandle(h); await ready(); app.doc.writable = false; await draw(150); await app.saveNow();
  if (!phone) ok(words('E302 Old.pdf') === `${ONLY} | E302 Old.pdf, with markups that are only in Redline`, `one that cannot be written to (${words('E302 Old.pdf')})`);
  told.length = 0; await close('E302 Old.pdf'); ok(!offer() && !told.includes(SAID), `closed: no button that could not do it (${toast()})`); ok(await listed('E302 Old.pdf') === `${ONLY} | ${ONLY}`, `under Files (${await listed('E302 Old.pdf')})`);
  ok(await inFile(h) === 0, 'and its file is as it was');
});

await part('Undo back to what is in the file', async () => {
  const [one] = await two(); await show('E202 Data.pdf'); const at = app.doc.changedAt, dirty = () => app.tabs.list.find(t => t.current).dirty; await T.wait(20);
  await draw(150); await draw(300); app.undo(); ok(app.doc.dirty && dirty(), 'one of two taken back: there is a change left'); app.undo(); await T.wait(40);
  ok(!app.doc.dirty && !dirty() && !$('btn-save').classList.contains('unsaved'), 'both taken back: nothing to save, no dot'); ok(app.doc.changedAt === at, 'and it is as old as it was');
  told.length = 0; app.redo(); await T.wait(40); ok(app.doc.dirty && dirty(), 'Redo: the dot is there again'); app.undo(); await T.wait(40);
  told.length = 0; await close('E202 Data.pdf'); ok(!told.includes(SAID) && !offer() && !(await kept('E202 Data.pdf')).dirty, `closed like that: nothing is said (${told})`);
  // After a Save the state that counts is the saved one.
  await show('E201 Power.pdf'); await draw(300); await app.files.save(); await ready(); ok(!app.doc.dirty && await inFile(one) === 2, 'saved with two');
  app.undo(); await T.wait(40); ok(app.doc.dirty, 'Undo from there: the file has more than the drawing'); app.redo(); await T.wait(40); ok(!app.doc.dirty, 'Redo: the same as the file'); app.undo(); app.undo(); await T.wait(40); ok(app.doc.dirty && !app.markups.length, 'back to the state before the Save: not what is in the file');
  app.redo(); await T.wait(40); ok(app.doc.dirty, 'nor one step on'); app.redo(); await T.wait(40); ok(!app.doc.dirty, 'two steps on it is');
  // Something that Undo does not take back.
  await draw(450); app.doc.form.note = 'Checked'; app.touch(); app.undo(); await T.wait(40); ok(app.doc.dirty, 'an answer in a form is still not in the file after Undo of a box'); await app.files.save(); await ready();
  await draw(450); app.undo(); await T.wait(40); ok(!app.doc.dirty, 'until it is saved'); app.undoStack.length = 0;
  await draw(450); app.pagesTool.blank(); await until(() => app.doc.pageCount === 3); await idle(); await T.wait(80); await draw(600); app.undo(); await T.wait(40); ok(app.doc.dirty && app.doc.pageCount === 3, 'nor does Undo take back a page');
});

// ---- after a restart ----------------------------------------------------------------------------------------------------
await part('after a restart', async () => {
  const [one] = await two(); await app.saveNow();
  const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; f.src = '/'; document.body.append(f);
  const F = () => f.contentWindow.redline, D = () => f.contentDocument; await until(() => F() && F().started && D().getElementById('busy')); await F().started; await until(() => F().tabs.list.length === 2 && F().doc && F().doc.pageInfo); await T.wait(300);
  const t = F().tabs.list.find(x => x.name === 'E201 Power.pdf'); ok(t && t.dirty && !t.current, 'its tab is back with the dot, not opened yet');
  await F().tabs.close(t.id); const say = D().getElementById('toast'), b = say.querySelector('button');
  ok(!say.hidden && say.textContent.startsWith(SAID) && b, `closed without having been looked at: the same word (${say.textContent})`);
  b.click(); await until(async () => await inFile(one) === 1); await until(() => F().tabs.list.length === 1); ok(await inFile(one) === 1 && F().doc.name === 'E202 Data.pdf', `and Save works (${await inFile(one)})`); f.remove();
});

for await (const n of dir.keys()) await dir.removeEntry(n);
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
