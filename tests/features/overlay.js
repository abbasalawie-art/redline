// Overlay: other PDFs laid over the drawing, lined up by themselves or by hand, or what changed between the two. Each drawing keeps its own; the
// exported file has them only if asked. Every drawing in here is invented (tests/overlay-pair.js).
//   node tests/drive.mjs tests/features/overlay.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), P = await import('/tests/overlay-pair.js'), { loadDoc, importPdf } = await import('/js/pdf-export.js'), $ = id => document.getElementById(id), L = app.PDFLib, ov = app.overlay;
const { pc, phone } = app.look, TAP = app.look.pc ? 'Click' : 'Tap', dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `overlay-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(80); };
const press = async e => { if (!e) throw new Error('nothing to press'); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(80); };
const bar = $('overbar'), on = k => bar.querySelector(`[data-key="${k}"]`), row = t => [...document.querySelectorAll('#pop button, #sheet button')].find(b => b.textContent.trim().startsWith(t) && b.getClientRects().length);
const words = () => (bar.querySelector('.over-said') || {}).textContent || '', kind = () => (bar.querySelector('.over-said') || { className: '' }).className.replace('over-said', '').trim(), prompt = () => (bar.querySelector('.over-say b') || {}).textContent || '';
const layer = (i = 0) => ov.layers()[i], place = (i = 0) => ov.placeOf(layer(i)), M = (i = 0) => ov.matrixOf(layer(i)).map(v => Math.round(v * 100) / 100), settled = async () => { await ov.idle(); await until(() => !bar.querySelector('.over-first[disabled]')); await until(() => ov.pics.ready(layer()) || !place()); await T.wait(120); };
/** How far the corners of the overlay are from where they belong, in points on the sheet. */
const out = (m, i = 0) => { const at = place(i), a = ov.matrixOf(layer(i)); return Math.max(...[[0, 0], [at.w, 0], [0, at.h], [at.w, at.h]].map(([x, y]) => Math.hypot(a[0] * x + a[2] * y + a[4] - m[0] * x - m[2] * y - m[4], a[1] * x + a[3] * y + a[5] - m[1] * x - m[3] * y - m[5]))); };
const FLOOR = [2, 0, 0, 2, -150, 10], ISSUE = [2, 0, 0, 2, -194, -18];
/** The colour on a canvas at a point of the sheet, the darkest within a point of it: [r, g, b, a]. `c` covers the whole sheet. */
const dot = (c, x, y, W, H, box = null) => { const kx = c.width / W, r = Math.max(1, Math.ceil(kx)), d = c.getContext('2d').getImageData(Math.round(x * kx) - r, Math.round(y * c.height / H) - r, 2 * r + 1, 2 * r + 1).data; let best = [255, 255, 255, 0], n = -1; for (let i = 0; i < d.length; i += 4) { const ink = d[i + 3] ? (765 - d[i] - d[i + 1] - d[i + 2]) * d[i + 3] : 0; if (ink > n) { n = ink; best = [...d.slice(i, i + 4)]; } } return best; };
const like = (a, b, t = 14) => a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= t);
// Points of the plan in metres (x right, y up) → on the electrical sheet, as shown.
const k = 72 / 25.4 * 10, at = (x, y) => [210 + x * k, 1684 - 330 - y * k];
// A point of the frame of this drawing where the overlay has nothing, one of the overlay's where this drawing has nothing, and one of a wall in both.
const FRAME = [30, 800], THEIRS = [2202, 900], WALL = at(13, 5);
/** The darkest colour at a point of the sheet as it is on the screen, zoomed in until a line has its full colour. `good` says when it is what is waited for. */
const seen = async (p, good) => {
  const s = 2.5, st = app.el.stage, c = app.el.detail; let got = null; app.viewer.setView({ scale: s, tx: st.clientWidth / 2 - p[0] * s, ty: st.clientHeight / 2 - p[1] * s }, { settle: true });
  const read = () => { const r = c.getBoundingClientRect(), [x, y] = T.c(...p); if (!r.width || c.style.display === 'none' || x < r.left || x > r.right) return false; const f = c.width / r.width; got = dot({ width: c.width, height: c.height, getContext: () => c.getContext('2d') }, (x - r.left) * f, (y - r.top) * f, c.width, c.height); return good(got); };
  await until(read, 6000); return got;
};
const overDot = (x, y, i = 0) => { const l = layer(i), p = place(i), m = ov.matrixOf(l), [X, Y] = at(x, y), t = m[0] * m[3] - m[1] * m[2], ox = (m[3] * (X - m[4]) - m[2] * (Y - m[5])) / t, oy = (m[0] * (Y - m[5]) - m[1] * (X - m[4])) / t; return dot(ov.pics.canvases(l).base, ox, oy, p.w, p.h); };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (ov.hand.now) ov.hand.stop(false); app.ui.closePop(); app.ui.closeSheet({ soft: true }); app.menu.close(); } };
const files = async () => (await store.fileKeys()).filter(x => String(x).startsWith('over.')).length;
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };
const open = async (name, bytes) => { await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); };
const give = async (bytes, name) => { const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); await T.choose('over-file', url, name, 'application/pdf'); URL.revokeObjectURL(url); };
const SHEETS = { arch: await P.arch(L), next: await P.arch(L, { changed: true, move: [22, -14] }), elec: await P.elec(L), other: await P.other(L), few: await P.few(L), job1: await P.office(L, { job: 1 }), job2: await P.office(L, { job: 2 }), fewOver: await P.few(L, { over: true }) };

T.snaps(false); await wipe();
await open('Ceiling plan.pdf', SHEETS.few); await open('Example lighting.pdf', SHEETS.elec); await app.goPage(1); await ready();

await part('the list, and lining up by itself', async () => {
  if (phone) await ov.start(); else { const b = [...$('side').querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Overlay'); ok(b.getAttribute('aria-pressed') === 'false', 'the button in the strip is off'); await press(b); }
  await until(() => row('Choose a PDF')); const all = $('sheet').innerText;
  ok(/Overlay another PDF/.test(all) && all.indexOf('Ceiling plan.pdf') > all.indexOf('Open now') && all.indexOf('Another sheet of this set') > 0 && all.trim().endsWith('Choose a PDF…'), 'the list: what is open, another sheet, then any file');
  await shot(`${tag}-list`);
  const t0 = performance.now(); await give(SHEETS.arch, 'Example architect.pdf'); ok(await until(() => ov.on && /Lining up|Opening|Lined/.test(words())), 'it lies on the drawing at once, and the bar says what it does'); await settled();
  ok(kind() === 'good' && words() === 'Lined up by itself' && place().page === 0 && place().sure === 2, `${words()} (page ${place().page + 1}, ${Math.round(performance.now() - t0)} ms)`);
  ok(out(FLOOR) < 1, `its corners are ${out(FLOOR).toFixed(2)} points from where they belong, ${(out(FLOOR) * 25.4 / 72).toFixed(2)} mm on the paper`);
  ok(!bar.hidden && !bar.closest('#stage') && (phone || [...$('side').querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Overlay').getAttribute('aria-pressed') === 'true'), 'the bar is up, and the button in the strip is on');
  const wall = overDot(13, 3), black = await seen(FRAME, c => c[0] < 40); await ready(); app.viewer.fit(); await ready(); await until(() => ov.pics.ready(layer())); ok(like(wall, [206, 84, 0]) && wall[3] > 180, `black lines of the overlay are orange (${wall})`); ok(Math.max(...black.slice(0, 3)) < 40, `this drawing keeps its colours (${black})`); ok(overDot(10, 32.5)[3] < 12, 'its paper is clear');
  const box = $('over').querySelector('.lay'); ok(box.style.opacity === '0.8' && getComputedStyle(box).mixBlendMode === (app.darkSheet && app.darkSheet.on ? 'screen' : 'multiply'), 'laid under the lines, at 80');
  ok(!app.doc.dirty, 'an overlay is no change to the drawing'); await shot(`${tag}-lined-up`);
  // Only this drawing counts when something is drawn on it: the picture above takes no pointer.
  ok(getComputedStyle($('over')).pointerEvents === 'none', 'the overlay takes no tap');
});

await part('the bar', async () => {
  // Every control has a name and is large enough; nothing is cut off.
  const small = [...bar.querySelectorAll('button, input')].filter(b => b.getClientRects().length).map(b => [b, b.getBoundingClientRect()]).filter(([b, r]) => !(b.getAttribute('aria-label') || b.textContent.trim()) || r.width < (pc ? 24 : 44) || r.height < (pc ? 24 : 44)); ok(!small.length, `every button has a name and is ${pc ? 24 : 44} high and wide (${small.map(([b, r]) => `${b.dataset.key} ${Math.round(r.width)}x${Math.round(r.height)}`)})`);
  ok(bar.scrollWidth <= bar.clientWidth + 1, `nothing of it is out of sight (${bar.scrollWidth} in ${bar.clientWidth})`);
  const fade = bar.querySelector('.over-fade input'); ok(fade.value === '80' && fade.min === '0' && fade.max === '100', 'fade: 0 to 100, first 80'); fade.value = 30; fade.dispatchEvent(new Event('input', { bubbles: true })); ok($('over').querySelector('.lay').style.opacity === '0.3' && layer().fade === 0.3 && bar.contains(fade), 'the slider fades it, and stays under the finger'); fade.value = 80; fade.dispatchEvent(new Event('input', { bubbles: true }));
  await press(on('Show the overlay')); ok(!layer().on && $('over').querySelector('.lay').style.display === 'none' && !bar.hidden && on('Show the overlay').getAttribute('aria-pressed') === 'false', 'the eye hides it, the bar stays'); await press(on('Show the overlay')); ok(layer().on && $('over').querySelector('.lay').style.display === '', 'and shows it');
  await press(on('Colour')); ok(!$('pop').hidden, 'the square opens the colours'); await shot(`${tag}-colours`); await press([...$('pop').querySelectorAll('.chip')].find(c => c.title === 'Teal')); ok(layer().color === '#0891b2' && like(overDot(13, 3), [8, 145, 178]), `another colour is there at once (${overDot(13, 3)})`);
  await press(on('Colour')); await press([...$('pop').querySelectorAll('.chip')].find(c => c.title === 'Its own colours')); await until(() => ov.pics.ready(layer())); const own = overDot(13, 3); ok(layer().color === null && own[0] < 40 && own[2] < 40, `its own colours: black is black (${own})`); await press(on('Colour')); await press([...$('pop').querySelectorAll('.chip')].find(c => c.title === 'Orange')); await until(() => ov.pics.ready(layer()) && like(overDot(13, 3), [206, 84, 0])); ok(like(overDot(13, 3), [206, 84, 0]), 'and back to one');
  await press(on('Overlay options')); await shot(`${tag}-options`); ok(['Another page', 'Add another PDF', 'Export with the overlay'].every(row) && !row('Move up'), 'what else there is, and no Move up with only one'); await press(row('On top')); ok(layer().under === false && !$('over').querySelector('.lay').classList.contains('under'), 'on top'); await press(on('Overlay options')); await press(row('Under the lines')); await press(on('Overlay options'));
  const pale = $('pop').querySelector('.over-row input'); pale.value = 40; pale.dispatchEvent(new Event('input', { bubbles: true })); ok($('over').firstChild.className === 'over-veil' && $('over').firstChild.style.opacity === '0.6', 'this drawing paler'); await shot(`${tag}-pale`); pale.value = 100; pale.dispatchEvent(new Event('input', { bubbles: true })); ok(!$('over').querySelector('.over-veil'), 'and as strong as before'); app.ui.closePop();
  if (phone) { app.setTool('cloud'); await T.wait(60); ok(bar.hidden && ov.on && !$('props').classList.contains('idle'), 'a tool in the hand: its options stand there'); app.setTool('select'); await T.wait(60); ok(!bar.hidden, 'and the bar again with Select'); } else { app.setTool('cloud'); await T.wait(60); ok(!bar.hidden, 'the bar stays while one draws'); app.setTool('select'); }
});

await part('zoomed in', async () => {
  const [x, y] = at(13, 7); app.viewer.setView({ scale: 3, tx: app.el.stage.clientWidth / 2 - x * 3, ty: app.el.stage.clientHeight / 2 - y * 3 }, { settle: true }); ok(await until(() => ov.pics.canvases(layer()).sharp), 'the part in view is drawn sharp');
  const c = ov.pics.canvases(layer()).detail, m = app.el.detail; ok(Math.abs(parseFloat(c.style.left) - parseFloat(m.style.left)) < 0.01 && c.width >= m.width * 0.6 && /polygon/.test(ov.pics.canvases(layer()).base.style.clipPath), `as large as that of the drawing, and the coarse one makes way (${c.width}, ${m.width})`); await shot(`${tag}-close`); app.viewer.fit(); await until(() => !ov.pics.canvases(layer()).sharp); ok(!ov.pics.canvases(layer()).base.style.clipPath, 'and it is whole again'); await ready();
});

await part('what changed', async () => {
  await press(on('What changed')); await until(() => app.viewer.comparing); await ready(); ok(on('What changed').getAttribute('aria-pressed') === 'true' && /Only in this drawing/.test(bar.textContent) && /Only in the overlay/.test(bar.textContent), 'the key says what the colours are');
  await shot(`${tag}-changed`); const BLUE = [0, 96, 190], ORANGE = [206, 84, 0], mine = await seen(FRAME, c => like(c, BLUE, 3)); await shot(`${tag}-changed-close`); const theirs = await seen(THEIRS, c => like(c, ORANGE, 3)), both = await seen(WALL, c => c[0] < 200 && Math.abs(c[0] - c[2]) < 3); ok(like(mine, BLUE, 3), `blue: only here (${mine})`); ok(like(theirs, ORANGE, 3), `orange: only in the overlay (${theirs})`); ok(Math.max(...both.slice(0, 3)) - Math.min(...both.slice(0, 3)) < 3 && both[0] < 190, `grey: the same in both (${both})`);
  const keys = [...bar.querySelectorAll('.over-key .sw')].map(s => getComputedStyle(s).backgroundColor); ok(keys.join() === 'rgb(0, 96, 190),rgb(206, 84, 0)', `the squares are the same two (${keys})`); ok(getComputedStyle($('over').querySelector('.lay')).display === 'none', 'the overlay itself is put away');
  // Another one takes the sheet over, and gives it back.
  app.viewer.setCompare(app.doc.pdf, () => null, () => {}); await T.wait(100); ok(app.doc.over.mode !== 'changes', 'when something else is compared, this gives way'); app.viewer.setCompare(null); await ready(); await until(() => ov.pics.ready(layer()));
  const again = await seen(FRAME, c => Math.max(...c.slice(0, 3)) < 40); ok(Math.max(...again.slice(0, 3)) < 40 && getComputedStyle($('over').querySelector('.lay')).display !== 'none', `then the overlay is back on the drawing (${again})`); app.viewer.fit(); await ready();
});

await part('another sheet', async () => {
  await app.goPage(2); await ready(); ok(words() === 'Not on this sheet' && kind() === '' && getComputedStyle($('over').querySelector('.lay')).display === 'none', `on the next sheet: ${words()}`); await shot(`${tag}-next-sheet`); ok(!!on('Lay it on this sheet'), 'and what to do about it');
  await press(on('Lay it on this sheet')); await until(() => place()); await settled(); ok(place().page === 1 && out(FLOOR) < 1, `it finds its page for this sheet (${place().page + 1}), ${out(FLOOR).toFixed(2)} points off`);
  await app.goPage(1); await ready(); await until(() => ov.pics.ready(layer())); ok(place().page === 0 && words() === 'Lined up by itself' && like(overDot(30, 3), [206, 84, 0]), 'back on the one before it lies as it did');
});

await part('by hand', async () => {
  const c = (x, y) => T.c(...at(x, y)), poke = async (x, y) => { const p = T.c(x, y); if (pc) await hand.click(...p); else await hand.tap(...p); await T.wait(60); };
  const was = JSON.stringify(place()); await press(on('Line up')); ok(['Match points', 'Drag it', 'Line up by itself again'].every(row), 'three ways'); await shot(`${tag}-line-up`); await press(row('Match points')); ok(prompt() === `${TAP} a corner on the overlay` && !$('over-glass').hidden && !$('over-glass').closest('#app [hidden]'), prompt());
  // Zoomed so that a finger can hit a point.
  await poke(...at(0, 34)); ok(prompt() === `Now ${TAP.toLowerCase()} the same corner on your drawing`, prompt()); await shot(`${tag}-points`); const [a, b] = at(0, 34); await poke(a + 60, b + 40); await T.wait(60);
  const one = M(); ok(Math.abs(one[4] - FLOOR[4] - 60) < 3 && Math.abs(one[5] - FLOOR[5] - 40) < 3 && Math.abs(one[0] - 2) < 0.01 && /(Tap|Click) a second corner/.test(prompt()), `one pair moves it (${one})`); await press(on('Undo')); ok(prompt() === `Now ${TAP.toLowerCase()} the same corner on your drawing` && Math.abs(M()[4] - FLOOR[4]) < 1, 'Undo takes back one step'); await press(on('Cancel')); ok(JSON.stringify(place()) === was && !prompt() && $('over-glass').hidden && words() === 'Lined up by itself', 'Cancel leaves it as it was');
  // Laid wrong on purpose, half as large and somewhere else: two pairs set size and place.
  Object.assign(app.doc.over.layers[0].pages[1], { s: 1, dx: 300, dy: 200, sure: 0 }); ov.pics.moved(layer()); ov.setMode(null); await T.wait(80); ok(kind() === 'bad' && words() === 'Could not line this up' && on('Line up').classList.contains('primary'), `${words()}, and the way out is the button that stands out`); await shot(`${tag}-not`);
  await press(on('Line up')); await press(row('Match points')); const from = (x, y) => { const m = ov.matrixOf(layer()), [X, Y] = at(x, y), ox = (X + 150) / 2, oy = (Y - 10) / 2; return [m[0] * ox + m[4], m[3] * oy + m[5]]; };
  await poke(...from(0, 34)); await poke(...at(0, 34)); await poke(...from(50, 0)); await poke(...at(50, 0)); await until(() => prompt() === 'Matched: the lines meet'); ok(Math.abs(M()[0] - 2) < 0.02 && out(FLOOR) < 1.42, `two pairs set the size and the place: ${out(FLOOR).toFixed(2)} points off`); await shot(`${tag}-two-pairs`); await press(on('Done')); ok(words() === 'Matched by hand' && kind() === 'good' && place().by === 'hand', words());
  // Dragged: it clicks in when the lines are close.
  await press(on('Line up')); await press(row('Drag it')); const [x0, y0] = c(25, 20), s = app.viewer.view.scale; const p0 = M();
  const slide = async (dx, dy) => { if (pc) await hand.drag(x0, y0, x0 + dx, y0 + dy); else { const g = $('over-glass'); T.finger('pointerdown', x0, y0, g); for (let i = 1; i <= 5; i++) { T.finger('pointermove', x0 + dx * i / 5, y0 + dy * i / 5, g); await T.wait(16); } T.finger('pointerup', x0 + dx, y0 + dy, g); } await T.wait(40); };
  await slide(150, 90); const far = M(); ok(Math.abs(far[4] - p0[4] - 150 / s) < 14 / s + 4 && Math.abs(far[5] - p0[5] - 90 / s) < 14 / s + 4, `it goes with the ${pc ? 'mouse' : 'finger'} (${(far[4] - p0[4]).toFixed(0)}, ${(far[5] - p0[5]).toFixed(0)})`); await T.wait(900); await slide(-150 + 4, -90 - 3); ok(await until(() => out(FLOOR) < 1.5, 4000), `dropped a little beside its place it clicks in (${out(FLOOR).toFixed(2)} points off): ${bar.querySelector('.over-say span').textContent}`);
  if (pc) { const m = M(); await hand.key('Right'); await hand.key('Shift+Down'); const n = M(); ok(Math.abs(n[4] - m[4] - 1 / s) < 0.05 && Math.abs(n[5] - m[5] - 10 / s) < 0.05 && !app.picked().length, 'the arrows nudge it, with Shift ten times as far'); await hand.key('Ctrl+Z'); await hand.key('Ctrl+Z'); ok(Math.abs(M()[4] - m[4]) < 0.05 && Math.abs(M()[5] - m[5]) < 0.05, 'Ctrl+Z takes that back'); await hand.key('Esc'); ok(!prompt() && $('over-glass').hidden && Math.abs(M()[4] - p0[4]) < 0.05, 'Esc is Cancel'); }
  else { await press(on('Cancel')); ok(!prompt() && Math.abs(M()[4] - p0[4]) < 0.05, 'Cancel puts it back'); }
  await press(on('Line up')); await press(row('Line up by itself again')); await T.wait(100); await settled(); ok(words() === 'Lined up by itself' && out(FLOOR) < 1, `and by itself again (${out(FLOOR).toFixed(2)})`);
});

await part('two of them', async () => {
  await press(on('Overlay options')); await press(row('Add another PDF')); await until(() => row('Choose a PDF')); await give(SHEETS.next, 'Next issue.pdf'); await until(() => ov.layers().length === 2); await settled(); await T.wait(300);
  const chips = [...bar.querySelectorAll('.over-chip')]; ok(chips.length === 2 && chips[0].textContent === 'Next issue' && chips[0].getAttribute('aria-pressed') === 'true' && layer(0).color === '#0891b2', 'the new one lies on top in a colour of its own, and is the current one'); ok(out(ISSUE) < 1 && out(FLOOR, 1) < 1, `both lie right (${out(ISSUE).toFixed(2)}, ${out(FLOOR, 1).toFixed(2)})`); ok(bar.scrollWidth <= bar.clientWidth + 1, `the bar holds (${bar.scrollWidth} in ${bar.clientWidth}, ${bar.dataset.tight})`); await shot(`${tag}-two`);
  await press(chips[1]); ok(app.doc.over.cur === layer(1).id && bar.querySelector('.over-chip[aria-pressed="true"]').textContent === 'Example architect' && bar.querySelector('.over-fade').style.getPropertyValue('--c') === '#ce5400', 'a press on the other makes the bar about that one'); await press(on('Overlay options')); await press(row('Move up')); ok(layer(0).name === 'Example architect.pdf' && $('over').lastChild === $('over').querySelector('.lay:last-child') && like(overDot(13, 3, 0), [206, 84, 0]), 'Move up');
  await ov.start(); await until(() => row('Choose a PDF')); app.ui.closeSheet(); const keep = layer(1); await press(bar.querySelectorAll('.over-chip')[1]); await press(on('Take the overlay off')); ok(ov.layers().length === 1 && /is off the drawing/.test($('toast').textContent), $('toast').textContent); const had = await files(); const u = $('toast').querySelector('button'), ur = u.getBoundingClientRect(), hit = document.elementFromPoint(ur.left + ur.width / 2, ur.top + ur.height / 2); ok(hit === u, `Undo can be pressed (${hit && (hit.id || hit.className || hit.tagName)})`); await press(u); ok(ov.layers().length === 2 && ov.layers()[1] === keep && await files() === had, 'Undo brings it back'); await until(() => ov.pics.ready(layer(1))); ok(like(overDot(8.5, 21, 1), [8, 145, 178]), 'as it was');
  await press(bar.querySelectorAll('.over-chip')[1]); await press(on('Take the overlay off')); app.ui.toast('Something else'); await app.saveNow(); await ov.sweep(); ok(await files() === had, 'taken off: its PDF stays while Undo can still bring it back'); app.undoStack.length = app.redoStack.length = 0; await ov.sweep(); ok(await files() === had - 1, 'gone for good: its PDF goes too, that of the other stays');
});

await part('the words', async () => {
  const say = async (main, over, page = 0) => { await open('Words.pdf', main); await app.goPage(page); await ready(); await ov.add('Over.pdf', over); await settled(); };
  await say(SHEETS.few, SHEETS.fewOver); ok(kind() === 'warn' && /^(Lined up b|B)y \d+ words only\. Check it\.$/.test(words()) && Math.abs(M()[4] + 60) < 1.5 && Math.abs(M()[5] - 25) < 1.5, `only the words agree: ${words()} (${M()})`); await shot(`${tag}-words-only`);
  await app.removeStored(app.doc.id); await say(SHEETS.elec, SHEETS.other, 1); ok(kind() === 'bad' && words() === 'Could not line this up' && place().sure === 0, `nothing in common: ${words()}`); await app.removeStored(app.doc.id);
  await say(SHEETS.job1, SHEETS.job2); ok(kind() !== 'good', `two jobs of one office, the same frame, stamp and notes around another building: ${words()} ${JSON.stringify(ov.lastFit)}`); await app.removeStored(app.doc.id);
  // Its frame, notes and the rows of its grid meet where it is laid first; the plan belongs 1620 points to the right.
  for (const [a, b] of [[0, 1], [1, 0]]) { await say(await P.halves(L, { half: a }), await P.halves(L, { half: b })); ok(kind() === 'warn' && words() === (phone ? 'By 23 words only. Check it.' : 'Lined up by 23 words only. Check it.'), `half ${b + 1} of a long floor over half ${a + 1}, small sheets in the middle of a long page: ${words()} ${JSON.stringify(ov.lastFit)}`); if (!a) await shot(`${tag}-halves`); await app.removeStored(app.doc.id); }
});

await part('each drawing keeps its own', async () => {
  app.tabs.show(app.tabs.list.find(t => t.name === 'Example lighting.pdf').id); await until(() => app.doc && app.doc.name === 'Example lighting.pdf'); await ready(); await until(() => ov.pics.ready(layer())); ok(ov.layers().length === 1 && words() === 'Lined up by itself' && like(overDot(13, 3), [206, 84, 0]) && place().page === 0, 'back from another drawing, it lies as it did');
  app.tabs.show(app.tabs.list.find(t => t.name === 'Ceiling plan.pdf').id); await until(() => app.doc && app.doc.name === 'Ceiling plan.pdf'); await ready(); ok(!ov.on && bar.hidden && !$('over').children.length, 'the other drawing has none'); app.tabs.show(app.tabs.list.find(t => t.name === 'Example lighting.pdf').id); await until(() => app.doc && app.doc.name === 'Example lighting.pdf'); await ready();
  const b = !phone && [...$('side').querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Overlay'); if (b) await press(b); else ov.toggleAll(); ok(!ov.on && bar.hidden && getComputedStyle($('over').querySelector('.lay')).display === 'none', 'the button in the strip puts it away, bar and all'); await app.saveNow();
  let frame; const again = async () => {
    frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; frame.src = '/'; document.body.append(frame);
    const A = () => frame.contentWindow && frame.contentWindow.redline; await until(() => A() && A().overlay && A().ui && !A().booting, 15000); await T.wait(400); const a = A(); await a.openStored(app.doc.id); await until(() => a.doc && a.doc.pageInfo && a.viewer.shown === 1); return a;
  };
  let there = await again(); ok(!there.overlay.on && there.overlay.layers().length === 1, 'after a restart it is still put away');
  there.overlay.toggleAll(); await until(() => there.overlay.pics.ready(there.overlay.layers()[0])); ok(there.overlay.on && !frame.contentDocument.getElementById('overbar').hidden && /Lined up by itself/.test(frame.contentDocument.getElementById('overbar').textContent) && JSON.stringify(there.overlay.placeOf(there.overlay.layers()[0])) === JSON.stringify(place()), 'and shown again it lies where it lay'); frame.remove();
  if (b) await press(b); else ov.toggleAll(); await until(() => ov.on); await until(() => ov.pics.ready(layer()));
  // The browser ended the app in the middle of drawing it: the next time it is not drawn unasked.
  await app.saveNow(); ok(localStorage.getItem('redline.overlay') === null, 'nothing is noted once it is drawn');
  // Both have the same storage, and this one may still draw, and clear the note, before the one in the frame has read it: it leaves it alone until then.
  const { removeItem } = Storage.prototype; Storage.prototype.removeItem = function (k) { if (k !== 'redline.overlay') removeItem.call(this, k); };
  localStorage.setItem('redline.overlay', app.doc.id); try { there = await again(); } finally { Storage.prototype.removeItem = removeItem; }
  const said = () => [...frame.contentDocument.querySelectorAll('button')].find(x => x.textContent === 'Show' && x.getClientRects().length); await until(said); ok(!there.overlay.on && /The overlay is hidden\. Redline stopped while drawing it\./.test(frame.contentDocument.body.innerText), 'after a stop in the middle of drawing it stays hidden, and says so');
  said().click(); ok(await until(() => there.overlay.on && there.overlay.pics.ready(there.overlay.layers()[0])), 'Show brings it back'); frame.remove();
});

let plain = null;
await part('the exported file', async () => {
  app.setTool('rect'); T.drag(...at(2, 28), ...at(12, 20)); app.setTool('select'); app.select(null); await T.wait(50); const base = app.doc.bytes.length;
  app.ui.exportSheet(); await until(() => row('With the overlay')); const all = $('sheet').innerText; ok(all.includes('The overlay is not in the file.') && [...$('sheet').querySelectorAll('.choice b')].map(b => b.textContent).join() === 'Editable markups,Flattened,With the overlay,Site report', 'the box says that it is not in the file, and offers it'); await shot(`${tag}-export`); app.ui.closeSheet();
  plain = await app.buildPdf(); const names = async b => { const d = await loadDoc(L, b), o = d.catalog.lookup(L.PDFName.of('OCProperties')); return { pages: d.getPageCount(), layers: o ? o.lookup(L.PDFName.of('OCGs')).asArray().map(r => d.context.lookup(r).lookup(L.PDFName.of('Name')).decodeText()) : [] }; };
  ok((await names(plain)).pages === 3 && !(await names(plain)).layers.length, 'a normal export has three pages and no layer');
  const { bytes } = await ov.build(), got = await names(bytes); ok(got.pages === 5 && got.layers.join() === 'Overlay: Example architect', `with the overlay: a page more behind each of the two sheets that have one, and one layer (${got.pages}, ${got.layers})`); await fetch(`/__save?name=${tag}.pdf`, { method: 'POST', body: bytes });
  // As the browser shows it: orange lines in the right place on the page behind the sheet.
  const pdf = await app.loadPdfjs(bytes, {}), p = await pdf.getPage(3), v = p.getViewport({ scale: 0.6 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise; const only = dot(c, 2202, 900, 2384, 1684); ok(only[0] > 190 && only[2] < 130 && only[0] - only[2] > 80, `what only the overlay has is orange there (${only})`); app.closePdf(pdf);
  const back = await importPdf(L, bytes), was = await importPdf(L, plain); ok(back.markups.length === 1 && Math.abs(back.baseBytes.length - was.baseBytes.length) < 500 && (await names(back.baseBytes)).pages === 3 && !(await names(back.baseBytes)).layers.length, `opened in Redline again they are off (${back.baseBytes.length} bytes, without ${was.baseBytes.length}, first ${base})`);
});

await part('sheets that move', async () => {
  const turnBack = m => { const [a, b, c, d, e, f] = m; return [-b, a, -d, c, 1684 - f, e]; }; // one quarter clockwise on a sheet 1684 high
  await app.pagesTool.turn(1); await ready(); await until(() => ov.pics.ready(layer())); ok(out(turnBack(FLOOR)) < 1 && words() === 'Lined up by itself', `the sheet is turned, the overlay with it (${out(turnBack(FLOOR)).toFixed(2)} points off)`); await shot(`${tag}-turned`); await app.pagesTool.turn(3); await ready(); await until(() => ov.pics.ready(layer())); ok(out(FLOOR) < 1, `and back (${out(FLOOR).toFixed(2)})`);
  await app.pagesTool.blank(); await ready(); const pages = () => Object.keys(layer().pages).join(); ok(pages() === '1,3' || pages() === '2,3', `a blank page in between: the places go with their sheets (${pages()})`); await app.goPage(app.doc.pageIndex); await ready(); window.confirm = () => true; await app.pagesTool.remove(); await ready(); ok(pages() === '1,2', `and out again (${pages()})`);
  await app.goPage(2); await ready(); await app.pagesTool.remove(); await ready(); ok(pages() === '1' && app.doc.pageCount === 2 && bar.hidden === false, `a sheet is taken out: its overlay goes with it (${pages()})`); await app.goPage(1); await ready(); await until(() => ov.pics.ready(layer())); ok(out(FLOOR) < 1 && words() === 'Lined up by itself', 'the other one is as it was');
  // Another sheet of the same set.
  await ov.put({ name: app.doc.name, key: 'self', pdf: app.doc.pdf }, 0); await settled(); ok(layer().key === 'self' && place().page === 0 && ov.layers().length === 2, 'a sheet of the set over another'); const m = M(); await app.goPage(0); await ready(); await app.pagesTool.turn(1); await ready(); await app.goPage(1); await ready(); await until(() => ov.pics.ready(layer())); const n = M(), W = place().h; ok(place().w === 1684 && Math.abs(n[2] - m[0]) < 0.01 && Math.abs(n[1] + m[0]) < 0.01, `that sheet is turned: over this one it lies as before (${n})`); void W;
  await app.goPage(0); await ready(); await app.pagesTool.remove(); await ready(); ok(ov.layers().some(l => l.key === 'self') && !Object.keys(ov.layers().find(l => l.key === 'self').pages).length && !window.__errs.length, `that sheet is taken out: ${words()}, and nothing breaks (${window.__errs})`); ov.remove(ov.layers().find(l => l.key === 'self')); app.ui.toast('.');
});

await part('a backup', async () => {
  await app.goPage(0); await ready(); let zip = null; const { deliver, alert } = app.ui; app.ui.deliver = async b => { zip = b; }; app.ui.alert = () => {}; await app.backup.make(); app.ui.deliver = deliver; ok(zip && await files() === 1, 'packed'); const id = app.doc.id, was = JSON.stringify(app.doc.over);
  await app.removeStored(id); await T.wait(200); ok(await until(async () => !(await files()), 3000), 'the drawing is removed, and no file of its overlay is left'); await app.backup.restore(new File([zip], 'b.zip')); await app.openStored(id); await ready(); await until(() => ov.pics.ready(layer())); ok(await files() === 1 && JSON.stringify(app.doc.over) === was && out(FLOOR) < 1 && words() === 'Lined up by itself', 'restored: it lies there again'); await T.wait(100); ok(await files() === 1, 'and its PDF stays');
  // The same drawing here, but nothing ever laid over it: it comes. Taken off here: it stays off.
  app.doc.over = null; ov.renew(); await app.saveNow(); await app.backup.restore(new File([zip], 'b.zip')); await T.wait(100); ok(ov.layers().length === 1, 'a copy that never had one gets it'); ov.remove(layer()); app.ui.toast('.'); await app.saveNow(); await T.wait(200); await app.backup.restore(new File([zip], 'b.zip')); await T.wait(200); ok(!ov.layers().length, 'one that was taken off stays off'); app.undoStack.length = app.redoStack.length = 0; await ov.sweep(); ok(!(await files()), 'and once Undo cannot bring it back its PDF goes'); app.ui.alert = alert; app.ui.closeSheet();
});

await part('its PDF is gone', async () => {
  await ov.add('Example architect.pdf', SHEETS.arch); await settled(); const id = app.doc.id, key = layer().key; await app.saveNow(); await app.goPage(0); await app.leaveDoc(); await store.removeDoc(key); await app.openStored(id); await ready(); ok(await until(() => /no longer on this device/.test(words())), `the drawing opens, and the bar says: ${words()}`); ok(kind() === 'bad' && !!on('Choose the PDF again'), 'with a way out'); await shot(`${tag}-gone`);
  ok(app.markups.length === 1 && !window.__errs.length, `nothing else is lost (${window.__errs})`); const bytes = await app.buildPdf(); ok(bytes.length > 1000, 'it can still be exported'); await press(on('Choose the PDF again')); await give(SHEETS.arch, 'Example architect.pdf'); await until(() => ov.pics.ready(layer())); await T.wait(100); ok(words() === 'Lined up by itself' && out(FLOOR) < 1, 'the PDF chosen again: it lies where it lay');
});

await part('at the end', async () => {
  // The ways in that were there before.
  $('btn-more') && $('btn-more').getClientRects().length ? $('btn-more').click() : app.ui.moreSheet(); await T.wait(80); const line = [...$('sheet').querySelectorAll('.choice')].find(b => /Compare with another revision/.test(b.textContent)); ok(!!line, 'Compare with another revision is still in the list'); { const list = app.ui.moreEntries(), was = ov.start, asked = []; ov.start = o => { asked.push(o.mode); }; const c = list.find(e => e.title === 'Compare with another revision'); c.onclick(); if (!(ov.on && app.viewer.comparing)) c.onmenu(); ov.start = was; ok(asked.length === 2 && asked.every(m => m === 'changes'), `it goes through app.overlay.start (${asked})`); ok(list.some(e => e.title === 'Show the overlay') === phone, 'the menu View has Overlay already: Show the overlay is a line of the phone alone'); } line.click(); await until(() => app.viewer.comparing); ok(app.doc.over.mode === 'changes' && ov.on, 'it goes to What changed'); ov.setMode(null); await ready();
  await ov.start({ mode: 'changes' }); await until(() => app.viewer.comparing); await ov.start({ mode: 'changes' }); await until(() => row('Choose a PDF')); ok(/Compare with another revision/.test($('sheet').innerText), 'and once more it asks for another PDF'); app.ui.closeSheet(); ov.setMode(null); await ready();
  const held = ov.pics.held; ok(held.pictures < 70 && held.steps < 30, `pictures kept: ${held.pictures.toFixed(0)} MB, steps of drawing ${held.steps.toFixed(1)} MB`); ov.remove(layer()); app.ui.toast('.'); ok(!ov.on && bar.hidden, 'taken off: the bar goes'); await wipe(); ok(await until(async () => !(await files()), 3000), 'with the drawings removed nothing of an overlay is left on the device'); ok(!window.__errs.length, `no error on the way (${window.__errs})`);
});
