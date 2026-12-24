// Thin lines of the drawing keep their strength: with the whole sheet in view, after the room for it has changed (a panel, the overlay's bar),
// and while the view is moved. A picture that lies between the dots of the screen, or was drawn for another size, is smeared by the browser,
// and a line of 0.25 pt loses half of itself. Measured on the picture of the screen. The drawing is invented.
//   node tests/drive.mjs tests/features/sheet-lines.js [--size 1680x950 | --size 1920x1000 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), L = app.PDFLib, V = app.viewer, D = app.darkSheet, W = 2384, H = 1684;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && V.shown === app.doc.pageIndex && !!V.ground === D.on); await T.wait(350); };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };
const ACROSS = Array.from({ length: 30 }, (_, i) => 150 + i * 31.37), DOWN = Array.from({ length: 30 }, (_, i) => 300 + i * 41.13), d = await L.PDFDocument.create(), p = d.addPage([W, H]);
for (const x of ACROSS) p.drawLine({ start: { x, y: H - 100 }, end: { x, y: H - 1600 }, thickness: 0.25 });
for (const y of DOWN) p.drawLine({ start: { x: 1300, y: H - y }, end: { x: 2300, y: H - y }, thickness: 0.25 });
let shots = 0;
/** The weakest and the middle one of the lines, 0 to 1: how black they are on the screen. */
const look = async name => {
  await shot(name); const img = await createImageBitmap(await (await fetch(`/tests/out/${name}.png?${++shots}`, { cache: 'no-store' })).blob()), c = document.createElement('canvas'), f = img.width / innerWidth; c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }), r = app.el.stage.getBoundingClientRect(), n = Math.ceil(2.5 * f), of = []; g.drawImage(img, 0, 0); img.close();
  const at = (x, y, across) => { const [X, Y] = T.c(x, y); if (X < r.left + 8 || X > r.right - 8 || Y < r.top + 8 || Y > r.bottom - 8) return; const q = across ? g.getImageData(Math.round(X * f) - n, Math.round(Y * f), 2 * n + 1, 1).data : g.getImageData(Math.round(X * f), Math.round(Y * f) - n, 1, 2 * n + 1).data; let most = 0; for (let i = 0; i < q.length; i += 4) most = Math.max(most, (255 - q[i + 1]) / 255); of.push(most); };
  for (const x of ACROSS) at(x, 840, true); for (const y of DOWN) at(1800, y, false); c.width = c.height = 0; of.sort((a, b) => a - b); return { n: of.length, least: of[0], mid: of[of.length >> 1] };
};
const seen = (s, what) => ok(s.n > 25 && s.least > 0.42, `${what}: the weakest of ${s.n} lines ${Math.round(s.least * 100)} %, the middle one ${Math.round(s.mid * 100)} %`);
/** A strip of so many points beside the drawing and under it, as a panel or the bar of an overlay takes it. */
const room = async n => { const s = app.el.stage.style, was = V.view.scale; s.marginRight = s.marginBottom = n ? `${n}px` : ''; await until(() => V.view.scale !== was, 3000); await T.wait(500); await ready(); return V.view.scale !== was; };

const was = D.on; T.snaps(false); await D.choose(false); await wipe(); await app.openBytes('Lines.pdf', await d.save()); await ready(); V.fit(); await T.wait(500); await ready(); const sharp = await look('sheet-lines');
seen(sharp, 'the whole sheet');
if (!app.look.phone) { const k = V.view.scale; await app.ui.togglePanel('sheets'); await T.wait(600); await ready(); seen(await look('sheet-lines-panel'), `with a panel beside it, at ${(V.view.scale / k).toFixed(3)} of the size`); await app.ui.togglePanel('sheets'); await T.wait(600); await ready(); seen(await look('sheet-lines-panel-shut'), 'and with the panel shut again'); }
for (const n of (app.look.phone ? [40, 61] : [61, 98, 135, 172])) { ok(await room(n), `${n} points less room: the whole sheet stays in view`); seen(await look('sheet-lines-room'), `at ${V.view.scale.toFixed(3)}`); }
await room(0); V.fit(); await T.wait(500); await ready();
const rest = await look('sheet-lines');
for (const [x, y] of [[7.5, 3.5], [-11.45, 5.45]]) { V.setView({ tx: V.view.tx + x, ty: V.view.ty + y }); await T.wait(120); const s = await look('sheet-lines-moved'); ok(s.n > 25 && s.least > rest.least * 0.96 && s.mid > rest.mid * 0.96, `moved by ${x}, ${y}: as strong as before (the weakest ${Math.round(s.least * 100)} of ${Math.round(rest.least * 100)} %, the middle one ${Math.round(s.mid * 100)} of ${Math.round(rest.mid * 100)} %)`); }
ok(!window.__errs.length, `no error on the way (${window.__errs})`); await wipe(); await D.choose(was);
