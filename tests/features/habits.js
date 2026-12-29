// Three habits from Revu.   node tests/drive.mjs tests/features/habits.js [--ipad | --phone | --size 1680x950] [--dark]
//   A text box that is dragged open lies where it was dragged and is as wide as that. A click works as it did.
//   Backspace takes back the last point of a shape that is being drawn. In a text it takes back a letter.
//   Calibrate says which unit it takes the figure in, remembers it, and does not take a scale that no drawing uses without asking.
const $ = id => document.getElementById(id), { look } = document.documentElement.dataset, pc = look === 'pc', tag = `habits-${look}-${document.documentElement.dataset.theme}`;
const until = async (f, ms = 5000) => { for (const t0 = performance.now(); performance.now() - t0 < ms;) { if (f()) return true; await T.wait(25); } return false; };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d, kind = t => app.markups.filter(m => m.type === t), last = () => app.markups.at(-1);
await T.fresh('/tests/test-a1.pdf'); await T.wait(300);
app.setScale(0.0254 / 72 * 100, true); if (app.ui.boxOpen()) app.ui.closeSheet();
const s0 = () => app.viewer.view.scale, clear = () => { if (app.editing) app.commitEdit(); app.setTool('select'); app.select(null); app.markups = []; app.undoStack.length = 0; app.changed(); };
{ const r = app.el.stage, s = pc ? 0.8 : 0.6; app.viewer.setView({ scale: s }); app.viewer.setView({ tx: r.clientWidth / 2 - 900 * s, ty: r.clientHeight / 2 - 900 * s }); await T.wait(150); }
/** From one point of the sheet to another, with the real mouse, or with a finger. */
const pull = async (a, b, during) => {
  if (!pc) { await T.slide([a, b], 8); return; }
  const [x1, y1] = T.c(...a), [x2, y2] = T.c(...b);
  T.ev('pointerdown', x1, y1, document.elementFromPoint(x1, y1)); for (let i = 1; i <= 6; i++) { T.ev('pointermove', x1 + ((x2 - x1) * i) / 6, y1 + ((y2 - y1) * i) / 6); await T.wait(5); }
  if (during) await during(); T.ev('pointerup', x2, y2);
};
const press = async (x, y) => { if (pc) await hand.click(...T.c(x, y)); else T.touch(x, y); await T.wait(40); };
const type = w => { const ta = app.el.editor; ta.value = w; ta.dispatchEvent(new Event('input', { bubbles: true })); };
const box = m => { const { x, y, w, h } = app.shapesOf(m).textBox || app.shapesOf(m).bbox; return { x, y, w, h }; };

// ---- a text box ----------------------------------------------------------------------------------------------------------------
for (const border of [true, false]) for (const [name, a, b] of [['down to the right', [760, 760], [960, 850]], ['up to the left', [960, 850], [760, 760]]]) {
  clear(); app.prefs.tools.text.border = border; app.setTool('text');
  await pull(a, b, async () => { if (border && a[0] < b[0]) { await T.wait(40); ok(app.el.draft.childNodes.length > 0, 'while it is dragged its place is seen'); await shot(`${tag}-drag`); } });
  await until(() => app.editing); const m = kind('text')[0];
  ok(m && app.editing === m.id, `${border ? 'a text box' : 'the typewriter'} dragged ${name}: it is open for typing`);
  if (!m) continue;
  const L = box(m); ok(near(L.x, 760) && near(L.y, 760) && near(L.w, 200), `it begins at the corner of the drag and is as wide (${JSON.stringify(L)})`);
  type('Allow for a second supply to this board from the main switchboard'); const wrapped = box(m); ok(near(wrapped.w, 200) && wrapped.h > L.h * 1.8 && near(wrapped.x, 760) && near(wrapped.y, 760), `its words break at that width (${JSON.stringify(wrapped)})`);
  await T.wait(60); if (border && a[0] < b[0]) await shot(`${tag}-typed`);
  { const e = app.el.editor.getBoundingClientRect(), [x] = T.c(wrapped.x, wrapped.y), [x2] = T.c(wrapped.x + wrapped.w, 0); ok(near(e.left, x, 3) && near(e.right, x2, 4), `the field being typed in is as wide as the box (${Math.round(e.left)} to ${Math.round(e.right)}, ${Math.round(x)} to ${Math.round(x2)})`); }
  app.commitEdit(); ok(kind('text').length === 1 && near(box(kind('text')[0]).w, 200), 'and stays so when done');
  const keep = JSON.stringify(kind('text')[0].box); app.undo(); ok(!kind('text').length, 'one step back takes it out'); app.redo(); ok(JSON.stringify(kind('text')[0].box) === keep, 'and forward brings it back as it was');
}
// A click, also one with a hand that shakes, and a drag that is too narrow for words: as wide as its words.
app.prefs.tools.text.border = true;
clear(); app.setTool('text'); await press(800, 800); await until(() => app.editing); { const m = kind('text')[0]; ok(m && m.box.w === null && near(m.box.ax, 800, 1.5) && near(m.box.ay, 800, 1.5), `a plain click: where it was clicked, no width (${m && JSON.stringify(m.box)})`); }
clear(); app.setTool('text'); await pull([800, 800], [800 + 6 / s0(), 800 + 4 / s0()]); await until(() => app.editing); { const m = kind('text')[0]; ok(m && m.box.w === null && near(m.box.ax, 800, 8 / s0()), `a click that slips a few pixels is a click (${m && JSON.stringify(m.box)})`); }
clear(); app.setTool('text'); await pull([800, 800], [800 + 12 / s0(), 900]); await until(() => app.editing); { const m = kind('text')[0]; ok(m && m.box.w === null && near(box(m).x, 800) && near(box(m).y, 800), `a drag with no room for a word: begun there, as wide as the words (${m && JSON.stringify(m.box)})`); }
// A callout is still dragged from what it is about to where the note goes.
clear(); app.setTool('callout'); await pull([760, 760], [900, 860]); await until(() => app.editing); { const m = kind('callout')[0]; ok(m && near(m.tip.x, 760) && near(m.box.ax, 900) && m.box.w === null, 'a callout as before'); }
clear();

// ---- Backspace -----------------------------------------------------------------------------------------------------------------------
T.snaps(false); const back = async () => { await hand.key('Backspace'); await T.wait(40); }, drawn = () => app.el.draft.querySelectorAll('path').length;
app.setTool('rect'); T.drag(1100, 1000, 1150, 1050); await T.wait(40); const keepId = last().id;
for (const [tool, n] of [['path', 4], ['polyline', 4], ['area', 4], ['polygon', 4]]) {
  app.setTool(tool); const P = [[700, 700], [900, 700], [900, 860], [760, 900]]; for (const p of P) await press(...p);
  await back(); await back(); ok(app.tools.tapping && app.markups.length === 1, `${tool}: two presses of Backspace, and it is still being drawn`);
  await press(860, 960); app.tools.polyDone(); await T.wait(40);
  const m = last(); ok(m.type === tool && m.pts.length === n - 1 && near(m.pts[1][0], 900, 1.5) && near(m.pts[1][1], 700, 1.5) && near(m.pts[2][0], 860, 1.5), `the last two points are gone and it goes on from the one before (${JSON.stringify(m.pts)})`);
  app.undo(); ok(app.markups.length === 1, 'and Undo takes all of it back in one step');
}
app.optionsOf('cloud'); app.prefs.tools.cloud.shape = 'poly'; app.setTool('cloud'); for (const p of [[700, 700], [900, 700], [900, 860], [760, 900]]) await press(...p); await back(); app.tools.polyDone(); ok(last().type === 'cloud' && last().pts.length === 3, 'a cloud by its corners'); app.undo(); app.prefs.tools.cloud.shape = 'rect';
app.setTool('dim'); await press(700, 700); ok(app.tools.tapping, 'one end of a length is down'); await back(); ok(!app.tools.tapping && app.tool === 'dim' && !!app.getMarkup(keepId), 'Backspace takes it back, as Ctrl+Z does'); await back(); ok(!!app.getMarkup(keepId) && app.tool === 'dim', 'and once more does no harm');
app.setTool('path'); await press(700, 700); await press(900, 700); await back(); await back(); await back(); ok(!app.tools.tapping && !!app.getMarkup(keepId) && app.markups.length === 1, 'pressed more often than there are points: nothing else goes');
// Held down it goes on, and stops when the shape is gone, even with something picked.
{ app.setTool('polyline'); for (const p of [[700, 700], [900, 700], [900, 860], [760, 900]]) await press(...p); const send = repeat => document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backspace', key: 'Backspace', bubbles: true, cancelable: true, repeat })); send(false); for (let i = 0; i < 9; i++) send(true); ok(!app.tools.tapping && app.markups.length === 1, 'held down: point after point, and no more than that'); app.setTool('select'); }
// The lasso: the loop goes back a stretch, and what was picked before is not deleted.
app.setTool('select'); app.select(keepId); app.setTool('lasso'); app.select(keepId); await T.wait(40);
{ const ev = pc ? (t, p) => { const [x, y] = T.c(...p); T.ev(t, x, y); } : (t, p) => { const [x, y] = T.c(...p); T.finger(t, x, y, app.el.stage); }, len = () => { const d = app.el.draft.querySelector('path'); return d ? d.getTotalLength() : 0; };
  ev('pointerdown', [700, 700]); for (const p of [[760, 700], [820, 700], [880, 705], [900, 760], [900, 820], [880, 860]]) { ev('pointermove', p); await T.wait(5); }
  const was = len(); await back(); const now = len(); ok(!!app.getMarkup(keepId) && app.picked().length === 1, 'Backspace while a loop is drawn deletes nothing'); ok(now > 0 && now < was - 20, `it takes back the last stretch of the loop (${Math.round(was)} to ${Math.round(now)})`);
  for (let i = 0; i < 12; i++) await back(); ok(!!app.getMarkup(keepId), 'as often as you like');
  for (const p of [[1200, 960], [1200, 1100], [1050, 1100], [1050, 960]]) { ev('pointermove', p); await T.wait(5); } ev('pointerup', [1050, 960]); await T.wait(60); ok(app.markups.length === 1, 'the loop can still be finished'); }
// With nothing half-drawn it deletes what is picked, as before, and in a text it is a letter.
app.setTool('select'); app.select(keepId); await back(); ok(!app.getMarkup(keepId), 'otherwise it deletes what is picked'); app.undo();
app.setTool('text'); await press(800, 800); await until(() => app.editing); await T.wait(80); for (const k of 'abc') await hand.key(k); await back(); ok(app.el.editor.value === 'ab' && !!app.editing, `in a text it takes back a letter ("${app.el.editor.value}")`); app.commitEdit(); clear();
{ const e = app.keys.list.filter(([, k]) => k.includes('Backspace')); ok(e.length === (app.alike.ready ? 3 : 2) && e.some(([, , w]) => /last point/.test(w)), `the list of keys says so (${e.map(x => x[2]).join(' / ')})`); }

// ---- Calibrate -------------------------------------------------------------------------------------------------------------------------
const MPP = 0.0254 / 72, wall = 1200 / 25.4 * 72 / 100, sheet = () => $('sheet').textContent, btn = t => [...$('sheet').querySelectorAll('button')].find(b => b.textContent.trim() === t || b.textContent.trim().startsWith(t)), ratio = () => app.scaleOf(0) / MPP;
const unit = () => { const b = $('sheet').querySelector('[data-unit][aria-pressed="true"]'); return b && b.dataset.unit; }, says = () => { const e = $('sheet').querySelector('.cal-says'); return e ? e.textContent : ''; };
const line = () => { clear(); app.markups.push({ id: 'cal', page: 0, k: 1, ...app.newStyle('dim'), type: 'dim', p1: { x: 700, y: 700 }, p2: { x: 700 + wall, y: 700 }, mpp: MPP * 50, made: '2026-12-24T00:00:00Z' }); app.changed(); };
const ask = async () => { line(); app.scales.calibrate(app.getMarkup('cal')); await until(() => $('cal-len')); await T.wait(80); };
const enter = async t => { const f = $('cal-len'); f.focus(); f.value = t; f.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(30); };
app.setScale(MPP * 50, true);
await ask(); ok(unit() === 'm' && ['mm', 'm'].every(u => $('sheet').querySelector(`[data-unit="${u}"]`)), `a new device: both units are there and metres is chosen (${unit()})`);
await enter('1.2'); ok(/1:100\b/.test(says()), `what it comes to is said while it is typed: "${says()}"`); await shot(`${tag}-calibrate`);
await enter('1200'); ok(/1:100[\s,]?000/.test(says()) && /1:100\b/.test(says().replace(/1:100[\s,]?000/, '')), `1200 metres: it says that no drawing uses that, and what millimetres would give: "${says()}"`); await shot(`${tag}-calibrate-odd`);
btn('Set for this page').click(); await T.wait(80); ok(near(ratio(), 50, 0.01) && app.ui.boxOpen(), `and does not take it (1:${ratio()})`); await shot(`${tag}-calibrate-ask`);
ok(!!btn('Use 1200 mm'), `it offers 1200 mm: ${[...$('sheet').querySelectorAll('.row button')].map(b => b.textContent.trim()).join(' | ')}`);
btn('Use 1200 mm').click(); await until(() => !app.ui.boxOpen()); await T.wait(60); ok(near(ratio(), 100, 0.01), `pressed: 1:100 (1:${ratio()})`);
await ask(); ok(unit() === 'mm', `the unit last used is chosen the next time (${unit()})`); await enter('1200'); btn('Set for this page').click(); await T.wait(80); ok(near(ratio(), 100, 0.01) && !app.ui.boxOpen(), '1200 with millimetres chosen: taken at once');
await ask(); await enter('1.2'); await hand.key('Enter'); await T.wait(80); ok(near(ratio(), 100, 0.01) && /Use 1\.2 m\b/.test(sheet()), `1.2 millimetres is asked about too: "${sheet().slice(0, 160)}"`); btn('Type it again').click(); await until(() => $('cal-len')); await T.wait(60); ok($('cal-len') && $('cal-len').value === '1.2', 'Type it again: the figure is still there'); app.ui.closeSheet();
for (const [t, r, u] of [['2400 mm', 200, 'mm'], ['2.4 m', 200, 'm'], ['1,2', 100, 'm'], ['1,200mm', 100, 'mm'], ['1 200', 100, 'mm'], ['120 cm', 100, 'mm'], ['0.6 M', 50, 'm']]) { await ask(); await enter(t); btn('Set for this page').click(); await T.wait(80); ok(near(ratio(), r, 0.01) && !app.ui.boxOpen(), `"${t}" gives 1:${r} (1:${ratio()})`); await ask(); ok(unit() === u, `and ${u} is kept (${unit()})`); app.ui.closeSheet(); }
await ask(); $('sheet').querySelector('[data-unit="mm"]').click(); await enter('850'); ok(/1:70\.8/.test(says()) && /reduced|enlarged/.test(says()), `an odd scale that a reduced print can have: "${says()}"`); btn('Set for this page').click(); await T.wait(80); ok(near(ratio(), 70.833, 0.01) && !app.ui.boxOpen(), 'is said, and taken');
await ask(); await enter('8.4.2 m'); btn('Set for this page').click(); await T.wait(60); ok(app.ui.boxOpen() && near(ratio(), 70.833, 0.01) && !says(), `a slip, "8.4.2 m", is no length: ${says()}`); await enter('1,200 m'); ok(/^1,200 m \(1\.2 m\) makes the scale 1:100\b/.test(says()), `a figure that can be read in two ways: "${says()}"`); await shot(`${tag}-calibrate-said`); app.ui.closeSheet();
await ask(); await enter('nothing'); btn('Set for this page').click(); await T.wait(60); ok(app.ui.boxOpen() && near(ratio(), 70.833, 0.01) && !says(), 'no figure: nothing is set'); app.ui.closeSheet();
await ask(); $('sheet').querySelector('[data-unit="m"]').click(); await enter('1200'); btn('Set for every page').click(); await T.wait(80); btn('Use 1200 m, ').click(); await until(() => !app.ui.boxOpen()); ok(near(ratio(), 1e5, 1) && near(app.doc.scale.def / MPP, 1e5, 1), `whoever wants it can have it, for every page as asked (1:${ratio()})`);
app.setScale(MPP * 100, true); ok(JSON.parse(localStorage.getItem('redline.prefs')).calUnit === 'm', 'the unit is kept on the device');
clear();
