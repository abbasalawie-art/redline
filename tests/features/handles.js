// Taking hold of a markup: small ones can be moved, corners do not jump.   node tests/drive.mjs tests/features/handles.js [--phone]
await T.fresh('/tests/test-features.pdf'); await T.wait(500);
app.setScale(0.0254 / 72 * 100, false); await T.wait(100);
const base = { page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1 }, st = app.el.stage;
const put = async m => { app.markups = [m]; app.changed(); app.setTool('select'); app.select(m.id); await T.wait(40); return () => app.markups[0]; };
const px = () => 1 / app.viewer.view.scale, near = (a, b, d) => Math.abs(a - b) <= d;
/** Take hold of a handle a little off its middle, as a finger does, and drag it by (dx, dy) page units. */
const hold = async (id, dx, dy) => {
  const c = app.el.sel.querySelector(`[data-handle="${id}"] circle`), x = Number(c.getAttribute('cx')) + 3 * px(), y = Number(c.getAttribute('cy')) - 3 * px();
  T.drag(x, y, x + dx, y + dy); await T.wait(60);
};
app.viewer.setView({ scale: 0.4, tx: 0, ty: 60 }, { settle: true }); await T.wait(200);

for (const [what, w, h] of [['a small box', 20, 20], ['a speck', 4, 4], ['a small upright box', 12, 90]]) {
  const m = await put({ ...base, id: 'b', type: 'rect', rect: { x: 300, y: 300, w, h } });
  T.drag(300 + w / 2, 300 + h / 2, 360 + w / 2, 350 + h / 2); await T.wait(60);
  const r = m().rect; ok(near(r.x, 360, 0.6) && near(r.y, 350, 0.6) && near(r.w, w, 0.01) && near(r.h, h, 0.01), `${what} is moved by its middle (${JSON.stringify(r)})`);
}
{
  const m = await put({ ...base, id: 'b', type: 'rect', rect: { x: 300, y: 300, w: 20, h: 20 } });
  await hold('se', 100, 60); const r = m().rect;
  ok(near(r.x, 300, 0.01) && near(r.w, 120, 0.6) && near(r.h, 80, 0.6), `and still stretched by a corner, by as much as the finger moved (${JSON.stringify(r)})`);
}
{
  const m = await put({ ...base, id: 'l', type: 'arrow', head: 'none', p1: { x: 300, y: 300 }, p2: { x: 330, y: 300 } });
  T.drag(315, 300, 365, 340); await T.wait(60); const a = m();
  ok(near(a.p1.x, 350, 0.6) && near(a.p2.x, 380, 0.6) && near(a.p1.y, 340, 0.6), `a short line is moved by its middle (${JSON.stringify([a.p1, a.p2])})`);
}
{
  const mpp = app.scaleOf(0), m = await put({ ...base, id: 's', type: 'sketch', shape: 'rect', fill: null, fontSize: 10, mpp, mm: { w: 2000, h: 1000 }, rot: 0, rect: { x: 300, y: 300, w: 2 / mpp, h: 1 / mpp } });
  const step = 1 / mpp; await hold('se', step, 0); const mm = m().mm;
  ok(near(mm.w, 3000, 30) && near(mm.h, 1000, 30), `a sketch grows by as much as the finger moved: 1 m wider (${JSON.stringify(mm)})`);
}
{
  const m = await put({ ...base, id: 'big', type: 'rect', rect: { x: 300, y: 300, w: 400, h: 300 } });
  const c = app.el.sel.querySelector('[data-handle="se"] circle'); ok(near(Number(c.getAttribute('cx')), 700, 0.1) && near(Number(c.getAttribute('cy')), 600, 0.1), 'the handles of a large one stay on its corners');
  T.drag(700, 600, 760, 640); await T.wait(60); ok(near(m().rect.w, 460, 0.6) && near(m().rect.h, 340, 0.6), 'and take the corner to the finger');
}
await put({ ...base, id: 'b', type: 'rect', rect: { x: 300, y: 300, w: 20, h: 20 } }); await shot('handles');
