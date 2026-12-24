// Two habits from Revu, with the mouse.   node tests/drive.mjs tests/features/mouse-habits.js
//   A press beside the end of a length that is picked does not take that end: the next stretch is measured, not the last one changed.
//   Shift held keeps a line level, upright or at 45 degrees.
await T.fresh('/tests/test-a1.pdf'); await T.wait(400);
const near = (a, b, d = 0.02) => Math.abs(a - b) <= d, last = () => app.markups[app.markups.length - 1];
const at = (x, y) => { const v = app.viewer.view, r = app.el.stage.getBoundingClientRect(); return [r.left + v.tx + x * v.scale, r.top + v.ty + y * v.scale]; };
const send = (type, cx, cy, how = {}) => (document.elementFromPoint(cx, cy) || app.el.stage).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: cx, clientY: cy, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, ...how }));
const press = async (x, y, how = {}) => { const [cx, cy] = at(x, y); send('pointermove', cx, cy, { buttons: 0, ...how }); send('pointerdown', cx, cy, how); send('pointerup', cx, cy, how); await T.wait(30); };
/** A drag that begins `off` screen pixels to the right of a point. */
const pull = async (x, y, off, dx, dy, how = {}) => {
  const [cx, cy] = at(x, y); send('pointermove', cx + off, cy, { buttons: 0, ...how }); await T.wait(20); send('pointerdown', cx + off, cy, how);
  for (let i = 1; i <= 6; i++) send('pointermove', cx + off + (dx * i) / 6, cy + (dy * i) / 6, how);
  send('pointerup', cx + off + dx, cy + dy, how); await T.wait(60);
};
if (app.look.phone) app.setTool('select');

// ---- the ring around a handle ----
app.setTool('line'); T.drag(700, 900, 1100, 900); await T.wait(60); const m = last(); app.setTool('select'); app.select(m.id); await T.wait(60);
const before = JSON.stringify([m.p1, m.p2]);
await pull(1100, 900, 15, 60, 40); ok(JSON.stringify([m.p1, m.p2]) === before, `a press 15 pixels beside the end leaves the line as it is (${JSON.stringify(m.p2)})`);
app.select(m.id); await T.wait(60);
await pull(1100, 900, 6, 60, 40); ok(JSON.stringify([m.p1, m.p2]) !== before, 'a press on the round handle still takes it');
app.undo(); await T.wait(40);
{ // Undo puts another object in its place, so it is asked for anew. The first press of a finger after the mouse still meets the narrow ring.
  const one = () => app.getMarkup(m.id), ends = () => JSON.stringify([one().p1, one().p2]);
  T.touch(300, 300); await T.wait(400); app.select(m.id); await T.wait(60); const was = ends(), [cx, cy] = T.c(one().p2.x, one().p2.y);
  const t = document.elementFromPoint(cx + 15, cy); T.finger('pointerdown', cx + 15, cy, t); for (let k = 1; k <= 6; k++) { T.finger('pointermove', cx + 15 + 10 * k, cy + 7 * k, app.el.stage); await T.wait(16); } T.finger('pointerup', cx + 75, cy + 42, app.el.stage); await T.wait(60);
  ok(ends() !== was, `a finger has the wide ring, as before (${ends()})`);
}

// ---- a small box ----
{ const k = app.viewer.view.scale; app.setTool('rect'); T.drag(1500, 500, 1500 + 34 / k, 500 + 34 / k); await T.wait(60); const id = last().id, box = () => ({ ...app.getMarkup(id).rect }); app.setTool('select'); app.select(id); await T.wait(60);
  const a = box(); await pull(a.x + a.w, a.y + a.h, 0, 40, 40); const b = box(); ok(near(b.x, a.x) && near(b.y, a.y) && b.w > a.w + 20 / k && b.h > a.h + 20 / k, `its corner is taken where the corner is (${JSON.stringify([a, b])})`);
  app.undo(); await T.wait(40); app.select(id); await T.wait(60); await pull(a.x + a.w / 2, a.y, 0, 30, 50); const c = box(); ok(near(c.w, a.w) && near(c.h, a.h) && c.y > a.y + 30 / k, `and by the middle of its edge it is moved, not stretched (${JSON.stringify(c)})`); app.select(null); }

// ---- Shift ----
app.setTool('line');
await press(1000, 1220, { shiftKey: true }); await press(1400, 1255, { shiftKey: true });
{ const l = last(); ok(l.id !== m.id && near(l.p1.y, l.p2.y) && near(l.p2.x, 1400, 1), `a second click a little off with Shift held gives a level line (${JSON.stringify([l.p1, l.p2])})`); }
app.setTool('line'); await press(1000, 1220, { shiftKey: true }); await press(1060, 1600, { shiftKey: true });
{ const l = last(); ok(near(l.p1.x, l.p2.x) && near(l.p2.y, 1600, 1), `an upright one (${JSON.stringify([l.p1, l.p2])})`); }
app.setTool('line'); await press(1000, 1220, { shiftKey: true }); await press(1300, 960, { shiftKey: true });
{ const l = last(); ok(near(l.p2.x - l.p1.x, l.p1.y - l.p2.y) && near(l.p2.x, 1280, 1), `or one at 45 degrees (${JSON.stringify([l.p1, l.p2])})`); }
app.setTool('line'); { const [cx, cy] = at(600, 1300); send('pointermove', cx, cy, { buttons: 0 }); send('pointerdown', cx, cy); const s = app.viewer.view.scale; for (let i = 1; i <= 5; i++) send('pointermove', cx + 80 * s * i, cy + 9 * s * i, { shiftKey: true }); send('pointerup', cx + 400 * s, cy + 45 * s, { shiftKey: true }); await T.wait(60); }
{ const l = last(); ok(near(l.p1.y, l.p2.y) && near(l.p2.x, 1000, 1.5), `and the same for one that is dragged (${JSON.stringify([l.p1, l.p2])})`); }
app.setTool('line'); await press(1000, 1220); await press(1400, 1255);
{ const l = last(); ok(near(l.p2.y, 1255, 1), 'without Shift it goes where it is put'); }
app.setTool('polyline'); await press(400, 500); await press(700, 530, { shiftKey: true }); await press(720, 700, { shiftKey: true }); app.setTool('select'); await T.wait(80);
{ const l = last(), p = l.pts || []; ok(l.type === 'polyline' && p.length === 3 && near(p[0][1], p[1][1]) && near(p[1][0], p[2][0]), `each stretch of a polyline follows it from the point before (${JSON.stringify(p)})`); }
