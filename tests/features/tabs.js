// File tabs. Several drawings are open, one is in view: each keeps its own sheet, view, markups, Undo and Redo, and whatever was half done on it
// when another came into view. A tab is closed without a question, the drawing stays on the device. The phone has no row of tabs, but the same
// drawings open (app.tabs), which Files lists. Every drawing, name and picture in here is invented.
//   node tests/drive.mjs tests/features/tabs.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), { photosOf } = await import('/js/shapes.js'), $ = id => document.getElementById(id), L = app.PDFLib;
const { pc, pad, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `tabs-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await T.wait(30); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const bytesOf = async f => new Uint8Array(await (await fetch(`/tests/${f}`)).arrayBuffer());
const sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ').trim());
const button = (words, at = $('sheet')) => [...at.querySelectorAll('button')].find(b => [b.textContent.trim(), b.getAttribute('aria-label')].includes(words));
const press = async e => { if (pc) await hand.click(e); else await hand.tap(e); await T.wait(60); };

// ---- the row, as it is on the screen ------------------------------------------------------------------
const row = () => [...$('tablist').querySelectorAll('.tab')], tabOf = name => row().find(t => t.textContent.includes(name)), cross = t => t.querySelector('.tab-x');
const names = () => app.tabs.list.map(t => t.name).join(), current = () => (app.tabs.list.find(t => t.current) || {}).name, idOf = name => app.tabs.list.find(t => t.name === name).id;
/** Bring a drawing into view the way a person does: a press on its tab; on the phone, which has none, what its row in Files does. */
const go = async name => { if (phone) app.tabs.show(idOf(name)); else await press(tabOf(name).querySelector('.tab-go')); await until(() => app.doc && app.doc.name === name); await ready(); };
const close = async name => { if (phone) app.tabs.close(idOf(name)); else await press(cross(tabOf(name))); const gone = await until(() => !app.tabs.list.some(t => t.name === name), 4000); await T.wait(60); return gone; };
const open = async (name, bytes, how) => { const r = await app.openBytes(name, bytes, how); await until(() => app.doc && app.doc.name === name); await ready(); return r; };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); app.ui.closeSheet(); };
const stored = async name => (await store.listDocs()).find(d => d.name === name);
const box = async (x, y, w = 90, hh = 60) => { app.setTool('rect'); T.drag(x, y, x + w, y + hh); await T.wait(50); app.setTool('select'); return app.markups.at(-1); };
const where = () => { const v = app.viewer.view, r = app.el.stage.getBoundingClientRect(); return { page: app.doc.pageIndex, scale: v.scale, x: (r.width / 2 - v.tx) / v.scale, y: (r.height / 2 - v.ty) / v.scale }; };
const same = (a, b) => a.page === b.page && Math.abs(a.scale - b.scale) < 1e-6 && Math.hypot(a.x - b.x, a.y - b.y) < 0.5;
const place = w => `sheet ${w.page + 1}, ${Math.round(w.x)} ${Math.round(w.y)}, ${w.scale.toFixed(3)}`;
const drawnNow = () => [...app.el.marks.querySelectorAll('[data-id]')].map(g => g.dataset.id).sort().join();
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (app.editing) app.commitEdit(); app.ui.closeSheet({ soft: true }); app.menu.close(); } };
/** Sheets with a word of their own on each, so that one is never taken for another. */
const made = async (word, pages = 2, size = [842, 595], id = null) => {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) { const p = d.addPage(size); p.drawText(`${word} ${i + 1}`, { x: 60, y: size[1] - 90, size: 40, font: f }); p.drawRectangle({ x: 40, y: 40, width: size[0] - 80, height: size[1] - 80, borderColor: L.rgb(0, 0, 0), borderWidth: 1 }); }
  if (id) d.context.trailerInfo.ID = d.context.obj([L.PDFHexString.of(id), L.PDFHexString.of(id)]);          // what stays with a file through every save
  return d.save();
};
const told = [], ui0 = { toast: app.ui.toast }; app.ui.toast = t => { told.push(t); return ui0.toast(t); };
const tabsSaid = []; app.on('tabs', () => tabsSaid.push(JSON.stringify(app.tabs.list)));

// ---- three open, each with its own -----------------------------------------------------------------------
const A = 'E101 Power.pdf', B = 'E102 Lighting.pdf', C = 'E103 Data.pdf', pdfs = { [A]: await made('Power', 3), [B]: await made('Lighting', 3), [C]: await made('Data', 2, [1684, 1191]) };
await part('three open', async () => {
  await wipe();
  for (const n of [A, B, C]) await open(n, pdfs[n]);
  ok(names() === [A, B, C].join() && current() === C, `three drawings, three tabs, the last one in view (${names()})`);
  if (!phone) {
    const r = row(), at = r.map(t => t.getBoundingClientRect());
    ok(r.length === 3 && [A, B, C].every((n, i) => r[i].textContent.includes(n)) && at[0].right <= at[1].left + 1 && at[1].right <= at[2].left + 1, 'side by side on the screen, in the order they came');
    const tabs = r.map(t => t.querySelector('[role="tab"]')), on = tabs.map(t => t.getAttribute('aria-selected')).join();
    ok(on === 'false,false,true' && $('tablist').getAttribute('role') === 'tablist' && $('tablist').getAttribute('aria-label') === 'Open drawings' && tabs[2].contains($('doc-name')) && $('doc-name').textContent === C, `the one in view is marked, and its name is #doc-name (${on})`);
    ok(at.every(b => Math.abs(b.height - (pc ? 34 : 48)) < 1), `each ${pc ? 34 : 48} high (${at.map(b => b.height)})`);
    const x = r.map(t => cross(t).getBoundingClientRect()), least = pc ? 24 : 44;
    ok(r.every((t, i) => cross(t).getAttribute('aria-label') === `Close ${[A, B, C][i]}` && x[i].width >= least && x[i].height >= least && x[i].right <= at[i].right + 0.5), `each has a cross to close it, ${least} at the least (${x.map(b => `${b.width} x ${b.height}`)})`);
    const plus = $('btn-open').getBoundingClientRect(); ok(plus.left >= at[2].right - 1 && plus.left - at[2].right < 12, `the plus stands behind the last (${Math.round(plus.left - at[2].right)} px)`);
  }
  // Something of its own in each of them.
  await go(A); await app.goPage(1); await ready(); const a1 = (await box(100, 100)).id, a2 = (await box(300, 100)).id, a3 = (await box(500, 100)).id; app.undo(); app.undo(); await T.wait(60);
  app.viewer.setView({ scale: app.viewer.fitScale * 3, tx: -320, ty: -210 }, { settle: true }); await T.wait(300);
  const wasA = { at: where(), ids: drawnNow(), undo: app.undoStack.length, redo: app.redoStack.length };
  ok(wasA.ids === a1 && wasA.undo === 1 && wasA.redo === 2, `one box on sheet 2, two more to redo (${wasA.undo}, ${wasA.redo})`);
  await go(B); ok(app.doc.pageIndex === 0 && !app.markups.length && !app.undoStack.length && !app.redoStack.length && !drawnNow() && $('btn-undo').disabled && $('btn-redo').disabled, 'the other drawing has none of it, and nothing to undo');
  await app.goPage(2); await ready(); const b1 = (await box(200, 200)).id; const wasB = { at: where(), ids: drawnNow(), undo: app.undoStack.length, redo: 0 };
  await go(C); const c1 = (await box(400, 400, 300, 200)).id, wasC = { at: where(), ids: drawnNow(), undo: app.undoStack.length, redo: 0 };
  for (const [name, was] of [[A, wasA], [B, wasB], [C, wasC], [A, wasA]]) {
    await go(name); const now = where();
    ok(same(now, was.at) && drawnNow() === was.ids && app.undoStack.length === was.undo && app.redoStack.length === was.redo, `${name} again: sheet, view, markups, Undo and Redo are its own (${place(now)}; was ${place(was.at)}; ${app.undoStack.length} and ${app.redoStack.length})`);
  }
  $('btn-redo').click(); await T.wait(60); ok(drawnNow() === [a1, a2].sort().join() && app.redoStack.length === 1, 'Redo goes on where it was'); $('btn-undo').click(); $('btn-undo').click(); await T.wait(60);
  ok(!drawnNow() && app.redoStack.length === 3, 'and so does Undo, back to the empty sheet'); $('btn-redo').click(); await T.wait(60);
  // More of them than are kept ready: the first is read again, and is as it was all the same.
  for (const n of ['E104 Fire.pdf', 'E105 Security.pdf']) await open(n, await made(n.slice(5, 9), 1));
  ok([app.tabs.list.length, names()].join() === `5,${[A, B, C, 'E104 Fire.pdf', 'E105 Security.pdf'].join()}`, `five open (${names()})`);
  for (const [name, was] of [[A, wasA], [B, wasB], [C, wasC]]) { await go(name); const now = where(); ok(same(now, was.at) && drawnNow() === was.ids && app.undoStack.length === was.undo, `${name}, not one of the last two: as it was, Undo too (${place(now)}, ${app.undoStack.length})`); }
  await go(A); const steps = app.redoStack.length; $('btn-undo').click(); await T.wait(60); ok(!drawnNow() && steps === 2, `and its Undo works (${steps} to redo)`); $('btn-redo').click(); await T.wait(60);
  if (!phone) await shot(`${tag}-three`);
});

// ---- the dot, and what is said -----------------------------------------------------------------------------
await part('the dot', async () => {
  const dots = () => app.tabs.list.map(t => (t.dirty ? 1 : 0)).join(''); ok(dots() === '11100', `the three that were marked up have changes that are not in a file (${dots()})`);
  if (!phone) {
    ok(row().map(t => (t.querySelector('.tab-dot').getClientRects().length ? 1 : 0)).join('') === '11100', 'they wear a dot');
    ok(/changes/i.test(tabOf(A).querySelector('[role="tab"]').getAttribute('aria-label') || tabOf(A).textContent) && !/changes/i.test(tabOf('E104').querySelector('[role="tab"]').getAttribute('aria-label') || ''), 'and say so to a screen reader');
  }
  await go('E104 Fire.pdf'); tabsSaid.length = 0; app.ui.refresh(); await T.wait(60); ok(!tabsSaid.length, '"tabs" is not said when nothing about them has changed');
  await box(100, 200); ok(tabsSaid.length === 1 && /"dirty":true,"current":true/.test(tabsSaid[0]), `a dot more: "tabs" is said once (${tabsSaid.length})`);
  tabsSaid.length = 0; await go('E105 Security.pdf'); ok(tabsSaid.length === 1 && current() === 'E105 Security.pdf', `another in view: once (${tabsSaid.length})`);
  app.tabs.show('nothing'); await app.tabs.close('nothing'); await app.tabs.closeOthers('nothing'); await T.wait(60); ok(app.tabs.list.length === 5 && current() === 'E105 Security.pdf', 'a drawing that is not open: nothing happens');
});

// ---- closing ------------------------------------------------------------------------------------------------
await part('closing', async () => {
  told.length = 0; const n = (await stored(B)).markups.length;
  ok(await close(B) && !$('sheet').textContent.includes('Close') && current() === 'E105 Security.pdf', 'closing one that is not in view asks nothing and changes nothing else');
  ok(told.some(t => t === 'Still under Files, with its markups.'), `the first time a short word says where it is (${told})`);
  ok((await stored(B)).markups.length === n && n === 1 && await store.hasFile((await stored(B)).id), 'it is on the device, with its markup');
  told.length = 0; await go(C); ok(await close(C) && current() === 'E104 Fire.pdf', `the one in view: the one to its right comes (${current()})`); ok(!told.length, `and nothing is said the second time (${told})`);
  await ready(); await go('E105 Security.pdf'); await close('E105 Security.pdf'); await until(() => current() === 'E104 Fire.pdf'); await ready(); ok(app.doc.name === 'E104 Fire.pdf', 'the last of the row: the one to its left');
  ok(names() === `${A},E104 Fire.pdf` && JSON.stringify(app.prefs.tabs) === JSON.stringify(app.tabs.list.map(t => t.id)), `two are left (${names()})`);
  // Under Files, and from there it is back with its markup.
  await open(B, pdfs[B]); ok(app.markups.length === 1 && app.doc.pageIndex === 2 && app.tabs.list.length === 3, 'opened again it has its markup, on the sheet it was left on');
});

// ---- after a restart -----------------------------------------------------------------------------------------
let frame = null; const F = () => frame.contentWindow.redline, D = () => frame.contentDocument;
async function restart() {
  if (frame) frame.remove(); frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; frame.src = '/'; document.body.append(frame);
  await until(() => F() && F().started && D().getElementById('busy')); await F().started; await T.wait(500);
}
const over = () => { frame.remove(); frame = null; };
await part('after a restart', async () => {
  await go(A); await app.saveNow(); const order = names(); await restart();
  ok(F().tabs.list.map(t => t.name).join() === order && F().doc.name === A, `the same tabs come back, the same one in view (${F().tabs.list.map(t => t.name)}; ${F().doc && F().doc.name})`);
  ok(F().tabs.list.map(t => (t.dirty ? 1 : 0)).join('') === app.tabs.list.map(t => (t.dirty ? 1 : 0)).join(''), 'with their dots');
  if (!phone) { const other = [...D().querySelectorAll('.tab-go')].find(t => t.textContent.includes(B)); other.click(); await until(() => F().doc && F().doc.name === B && F().doc.pageInfo); await T.wait(300); ok(F().doc.name === B && F().markups.length === 1, `a press on another opens it, with its markup (${F().doc.name})`); }
  over(); await app.tabs.show(idOf(A)); await ready();
  // One that was removed from the device meanwhile has no tab.
  await store.removeDoc(idOf('E104 Fire.pdf')); await app.saveNow(); await restart(); ok(F().tabs.list.map(t => t.name).join() === [A, B].join(), `one that is not on the device any more is left out (${F().tabs.list.map(t => t.name)})`); over();
  await app.tabs.close(idOf('E104 Fire.pdf')); await T.wait(100);
  // The last one closed: the start page, and the start page again after a restart, with the drawing and its markups.
  const n = app.markups.length; await close(B); await go(A); await close(A); await T.wait(200);
  ok(!app.doc && !app.tabs.list.length && !$('home').hidden && $('home').textContent.includes(A), 'the last tab closed: the start page, with the drawing on it');
  await restart(); const line = [...D().querySelectorAll('#home .doc')].find(e => e.textContent.includes(A));
  ok(!F().doc && !D().getElementById('home').hidden && line && line.textContent.includes(`${n} markup`) && !F().tabs.list.length, `the same after a restart: ${line && line.textContent.replace(/\s+/g, ' ')}`); over();
  await press([...$('home').querySelectorAll('.doc-open')].find(b => b.textContent.includes(A))); await ready(); ok(app.doc.name === A && app.markups.length === n && n > 0 && current() === A, 'and from there it is open again, with them');
});

// ---- several at once -----------------------------------------------------------------------------------------
const file = (name, bytes, type = 'application/pdf') => new File([bytes], name, { type, lastModified: Date.now() - 60000 });
const drop = files => { const dt = new DataTransfer(); for (const f of files) dt.items.add(f); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); };
await part('several at once', async () => {
  await wipe(); const one = await made('One'), two = await made('Two'), three = await made('Three');
  drop([file('P1.pdf', one), file('P2.pdf', two), file('P3.pdf', three)]); await until(() => app.tabs.list.length === 3); await ready();
  ok(names() === 'P1.pdf,P2.pdf,P3.pdf' && current() === 'P1.pdf', `three dropped: a tab each, the first in view (${names()}; ${current()})`); ok(/^The first of 3 is in view/.test(told.at(-1)) && /under Files/.test(told.at(-1)) === phone, `and it says so (${told.at(-1)})`);
  await go('P3.pdf'); ok(app.doc.pageCount === 2 && (await app.search.itemsOf(0)).some(i => i.str === 'Three 1'), 'each is its own'); await box(100, 100); await app.saveNow(); ok(await store.hasFile(app.doc.id), 'and is kept on the device');
  // A tool set among them goes to the tray, as before.
  await wipe();
  // Picked in the file window of the browser.
  if (app.files.canPick) {
    const dir = await navigator.storage.getDirectory(), handles = [];
    for (const [n, b] of [['Q1.pdf', one], ['Q2.pdf', two], ['Q3.pdf', three]]) { const f = await dir.getFileHandle(n, { create: true }), w = await f.createWritable(); await w.write(b); await w.close(); handles.push(f); }
    const picker = window.showOpenFilePicker; let asked = null; window.showOpenFilePicker = async o => { asked = o; return handles.slice(0, 2); };
    if (phone) await app.files.openPicker(); else { await open('Start.pdf', await made('Start', 1)); await press($('btn-open')); }
    await until(() => app.tabs.list.some(t => t.name === 'Q2.pdf') && app.doc && app.doc.name === 'Q1.pdf'); await ready(); window.showOpenFilePicker = picker;
    ok(asked && asked.multiple === true && current() === 'Q1.pdf' && names().endsWith('Q1.pdf,Q2.pdf'), `two picked with the plus: two tabs, the first in view (${names()}; ${current()})`);
    await go('Q2.pdf'); ok(app.doc.handle && await app.doc.handle.isSameEntry(handles[1]) && app.doc.fileTime > 0, 'each knows its own file');
    await box(100, 100); await app.files.save(); await T.wait(60); const back = new Uint8Array(await (await handles[1].getFile()).arrayBuffer());
    ok(back.length !== two.length && !app.doc.dirty && (await (await handles[0].getFile()).arrayBuffer()).byteLength === one.length, 'Save writes into it, not into the other');
    // The program hands them over one after another: a tab each, the last in view.
    await wipe(); for (const f of handles) await app.files.openHandle(f); await ready(); ok(names() === 'Q1.pdf,Q2.pdf,Q3.pdf' && current() === 'Q3.pdf', `handed over by the program, one after another: the last is in view (${names()}; ${current()})`);
    for (const f of handles) await dir.removeEntry(f.name);
  } else ok(true, 'this browser has no file window that gives links to files');
  await wipe(); const dt = new DataTransfer(); for (const [n, b] of [['R1.pdf', one], ['R2.pdf', two]]) dt.items.add(file(n, b)); $('file').files = dt.files; $('file').dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => app.tabs.list.length === 2); await ready(); ok(names() === 'R1.pdf,R2.pdf' && current() === 'R1.pdf' && $('file').multiple, `two picked in the plain file window: the same (${names()}; ${current()})`);
  // One that is damaged is named, the others open.
  const err = console.error; console.error = () => {}; await wipe();
  drop([file('Bad.pdf', new TextEncoder().encode('no PDF at all')), file('S1.pdf', one), file('Worse.pdf', new Uint8Array(400)), file('S2.pdf', two)]); await until(() => app.tabs.list.length === 2 && /Worse/.test(sheet())); await ready(); console.error = err;
  ok(names() === 'S1.pdf,S2.pdf' && current() === 'S1.pdf', `two damaged files among four: the others open, the first good one in view (${names()}; ${current()})`);
  ok(/Bad\.pdf/.test(sheet()) && /Worse\.pdf/.test(sheet()) && !/S1/.test(sheet()), `and they are named: ${sheet()}`); if (!phone) await shot(`${tag}-damaged`); app.ui.closeSheet();
  // The same file twice stays one tab.
  drop([file('S2.pdf', two), file('S2.pdf', two)]); await until(() => current() === 'S2.pdf'); await ready(); await T.wait(200); ok(names() === 'S1.pdf,S2.pdf' && current() === 'S2.pdf', `one that is open already: its tab comes to the front (${names()}; ${current()})`);
  await box(120, 120); await box(320, 120); app.undo(); await T.wait(50); app.viewer.setView({ scale: app.viewer.fitScale * 2.5, tx: -100, ty: -80 }, { settle: true }); await T.wait(250); const at = where();
  await app.openBytes('S2.pdf', two); await ready(); ok(app.tabs.list.length === 2 && app.markups.length === 1 && app.undoStack.length === 1 && app.redoStack.length === 1 && same(where(), at), `opened once more while it is in view: nothing is lost, not even Undo or the view (${app.markups.length}, ${app.undoStack.length}, ${app.redoStack.length})`);
  await go('S1.pdf'); await app.openBytes('S2.pdf', two); await ready(); ok(current() === 'S2.pdf' && app.tabs.list.length === 2 && app.undoStack.length === 1 && app.redoStack.length === 1 && same(where(), at), 'and the same while another is in view');
  // A newer version of a file takes the place of the one before, in its tab, whether that one is in view or not.
  await wipe(); const ID = 'AB12'.repeat(8), v = async word => made(word, 2, [842, 595], ID); await open('V.pdf', await v('First')); await open('W.pdf', one); const v1 = idOf('V.pdf');
  await open('V.pdf', await v('Second'), { modified: Date.now() + 60000 }); await until(() => app.doc.id !== v1); await T.wait(100); const v2 = app.doc.id;
  ok(names() === 'V.pdf,W.pdf' && current() === 'V.pdf' && v2 !== v1 && (await app.search.itemsOf(0)).some(i => i.str === 'Second 1') && !await store.getDoc(v1), `the newer copy of a drawing that is open behind another takes the place of its tab (${names()}; ${current()})`);
  await open('V.pdf', await v('Third'), { modified: Date.now() + 120000 }); await until(() => app.doc.id !== v2); await T.wait(100); ok(names() === 'V.pdf,W.pdf' && current() === 'V.pdf' && !await store.getDoc(v2) && (await store.listDocs()).length === 2, `and of the one that is in view (${names()})`);
  // It has changes, and both are kept: two tabs of one name.
  await box(200, 200); const going = app.openBytes('V.pdf', await v('Fourth'), { modified: Date.now() + 180000 }); await until(() => /already on this device/.test(sheet())); button('Open the file').click(); await going; await ready();
  ok(names() === 'V.pdf,W.pdf,V.pdf' && !app.markups.length && app.tabs.list[0].dirty, `one with changes stays beside it (${names()})`); await app.tabs.show(app.tabs.list[0].id); await ready(); ok(app.markups.length === 1, 'with its markup');
});

// ---- Review Focus 3: work in hand -----------------------------------------------------------------------------
const P = 'Site plan.pdf', Q = 'Roof plan.pdf';
const pair = async () => { await wipe(); await open(Q, await made('Roof', 2)); await open(P, await made('Site', 2)); };
await part('a note being typed', async () => {
  const type = words => { const e = app.el.editor; e.focus(); e.value = words; e.dispatchEvent(new Event('input', { bubbles: true })); };
  await pair(); app.setTool('text'); T.tap(200, 200); await until(() => app.editing); type('Move this board');
  await go(Q); ok(!app.markups.length && !app.editing && !app.undoStack.length && getComputedStyle(app.el.editor).display === 'none', 'a note half typed: the other drawing has none of it');
  await go(P); ok(app.markups.length === 1 && app.markups[0].text === 'Move this board' && app.undoStack.length === 1, `and here it is, with a step to undo (${app.markups.map(m => m.text)})`);
  // The same, and the tab is closed.
  app.setTool('text'); T.tap(400, 300); await until(() => app.editing); type('And this one'); await close(P);
  await ready(); ok(current() === Q && !app.markups.length && (await stored(P)).markups.map(m => m.text).join() === 'Move this board,And this one', `closed while typing: the words are kept (${(await stored(P)).markups.map(m => m.text)})`);
});
await part('a polyline half drawn', async () => {
  for (const how of ['change', 'close']) {
    await pair(); app.setTool('polyline'); T.tap(100, 100); T.tap(300, 100); T.tap(300, 300); await T.wait(60); ok(app.tools.tapping, 'three points of a polyline');
    if (how === 'change') await go(Q); else await close(P); await ready();
    ok(current() === Q && !app.markups.length && !app.tools.tapping && !app.el.draft.childNodes.length && $('polybar').hidden, `${how}: nothing of it lands in the other drawing`); T.tap(500, 300); await T.wait(60); ok(!app.markups.length, 'nor with the next tap');
    ok((await stored(P)).markups.length === 1 && (await stored(P)).markups[0].pts.length === 3, `${how}: what was tapped so far is kept, as when a sheet is turned (${JSON.stringify((await stored(P)).markups.map(m => m.pts.length))})`);
  }
});
await part('a stroke of the pen', async () => {
  // The other drawing was asked for a moment ago; the hand goes on drawing.
  await pair(); app.setTool('pen'); const [x, y] = T.c(200, 200); T.ev('pointerdown', x, y); for (let i = 1; i < 8; i++) T.ev('pointermove', x + 10 * i, y + 5 * i);
  const id = idOf(Q), going = app.tabs.show(id); await T.wait(250); for (let i = 8; i < 14; i++) T.ev('pointermove', x + 10 * i, y + 5 * i); const during = app.doc.name; T.ev('pointerup', x + 140, y + 70); await going; await until(() => current() === Q); await ready();
  const got = (await stored(P)).markups; ok(during === P && got.length === 1 && Math.max(...got[0].pts.map(p => p[0])) - Math.min(...got[0].pts.map(p => p[0])) > 100 / app.viewer.view.scale && !app.markups.length, `a stroke that was begun is finished on its own drawing, whole (${got.length}, ${got[0] && got[0].pts.length} points; the other ${app.markups.length})`);
});
await part('a photo being taken in', async () => {
  await pair(); const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const g = c.getContext('2d'); g.fillStyle = '#8aa1b4'; g.fillRect(0, 0, 2400, 1800); const pic = new File([await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))], 'photo.jpg', { type: 'image/jpeg' });
  for (const how of ['change', 'close']) {
    if (how === 'close') await go(P); app.setTool('pin'); T.tap(300, 200 + (how === 'close' ? 150 : 0)); await until(() => /^Pin/.test(sheet())); const note = $('sheet').querySelector('textarea'); note.focus(); note.value = 'Tray sags'; note.dispatchEvent(new Event('input', { bubbles: true }));
    const dt = new DataTransfer(); dt.items.add(pic); $('file-camera').files = dt.files; $('file-camera').dispatchEvent(new Event('change', { bubbles: true })); await T.wait(10);
    await app.tabs[how === 'change' ? 'show' : 'close'](idOf(how === 'change' ? Q : P)); await until(() => current() === Q); await ready();
    const p = (await stored(P)).markups.at(-1); ok(current() === Q && !app.markups.length && !sheet() && p.note === 'Tray sags' && photosOf(p).length === 1 && !!await store.getAsset(photosOf(p)[0]), `${how}: a photo still coming in and the note are kept with their pin (${p.note}, ${photosOf(p).length}; the other drawing ${app.markups.length})`);
  }
});
await part('an answer in a form', async () => {
  await wipe(); await open(Q, await made('Roof', 1)); await open('Checklist.pdf', await bytesOf('test-form.pdf')); const f = await app.forms.fieldsOf(0), n = f.findIndex(x => x.name === 'site.address'); app.forms.tap(`0:${n}`); await until(() => sheet()); await T.wait(80); const i = $('sheet').querySelector('input, textarea'); i.focus(); i.value = '1 Example Street'; i.dispatchEvent(new Event('input', { bubbles: true }));
  await app.tabs.show(idOf(Q)); await ready(); ok(current() === Q && !Object.keys(app.doc.form).length, 'an answer half typed is not in the other drawing'); await go('Checklist.pdf'); ok(app.doc.form['site.address'] === '1 Example Street', 'it is in its own');
});
await part('the scales being checked', async () => {
  await wipe(); await open(Q, await made('Roof', 1)); await open(P, await made('Site', 40)); const errors = window.__errs.length; app.scales.check(); await until(() => /check|sheet/i.test(sheet()), 3000); const inBox = sheet();
  await app.tabs.show(idOf(Q)); await ready(); await T.wait(400); ok(current() === Q && !app.markups.length && !app.undoStack.length && !sheet() && window.__errs.length === errors, `a check of all the scales that is running stops, and nothing goes wrong (${inBox.slice(0, 60)}; ${window.__errs.slice(errors)})`); await go(P); ok(app.doc.pageCount === 40, 'and the drawing is there');
  // What was said about a scale is said once, not every time the drawing comes to the front.
  app.doc.scale.def = 0.0352778; const says = async () => { const n = told.length; app.setTool('dim'); await T.wait(700); app.setTool('select'); app.ui.closeSheet(); return told.slice(n).filter(t => /^Scale /.test(t)).length; }; const first = await says(); await go(Q); await go(P); const again = await says(); ok(first === 1 && !again, `the scale is said when the first measurement is made, and not again after a change of tabs (${first}, ${again})`);
});
await part('a Save that is running', async () => {
  if (!app.files.canPick) return ok(true, 'no Save here');
  await wipe(); const dir = await navigator.storage.getDirectory(), f = await dir.getFileHandle('Saved.pdf', { create: true }), w = await f.createWritable(); await w.write(await made('Saved', 2)); await w.close();
  await open(Q, await made('Roof', 1)); await app.files.openHandle(f); await ready(); await box(100, 100); const build = app.buildPdf; app.buildPdf = async o => { await T.wait(500); return build(o); };
  const saving = app.files.save(); await T.wait(80); const going = app.tabs.show(idOf(Q)); await T.wait(100); ok(app.doc.name === 'Saved.pdf', 'another tab waits until the drawing is written'); await saving; await going; await ready(); app.buildPdf = build;
  const t = app.tabs.list.find(x => x.name === 'Saved.pdf'); ok(current() === Q && !t.dirty && !app.doc.handle, `then it comes: the one that was saved has no dot, the other is not taken for it (${t.dirty})`); const d = await stored('Saved.pdf'); ok(d.dirty === false && d.fileTime === (await f.getFile()).lastModified, 'and what the file was like is noted with the right one'); await dir.removeEntry('Saved.pdf');
});
await part('an export that is running', async () => {
  await pair(); await box(100, 100); await box(300, 100); const real = app.viewer.pageInfo; const doc = app.doc;
  const load = app.assets.load; app.ui.busy('Building PDF…'); const out = (async () => { await T.wait(400); const b = await app.buildPdf({ flatten: false }); app.ui.busy(null); return b; })(); await T.wait(50);
  const going = app.tabs.show(idOf(Q)); await T.wait(150); ok(app.doc === doc, 'a tab waits for long work on the drawing in view'); const b = await out; await going; await ready(); ok(current() === Q, 'and comes when that is done'); const { importPdf } = await import('/js/pdf-export.js'); ok((await importPdf(L, b)).markups.length === 2, 'the export is of the right drawing');
});

// ---- when it cannot be kept -----------------------------------------------------------------------------------
await part('no room', async () => {
  await pair(); const put = IDBObjectStore.prototype.put; let full = ''; const warn = console.warn; console.warn = () => {};
  IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a); if (full === 'all' || (full && this.name === full)) this.transaction.abort(); return r; };
  try {
    full = 'all'; await box(100, 100); told.length = 0; await app.tabs.close(idOf(P)); await T.wait(200);
    ok(app.tabs.list.length === 2 && current() === P && app.markups.length === 1 && told.some(t => /stays open/.test(t)), `a tab whose drawing cannot be stored stays open, and says why (${told})`);
    ok(await until(() => /not being kept/.test(sheet())), 'it is said in a box as well'); app.ui.closeSheet();
    // Changing is not closing: it stays whole in memory.
    await go(Q); ok(current() === Q && !app.markups.length, 'the other one can be looked at all the same'); app.ui.closeSheet(); ok(await app.saveNow() === false, 'saveNow says that something is not kept');
    await open('New here.pdf', await made('New', 1)); app.ui.closeSheet(); await box(200, 200); for (const n of ['More.pdf', 'Again.pdf']) { await open(n, await made(n, 1)); app.ui.closeSheet(); }
    await go('New here.pdf'); ok(app.markups.length === 1 && app.doc.pageCount === 1 && !!app.doc.bytes, 'one whose pages found no room is not let go of, however many are opened after it'); await go(P); ok(app.markups.length === 1 && app.undoStack.length === 1, 'nor is the first');
    told.length = 0; await app.tabs.close(idOf('More.pdf')); await T.wait(100); ok(app.tabs.list.some(t => t.name === 'More.pdf') && told.some(t => /More\.pdf stays open/.test(t)), `one that is not in view cannot be closed either (${told})`); if (!phone) await shot(`${tag}-stays`);
    full = ''; ok(await app.saveNow() === true, 'with room again all of them are kept'); for (const n of [P, 'New here.pdf', 'More.pdf', 'Again.pdf']) { const d = await stored(n); if (!d || !await store.hasFile(d.id)) ok(false, `${n} is not on the device`); }
    ok((await stored('New here.pdf')).markups.length === 1 && (await stored(P)).markups.length === 1, 'with their markups'); ok(await close('More.pdf') && await close(P), 'and now they can be closed');
  } finally { IDBObjectStore.prototype.put = put; console.warn = warn; }
});

// ---- what else belongs to a drawing ----------------------------------------------------------------------------
await part('a photo only Undo of another tab knows', async () => {
  await pair(); const cv = document.createElement('canvas'); cv.width = 60; cv.height = 40; cv.getContext('2d').fillRect(0, 0, 60, 40);
  const photo = await app.assets.fromFile(new File([await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9))], 'p.jpg', { type: 'image/jpeg' }));
  app.pushUndo(); app.markups.push({ id: 'PINXXXXXXXXXXXXX', type: 'pin', page: 0, k: 1, n: 1, p: { x: 300, y: 300 }, color: '#e11d2a', opacity: 1, size: 1, note: 'Cracked cover', photos: [photo.id] }); app.changed(); app.select('PINXXXXXXXXXXXXX'); app.deleteSelected(); await app.saveNow();
  await go(Q); for (const n of ['T1.pdf', 'T2.pdf', 'T3.pdf']) await open(n, await made(n, 1)); await app.assets.sweep(); ok(!!await store.getAsset(photo.id), 'a photo that only the Undo of another tab can bring back is kept');
  await close('T1.pdf'); await T.wait(300); ok(!!await store.getAsset(photo.id), 'also when some other tab is closed'); await go(P); app.undo(); await T.wait(60); ok(photosOf(app.getMarkup('PINXXXXXXXXXXXXX')).length === 1 && !!app.assets.get(photo.id), 'and Undo brings it back'); app.redo(); await app.saveNow();
  await close(P); ok(await until(async () => !await store.getAsset(photo.id), 5000), 'once its tab is closed nothing can bring it back: it is cleared out');
});
await part('the way back of links', async () => {
  await wipe(); await open(A, await bytesOf('test-features.pdf')); const link = async () => { for (let i = 0; i < app.doc.pageCount; i++) { if (i !== app.doc.pageIndex) await app.goPage(i); await until(() => app.links.list().length, 600); const l = app.links.list().find(x => x.kind === 'page'); if (l) return l; } return null; };
  const l = await link(); if (!l) return ok(false, 'the test drawing has a link in it'); await T.wait(400); await app.links.tap(l.id); await until(() => app.links.trail === 1); await T.wait(350); const at = where();
  await open(B, await made('Lighting', 1)); ok(app.links.trail === 0 && $('linkback').hidden, 'a new drawing has no way back'); await go(A); ok(app.links.trail === 1 && !$('linkback').hidden && same(where(), at), `the one before has its own again (${app.links.trail}; ${$('linkback').textContent})`);
  app.links.back(); await until(() => app.links.trail === 0); ok(app.doc.name === A && app.links.trail === 0, 'and it works');
});
await part('a backup that brings a newer one', async () => {
  await pair(); const id = app.doc.id; await box(100, 100); await go(Q); const d = await stored(P), newer = { ...d, markups: [...d.markups, { ...d.markups[0], id: 'FROMTHEOTHERXXXX' }], updated: d.updated + 5000 }; await store.saveDoc(newer);
  await go(P); ok(app.doc.id === id && app.markups.length === 2, `what is stored has been changed by somebody else: that is what comes, not what was kept in memory (${app.markups.length})`); await box(300, 300); await app.saveNow(); ok((await stored(P)).markups.length === 3, 'and it goes on from there');
});
await part('Revu originals', async () => {
  await wipe(); await open('Office.pdf', await bytesOf('revu-like.pdf')); await until(() => app.markups.some(m => app.revu.isGhost(m))); await open(Q, await made('Roof', 1)); await go('Office.pdf');
  const g = app.markups.find(m => app.revu.isGhost(m) && m.page === app.doc.pageIndex && m.rect); app.select(g.id); app.nudge(20, 0); await T.wait(300); const n = app.revu.hidden; await go(Q); await go('Office.pdf'); await T.wait(300);
  ok(n > 0 && app.revu.hidden === n && app.undoStack.length === 1, `an original that was moved here stays hidden in the picture of the page (${n}, ${app.revu.hidden})`); app.undo(); await T.wait(300); ok(app.revu.hidden === 0 && app.revu.isGhost(app.getMarkup(g.id)), 'and Undo brings it back');
});
await part('the picture', async () => {
  await wipe(); await open(A, await made('Power', 2)); await app.goPage(1); await ready(); const sum = () => { const c = app.el.base, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = c.width * 7 + c.height; for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) >>> 0; return s; };
  await T.wait(200); const was = sum(); await open(B, await made('Lighting', 2)); await T.wait(200); ok(sum() !== was, 'two drawings that look different'); let blank = false; const look = () => { if (app.doc.name === A && (app.el.layer.classList.contains('loading') || sum() !== was)) blank = true; };
  const id = idOf(A); app.on('page', look); await app.tabs.show(id); look(); ok(app.doc.name === A && !blank && sum() === was, 'the sheet of the one that comes back is there at once, not a white page'); await T.wait(400); ok(sum() === was, 'and the same when it has been drawn anew');
  const l1 = $('page-label').textContent; await wipe(); await open(A, await bytesOf('test-features.pdf')); await until(() => /[A-Z]\d{2}/.test($('page-label').textContent), 4000); const label = $('page-label').textContent; await open(B, await made('Lighting', 1)); let other = 0; const obs = new MutationObserver(() => { if (app.doc.name === A && $('page-label').textContent !== label) other++; }); obs.observe($('page-label'), { childList: true, subtree: true, characterData: true });
  await go(A); await T.wait(300); obs.disconnect(); ok($('page-label').textContent === label && !other, `the name of the sheet is there at once too (${label.replace(/\s+/g, ' ')}; ${other} others in between; ${l1.length})`);
  // One whose PDF was closed in the meantime: while it is read again its picture lies where the sheet is going to be, and nothing is greyed over it.
  await wipe(); const four = ['Power', 'Lighting', 'Data', 'Fire']; for (const w of four) { await open(`${w}.pdf`, await made(w, 1)); await T.wait(250); if (w === 'Power') { app.viewer.setView({ scale: app.viewer.fitScale * 2, tx: -150, ty: -90 }, { settle: true }); await T.wait(300); } }
  const stage = app.el.stage, p0 = idOf('Power.pdf'), seen = []; let whole = null;
  const watch = new MutationObserver(() => { const i = stage.querySelector('.stage-still canvas'); if (i && !whole) { const r = i.getBoundingClientRect(), t = phone ? null : row()[0]; whole = [r.left, r.top, r.width, r.height]; seen.push(app.doc.name, getComputedStyle($('busy')).opacity, t ? t.classList.contains('coming') : true); } }); watch.observe(stage, { childList: true });
  await app.tabs.show(p0); watch.disconnect(); const r1 = app.el.layer.getBoundingClientRect(), off = whole ? Math.max(...[r1.left, r1.top, r1.width, r1.height].map((n, i) => Math.abs(n - whole[i]))) : 99;
  ok(whole && seen[0] === 'Fire.pdf' && off < 1.5, `one that has to be read again: its picture is there before the drawing is, in the very place (${off.toFixed(1)} px off)`);
  ok(seen[1] === '0' && seen[2], `with no veil over it, and its tab in front (${seen})`); ok(!stage.querySelector('.stage-still') && app.doc.name === 'Power.pdf' && !row().some(t => t.classList.contains('coming')), 'and it is gone when the sheet itself is there'); await T.wait(300);
  // Left again before its sheet was drawn: there is a picture all the same.
  await app.tabs.show(idOf('Lighting.pdf')); let grey = 0; const on = () => { if (app.el.layer.classList.contains('loading')) grey++; }; app.on('page', on); for (const w of ['Data', 'Lighting', 'Data', 'Lighting']) await app.tabs.show(idOf(`${w}.pdf`)); ok(!grey, `to and fro without a wait: never a white sheet (${grey})`);
  const wide = []; for (let i = 0; i < 3; i++) for (const w of four) { await app.tabs.show(idOf(`${w}.pdf`)); wide.push(app.el.base.width); } const full = app.viewer.fitScale * Math.min(devicePixelRatio || 1, 3) * 842; ok(Math.min(...wide) > full * 0.45, `round and round without a wait: what is shown at first is a half of the size at the least (${Math.min(...wide)} of ${Math.round(full)})`);
});

// ---- the row and the hand -------------------------------------------------------------------------------------
if (!phone) await part('the row', async () => {
  await wipe(); const long = 'Reflected ceiling plan level 4 east with a long name'; for (let i = 1; i <= 9; i++) await open(`${long} ${i}.pdf`, await made(`Plan${i}`, 1));
  const list = $('tablist'), inside = t => { const a = t.getBoundingClientRect(), b = list.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; }, cur = () => tabOf($('doc-name').textContent);
  ok($('btn-tabs').getClientRects().length > 0, 'a button at its end lists all of them'); await press($('btn-tabs')); ok($('menu').querySelectorAll('.menu-row').length === 9 && $('menu').querySelectorAll('[aria-checked="true"]').length === 1, 'nine rows, one with a tick'); app.menu.close();
  ok(list.scrollWidth > list.clientWidth + 100 && $('tabs').scrollWidth <= $('tabs').clientWidth + 1, `nine with long names: the row scrolls (${list.scrollWidth} in ${list.clientWidth})`); ok(inside(cur()) && /9\.pdf$/.test($('doc-name').textContent), 'the one in view can be seen, all of it');
  const vis = $('doc-name').getBoundingClientRect(); ok(vis.width > 120 && getComputedStyle($('doc-name')).color !== 'rgba(0, 0, 0, 0)' && !$('doc-name').classList.contains('tight'), `and its name can be read (${Math.round(vis.width)} px)`);
  const plus = $('btn-open').getBoundingClientRect(), end = $('tabs').getBoundingClientRect(); ok(plus.right <= end.right + 0.5 && plus.width >= 24, 'the plus stays in sight');
  await app.tabs.show(app.tabs.list[0].id); await ready(); await T.wait(400); ok(inside(cur()) && /1\.pdf$/.test($('doc-name').textContent), 'the first one, brought into view'); await shot(`${tag}-full`);
  if (pc) { list.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true })); await T.wait(300); ok(list.scrollLeft > 60, `the wheel over the row moves it (${Math.round(list.scrollLeft)})`); app.ui.refresh(); ok(list.scrollLeft > 60, 'and it stays there'); }
  // Right-click, and holding.
  const rows = () => [...$('menu').querySelectorAll('.menu-row')], third = tabOf(' 3.pdf'); third.scrollIntoView({ inline: 'center', block: 'nearest' }); await T.wait(300); const r = third.getBoundingClientRect(), at = [r.left + 40, r.top + r.height / 2];
  if (pc) third.querySelector('.tab-go').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at[0], clientY: at[1], button: 2 })); else { const t = document.elementFromPoint(...at); T.finger('pointerdown', ...at, t); await T.wait(650); T.finger('pointerup', ...at, t); t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
  await T.wait(60); ok(rows().map(x => x.querySelector('.menu-title').textContent).join() === 'Open on the other side,Close,Close the others' && /1\.pdf$/.test(current()), `${pc ? 'a right-click' : 'holding it'} offers: ${rows().map(x => x.textContent)}`); await shot(`${tag}-menu`);
  rows()[2].click(); await until(() => app.tabs.list.length === 1); await ready(); ok(names() === `${long} 3.pdf` && current() === names() && (await store.listDocs()).length === 9, `Close the others leaves that one, and all are on the device (${names()})`);
  if (pc) { await open('Middle.pdf', await made('Middle', 1)); const go2 = tabOf('Middle').querySelector('.tab-go'); go2.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 })); await until(() => app.tabs.list.length === 1); ok(names() === `${long} 3.pdf`, 'the middle button closes a tab'); await ready(); }
  // With the keys: one stop for the Tab key, the arrows go along, Enter shows, Delete closes.
  await open('K1.pdf', await made('K1', 1)); await open('K2.pdf', await made('K2', 1)); const markups = app.markups.length; tabOf('K2.pdf').querySelector('.tab-go').focus(); const focus = () => (document.activeElement.closest('.tab') || { textContent: 'nowhere' }).textContent;
  await hand.key('Left'); ok(focus().includes('K1.pdf') && current() === 'K2.pdf', `an arrow goes to the next tab (${focus()})`); await hand.key('Enter'); await until(() => current() === 'K1.pdf'); await ready(); ok(current() === 'K1.pdf' && focus().includes('K1.pdf'), `Enter shows it, and the cursor stays there (${focus()})`);
  await hand.key('Delete'); await until(() => !names().includes('K1.pdf')); await ready(); ok(!names().includes('K1.pdf') && app.markups.length === markups && focus().includes('K2.pdf'), `Delete closes it (${names()}; ${focus()})`);
  await app.tabs.next(1); await ready(); ok(current() === `${long} 3.pdf`, 'the next one, round to the first'); await app.tabs.next(-1); await ready(); ok(current() === 'K2.pdf', 'and back');
  const quick = [app.tabs.next(1), app.tabs.next(1), app.tabs.next(1)]; await Promise.all(quick); await ready(); ok(current() === `${long} 3.pdf`, `three at once: three on (${current()})`);
});
// ---- the start page, and Files on the phone --------------------------------------------------------------------
await part('open now', async () => {
  await wipe(); for (const w of ['Ground', 'First', 'Roof']) await open(`${w}.pdf`, await made(w, 1)); await app.ui.showHome(true); await T.wait(60);
  const home = $('home'), head = w => [...home.querySelectorAll('h2')].find(e => e.textContent === w), list = w => { const e = head(w); return e ? [...e.nextElementSibling.querySelectorAll('.doc')] : []; };
  const open1 = () => list('Open now').map(d => d.querySelector('.doc-open').title).join(), rest = () => list('On this device').map(d => d.querySelector('.doc-open').title).join(), at = w => [...home.querySelectorAll('.doc')].find(d => d.querySelector('.doc-open').title === w);
  ok(open1() === 'Ground.pdf,First.pdf,Roof.pdf' && !rest(), `Open now: ${open1()}`);
  if (phone) {
    const x = at('First.pdf').querySelector('[aria-label="Close First.pdf"]'); ok(x && x.getBoundingClientRect().width >= 44 && x.getBoundingClientRect().height >= 44, 'without tabs each of them can be closed here, with a finger'); await shot(`${tag}-open-now`);
    if (x) await press(x); await until(() => rest() === 'First.pdf'); ok(open1() === 'Ground.pdf,Roof.pdf' && rest() === 'First.pdf' && !home.hidden && current() === 'Roof.pdf', `First closed: open are ${open1()}, on this device ${rest()}`);
    const y = at('Roof.pdf').querySelector('[aria-label="Close Roof.pdf"]'); if (y) await press(y); await until(() => rest().includes('Roof')); await T.wait(80); ok(open1() === 'Ground.pdf' && current() === 'Ground.pdf' && !home.hidden, `the one in view closed: the list stays, ${current()} comes into view behind it`);
  } else { ok(!home.querySelector('[aria-label^="Close "]'), 'where there are tabs their crosses close them'); await app.tabs.close(idOf('First.pdf')); await until(() => rest() === 'First.pdf', 1500); ok(open1() === 'Ground.pdf,Roof.pdf' && rest() === 'First.pdf', `a tab closed while the page is up: ${open1()} and ${rest()}`); await app.tabs.close(idOf('Roof.pdf')); await app.ui.showHome(true); }
  await app.tabs.show(idOf('Ground.pdf')); await open('Cellar.pdf', await made('Cellar', 1)); await app.ui.showHome(true); await until(() => open1().includes('Cellar'), 1500); ok(open1() === 'Ground.pdf,Cellar.pdf', `one opened: ${open1()}`);
  // The bin on the drawing in view.
  const ask = window.confirm, toast = app.ui.toast, told = []; window.confirm = () => true; app.ui.toast = t => { told.push(t); }; app.prefs.tabClosed = false;
  await press(at('Cellar.pdf').querySelector('.doc-del')); await until(async () => !(await stored('Cellar.pdf'))); await until(() => !open1().includes('Cellar')); await T.wait(120);
  ok(current() === 'Ground.pdf' && app.doc && app.doc.name === 'Ground.pdf' && !(await stored('Cellar.pdf')) && open1() === 'Ground.pdf', `the bin on the drawing in view: gone, and the one beside it is in view (${app.doc && app.doc.name})`); ok(!told.some(t => /Still under Files/.test(t)), `nobody says it is still there (${told})`);
  await app.ui.showHome(true); await press(at('Ground.pdf').querySelector('.doc-del')); await until(async () => !(await stored('Ground.pdf'))); await T.wait(120); ok(!app.doc && !home.hidden && !open1() && rest().split(',').sort().join() === 'First.pdf,Roof.pdf', `and on the last one that is open: the start page, with ${rest()}`);
  window.confirm = ask; app.ui.toast = toast; app.prefs.tabClosed = true;
});

// ---- two of the same name, from two jobs --------------------------------------------------------------------------
await part('two of the same name', async () => {
  const N = 'E101 Power.pdf', ID = ['0123456789ABCDEF0123456789ABCDEF', 'FEDCBA9876543210FEDCBA9876543210', '00112233445566778899AABBCCDDEEFF'], when = () => app.tabs.list.map(t => t.when), clock = /^opened .*\d{1,2}[:.]\d\d/;
  const said = () => row().map(t => { const go = t.querySelector('.tab-go'), w = t.querySelector('.tab-when'); return { shown: w.getClientRects().length ? w.textContent : '', title: go.title, heard: go.getAttribute('aria-label'), x: t.querySelector('.tab-x').getAttribute('aria-label') }; });
  const rows = async () => { await app.ui.showHome(true); await T.wait(80); const r = [...$('home').querySelectorAll('.doc')].map(e => { const w = e.querySelector('.doc-when'); return `${e.querySelector('.doc-name').textContent}|${w ? w.textContent : ''}`; }); if (app.doc) await app.ui.showHome(false); return r; };
  await wipe(); await open(N, await made('House', 1, undefined, ID[0])); await open('E102 Data.pdf', await made('Data', 1));
  ok(when().join('') === '' && (await rows()).every(r => r.endsWith('|')) && (phone || said().every(t => !t.shown && !/opened/.test(t.title + t.heard))), `no two alike: nothing more than the names (${when()})`);
  await open(N, await made('School', 1, undefined, ID[1])); const [a, , b] = app.tabs.list;
  ok(app.tabs.list.length === 3 && clock.test(a.when) && clock.test(b.when) && a.when !== b.when && !when()[1], `two of one name: the time each was opened, and never the same (${when()})`);
  const list = await rows(); ok(list.join() === `${N}|${a.when},E102 Data.pdf|,${N}|${b.when}`, `in the list of the open drawings (${list})`);
  if (!phone) {
    const s = said(); ok(s[0].shown === a.when && s[2].shown === b.when && !s[1].shown, `on their tabs (${s.map(t => t.shown)})`);
    ok(s[0].title === `${N}, ${a.when}` && s[0].heard === `${N}, ${a.when}` && s[0].x === `Close ${N}, ${a.when}` && s[1].title === 'E102 Data.pdf', `in the tooltip, and read out (${s[0].title}; ${s[0].x})`);
    ok(row().every(t => { const r = t.getBoundingClientRect(), w = t.querySelector('.tab-when').getBoundingClientRect(), x = t.querySelector('.tab-x').getBoundingClientRect(); return !w.width || (w.left > r.left && w.right <= x.left + 1); }), 'all of it on the tab, beside the cross'); await shot(`${tag}-same-name`);
    app.ui.closeSheet(); $('btn-tabs').click(); await T.wait(60); const m = [...$('menu').querySelectorAll('.menu-row')].map(r => r.textContent.trim()); app.menu.close(); ok(m.length === 3 && m[0].includes(a.when) && m[2].includes(b.when) && !/opened/.test(m[1]), `in the list behind the button (${m})`);
  } else { await app.ui.showHome(true); await T.wait(80); await shot(`${tag}-same-name`); await app.ui.showHome(false); }
  await app.saveNow(); await restart(); ok(F().tabs.list.map(t => t.when).join() === when().join(), `the same after a restart (${F().tabs.list.map(t => t.when)})`); over();
  await open(N, await made('Shop', 1, undefined, ID[2])); ok(new Set(when().filter(Boolean)).size === 3, `three of them (${when()})`); await app.tabs.close(app.doc.id); await until(() => app.tabs.list.length === 2); await ready();
  await app.tabs.close(b.id); await T.wait(60); ok(app.tabs.list.length <= 2 && when().join('') === '', `one left of that name: nothing more than the name (${when()})`);
});

// ---- page work, and a drawing that goes at the same moment ------------------------------------------------------
await part('a page being added', async () => {
  const wrong = [], error = console.error, alert = app.ui.alert; console.error = (...a) => { wrong.push(a.map(String).join(' ')); }; app.ui.alert = (...a) => { wrong.push(a.join(': ')); };
  const inside = async name => { const d = await stored(name); if (!d) return `${name} gone`; const pdf = await app.pdfjs.getDocument({ data: new Uint8Array(await store.loadFile(d.id)) }).promise, t = await (await pdf.getPage(1)).getTextContent(), r = `${name} ${t.items.map(i => i.str).join('')} ${pdf.numPages} of ${d.pageCount}`; pdf.destroy?.(); return r; };
  const id = () => app.doc.id, other = () => app.tabs.list.find(t => !t.current).id, page = () => app.pagesTool.blank();
  const DO = { closed: () => app.tabs.close(id()), removed: () => app.removeStored(id()), 'left for another tab': () => app.tabs.show(other()) };
  for (const [what, act] of Object.entries(DO)) for (const first of ['page', 'other']) for (const gap of [0, 1, 12]) {
    await wipe(); await open('Behind.pdf', await made('Behind', 5)); await open('Front.pdf', await made('Front', 2)); wrong.length = 0;
    const one = first === 'page' ? page() : act(); if (gap) await T.wait(gap); const two = first === 'page' ? act() : app.doc && page(); await Promise.all([one, two]).catch(e => wrong.push(e.message)); await until(() => $('busy').hidden); await T.wait(150);
    const front = await inside('Front.pdf'), back = await inside('Behind.pdf'), tabs = names(), pages = (/(\d) of \1$/.exec(front) || [])[1], more = (/(\d) of \1$/.exec(back) || [])[1];
    const fine = back.startsWith('Behind.pdf Behind 1 ') && (what === 'removed' ? front === 'Front.pdf gone' && more === '5' && tabs === 'Behind.pdf' : front.startsWith('Front.pdf Front 1 ') && +pages + +more === 8 && tabs === (what === 'closed' ? 'Behind.pdf' : 'Behind.pdf,Front.pdf'));
    if (!fine || wrong.length) ok(false, `${what}, ${first === 'page' ? 'while a page is added' : 'and a page asked for'} ${gap} ms later: ${front} | ${back} | tabs ${tabs} | ${wrong.join('; ')}`); else wrong.n = (wrong.n || 0) + 1;
  }
  ok(wrong.n === 18, `closed, removed or left while a page is added, or just before: each keeps its own pages, all of them or none (${wrong.n} of 18)`); console.error = error; app.ui.alert = alert;
});
app.ui.toast = ui0.toast; await wipe();
ok(!window.__errs.length, `nothing went wrong on the way ${window.__errs.join(' | ')}`);
