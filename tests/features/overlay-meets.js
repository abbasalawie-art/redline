// An overlay beside everything else that is new in 0.7.1: matched by hand on a dark sheet, seen in the magnifier there, under a newer copy of the drawing,
// on a tab that is closed while its file lacks the last markups, beside a run whose points are taken back. Every drawing and name in here is invented.
//   node tests/drive.mjs tests/features/overlay-meets.js [--size 1680x950 | --ipad | --phone] [--dark] --timeout 280
const store = await import('/js/store.js'), P = await import('/tests/overlay-plans.js'), { loadDoc } = await import('/js/pdf-export.js'), pdfjs = await import('/vendor/pdfjs/pdf.min.mjs');
const $ = id => document.getElementById(id), L = app.PDFLib, ov = app.overlay, D = app.darkSheet, { pc, phone } = app.look, TAP = app.look.pc ? 'Click' : 'Tap', night = matchMedia('(prefers-color-scheme: dark)').matches, tag = `overlay-meets-${app.look.name}${night ? '-dark' : ''}`;
const until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const bar = $('overbar'), on = k => bar.querySelector(`[data-key="${k}"]`), row = t => [...document.querySelectorAll('#pop button, #sheet button')].find(b => b.textContent.trim().startsWith(t) && b.getClientRects().length);
const said = () => bar.querySelector('.over-said'), words = () => (said() || {}).textContent || '', kind = () => (said() || { className: '' }).className.replace('over-said', '').trim(), prompt = () => (bar.querySelector('.over-say b') || {}).textContent || '';
const toast = () => ($('toast').hidden ? '' : $('toast').innerText.replace(/\s+/g, ' ').trim());
const press = async e => { if (!e) throw new Error('nothing to press'); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(80); }, poke = async (x, y) => { if (pc) await hand.click(x, y); else await hand.tap(x, y); await T.wait(30); };
const layer = () => ov.layers()[0], place = () => layer() && ov.placeOf(layer()), M = () => ov.matrixOf(layer()), rested = () => until(() => !ov.hand.now || !ov.hand.now.run);
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex && !!app.viewer.ground === D.on); await T.wait(80); };
const settled = async () => { await ov.idle(); await until(() => !layer() || !place() || ov.pics.ready(layer())); await T.wait(120); };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (ov.hand.now) ov.hand.stop(false); app.setTool('select'); app.ui.closePop(); app.ui.closeSheet({ soft: true }); app.menu.close(); } };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(120); };
const zoomTo = async (x, y, s) => { const r = app.el.stage; app.viewer.setView({ scale: s, tx: r.clientWidth / 2 - x * s, ty: r.clientHeight / 2 - y * s }, { settle: true }); await T.wait(60); };
const near = (p, q, d) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d, NAME = 'Example lighting.pdf';

const plan = P.plan(11), main = await P.sheet(L, plan), [C0, C1, C2] = P.corners(plan), overs = {}, OVER = async n => overs[n] || (overs[n] = await P.sheet(L, plan, { as: 'arch', ...P.CASES[n] }));
const where = (n, q) => P.go(P.CASES[n].m, ...q), OUT = n => P.out(M(), P.back(P.CASES[n].m), P.CASES[n].size), ROUGH = [1, 0, 0, 1, 24, -31];
const put = m => { const p = place(); delete layer().next; app.doc.over.layers[0].pages[app.doc.pageIndex] = { page: 0, w: p.w, h: p.h, W: p.W, H: p.H, m, sure: 2, by: 'hand' }; ov.pics.moved(layer()); app.viewer.fit(); };
/** `under` open and `over` on it, roughly where somebody would have dragged it. */
const lay = async (under, over, m = ROUGH) => { await wipe(); await app.openBytes(NAME, under); await ready(); const adding = ov.add('Example architect.pdf', over); await until(() => layer() && place() && ov.pics.ready(layer())); ov.hand.start(layer(), 'move'); await adding; put(m); ov.hand.stop(true); await settled(); };
/** Two pairs of points, each a few pixels beside its corner, the way a person does it. */
async function match(n, px = 3, zoom = 1) {
  await press(on('Line up')); await press(row('Match points')); await until(() => ov.hand.now && ov.hand.now.guest && app.snap.state !== 'reading'); let i = 0;
  const tap = async p => { if (zoom > 1 || phone) await zoomTo(...p, Math.max(zoom, phone ? 1 : 0)); const [x, y] = T.c(...p), w = 1.1 + 2.4 * i++; await poke(x + px * Math.cos(w), y + px * Math.sin(w)); await rested(); };
  for (const q of [C0, C1]) { if (!phone && zoom === 1) app.viewer.fit(); if (!ov.hand.now || ov.hand.now.mode !== 'points') break; await tap(P.go(M(), ...where(n, q))); await tap(q); }
}
const saved = async (edit = () => {}) => { const d = await loadDoc(L, await app.buildPdf({ flatten: false })); await edit(d); app.markSaved(); await app.saveNow(); return d.save({ useObjectStreams: false }); };
const again = d => { for (const p of d.getPages()) { const c = p.node.lookup(L.PDFName.of('Contents')), all = c instanceof L.PDFArray ? c.asArray().map(r => d.context.lookup(r)) : [c], text = all.map(s => (s instanceof L.PDFRawStream ? L.arrayAsString(L.decodePDFRawStream(s).decode()) : L.arrayAsString(s.getUnencodedContents()))).join('\n'); p.node.set(L.PDFName.of('Contents'), d.context.register(d.context.stream(`q\r\n${text}\r\nQ`))); } };
const box = async (x = 900) => { app.setTool('rect'); T.drag(x, 600, x + 300, 800); app.setTool('select'); app.select(null); await T.wait(80); };
/** What a file has in it: its pages, those with an overlay, the markups on the first. */
const inIt = async b => { const d = await loadDoc(L, b), N = L.PDFName.of, a = d.getPage(0).node.Annots(); return `${d.getPageCount()} pages, ${d.getPages().filter(p => p.node.get(N('RedlineOver'))).length} with an overlay, ${a ? a.size() : 0} markups`; };

const snaps = app.snap.on; T.snaps(true);

// ---- a dark sheet ----------------------------------------------------------------------------------------------------------
await part('matched by hand on a dark sheet', async () => {
  D.choose(true); await lay(main, await OVER('askew')); await T.wait(200); await press(on('Line up')); await press(row('Match points')); await until(() => ov.hand.now.guest && app.snap.state === 'on');
  // The mark stands on the corner of the overlay and can be seen there.
  const p = P.go(M(), ...where('askew', C0)); await zoomTo(...p, phone ? 1.4 : 1); const [x, y] = T.c(...p), g = $('over-glass');
  if (pc) { await hand.move(x - 7, y - 5); await T.wait(80); ok(!$('snaptip').hidden && $('snaptip').textContent === 'Endpoint', `the corner of the overlay is caught (${$('snaptip').textContent})`); } else { T.finger('pointerdown', x - 12, y - 8, g); await T.wait(600); ok(!$('loupe').hidden && $('loupesay').textContent === 'Endpoint', `the corner of the overlay is caught (${$('loupesay').textContent})`); }
  await shot(`${tag}-dark-point`); if (!pc) T.finger('pointercancel', x - 12, y - 8, g); await press(on('Cancel')); app.viewer.fit();
  await match('askew'); ok(prompt() === 'Matched: the lines meet' && OUT('askew') < 0.5, `two pairs: ${prompt()}, ${OUT('askew').toFixed(3)} mm out`); await shot(`${tag}-dark-matched`); await press(on('Done')); await until(() => !ov.hand.now); ok(kind() === 'good' && words() === 'Matched by hand', words()); app.viewer.fit(); await T.wait(500); await shot(`${tag}-dark-done`);
  // In its own colours it is drawn otherwise, and matched the same.
  layer().color = null; ov.pics.recolour(layer()); put(ROUGH); ov.setMode(null); await settled(); await match('askew'); await ov.hand.done(); ok(kind() === 'good' && OUT('askew') < 0.5, `in its own colours: ${words()}, ${OUT('askew').toFixed(3)} mm out`); app.viewer.fit(); await T.wait(500); await shot(`${tag}-dark-own`);
  // White again: it lies where it lay, and still says so.
  const m = M().join(); D.choose(false); await ready(); await settled(); ok(M().join() === m && words() === 'Matched by hand', 'on white paper again nothing has moved');
});
await part('scans on a dark sheet, and by itself', async () => {
  D.choose(true); await lay(await P.scan(L, pdfjs, main), await P.scan(L, pdfjs, await OVER('shrunk'))); await match('shrunk', 3, phone ? 1.4 : 1); await ov.hand.done(); ok(kind() === 'good' && OUT('shrunk') < 0.5, `two scans, compared as pictures: ${words()}, ${OUT('shrunk').toFixed(3)} mm out`);
  const one = P.plan(4, { kind: 'single', w: 44, h: 30 }), m = P.CASES.shrunk.m; await wipe(); await app.openBytes(NAME, await P.sheet(L, one, { as: 'bare' })); await ready(); await ov.add('Example architect.pdf', await P.sheet(L, one, { as: 'bare', m })); await settled(); ok(words() === 'Lined up by itself' && P.out(M(), P.back(m), P.A1) < 0.5, `a simple plan at 97 %: ${words()}`);
});
await part('the magnifier on a dark sheet', async () => {
  T.snaps(false); D.choose(true);
  for (const name of ['askew', 'turned']) for (const zoom of [0, 1.6]) {
    const t = P.back(P.CASES[name].m), m = [...t.slice(0, 4), t[4] + 23, t[5] - 17], from = P.go(m, ...where(name, C0)), to = P.go(m, ...where(name, C2)), l = Math.hypot(to[0] - from[0], to[1] - from[1]), along = i => [from[0] + (to[0] - from[0]) * i / l, from[1] + (to[1] - from[1]) * i / l];
    await lay(main, await OVER(name), m); if (zoom) await zoomTo(C0[0] + 40, C0[1] + 40, zoom); else app.viewer.fit(); await until(() => ov.pics.ready(layer()) && !!zoom === ov.pics.canvases(layer()).sharp && (zoom || ov.pics.canvases(layer()).whole)); await T.wait(300);
    app.setTool('dim'); const s = app.viewer.view.scale, z = s * 2.6, c = along(70); c[1] += 16 / z; const [x, y] = T.c(...c); T.finger('pointerdown', x, y, app.el.stage); await T.wait(450);
    const glass = document.querySelector('#loupe canvas'), g = glass.getContext('2d'), d = glass.width / glass.clientWidth, half = glass.width / 2, orange = (r, gg, b) => r - b > 50 && r > gg + 20, seen = (px, py) => { const q = g.getImageData(Math.round(px) - 1, Math.round(py) - 1, 3, 3).data; for (let k = 0; k < q.length; k += 4) if (orange(q[k], q[k + 1], q[k + 2])) return true; return false; };
    let hit = 0, beside = 0, n = 0; for (let i = 70 - 60 / z; i <= 70 + 60 / z; i += 2 / z) { const [u, v] = along(i); if (i < 8) continue; const px = half + (u - c[0]) * z * d, py = half + (v - c[1]) * z * d; n++; if (seen(px, py)) hit++; if (seen(px, py - 9 * d)) beside++; }
    await shot(`${tag}-dark-glass-${name}-${zoom ? 'near' : 'far'}`); T.finger('pointercancel', x, y, app.el.stage); app.setTool('select'); ok(n > 20 && hit > n * 0.95 && beside < n * 0.2, `an overlay that is ${name}, ${zoom ? 'close by' : 'the whole sheet'}: its wall is in the glass where it lies (${hit} of ${n}, ${beside} beside it)`);
  }
  T.snaps(true);
});
D.choose(false); await ready();

// ---- the drawing or the overlay is another one than before -------------------------------------------------------------------------------
await part('a newer copy under an overlay that was matched by hand', async () => {
  await lay(main, await OVER('askew')); await match('askew'); await ov.hand.done(); await settled(); const m = M().slice(), same = () => M().every((v, i) => Math.abs(v - m[i]) < 1e-3); ok(words() === 'Matched by hand', words());
  await app.openBytes(NAME, await saved(again), { modified: Date.now() + 60000 }); await ready(); await settled(); ok(layer() && same() && words() === 'Matched by hand' && kind() === 'good', `the same sheet, written anew by another program: ${words()}`);
  const NEW = async () => { await app.openBytes(NAME, await saved(d => { d.getPage(0).drawLine({ start: { x: 400, y: 400 }, end: { x: 900, y: 700 }, thickness: 3 }); }), { modified: Date.now() + 120000 }); await ready(); await settled(); };
  await NEW(); ok(same() && kind() === 'warn' && /^This sheet has changed/.test(words()), `the sheet has changed: ${words()}`); await shot(`${tag}-newer`);
  // That the lines meet was said of the sheet before: neither the hand that takes it nor one that leaves it as it lies says so again.
  await press(on('Line up')); await press(row('Match points')); ok(prompt() === `${TAP} a corner on the overlay` && !ov.hand.now.met, `taken in hand on the changed sheet: ${prompt()}`); await press(on('Cancel')); await until(() => !ov.hand.now); ok(same() && /^This sheet has changed/.test(words()), 'Cancel leaves it as it was');
  await press(on('Line up')); await press(row('Drag it')); await press(on('Done')); await until(() => !ov.hand.now); ok(same() && words() === 'Placed by hand' && kind() === '', `Done as it lies: ${words()}`);
  await press(on('Line up')); await press(row('Match points')); ok(prompt() === `${TAP} a corner on the overlay` && !ov.hand.now.met, 'to match it again it begins with the first corner'); await press(on('Cancel'));
  // What is sent out says where the lines do not meet, as the bar does.
  const { deliver } = app.ui; let note = ''; app.ui.deliver = (bytes, name, type, text) => { note = text; }; const send = async () => { note = ''; await press(on('Overlay options')); await press(row('Export with the overlay')); await until(() => note); return note; };
  try {
    put(ROUGH); await ov.hand.start(layer(), 'move'); if (pc) { await hand.key('ArrowRight'); } else T.drag(...C1, C1[0] + 9, C1[1] + 7); await rested(); await ov.hand.done(); await settled(); ok(/The lines do not meet\.$/.test(words()) && /is not lined up\.$/.test(await send()), `beside its place: ${words()} The file: ${note}`);
    put(ROUGH); await match('askew'); await ov.hand.done(); ok(words() === 'Matched by hand' && OUT('askew') < 0.5, `matched again: ${words()}`);
    ok(!/not lined up/.test(await send()), `and then: ${note}`);
  } finally { app.ui.deliver = deliver; }
});
await part('the PDF of the overlay is chosen again', async () => {
  await lay(main, await OVER('askew')); await match('askew'); await ov.hand.done(); await app.saveNow(); const m = M().slice(), key = layer().key, id = app.doc.id;
  const lose = async () => { await store.dropFile(layer().key, () => false); await app.openBytes('Other.pdf', await P.sheet(L, P.plan(9), { as: 'bare' })); await ready(); await app.openStored(id); await ready(); ov.pics.forget(); ov.pics.draw(); await until(() => on('Choose the PDF again')); };
  await lose(); ok(words() === 'Its PDF is no longer on this device', words()); await ov.add('Example architect.pdf', await OVER('askew'), { instead: layer() }); await settled(); ok(layer().key === key && words() === 'Matched by hand', `the same one: ${words()}`);
  await lose(); await ov.add('Another architect.pdf', await OVER('same'), { instead: layer() }); await settled(); ok(layer().key !== key && kind() === 'warn' && M().every((v, i) => v === m[i]), `another one: it lies there, and nothing is claimed (${words()})`); await shot(`${tag}-chosen`); ok(bar.scrollWidth <= bar.clientWidth + 1 && on('Line up').classList.contains('primary'), 'all of the bar is to be seen, with Line up as the next thing to do');
});

// ---- a run beside it -------------------------------------------------------------------------------------------------------------------------
await part('a run beside an overlay', async () => {
  await lay(main, await OVER('askew'), [...P.back(P.CASES.askew.m).slice(0, 4), P.back(P.CASES.askew.m)[4] + 40, P.back(P.CASES.askew.m)[5] - 30]); app.setScale(1 / P.METRE, true); if (app.ui.boxOpen()) app.ui.closeSheet();
  const was = JSON.stringify(place()), steps = app.undoStack.length, id = layer().id;
  app.setTool('path'); await until(() => app.snap.state === 'on' && app.snap.index); const at = [[C0, -4, -3], [C2, 4, -3], [C1, 4, 3]]; if (phone) await zoomTo(...C0, 0.4); else app.viewer.fit();
  const say = [...document.querySelectorAll('[title], .st-pop, #status')].map(e => e.title || '').some(t => /Snaps to this drawing, not to the overlay/.test(t)); ok(!pc || say, 'the snap switch says what is caught');
  for (const [p, dx, dy] of at) { if (phone) await zoomTo(...p, 0.4); const [x, y] = T.c(...p); await poke(x + dx, y + dy); } ok(app.tools.tapping, 'three points of a run');
  const back = async () => { await hand.key('Backspace'); await T.wait(60); }; await back(); ok(app.tools.tapping && layer() && layer().id === id && JSON.stringify(place()) === was && app.undoStack.length === steps, 'Backspace takes back its last point and leaves the overlay alone');
  await shot(`${tag}-run`); const end = P.corners(plan)[3]; if (phone) await zoomTo(...end, 0.4); const [x, y] = T.c(...end); await poke(x - 3, y + 4); app.tools.polyDone(); await T.wait(60); const r = app.markups.at(-1);
  ok(r && r.type === 'path' && r.pts.length === 3 && near(r.pts[0], C0, 0.1) && near(r.pts[1], C2, 0.1) && near(r.pts[2], end, 0.1), `the run is on the corners of this drawing, not of the overlay beside them (${r && JSON.stringify(r.pts)})`);
  app.setTool('path'); await poke(...T.c(...end)); await back(); await back(); await back(); ok(!app.tools.tapping && app.markups.length === 1 && layer(), 'more presses than points: neither the run before nor the overlay goes'); app.setTool('select'); app.select(null);
  // One row of steps for both.
  await press(on('Take the overlay off')); ok(!layer(), 'the overlay is off'); app.undo(); ok(layer() && layer().id === id && JSON.stringify(place()) === was && app.markups.length === 1, 'Undo: the overlay is back'); while (app.undoStack.length > steps) app.undo(); ok(!app.markups.length && layer(), 'and then the run goes'); app.redo(); ok(app.markups.length === 1, 'and Redo brings it again');
  // Backspace while points are matched has nothing to delete.
  if (!phone) app.select(app.markups[0].id); await press(on('Line up')); await press(row('Match points')); await back(); ok(app.markups.length === 1 && !!ov.hand.now, 'pressed while points are matched it deletes nothing'); await press(on('Cancel'));
});

// ---- a tab that is closed ----------------------------------------------------------------------------------------------------------------------------
await part('a tab with an overlay is closed', async () => {
  if (!app.files.canPick) return log('left out: this browser writes into no files');
  await wipe(); const dir = await navigator.storage.getDirectory(), LACKS = 'Its PDF does not have the last markups yet.';
  const make = async (name, bytes) => { const h = await dir.getFileHandle(name, { create: true }), w = await h.createWritable(); await w.write(bytes); await w.close(); return h; }, read = async h => new Uint8Array(await (await h.getFile()).arrayBuffer());
  const shut = async () => { const { id } = app.doc; app.ui.toast(' '); await app.tabs.close(id); await until(() => !app.tabs.list.some(t => t.id === id) && $('busy').hidden && !app.opening()); await T.wait(80); return id; }, dot = () => app.tabs.list.find(t => t.current).dirty;
  const offer = async h => { const b = $('toast').querySelector('button'), size = (await h.getFile()).lastModified; await press(b); await until(async () => (await h.getFile().catch(() => ({}))).lastModified > size && $('busy').hidden && !app.opening() && !app.tabs.list.some(t => t.name === h.name)); await T.wait(150); };
  const other = await make('Example other.pdf', await P.sheet(L, P.plan(9), { as: 'bare' })), h = await make('Example power.pdf', main);
  await app.files.openHandle(other); await ready(); await app.files.openHandle(h); await ready(); await ov.add('Example architect.pdf', await OVER('same')); await settled(); const m = M().slice(); ok(words() === 'Lined up by itself' && !dot() && !(await app.tabs.lacking()).length, 'an overlay alone is no change that the file lacks');
  let id = await shut(); ok(!toast().includes(LACKS), `closed: nothing is said about its PDF (${toast()})`); await app.openStored(id); await ready(); await settled(); ok(layer() && M().every((v, i) => v === m[i]), 'opened again it lies where it lay');
  await box(); ok(dot(), 'with a markup there is one'); await shut(); ok(toast().includes(LACKS) && $('toast').querySelector('button').textContent === 'Save', toast()); await shot(`${tag}-close`); await offer(h);
  let had = await inIt(await read(h)); ok(had === '1 pages, 0 with an overlay, 1 markups' && app.doc.name === 'Example other.pdf', `Save: the markup is in the file, the overlay is not (${had})`);
  // A file that has the overlay in it keeps it.
  await app.openStored(id); await ready(); await settled(); const { bytes } = await ov.build(), w = await make('Example with overlay.pdf', bytes); await shut(); await app.files.openHandle(w); await ready(); await settled(); ok(app.doc.pageCount === 1 && layer() && app.doc.over.filed && !dot(), `opened from a file that has it: one sheet and its overlay (${words()})`);
  await box(300); id = await shut(); ok(toast().includes(LACKS), toast()); await offer(w); had = await inIt(await read(w)); ok(had === '2 pages, 1 with an overlay, 2 markups', `Save puts both in, the overlay once (${had})`);
  await app.openStored(id); await ready(); await settled(); ok(layer() && !dot() && M().every((v, i) => Math.abs(v - m[i]) < 1e-3), 'and here it lies where it lay');
  // Saved in the middle of being lined up again: nobody else loses it.
  ov.hand.start(layer(), 'move'); ov.hand.stop(true); await box(500); const run = ov.fitOn(layer(), 0); await until(() => layer().busy); const going = await ov.toFile(); await run; had = await inIt(going); ok(had === '2 pages, 1 with an overlay, 3 markups', `saved while it is lined up once more: it is in the file all the same (${had})`);
  // The hand is on it: what it did counts, and it is there again.
  await press(on('Line up')); await press(row('Drag it')); const v = M().slice(); for (let i = 0; i < 3; i++) await hand.key('Right'); const x = M()[4]; ok(x > v[4], 'moved by hand'); id = await shut(); ok(!ov.hand.now && bar.hidden | !layer(), 'closed with the hand still on it'); await app.openStored(id); await ready(); await settled(); ok(layer() && M()[4] === x && /by hand/i.test(words()), `it lies where the hand had put it: ${words()}`);
  await wipe(); for (const n of ['Example other.pdf', 'Example power.pdf', 'Example with overlay.pdf']) await dir.removeEntry(n).catch(() => {});
});

await wipe(); D.choose(false); T.snaps(snaps);
ok(!(window.__errs || []).length, `no error on the way (${(window.__errs || []).join(' | ')})`);
