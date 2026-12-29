// The same drawing in two windows of the browser: it is open in one at a time, and nothing done in either of them is lost. Two real windows, so
// that each has its own locks and its own drawing in memory.
//   node tests/drive.mjs tests/features/two-windows.js [--size 1680x950]
const store = await import('/js/store.js'), L = app.PDFLib, $ = id => document.getElementById(id);
const until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 20) { try { if (await f()) return true; } catch { /* not there yet */ } await T.wait(20); } return false; };
const made = async (word, n = 2) => { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); for (let i = 0; i < n; i++) d.addPage([842, 595]).drawText(`${word} ${i + 1}`, { x: 60, y: 500, size: 40, font: f }); return d.save(); };
const ready = async a => { await until(() => a.doc && a.doc.pageInfo && a.el.stage.ownerDocument.getElementById('busy').hidden); await T.wait(60); };
const box = (a, x) => { a.pushUndo(); a.markups.push({ id: `B${x}`, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x, y: 100, w: 60, h: 40 } }); a.changed(); };
const kept = async name => { const d = (await store.listDocs()).find(x => x.name === name); return d ? d.markups.map(m => m.id).sort().join() : 'gone'; };
const open = async () => { let w = null; const b = document.createElement('button'); b.style.cssText = 'position:fixed;left:0;top:0;width:90px;height:60px;z-index:9999'; b.onclick = () => { w = window.open('/', '_blank', 'popup,width=1200,height=800'); }; document.body.append(b); await hand.click(b); b.remove(); await until(() => w && w.redline && w.redline.started); await w.redline.started; return w; };
if (app.look.phone || document.documentElement.dataset.look === 'pad') { ok(true, 'the same code; two windows are opened on the PC'); return; }

await T.fresh('/tests/test-2page.pdf');
const power = await made('Power'), light = await made('Light');
await app.openBytes('E101.pdf', power); await ready(app); box(app, 100); const e101 = app.doc.id;
await app.openBytes('E102.pdf', light); await ready(app); box(app, 100); const e102 = app.doc.id;
await app.tabs.show(e101); await ready(app); await app.saveNow();

const w = await open(), b = w && w.redline;
ok(b && !b.doc && app.doc && app.doc.id === e101, `a second window leaves the drawing where it is open, and shows the start page (${b && b.doc ? b.doc.name : 'no drawing'}; here ${app.doc && app.doc.name})`);
box(app, 200);                                      // a moment before: not stored yet
await b.tabs.show(e101); await ready(b);
ok(b.doc && b.doc.id === e101 && b.markups.length === 2, `opened in the second one it has all that was done in the first (${b.markups.length} of 2)`);
ok(!app.doc && !$('home').hidden && app.tabs.list.some(t => t.id === e101), `the first has put it down, and keeps its tab (${app.doc ? app.doc.name : 'no drawing'}, ${app.tabs.list.map(t => t.name)})`);
box(b, 300); await app.tabs.show(e101); await ready(app);
ok(app.doc && app.doc.id === e101 && app.markups.length === 3 && !b.doc, `and back: all three are there (${app.markups.length})`);
box(app, 400); await app.saveNow(); await b.saveNow(); ok(await kept('E101.pdf') === 'B100,B200,B300,B400', `stored: ${await kept('E101.pdf')}`);

// One that waits behind another drawing, and the same PDF opened from its file.
await app.tabs.show(e102); await ready(app); box(app, 200);
await b.openBytes('E101.pdf', power); await ready(b);
ok(b.doc && b.doc.id === e101 && b.markups.length === 4, `the same file opened in the second window carries on with what is here (${b.doc && b.doc.id === e101}, ${b.markups.length})`);
ok(app.doc && app.doc.id === e102 && app.markups.length === 2, 'the other drawing stays in view in the first');
box(b, 500); await b.saveNow(); box(app, 300); await app.saveNow();
ok(await kept('E101.pdf') === 'B100,B200,B300,B400,B500' && await kept('E102.pdf') === 'B100,B200,B300', `each window stores its own drawing (${await kept('E101.pdf')} | ${await kept('E102.pdf')})`);

// Reloaded, a window has its drawing back.
const was = b; w.location.reload(); await until(() => w.redline && w.redline !== was && w.redline.started); await w.redline.started; await ready(w.redline);
ok(w.redline.doc && w.redline.doc.id === e101 && w.redline.markups.length === 5, `reloaded, the second window has its drawing again (${w.redline.doc && w.redline.doc.name}, ${w.redline.markups.length})`);
// What the person made for the tray: neither window writes over what the other has kept.
const r = w.redline, names = () => (store.loadPrefs().favourites || []).map(f => f.name).sort().join();
window.prompt = () => 'Feeder'; app.kit.addFavourite('line'); w.prompt = () => 'Duct clash'; r.kit.addFavourite('cloudplus'); window.prompt = () => 'Tray'; app.kit.addFavourite('polyline');
ok(names() === 'Duct clash,Feeder,Tray', `tools of one's own saved in both windows are all there (${names()})`);
app.prefs.signature = { aspect: 2, strokes: [[[0, 0], [1, 1]]] }; app.savePrefs(); r.prefs.stamps = [...r.prefs.stamps, 'BY OTHERS']; r.savePrefs(); app.prefs.stamps = app.prefs.stamps.filter(t => t !== 'DEFECT'); app.savePrefs();
{ const p = store.loadPrefs(); ok(p.signature && p.stamps.includes('BY OTHERS') && !p.stamps.includes('DEFECT'), `so are the signature and a new stamp, and one taken out is out (${!!p.signature}, ${p.stamps})`); }
r.prefs.author = 'Site'; r.savePrefs(); app.savePrefs(); ok(store.loadPrefs().author === 'Site' && app.prefs.author === 'Site', `a name typed in the one holds in both (${store.loadPrefs().author})`);
// A signature is one thing, and what was put right about a job holds, also where the other window only goes on working in a drawing of that job.
{
  app.prefs.signature = { aspect: 2, strokes: [[[0, 0], [1, 1]], [[0, 1], [1, 0]]] }; app.savePrefs(); r.prefs.signature = { aspect: 3, strokes: [[[0, 0.5], [1, 0.5]]] }; r.savePrefs(); app.savePrefs(); ok(JSON.stringify(app.prefs.signature) === '{"aspect":3,"strokes":[[[0,0.5],[1,0.5]]]}', `of two signatures it is the one made last, whole (${app.prefs.signature.strokes.length} stroke)`);
  app.prefs.signature = null; app.savePrefs(); r.savePrefs(); app.job.set({ number: 'EX-7' }); app.job.setFirm('Fire', { firm: 'Hose Co', phone: '0400 000 001' }); app.job.setFirm('Lift', { firm: 'Up Ltd' }); r.savePrefs();
  // In the other window two drawings of that job are open; there it is only gone from the one to the other.
  const at = r.doc.id, third = r.tabs.list.find(t => t.id !== at && t.id !== app.doc.id).id, show = async id => { await r.tabs.show(id); await ready(r); }; r.job.set({ number: 'EX-7' }); await show(third); r.job.set({ number: 'EX-7' }); await show(at);
  app.job.setFirm('Fire', { phone: '0400 000 002' }); app.job.setFirm('Lift', { firm: '' }); await show(third); r.savePrefs(); app.savePrefs();
  const want = '{"Fire":{"firm":"Hose Co","phone":"0400 000 002"}}'; ok(JSON.stringify(r.job.firms()) === want && JSON.stringify(app.job.firms()) === want, `a phone number put right and a firm taken off in the one window stay so (${JSON.stringify(r.job.firms())} | ${JSON.stringify(app.job.firms())})`);
  delete app.prefs.jobs; app.savePrefs(); r.savePrefs();
}
// No room in the store for settings: what was made is there as long as the window is, whatever else is saved after it.
{
  let s = 'x'.repeat(1 << 20), n = 0;
  while (s.length > 100) { try { localStorage.setItem(`full ${n}`, s); n++; } catch { s = s.slice(0, s.length >> 1); } }
  app.prefs.stamps = [...app.prefs.stamps, 'SEE NOTE ON THE SHEET BESIDE THIS ONE'.repeat(4)]; app.savePrefs(); app.savePrefs();
  ok(app.prefs.stamps.some(t => t.startsWith('SEE NOTE')), 'with a full store a new stamp stays in hand'); while (n) localStorage.removeItem(`full ${--n}`);
  app.prefs.stamps = app.prefs.stamps.filter(t => !t.startsWith('SEE NOTE')); app.savePrefs();
}
// One window does not answer for a while (a long export, a tablet that put it to sleep), and the drawing is opened in the other all the same.
{
  const d = w.document, ask = () => [...d.querySelectorAll('#sheet .row button')].find(x => /all the same/.test(x.textContent)), $w = id => d.getElementById(id);
  await app.tabs.show(e102); await ready(app); await app.saveNow(); app.ui.busy('Building PDF…');
  const go = w.redline.openStored(e102); await until(ask); ask().click(); await go; await ready(w.redline);
  box(w.redline, 600); await w.redline.saveNow(); app.ui.busy(null); await until(() => !app.doc); await T.wait(200);
  ok(!app.doc && await kept('E102.pdf') === 'B100,B200,B300,B600', `back again, it does not store what it had over the newer one (${await kept('E102.pdf')})`);
  await w.redline.openStored(e101); await ready(w.redline); await app.tabs.show(e102); await ready(app);
  // Asked for a drawing while long work goes on here that opens one itself (markups brought to a new revision): neither waits for the other for ever.
  await app.openBytes('E103.pdf', await made('Data')); await ready(app); const e103 = app.doc.id; box(app, 700); await app.saveNow();
  app.ui.busy('Lining up the sheets…'); const theirs = w.redline.openStored(e103); await T.wait(300);
  const mine = app.openStored(e102).then(() => { app.ui.busy(null); return true; });
  ok(await Promise.race([mine, T.wait(5000)]) === true, 'work that opens a drawing is not held up by the other window'); app.ui.busy(null);
  await theirs; await ready(w.redline);
  ok(w.redline.doc && w.redline.doc.id === e103 && w.redline.markups.length === 1 && $w('sheet').hidden, `and the other window then has the one it asked for (${w.redline.doc && w.redline.doc.name})`);
  box(app, 800); await app.saveNow(); await w.redline.openStored(e101); await ready(w.redline);
}
// Called off in the second window: the first keeps the drawing, whenever it gets to it. Asked for again after that it is handed over as ever.
{
  const d = w.document, button = words => [...d.querySelectorAll('#sheet .row button')].find(x => x.textContent.trim() === words), theirs = () => w.redline.doc && w.redline.doc.id;
  await app.tabs.show(e102); await ready(app); const n = app.markups.length;
  for (const away of [() => button('Cancel').click(), () => w.redline.ui.closeSheet()]) {
    app.ui.busy('Building PDF…'); const go = w.redline.openStored(e102); await until(() => button('Cancel')); away(); await go; app.ui.busy(null); await T.wait(700);
    ok(app.doc && app.doc.id === e102 && app.markups.length === n && theirs() === e101 && $('home').hidden, `called off in the other window: it stays open here (${app.doc ? app.doc.name : 'no drawing'}; there ${w.redline.doc && w.redline.doc.name})`);
  }
  app.ui.busy('Building PDF…'); const first = w.redline.openStored(e102); await until(() => button('Cancel')); button('Cancel').click(); await first;
  const again = w.redline.openStored(e102); await T.wait(200); app.ui.busy(null); await again; await ready(w.redline);
  ok(theirs() === e102 && !app.doc, `asked for again it is handed over (${w.redline.doc && w.redline.doc.name})`);
  // A window that goes away while it waits has called it off as well.
  await app.tabs.show(e102); await ready(app); await w.redline.openStored(e101); await ready(w.redline);
  app.ui.busy('Building PDF…'); w.redline.openStored(e102); await T.wait(400); const old = w.redline; w.location.reload(); await until(() => w.redline && w.redline !== old && w.redline.started); await w.redline.started; app.ui.busy(null); await T.wait(700);
  ok(app.doc && app.doc.id === e102, `reloaded while it was waiting: it stays open here (${app.doc ? app.doc.name : 'no drawing'})`); await ready(w.redline);
}
// Thrown away here while it is open there.
await app.removeStored(e101); await T.wait(100); ok(await kept('E101.pdf') === 'gone' && !w.redline.doc, 'removed in the one, it is put down in the other and does not come back');
await w.redline.saveNow(); ok(await kept('E101.pdf') === 'gone', 'nor later');
w.close(); await T.wait(200); await app.tabs.show(e102); await ready(app); ok(app.doc && app.doc.id === e102 && app.markups.length === 5, 'with the second window closed all goes on');
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
