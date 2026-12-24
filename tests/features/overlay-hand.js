// Lining an overlay up by hand is exact, or says that it is not: points are caught on both drawings, the lines settle the place, and the bar says
// how good it is. What is found by itself, what must not be, the magnifier over an overlay that is turned, and stopping. Every drawing is invented.
//   node tests/drive.mjs tests/features/overlay-hand.js [--size 1680x950 | --ipad | --phone] [--dark] --timeout 280
const P = await import('/tests/overlay-plans.js'), pdfjs = await import('/vendor/pdfjs/pdf.min.mjs'), $ = id => document.getElementById(id), L = app.PDFLib, ov = app.overlay;
const { pc, phone } = app.look, TAP = app.look.pc ? 'Click' : 'Tap', dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `overlay-hand-${app.look.name}${dark ? '-dark' : ''}`;
const until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const bar = $('overbar'), on = k => bar.querySelector(`[data-key="${k}"]`), row = t => [...document.querySelectorAll('#pop button, #sheet button')].find(b => b.textContent.trim().startsWith(t) && b.getClientRects().length);
const words = () => (bar.querySelector('.over-said') || {}).textContent || '', kind = () => (bar.querySelector('.over-said') || { className: '' }).className.replace('over-said', '').trim(), prompt = () => (bar.querySelector('.over-say b') || {}).textContent || '', more = () => (bar.querySelector('.over-say span') || {}).textContent || '';
const press = async e => { if (!e) throw new Error('nothing to press'); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(80); }, poke = async (x, y) => { if (pc) await hand.click(x, y); else await hand.tap(x, y); await T.wait(30); };
const layer = () => ov.layers()[0], M = () => ov.matrixOf(layer()), rested = () => until(() => !ov.hand.now || !ov.hand.now.run), part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (ov.hand.now) ov.hand.stop(false); app.setTool('select'); app.ui.closePop(); app.ui.closeSheet({ soft: true }); } };
const shown = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(60); };
const bytesOf = b => URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
/** `under` open, `over` laid on it at `at` without waiting for the automatic way. */
const lay = async (under, over, at = null, name = 'Example architect.pdf') => {
  const snaps = app.snap.on, url = bytesOf(under); await T.fresh(url, 'Example lighting.pdf'); URL.revokeObjectURL(url); await shown(); T.snaps(snaps);
  const adding = ov.add(name, over); await until(() => layer() && ov.placeOf(layer()) && ov.pics.ready(layer()));
  if (at) { ov.hand.start(layer(), 'move'); await adding; put(at); ov.hand.stop(true); } else await adding;
};
const put = at => { const p = ov.placeOf(layer()); delete layer().next; app.doc.over.layers[0].pages[0] = { page: 0, w: p.w, h: p.h, W: p.W, H: p.H, m: at, sure: 2, by: 'hand' }; ov.pics.moved(layer()); app.viewer.fit(); };
const zoomTo = async (x, y, s) => { const r = app.el.stage; app.viewer.setView({ scale: s, tx: r.clientWidth / 2 - x * s, ty: r.clientHeight / 2 - y * s }, { settle: true }); await T.wait(60); };
const startPoints = async () => { await press(on('Line up')); await press(row('Match points')); await until(() => ov.hand.now && ov.hand.now.guest && app.snap.state !== 'reading'); };
const near = (p, q, d) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d, at1 = (m, q) => P.go(m, ...P.go(P.back(q.m), 0, 0));

const plan = P.plan(11), main = await P.sheet(L, plan), [C0, C1, C2, C3] = P.corners(plan), overs = {}, OVER = async n => overs[n] || (overs[n] = await P.sheet(L, plan, { as: 'arch', ...P.CASES[n] }));
/** A place not quite right, as somebody would start from: upright, out by a few metres. */
const rough = n => (n === 'turned' ? [0, -1, 1, 0, 30, P.A1[1] - 20] : [1, 0, 0, 1, 24, -31]), where = (n, q) => P.go(P.CASES[n].m, ...q);

T.snaps(true);
await part('a point is caught, on the overlay first', async () => {
  await lay(main, await OVER('askew'), rough('askew')); ok(app.tool === 'select' && !app.snap.index, 'no drawing tool has been in hand, no line has been read');
  await startPoints(); ok(app.snap.matching && app.snap.state === 'on' && await until(() => app.snap.index), 'Match points reads the lines of both drawings');
  const p = P.go(M(), ...where('askew', C0)); await zoomTo(...p, phone ? 1.4 : 1); const [x, y] = T.c(...p), mark = () => { const g = document.querySelector('#snapmark .snap-mark'), t = g && /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform')); return t ? [Number(t[1]), Number(t[2])] : [1e9, 1e9]; };
  if (pc) {
    await hand.move(x - 7, y - 5); await T.wait(60); ok(near(mark(), p, 0.1) && !$('snaptip').hidden && $('snaptip').textContent === 'Endpoint', `the mouse beside a corner of the overlay: its mark and its name (${$('snaptip').textContent})`); await shot(`${tag}-first`);
    await hand.move(...T.c(...P.go(M(), ...where('askew', [C0[0] + 5, C0[1] + 2])))); const first = mark(); await hand.key('Tab'); const next = mark(); ok(!near(first, next, 0.5) && near(next, first, 30) && prompt() === `${TAP} a corner on the overlay`, 'Tab goes to the next snap near it');
    await hand.key('F3'); ok(!app.snap.on && near(mark(), [1e9, 1e9], 1), 'F3 puts the snaps out'); await hand.key('F3'); await hand.move(x - 6, y - 5); ok(near(mark(), p, 0.1), 'and in again');
  } else {
    const g = $('over-glass'); T.finger('pointerdown', x - 14, y - 9, g); await T.wait(330); ok(!$('loupe').hidden && $('loupesay').textContent === 'Endpoint' && near(mark(), p, 0.1), `a finger held beside a corner of the overlay: the magnifier, and its name (${$('loupesay').textContent})`); await T.wait(350); await shot(`${tag}-first`); ok(!app.menu.isOpen && !$('loupe').hidden, 'held on, no menu comes up under it'); T.finger('pointercancel', x - 14, y - 9, g); app.menu.close(); ok($('loupe').hidden && !ov.hand.now.half, 'taken away, nothing is placed');
  }
  await poke(x - 7, y - 5); const h1 = ov.hand.now.half; ok(h1 && near([h1.x, h1.y], where('askew', C0), 0.1) && prompt() === `Now ${TAP.toLowerCase()} the same corner on your drawing` && !more(), `the first point is the corner of the overlay itself, ${Math.hypot(h1.x - where('askew', C0)[0], h1.y - where('askew', C0)[1]).toFixed(3)} points from it`);
  const [a, b] = T.c(...C0); await poke(a - 6, b - 6); const to = ov.hand.now.pairs[0].to; ok(near([to.x, to.y], C0, 0.1), 'the second is the corner of this drawing'); await rested(); await shot(`${tag}-second`);
  await press(on('Undo')); await press(on('Undo')); ok(!ov.hand.now.half && prompt() === `${TAP} a corner on the overlay`, 'Undo goes back a point at a time');
  // Only the kinds that are on.
  const was = app.snap.kinds.filter(k => k.on).map(k => k.id); for (const k of was) if (k !== 'mid') app.snap.setKind(k, false); await zoomTo(...P.go(M(), ...where('askew', C0)), phone ? 1.4 : 1); await poke(...T.c(...P.go(M(), ...where('askew', C0)).map(v => v + 1)));
  ok(!ov.hand.now.half.on && /Nothing was caught/.test(more()) && !!document.querySelector('.over-mark.loose'), `with the ends switched off none is caught, and it says so: ${more()}`); await shot(`${tag}-loose`); for (const k of was) app.snap.setKind(k, true); await press(on('Undo'));
  if (phone) { await zoomTo(...C0, 1.4); await hand.tap($('btn-fit')); await T.wait(200); ok(!ov.hand.now.half && Math.abs(app.viewer.view.scale / app.viewer.fitScale - 1) < 0.01, `the button that shows the whole sheet does that, and sets no point (${app.viewer.view.scale.toFixed(2)})`); if (ov.hand.now.half) await press(on('Undo')); await zoomTo(...P.go(M(), ...where('askew', C0)), 1.4); }
  T.snaps(false); await poke(...T.c(...p)); ok(/Snaps are off/.test(more()), `with the snaps off: ${more()}`); T.snaps(true); await press(on('Cancel')); ok(!app.snap.matching && $('snaptip').hidden && !document.querySelector('.over-mark') && app.snap.state === 'on', 'Cancel leaves nothing of it');
});

await part('two poor pairs say so', async () => {
  await lay(main, await OVER('askew'), rough('askew')); await startPoints(); T.snaps(false);
  const wrong = [55, -70], tap = async (p, d = [0, 0]) => { await poke(...T.c(p[0] + d[0], p[1] + d[1])); await rested(); };
  const from = q => P.go(M(), ...where('askew', q)); await tap(from(C0)); await tap(C0, wrong); ok(/^Good. (Tap|Click) a second corner/.test(prompt()) && /The lines do not meet yet/.test(more()), `one pair, metres beside: ${prompt()} | ${more()}`);
  await tap(from(C1)); await tap(C1, [-60, 20]); ok(prompt() === 'The lines do not meet yet. Zoom in and match once more.' && ov.hand.step() === 'from' && on('Match points').getAttribute('aria-pressed') === 'true', `two pairs: ${prompt()}`); await shot(`${tag}-poor`);
  await press(on('Done')); ok(kind() === 'warn' && /lines do not meet/i.test(words()) && on('Line up').classList.contains('primary'), `and after Done: ${words()} (${kind()})`); await shot(`${tag}-poor-done`);
  const keep = JSON.stringify(ov.placeOf(layer())), id = app.doc.id; await app.goPage(0); await shown(); ok(JSON.parse(keep).met === false, 'it is written down with the place');
  // Once more, zoomed in as it says, and right.
  await startPoints(); T.snaps(true); const close = async (p, d) => { if (phone) await zoomTo(...p, 1); await tap(p, d); };
  await close(from(C0)); await close(C0, [3, 3]); if (!ov.hand.now.met) { await close(from(C1)); await close(C1, [-3, 3]); }
  ok(prompt() === 'Matched: the lines meet' && P.out(M(), P.back(P.CASES.askew.m), P.A1) < 0.5, `once more: ${prompt()}, the corners ${P.out(M(), P.back(P.CASES.askew.m), P.A1).toFixed(3)} mm out`); await shot(`${tag}-matched`);
  await press(on('Done')); ok(kind() === 'good' && words() === 'Matched by hand', `after Done: ${words()}`); await shot(`${tag}-matched-done`);
  // The arrows place it to a hair and never click in. They only look: away from its place it is no longer called matched.
  if (pc) { await press(on('Line up')); await press(row('Drag it')); const m = M().slice(); for (let i = 0; i < 6; i++) await hand.key('Right'); ok(Math.abs(M()[4] - m[4] - 6 / app.viewer.view.scale) < 0.01, 'the arrows'); await press(on('Done')); await until(() => !ov.hand.now); ok(kind() !== 'good' && Math.abs(M()[4] - m[4] - 6 / app.viewer.view.scale) < 0.01, `nudged away: ${words()}, and it stays where it was put`); }
  await app.saveNow?.(); void id;
});

await part('what the bar says is so', async () => {
  const scans = { main: await P.scan(L, pdfjs, main) }, runs = [];
  for (const [name, as] of [['same', 0], ['shrunk', 0], ['askew', 0], ['turned', 0], ['shrunk', 1], ['askew', 1]]) {
    const over = await OVER(name); await lay(as ? scans.main : main, as ? await P.scan(L, pdfjs, over) : over, rough(name));
    for (const [px, zoom, snaps] of as ? [[4, phone ? 1.4 : 1, true]] : [[5, 1, false], [3, 2.2, true], [0, 1, false]]) {
      T.snaps(snaps); put(rough(name)); await T.wait(40); ov.hand.start(layer(), 'points'); await until(() => ov.hand.now.guest && app.snap.state !== 'reading');
      let i = 0; const tap = async p => { if (zoom > 1) await zoomTo(...p, zoom); const [x, y] = T.c(...p), w = 1.1 + 2.4 * i++; await poke(x + px * Math.cos(w), y + px * Math.sin(w)); await rested(); };
      for (const q of [C0, C1]) { app.viewer.fit(); if (!ov.hand.now || ov.hand.now.mode !== 'points') break; const f = P.go(M(), ...where(name, q)), r = app.el.stage.getBoundingClientRect(), [x, y] = T.c(...f); if (x < r.left + 4 || y < r.top + 4 || x > r.right - 4 || y > r.bottom - 4) await zoomTo(...f, 0.3); await tap(f); if (zoom === 1) app.viewer.fit(); await tap(q); }
      await ov.hand.done(); runs.push({ name: `${name}${as ? ', scanned' : ''}`, px, kind: kind(), mm: P.out(M(), P.back(P.CASES[name].m), P.CASES[name].size) });
    }
  }
  const good = runs.filter(r => r.kind === 'good'), wrong = good.filter(r => r.mm > 0.5);
  ok(good.length === runs.length && !wrong.length, `${runs.length} times two pairs, up to 5 pixels beside: ${good.length} called matched, the farthest corner ${Math.max(...good.map(r => r.mm)).toFixed(3)} mm out${wrong.length || good.length < runs.length ? ` ${JSON.stringify(runs.filter(r => r.kind !== 'good' || r.mm > 0.5))}` : ''}`);
});

await part('a scan too far out', async () => {
  const scan = await P.scan(L, pdfjs, main), over = await P.scan(L, pdfjs, await OVER('shrunk')); await lay(scan, over, rough('shrunk')); T.snaps(true); ov.hand.start(layer(), 'points'); await until(() => ov.hand.now.guest && app.snap.state !== 'reading');
  for (const [q, d] of [[C0, 90], [C1, -80]]) { const tap = async p => { await poke(...T.c(...p)); await rested(); }; await tap(P.go(M(), ...where('shrunk', q))); await tap([q[0] + d, q[1] - d]); }
  ok(prompt() === 'The lines do not meet yet. Zoom in and match once more.' && P.out(M(), P.back(P.CASES.shrunk.m), P.A1) > 5, `two scans, points metres beside: ${prompt()}`); await ov.hand.done(); ok(kind() === 'warn', words());
  // Two buildings with the same regular grid: it lies on the other wherever it is put, a bay further on as well.
  const [a, b] = [1074, 5518].map(i => P.plan(i, { kind: 'grid' })), A = await P.scan(L, pdfjs, await P.sheet(L, a)), B = await P.scan(L, pdfjs, await P.sheet(L, b, { as: 'arch' })); await lay(A, B, [1, 0, 0, 1, 9, -7]); T.snaps(false); ov.hand.start(layer(), 'points'); await until(() => ov.hand.now.guest);
  for (const n of [0, 1]) { if (ov.hand.now.mode !== 'points') break; const f = P.go(M(), ...P.corners(b)[n]), to = P.corners(a)[n]; await poke(...T.c(...f)); await poke(...T.c(...to)); await rested(); }
  const say = `${prompt()} | ${more()}`; await ov.hand.done(); ok(a.xs[1] === b.xs[1] && kind() !== 'good' && !/Matched/.test(say), `two scans of regular grids with the same bay: ${say} | ${words()}`);
});

await part('by itself, and never where it does not belong', async () => {
  T.snaps(false);
  const one = P.plan(4, { kind: 'single', w: 44, h: 30 }), m = P.CASES.shrunk.m; await lay(await P.sheet(L, one, { as: 'bare' }), await P.sheet(L, one, { as: 'bare', m })); ok(kind() === 'good' && P.out(M(), P.back(m), P.A1) < 0.5, `a simple plan without a word, printed at 97 %: ${words()}, ${P.out(M(), P.back(m), P.A1).toFixed(3)} mm out`); await shot(`${tag}-simple`);
  for (const [a, b, how] of [[P.plan(21), P.plan(22), 'two plans'], [P.plan(23, { kind: 'grid' }), P.plan(24, { kind: 'grid' }), 'two regular grids'], [one, P.plan(5, { kind: 'single' }), 'two simple ones']]) {
    const bare = b === one || a === one; await lay(await P.sheet(L, a, { as: bare ? 'bare' : 'elec' }), await P.sheet(L, b, { as: bare ? 'bare' : 'arch' })); const itself = `${kind()} ${words()}`;
    const [p] = P.corners(a), [q] = P.corners(b); put([1, 0, 0, 1, 0, 0]); ov.hand.start(layer(), 'points'); await until(() => ov.hand.now.guest); for (const [f, t] of [[q, p], [P.corners(b)[1], P.corners(a)[1]]]) { if (ov.hand.now.mode !== 'points') break; await poke(...T.c(...P.go(M(), ...f))); await poke(...T.c(...t)); await rested(); }
    const said = prompt(); await ov.hand.done(); ok(!/^good/.test(itself) && kind() !== 'good' && !/^Matched/.test(said), `${how} that have nothing to do with each other: ${itself}; by hand: ${words()}`);
  }
});

/** A pair of points clicked or tapped, `slip` points beside where the overlay belongs with `right`. */
const pairAt = async (right, [x, y], [u, v] = [0, 0]) => { const from = P.go(M(), ...P.go(P.back(right), x, y)); await poke(...T.c(...from)); await poke(...T.c(x + u, y + v)); await rested(); };
await part('two halves of one floor, laid frame on frame', async () => {
  const Q = await import('/tests/overlay-pair.js'), halves = [await Q.halves(L, { half: 0 }), await Q.halves(L, { half: 1 })], I = [1, 0, 0, 1, 0, 0]; T.snaps(false);
  await lay(halves[0], halves[1], [1, 0, 0, 1, 14, -9]); await startPoints(); await pairAt(I, [1916, 514]); ok(!ov.hand.now.met, `the corner of the frame: ${prompt()} | ${more()}`); await pairAt(I, [5236, 2856]); ok(!ov.hand.now.met && !/^Matched/.test(prompt()), `and the other: ${prompt()}`); await press(on('Done')); ok(kind() !== 'good', `after Done: ${words()}`); await shot(`${tag}-halves`);
  const scans = [await P.scan(L, pdfjs, halves[0], 80), await P.scan(L, pdfjs, halves[1], 80)]; await lay(scans[0], scans[1], [1, 0, 0, 1, 14, -9]); await startPoints(); await pairAt(I, [1916, 514]); if (ov.hand.now.mode === 'points') await pairAt(I, [5236, 2856]); const said = prompt(); await ov.hand.done(); ok(!/^Matched/.test(said) && kind() !== 'good', `two scans of them: ${said} | ${words()}`);
  await lay(halves[0], scans[0], [1, 0, 0, 1, 14, -9]); await startPoints(); await pairAt(I, [1916, 514]); if (ov.hand.now.mode === 'points') await pairAt(I, [5236, 2856]); ok(/^Matched/.test(prompt()), `a half and its own scan: ${prompt()}`); await ov.hand.done();
});
await part('much on both that the other has not', async () => {
  // Four hundred lines of its own on either: counted line for line more speaks against the place than for it. Found by itself it is green.
  const { loadDoc } = await import('/js/pdf-export.js'), crowd = async (bytes, seed) => { const d = await loadDoc(L, bytes), p = d.getPage(0), r = P.dice(seed), { width: w, height: h } = p.getSize(); for (let i = 0; i < 400; i++) { const x = w * (0.06 + r() * 0.6), y = h * (0.22 + r() * 0.65), l = 40 + r() * 180, up = r() < 0.5; p.drawLine({ start: { x, y }, end: up ? { x, y: y + l } : { x: x + l, y }, thickness: 1, color: L.rgb(0, 0, 0.8) }); } return d.save(); };
  const a = await crowd(main, 3), b = await crowd(await OVER('same'), 8), right = P.back(P.CASES.same.m), far = () => P.out(M(), right, P.A1); T.snaps(false);
  await lay(a, b); ok(words() === 'Lined up by itself' && far() < 0.2, `by itself: ${words()}, ${far().toFixed(3)} mm out`);
  put([right[0], 0, 0, right[3], right[4] + 30, right[5] - 20]); await startPoints(); const s = 4 / app.viewer.view.scale; await pairAt(right, C0, [s, -s]); await pairAt(right, C1, [-s, s]); ok(/^Matched/.test(prompt()) && far() < 0.2, `by hand, 4 pixels beside: ${prompt()}, ${far().toFixed(3)} mm out`); await press(on('Done')); ok(kind() === 'good' && words() === 'Matched by hand', `after Done: ${words()}`);
  // And where it does not belong it still says so.
  put([right[0], 0, 0, right[3], right[4] + 160, right[5] - 90]); await startPoints(); const wrong = [1, 0, 0, 1, 130, -75].map((v, i) => (i < 4 ? right[i] : right[i] + v)); await pairAt(wrong, C0); await pairAt(wrong, C1); ok(ov.hand.now.met === false && /do not meet/.test(prompt()), `130 points off: ${prompt()}`); T.snaps(true);
});

await part('a schedule, and a few rooms', async () => {
  // Rows fit as well a row further on, and a few rooms prove nothing: it is not green. But where the corners lie on corners the lines do meet, and nobody is told that they do not.
  const COLS = [100, 180, 420, 520, 640, 900, 1000], table = n => [...Array.from({ length: n + 1 }, (_, i) => [100, 120 + i * 40, 1000, 120 + i * 40]), ...COLS.map(x => [x, 120, x, 120 + n * 40])], rooms = [[300, 250, 1000, 250], [300, 730, 1000, 730], [300, 250, 300, 730], [1000, 250, 1000, 730], [455, 250, 455, 520], [640, 250, 640, 610], [810, 250, 810, 470], [300, 400, 610, 400], [300, 560, 540, 560]];
  const made = async (list, m = [1, 0, 0, 1, 0, 0]) => { const d = await L.PDFDocument.create(), p = d.addPage([1684, 1191]), at = (x, y) => { const [a, b] = P.go(m, x, y); return { x: a, y: 1191 - b }; }; for (const [a, b, c, e] of list) p.drawLine({ start: at(a, b), end: at(c, e), thickness: 0.8 }); return d.save(); }, half = [0.5, 0, 0, 0.5, 60, 40], t = P.back(half);
  for (const [name, a, b, q0, q1] of [['a schedule with a row more', table(12), table(13), [100, 120], [1000, 160]], ['a few rooms', rooms, rooms, [300, 250], [1000, 730]]]) {
    await lay(await made(a), await made(b, half), [2, 0, 0, 2, t[4] + 45, t[5] + 38]); await startPoints(); await pairAt(t, q0); await pairAt(t, q1); const out = P.out(M(), t, [1684, 1191]), said = prompt(); ok(out < 0.1 && ov.hand.now.met !== false && !/do not meet/.test(said + more()), `${name}, corner on corner, ${out.toFixed(3)} mm out: ${said}`); if (name === 'a few rooms') await shot(`${tag}-rooms`);
    await press(on('Done')); ok(['Placed by hand', 'Matched by hand'].includes(words()) && kind() !== 'warn', `after Done: ${words()} (${kind()})`);
    if (b === rooms) continue;
    await lay(await made(a), await made(b, half), [2, 0, 0, 2, t[4] + 45, t[5] + 38]); T.snaps(false); await startPoints(); const beside = [t[0], 0, 0, t[3], t[4] + 9, t[5] + 14]; await pairAt(beside, q0); await pairAt(beside, q1); await press(on('Done')); ok(kind() === 'warn' && /do not meet/.test(words()), `beside its place: ${words()}`); T.snaps(true);
  }
});
await part('the magnifier', async () => {
  T.snaps(false);
  for (const name of ['askew', 'turned']) for (const zoom of [0, 1.6]) {
    // Beside its place, so that its walls are not on those of the drawing.
    const t = P.back(P.CASES[name].m), m = [...t.slice(0, 4), t[4] + 23, t[5] - 17], from = P.go(m, ...where(name, C0)), to = P.go(m, ...where(name, C2)), l = Math.hypot(to[0] - from[0], to[1] - from[1]), along = i => [from[0] + (to[0] - from[0]) * i / l, from[1] + (to[1] - from[1]) * i / l];
    await lay(main, await OVER(name), m); if (zoom) await zoomTo(C0[0] + 40, C0[1] + 40, zoom); else app.viewer.fit(); await until(() => ov.pics.ready(layer()) && !!zoom === ov.pics.canvases(layer()).sharp); await T.wait(450);
    // The finger just under its upper outer wall. Is that wall in the glass, and where it lies?
    app.setTool('dim'); const s = app.viewer.view.scale, z = s * 2.6, c = along(70); c[1] += 16 / z; const [x, y] = T.c(...c); T.finger('pointerdown', x, y, app.el.stage); await T.wait(450);
    const glass = document.querySelector('#loupe canvas'), g = glass.getContext('2d'), d = glass.width / glass.clientWidth, half = glass.width / 2, orange = (r, gg, b) => r - b > 50 && r > gg + 20, seen = (px, py) => { const q = g.getImageData(Math.round(px) - 1, Math.round(py) - 1, 3, 3).data; for (let k = 0; k < q.length; k += 4) if (orange(q[k], q[k + 1], q[k + 2])) return true; return false; };
    ok(!!zoom === ov.pics.canvases(layer()).sharp, zoom ? 'sharp where it is seen, the coarse picture cut away there' : 'one picture'); let hit = 0, beside = 0, n = 0;
    for (let i = 70 - 60 / z; i <= 70 + 60 / z; i += 2 / z) { const [u, v] = along(i); if (i < 8) continue; const px = half + (u - c[0]) * z * d, py = half + (v - c[1]) * z * d; n++; if (seen(px, py)) hit++; if (seen(px, py - 9 * d)) beside++; }
    if (zoom > 1 || name === 'askew') await shot(`${tag}-glass-${name}-${zoom > 1 ? 'near' : 'far'}`); T.finger('pointercancel', x, y, app.el.stage); app.setTool('select');
    ok(n > 20 && hit > n * 0.95 && beside < n * 0.2, `an overlay that is ${name}, ${zoom ? 'close by' : 'the whole sheet'}: its wall is in the glass where it lies on the sheet (${hit} of ${n}, ${beside} beside it)`);
  }
});

await part('stopped', async () => {
  T.snaps(false);
  // A dense pair, and one that is not found: that takes longest.
  const heavy = await P.sheet(L, P.plan(31), { again: 14 }), over = await P.sheet(L, P.plan(32), { as: 'arch', again: 14 }), url = bytesOf(heavy), make = document.createElement.bind(document), made = [];
  let last = performance.now(), gap = 0, watch = false; const ch = new MessageChannel(); ch.port1.onmessage = () => { const t = performance.now(); if (watch) { gap = Math.max(gap, t - last); last = t; setTimeout(() => ch.port2.postMessage(0), 0); } };
  const looking = () => { last = performance.now(); gap = 0; watch = true; ch.port2.postMessage(0); }, begin = async () => { if (layer()) app.doc.over.layers.length = 0; const done = ov.add('Dense.pdf', over); await until(() => layer() && layer().fitting && ov.pics.ready(layer())); await until(() => made.length > 1); return done; };
  document.createElement = (t, ...k) => { const e = make(t, ...k); if (t === 'canvas') made.push(e); return e; };
  const left = () => made.filter(c => c.width === c.height && c.width >= 512 && !c.isConnected).length;
  try {
    await T.fresh(url, 'Dense lighting.pdf'); await shown(); await until(() => app.viewer.shown === 0); made.length = 0;
    void begin(); await until(() => layer() && layer().fitting && made.length > 1); await T.wait(400); const m = M().join(); let t0 = performance.now(); await hand.key('Esc'); ok(await until(() => !layer().fitting && /Not lined up yet/.test(words()), 400), `Esc stops it, ${Math.round(performance.now() - t0)} ms after the key: ${words()}`);
    await T.wait(1500); ok(M().join() === m && !left() && !layer().busy && on('Line up').classList.contains('primary') && !on('Line up').disabled, `then it stays where it lies, and no picture is left (${left()})`); await shot(`${tag}-stopped`);
    // The hand takes over in the middle of it.
    made.length = 0; void begin(); await until(() => layer() && layer().fitting && made.length > 1); await T.wait(300); t0 = performance.now(); await press(on('Line up')); const popped = performance.now() - t0; ok(!!row('Drag it') && !!row('Stop'), `Line up can be pressed all the while (${Math.round(popped)} ms)`); await press(row('Drag it')); ok(!!ov.hand.now && prompt() === 'Drag to move the overlay' && !layer().busy, 'and the hand takes over');
    await T.wait(1500); ok(!left() && !!ov.hand.now, `the automatic run has let go (${left()})`); await press(on('Cancel')); ok(kind() === '' && !!layer() && !ov.hand.now, `Cancel, and nothing is claimed: ${words()}`);
    // Another tab.
    made.length = 0; void begin(); await until(() => layer() && layer().fitting && made.length > 1); await T.wait(300); const doc = app.doc; t0 = performance.now(); const small = await P.sheet(L, P.plan(9), { as: 'bare' }); await app.openBytes('Other.pdf', small); await until(() => app.doc !== doc && app.viewer.shown === 0); ok(performance.now() - t0 < 4000, `another drawing opens in the middle of it (${Math.round(performance.now() - t0)} ms)`); await T.wait(1200); ok(!left() && bar.hidden, `and nothing of the run is left (${left()})`);
    // All of it, with nobody in the way: how long is no key or finger answered?
    await app.openBytes('Dense lighting.pdf', heavy); await shown(); made.length = 0; if (layer()) app.doc.over.layers.length = 0; const all = begin(); await until(() => layer() && layer().fitting && made.length > 1); looking(); t0 = performance.now(); await all; const took = performance.now() - t0; watch = false; await ov.idle(); ok(kind() !== 'good' && gap < 250, `to the end, ${Math.round(took)} ms: ${words()}. The longest stretch without an answer was ${Math.round(gap)} ms`); ok(!left(), 'and it cleans up');
  } finally { document.createElement = make; watch = false; URL.revokeObjectURL(url); }
});
ok(!(window.__errs || []).length, `no error on the way (${(window.__errs || []).join(' | ')})`);
