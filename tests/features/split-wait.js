// Two sheets side by side, and the steps of one are gone (only one heavy sheet keeps them): zoomed it is read again, which takes seconds. Meanwhile its
// heading says so, that of the other does not, and a sheet that is quick says nothing.
//   node tests/drive.mjs tests/features/split-wait.js [--ipad]
if (app.look.phone) { ok(!document.querySelector('.half-head'), 'none of it on a phone'); return; }
const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), until = async (f, ms) => { for (let t = 0; t < ms; t += 20) { if (f()) return true; await T.wait(20); } return false; };
const calm = async () => { let n = 0; await until(() => (n = app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working) ? n + 1 : 0) > 12, 12000); };
await app.openBytes('Example job.pdf', await bytes('/tests/test-set.pdf')); await T.wait(600); app.ui.closeSheet(); await app.split.beside({ page: 3 }); await calm(); app.split.take(0); await calm();
const page = Object.getPrototypeOf(app.viewer.page), { render } = page, heads = () => [...document.querySelectorAll('.half-head')].map(h => h.classList.contains('rereads') && h.getAttribute('aria-busy') === 'true' && getComputedStyle(h, '::after').content !== 'none');
const zoom = by => { const r = app.el.stage.getBoundingClientRect(), v = app.viewer.view; app.viewer.setView({ scale: v.scale * by, tx: r.width / 2 - (r.width / 2 - v.tx) * by, ty: r.height / 2 - (r.height / 2 - v.ty) * by }, { settle: true }); };
try {
  page.render = function (o) { const t = render.call(this, o); return { promise: t.promise.then(() => T.wait(2500)), cancel() { t.cancel(); }, get separateAnnots() { return t.separateAnnots; } }; };
  app.viewer.page.cleanup(); zoom(4);
  await T.wait(350); ok(!heads().some(Boolean), 'at first nothing is said');
  ok(await until(() => heads()[0], 2500) && !heads()[1], 'after a moment the heading of the half that is read again says so, the other does not'); await shot('split-wait');
  ok(await until(() => !heads()[0], 6000) && !app.viewer.working, 'the picture is there, and it is not said any more');
  app.viewer.page.cleanup(); zoom(1.3); await until(() => heads()[0], 2500); app.split.swap(); await T.wait(150); ok(!heads()[0] && heads()[1], 'swapped meanwhile: it is said over the sheet it is about');
  await until(() => !heads().some(Boolean), 6000); app.viewer.page.cleanup(); zoom(1.3); await until(() => heads().some(Boolean), 2500); app.viewer.fit(); await T.wait(500); ok(!heads().some(Boolean), 'zoomed out meanwhile: nothing is waited for any more');
} finally { page.render = render; }
await calm(); app.viewer.page.cleanup(); let said = false; zoom(3); for (let t = 0; t < 1200; t += 20) { said ||= heads().some(Boolean); await T.wait(20); } ok(!said, 'a sheet that is quick says nothing');
app.split.end(); await T.wait(300); ok(!document.querySelector('.half-head.rereads'), 'one sheet again');
