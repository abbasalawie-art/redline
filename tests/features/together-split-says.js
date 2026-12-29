// Two drawings side by side, and a message about one of them whose button is pressed once the other one is in hand: it goes back to its drawing first, or
// says what to do for it, and never does anything to the one that is in hand by then. Every message with a button is here. Then the drawing set check,
// whose bar belongs to one of the two drawings.
//   node tests/drive.mjs tests/features/together-split-says.js [--size 1680x950 | --size 1180x820 | --ipad] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, sheet, until, same, seen, says, btn, press, tapOn, touch, dark } = hands({ app, T, hand, ok }), { together } = await import('/tests/together-set.js'), { halves } = await import('/tests/halves.js'), { makeSet, goodSet, badSet, twinFiles } = await import('/tests/made-set.mjs'), P = await import('/tests/overlay-pair.js'), store = await import('/js/store.js');
const { split } = app, L = app.PDFLib, tag = `split-says-${app.look.name}${innerWidth > 1500 ? '' : '-mid'}${dark ? '-dark' : ''}`; if (app.look.phone) { ok(!split.on, 'the phone has one sheet'); return; }
const { ready } = together({ app, T, until }), { part, calm, over, to, take } = halves({ app, T, hand, ok, log, until, touch }), title = () => ($('sheet').hidden ? '' : sheet.querySelector('.sheet-head h2').textContent), names = () => app.views.map(v => v.doc && v.doc.name), bytesOf = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const toast = () => ($('toast').hidden ? '' : $('toast').innerText.replace(/\s+/g, ' ').trim()), say = async (words, from) => { await until(() => toast().includes(words)); ok(toast().includes(words), from); }, choose = async e => { e.scrollIntoView({ block: 'center' }); let was = null; await until(() => { const { top } = e.getBoundingClientRect(), still = top === was; was = top; return still; }); await tapOn(e); }, act = async () => { const b = $('toast').querySelector('button'); if (!b || !seen(b)) return ok(false, `a button in the message: ${toast()}`); await tapOn(b); await calm(); };
const wipe = async () => { app.ui.closeSheet(); split.end(); await app.leaveDoc(); for (const d of await store.listDocs()) await app.removeStored(d.id); $('toast').hidden = true; };
const rect = (id, page) => ({ id, page, type: 'rect', k: app.doc.pageInfo.k, color: '#2563eb', width: 2, opacity: 1, rect: { x: 200, y: 200, w: 120, h: 60 } }), pin = (id, n, trade) => ({ id, page: 0, type: 'pin', k: app.doc.pageInfo.k, n, p: { x: 300 + 60 * n, y: 300 }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: 'Loose', trade });
// A message with a button goes after six seconds. Here it waits for the test, however busy the PC is.
const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later.call(window, f, ms === 6000 ? 60000 : ms, ...a);
let A = null, B = null;
/** "One.pdf" at the left and "Two.pdf" at the right, the left one in hand. */
async function two(one = null) {
  await wipe(); await app.openBytes('One.pdf', one || await bytesOf('/tests/test-set.pdf')); await ready(); A = app.doc.id; await app.openBytes('Two.pdf', await makeSet(L, goodSet())); await ready(); B = app.doc.id;
  await split.beside({ id: A }); await calm(); split.swap(); await take(0); await calm(); if (names().join() !== 'One.pdf,Two.pdf' || app.doc.id !== A) throw new Error(`not two: ${names()}`);
}
const left = () => JSON.stringify([app.doc.name, app.doc.pageIndex, app.markups, app.undoStack.length]);

await part('A step on a sheet that nobody sees: Show', async () => {
  await two(); app.pushUndo(); app.markups.push(rect('BOXAAAAAAAAAAAAA', 3)); app.changed(); await T.wait(60); app.undo(); await say('Undone on', `it says where: ${toast()}`); await take(1); const was = left(); await act();
  same([app.doc.id, app.doc.pageIndex, split.act], [A, 3, 0], 'pressed with the other drawing in hand: that one is taken, and shows the sheet'); await take(1); same(left(), was, 'nothing of it on the other');
  // Its half is closed meanwhile.
  await take(0); app.redo(); app.goPage(0); await calm(); app.undo(); await say('Undone on', 'once more'); split.close(0); await calm(); same([split.on, app.doc.id], [false, B], 'the half of that drawing is closed'); const now = left(); await act(); same(toast(), 'Go back to One.pdf to see it', 'it says what to do for it, and that can be read'); same(left(), now, 'and nothing happens here'); await shot(`${tag}-back`);
});

await part('An overlay taken off: Undo', async () => {
  await two(await P.elec(L)); await app.goPage(1); await calm(); const ov = app.overlay, lay = async () => { await ov.add('Architect.pdf', await P.arch(L)); await until(() => ov.layers().length && ov.placeOf(ov.layers()[0])); await ov.idle(); await calm(); }; await lay(); const place = JSON.stringify(ov.placeOf(ov.layers()[0]));
  const off = async () => { await tapOn($('overbar').querySelector('[data-key="Take the overlay off"]')); await until(() => !ov.layers().length); };
  await off(); ok(/Undo$/.test(toast()), `taken off: ${toast()}`); await take(1); const was = left(); await act(); same([app.doc.id, ov.layers().length, JSON.stringify(ov.placeOf(ov.layers()[0]))], [A, 1, place], 'Undo with the other drawing in hand: back in its own, it lies where it lay'); await take(1); same([left(), ov.layers().length], [was, 0], 'nothing of it on the other');
  await take(0); await off(); split.close(0); await calm(); const now = left(); await act(); same([toast(), left()], ['Go back to One.pdf and press Undo there', now], 'its half closed: said, and nothing done here'); await app.openStored(A); await ready(); same(ov.layers().length, 0, 'it is still off there'); app.undo(); await T.wait(60);
});

await part('A newer copy whose overlay has to be lined up again: Show', async () => {
  await two(await P.elec(L)); const ov = app.overlay; await app.goPage(1); await calm(); await ov.add('Architect.pdf', await P.arch(L)); await until(() => ov.layers().length && ov.placeOf(ov.layers()[0])); await ov.idle(); await calm(); await app.saveNow(); app.markSaved();
  const { loadDoc } = await import('/js/pdf-export.js'), d = await loadDoc(L, await app.buildPdf({ flatten: false })); d.getPage(1).drawLine({ start: { x: 400, y: 400 }, end: { x: 900, y: 700 }, thickness: 3 }); const newer = await d.save({ useObjectStreams: false }); app.markSaved(); await app.goPage(0); await calm(); await app.saveNow();
  await app.openBytes('One.pdf', newer, { modified: Date.now() + 60000 }); await until(() => /line up the overlay there again/.test(toast())); log(toast()); if (!/Show$/.test(toast())) return ok(false, `there is a button: ${toast()}`); await calm(); await take(1); const was = left(); await act(); same([app.doc.name, app.doc.pageIndex, split.act], ['One.pdf', 1, 0], 'Show with the other drawing in hand: that sheet of its own drawing'); await take(1); same(left(), was, 'and nothing on the other');
});

await part('The overlay put away after a stop: Show', async () => {
  await two(await P.elec(L)); const ov = app.overlay; await app.goPage(1); await calm(); await ov.add('Architect.pdf', await P.arch(L)); await until(() => ov.layers().length && ov.placeOf(ov.layers()[0])); await ov.idle(); await calm(); await app.saveNow(); await T.wait(300);
  const { removeItem } = Storage.prototype; Storage.prototype.removeItem = function (k) { if (k !== 'redline.overlay') removeItem.call(this, k); }; localStorage.setItem('redline.overlay', A); const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; f.src = '/'; document.body.append(f);
  try {
    const a = () => f.contentWindow && f.contentWindow.redline, t = () => f.contentDocument.getElementById('toast'); await until(() => a() && a().split && a().split.on && a().doc && a().views.every(v => v.viewer.page) && !a().booting, 15000); await until(() => !t().hidden && /overlay is hidden/.test(t().textContent), 8000); ok(/^The overlay is hidden/.test(t().textContent) && !a().overlay.on, `after a stop, with both sides there again: ${t().textContent}`);
    const mine = a().views.findIndex(v => v.doc && v.doc.id === A); await T.wait(200); ok(a().split.take(1 - mine), 'the other drawing in hand'); t().querySelector('button').click(); await until(() => a().doc.id === A && a().overlay.on); same([a().doc.id, a().overlay.on], [A, true], 'Show: its own drawing in hand, and the overlay on it');
  } finally { Storage.prototype.removeItem = removeItem; removeItem.call(localStorage, 'redline.overlay'); f.remove(); }
});

await part('Not sent: Mark as sent', async () => {
  await two(); app.markups.push(pin('PINAAAAAAAAAAAAA', 1, 'Fire')); app.changed(); app.defects.handedOver('Fire', { at: '2026-12-20T01:00:00.000Z', pins: [['PINAAAAAAAAAAAAA', 1]] }); const sent = () => !!app.defects.handed('Fire').sent, no = async () => { app.defects.lists(); await until(() => document.querySelector('.send-state[data-state="sent"] button')); await tapOn(document.querySelector('.send-state[data-state="sent"] button')); app.ui.closeSheet(); await calm(); };
  await take(1); app.markups.push(pin('PINBBBBBBBBBBBBB', 1, 'Fire')); app.changed(); await take(0); ok(sent(), 'a list that was sent'); await no(); ok(!sent() && /not marked as sent/.test(toast()), `taken back: ${toast()}`); await take(1); await act(); same([app.doc.id, sent()], [A, true], 'marked again with the other drawing in hand: in its own'); await take(1); ok(!sent(), 'the other one, with pins of the same trade, was sent nothing');
  await take(0); await no(); split.close(0); await calm(); await act(); same([toast(), sent()], ['Go back to One.pdf to mark it as sent', false], 'its half closed: said, and nothing marked here');
});

await part('A stamp design removed: Undo', async () => {
  await two(); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); await tapOn(document.querySelector('.rs-tile[aria-label="REVIEWED"]')); const all = () => (app.prefs.reviewStamps || []).map(d => d.title), tiles = document.querySelectorAll('.rs-tile').length; await press('Change the stamp'); await until(() => title() === 'Change the stamp'); await press(btn('Remove') ? 'Remove' : 'Remove it'); await until(() => /is removed/.test(toast())); same(all().includes('REVIEWED'), false, 'one of them removed'); app.ui.closeSheet(); await take(1); const now = left(); await act();
  same(all()[0], 'REVIEWED', 'it is there again, where it was'); same([left(), title()], [now, ''], 'and neither drawing has anything of it, nor does a box come up'); app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); same(document.querySelectorAll('.rs-tile').length, tiles, 'in the box as before');
});

await part('Place it, and then on the other side', async () => {
  await two(); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'A' }); await take(1); app.job.set({ number: '2411', address: '7 Sample Lane', rev: 'C' }); await take(0);
  app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); await tapOn(document.querySelector('.rs-tile[aria-label="REVIEWED"]')); await press('Place it'); await until(() => app.tool === 'stamp'); const rs = () => app.markups.filter(m => m.rs).map(m => m.rs.job); await take(1); const here = app.tool === 'stamp';
  if (here) { T.tap(300, 200); await until(() => rs().length, 3000); same(rs(), ['2411'], 'placed on the other drawing it has the job number of that one'); } else ok(app.tool === 'select', 'on the other drawing it is not in hand'); await take(0); same(rs(), [], 'and there is none on the first'); });

// Where the browser can write into files.
if (app.files.canPick) await part('A tab closed whose PDF does not have the last markups: Save', async () => {
  await two(); const dir = await navigator.storage.getDirectory(), h = await dir.getFileHandle('Three.pdf', { create: true }), bytes = await bytesOf('/tests/test-2page.pdf'), w = await h.createWritable(); await w.write(bytes); await w.close(); await take(1); await app.openBytes('Three.pdf', bytes, { handle: h, modified: (await h.getFile()).lastModified }); await ready(); await calm(); const C = app.doc.id; app.markups.push(rect('BOXCCCCCCCCCCCCC', 0)); app.changed(); await app.saveNow();
  await app.tabs.close(C); await calm(); await say('not have the last markups yet', `it offers to save it: ${toast()}`); log(names().join()); await to(names().indexOf('One.pdf')); const was = left(); const size = (await h.getFile()).size; await act(); await until(async () => (await h.getFile()).size !== size, 20000); await until(() => !app.files.saving && !app.opening() && !app.tabs.list.some(t => t.id === C), 20000); await calm();
  ok((await h.getFile()).size > size, 'saved into its file'); ok(names().includes('One.pdf'), `and both sides are there (${names()})`); await to(names().indexOf('One.pdf')); same(left(), was, 'the drawing that was in hand as it was'); await dir.removeEntry('Three.pdf').catch(() => {});
});

await part('The bar of the set check, with another drawing beside it', async () => {
  await two(await makeSet(L, badSet())); app.setcheck.open(); await until(() => btn('Check this drawing, One.pdf') || document.querySelector('.set-to')); const b = btn('Check this drawing, One.pdf'); if (b) await tapOn(b); await until(() => document.querySelector('.set-to') && !document.querySelector('.setcheck .work')); await choose(document.querySelector('.set-to')); await until(() => seen($('setbar'))); await calm(); same([split.on, split.act, seen($('setbar'))], [true, 0, true], 'the sheet of a finding, in the half in hand, with the bar'); const text = $('setbar').innerText, at = app.doc.pageIndex;
  const spot = [...$('setbar').querySelectorAll('button')].find(b => b.textContent === 'Next').getBoundingClientRect(), x = spot.left + spot.width / 2, y = spot.top + spot.height / 2;
  await over(); same([app.doc.id, seen($('setbar'))], [B, false], 'the other drawing in hand: the bar is about the first one, and waits');
  // Pressed where the bar comes up again: right under the finger lies its Next, which nobody has seen yet.
  await (touch ? hand.tap(x, y) : hand.click(x, y)); await until(() => split.act === 0); await calm(); await T.wait(300); same([app.doc.id, app.doc.pageIndex, seen($('setbar')), $('setbar').innerText], [A, at, true, text], 'back again: it is there as it was'); await shot(`${tag}-set`);
  // The list is opened from the other drawing: the sheet comes up in the drawing that was checked.
  await take(1); const was = left(); app.setcheck.open(); await until(() => document.querySelector('.set-to')); await choose([...document.querySelectorAll('.set-to')].at(-1)); await until(() => $('sheet').hidden && seen($('setbar'))); await calm(); same([app.doc.id, split.act, names()], [A, 0, ['One.pdf', 'Two.pdf']], 'a sheet of the list, chosen with the other drawing in hand: its own half shows it'); await take(1); same(left(), was, 'the other one stays at its sheet');
  // Read again, with the other one in hand.
  app.setcheck.open(); await until(() => btn('Read again')); const before = app.setcheck.now; await press('Read again'); await until(() => app.setcheck.now !== before && document.querySelector('.set-of') && !document.querySelector('.setcheck .work')); same([app.setcheck.now.doc, names()], [A, ['One.pdf', 'Two.pdf']], 'Read again reads the drawing that was checked, not the one in hand'); app.ui.closeSheet(); await calm();
  await take(0); app.setcheck.open(); await until(() => document.querySelector('.set-to')); await choose(document.querySelector('.set-to')); await until(() => seen($('setbar'))); await take(1); split.close(0); await calm(); await split.beside({ page: 2 }); await calm(); ok(!seen($('setbar')), 'its half closed: the bar is gone for good'); await take(1 - split.act); ok(!seen($('setbar')), 'in either half');
});

await part('A set of single PDFs, with another drawing beside it: Read again', async () => {
  await two(); await take(1); const bytes = new Map(), at = new Map(); for (const f of twinFiles().slice(0, 4)) { bytes.set(f.name, await makeSet(L, f.sheets)); at.set(f.name, 1e12); } const file = n => ({ name: n, getFile: async () => new File([bytes.get(n)], n, { lastModified: at.get(n) }) }), list = [...bytes.keys()];
  app.setcheck.read(list.map(file), 'Mine'); await until(() => /^Mine, checked/.test(says().replace(/^.*?(?=Mine)/, '')) && !document.querySelector('.setcheck .work')); app.ui.closeSheet(); await calm(); bytes.set(list[1], await makeSet(L, [{ ...goodSet()[3], title: 'LEVEL 1 LIGHTING, NORTH' }])); const n = app.setcheck.now.rows.findIndex(r => app.setcheck.now.files[r.src].name === list[1]); app.setcheck.go(n); await until(() => app.doc.name === list[1] && /has changed/.test(toast())); await calm(); same([split.on, names()], [true, ['One.pdf', list[1]]], 'a PDF of the set comes up in the half in hand, and has changed since');
  await take(0); const was = left(), before = app.setcheck.now; await act(); await until(() => app.setcheck.now !== before && document.querySelector('.set-of') && !document.querySelector('.setcheck .work')); ok(app.setcheck.now !== before && app.setcheck.now.source === 'Mine', 'Read again with the other drawing in hand: the set is read once more'); app.ui.closeSheet(); await calm(); same([left(), names()], [was, ['One.pdf', list[1]]], 'and both drawings are where they were');
  // Now with the PDF of the set in hand: the drawing that was there before it is back in its half, and the other half stays.
  await two(); await take(1); app.setcheck.read(list.map(file), 'Mine'); await until(() => document.querySelector('.set-of') && !document.querySelector('.setcheck .work')); app.ui.closeSheet(); await calm(); app.setcheck.go(0); await until(() => app.doc.name === list[0]); await calm(); same(names(), ['One.pdf', list[0]], 'the first PDF of the set where the other drawing was');
  const old = app.setcheck.now; app.setcheck.open(); await until(() => btn('Read again')); await press('Read again'); await until(() => app.setcheck.now !== old && document.querySelector('.set-of') && !document.querySelector('.setcheck .work')); app.ui.closeSheet(); await calm(); await until(() => names().join() === 'One.pdf,Two.pdf', 5000); same([names(), split.on, app.doc.id], [['One.pdf', 'Two.pdf'], true, B], 'read again: that drawing is back in its half, and the other half is there');
});
await wipe();
