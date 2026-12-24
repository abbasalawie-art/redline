// Thin lines of an overlay are as strong as the drawing's own: at every zoom, on every kind of screen, at rest, while the view is zoomed and
// moved, and while the overlay is moved by hand. Measured on the picture of the screen: 60 lines of 0.25 pt, the one half of each in the
// drawing and the other, going on where it ends, in the overlay. The drawings are invented.
//   node tests/drive.mjs tests/features/overlay-lines.js [--size 1680x950 | --size 1920x1000 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), { GROUND } = await import('/js/dark.js'), $ = id => document.getElementById(id), L = app.PDFLib, V = app.viewer, D = app.darkSheet, ov = app.overlay, W = 2384, H = 1684;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && V.shown === app.doc.pageIndex && !!V.ground === D.on); await T.wait(250); };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (ov.hand.now) ov.hand.stop(false); app.ui.closePop(); app.ui.closeSheet({ soft: true }); } };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };

// 30 lines each way, none of them the same distance from a dot of the screen.
const INK = '#ce5400', ACROSS = Array.from({ length: 30 }, (_, i) => 150 + i * 31.37), DOWN = Array.from({ length: 30 }, (_, i) => 300 + i * 41.13), pen = h => L.rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
async function sheet(half) {
  const d = await L.PDFDocument.create(), p = d.addPage([W, H]), f = await d.embedFont(L.StandardFonts.Helvetica), a = half ? 10 : -10, b = half ? 650 : -650;
  for (const x of ACROSS) p.drawLine({ start: { x, y: H - 850 - a }, end: { x, y: H - 850 - b }, thickness: 0.25, color: pen(INK) });
  for (const y of DOWN) p.drawLine({ start: { x: 1300 + a, y: H - y }, end: { x: 1300 + a * 9, y: H - y }, thickness: 0.25, color: pen(INK) });
  p.drawText(half ? 'OTHER' : 'OWN', { x: 1900, y: 60, size: 20, font: f });
  return d.save();
}
let shots = 0;
/** How strong each line is on the screen, 0 to 1, in the drawing and in the overlay. `by`: how far the overlay is pushed along, in points. Those out of sight are left out. */
const strengths = async (by = [0, 0], name = 'lines-look') => {
  await shot(name); const img = await createImageBitmap(await (await fetch(`/tests/out/${name}.png?${++shots}`, { cache: 'no-store' })).blob()), c = document.createElement('canvas'), f = img.width / innerWidth; c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }), r = app.el.stage.getBoundingClientRect(), out = [], paper = D.on ? parseInt(GROUND.slice(1, 3), 16) : 255; g.drawImage(img, 0, 0); img.close();
  const at = (x, y, across) => {          // white: the blue that an orange line has none of; dark: its red
    const [X, Y] = T.c(x, y); if (X < r.left + 8 || X > r.right - 8 || Y < r.top + 8 || Y > r.bottom - 8) return null;
    const n = Math.ceil(2.5 * f), d = across ? g.getImageData(Math.round(X * f) - n, Math.round(Y * f), 2 * n + 1, 1).data : g.getImageData(Math.round(X * f), Math.round(Y * f) - n, 1, 2 * n + 1).data;
    let most = 0; for (let i = 0; i < d.length; i += 4) most = Math.max(most, D.on ? (d[i] - paper) / (248 - paper) : (255 - d[i + 2]) / 255); return most;
  };
  const pair = (a, b) => { if (a !== null && b !== null) out.push({ own: a, over: b }); };
  for (const x of ACROSS) pair(at(x, 780, true), at(x + by[0], 920 + by[1], true)); for (const y of DOWN) pair(at(1250, y, false), at(1350 + by[0], y + by[1], false));
  c.width = c.height = 0; const of = k => out.map(o => o[k]).sort((a, b) => a - b), own = of('own'), over = of('over');
  return { n: out.length, own: own[0], over: over[0], ownMid: own[own.length >> 1], overMid: over[over.length >> 1], lag: Math.max(...out.map(o => o.own - o.over)) };
};
const say = s => `the weakest of ${s.n} lines ${Math.round(s.over * 100)} %, the middle one ${Math.round(s.overMid * 100)} %; the drawing's own ${Math.round(s.own * 100)} % and ${Math.round(s.ownMid * 100)} %`;
const same = (s, what, least = 12) => ok(s.n >= least && s.over >= s.own - 0.03 && s.overMid >= s.ownMid - 0.04, `${what}: ${say(s)}`);
/** The screen as one with so many pixels a point of CSS. */
const screenOf = d => new Promise(go => { const key = Math.random().toString(36).slice(2); window.__shots[key] = go; window.__say(JSON.stringify({ key, send: [['Emulation.setDeviceMetricsOverride', { width: innerWidth, height: innerHeight, deviceScaleFactor: d, mobile: !app.look.pc }]] })); });
const own = devicePixelRatio, OWN = await sheet(false), OTHER = await sheet(true), layer = () => ov.layers()[0], crisp = () => until(() => layer() && ov.pics.ready(layer()) && (c => c.whole || c.sharp)(ov.pics.canvases(layer())));
const near = async (k, settle = true) => { const r = app.el.stage, scale = V.fitScale * k; V.setView({ scale, tx: r.clientWidth / 2 - 1130 * scale, ty: r.clientHeight / 2 - 850 * scale }, { settle }); };
const closer = async k => { await near(k); await T.wait(300); await ready(); await until(() => ov.pics.canvases(layer()).sharp); await T.wait(150); }, whole = async () => { V.fit(); await T.wait(300); await ready(); await crisp(); await T.wait(200); };
const put = async at => { const l = layer(); l.fade = 1; l.color = INK; l.pages[0] = { ...l.pages[0], turn: 0, s: 1, dx: 0, dy: 0, m: undefined, ...at }; ov.pics.moved(l); ov.pics.dress(); await ov.pics.draw(l); await crisp(); await T.wait(150); };

T.snaps(false); const was = D.on; await D.choose(false); await wipe(); await app.openBytes('Own.pdf', OWN); await ready(); await ov.add('Other.pdf', OTHER); await ov.idle(); await ready(); await put({});
await part('at rest', async () => {
  for (const d of app.look.pc ? [1, 1.25, 1.5, 2] : [own]) {
    await screenOf(d); await T.wait(200); await V.refresh(); await ready(); await T.wait(200);
    await whole(); same(await strengths(), `${innerWidth} wide, ${d} pixels a point, the whole sheet`, 55);
    for (const k of [1.6, 3]) { await closer(k); same(await strengths(), `${innerWidth} wide, ${d} pixels a point, ${k} times as close`); }
  }
  await screenOf(own); await T.wait(200); V.refresh(); await ready(); await whole();
});
await part('while it is zoomed and moved', async () => {
  await whole(); await near(1.25, false); await T.wait(60); same(await strengths(), 'zooming in from the whole sheet'); await near(0.8, false); await T.wait(60); same(await strengths(), 'zooming out from it');
  await closer(2); await near(2.4, false); await T.wait(60); same(await strengths(), 'zooming in further'); await near(1.5, false); await T.wait(60); same(await strengths(), 'zooming out again'); await near(2); await closer(2); V.setView({ tx: V.view.tx - 43.3, ty: V.view.ty - 17.7 }); await T.wait(60); same(await strengths(), 'moving the view'); await whole();
});
await part('lined up by hand', async () => {
  const l = layer(), s = () => V.view.scale; await whole();
  for (const [name, go] of [['the whole sheet', whole], ['twice as close', () => closer(2)]]) {
    await go(); ov.pics.shift(l, 11.3, 7.9); await T.wait(60); same(await strengths([11.3, 7.9]), `dragging it, ${name}`); ov.pics.shift(l, 0, 0);
    // Let go: laid by moving its pictures, until it is drawn where it lies now.
    l.pages[0] = { ...l.pages[0], dx: 11.3, dy: 7.9 }; ov.pics.moved(l); await T.wait(40); same(await strengths([11.3, 7.9]), `just let go, ${name}`); await ov.pics.draw(l); await crisp(); await T.wait(150); same(await strengths([11.3, 7.9]), `and drawn anew, ${name}`);
    await put({});
  }
  // Turned by a hair and a little larger: until it is drawn anew it is softer, and then as strong as before.
  const a = 0.004, m = [Math.cos(a) * 1.01, Math.sin(a) * 1.01, -Math.sin(a) * 1.01, Math.cos(a) * 1.01, 3, 2]; await whole(); l.pages[0] = { ...l.pages[0], m }; ov.pics.moved(l); await ov.pics.draw(l); ok(await crisp() && ov.pics.canvases(l).whole, 'turned a little: the page is drawn anew as it lies'); await put({}); same(await strengths(), 'and straight again', 55);
});
await part('dark drawing', async () => {
  await whole(); await D.choose(true); await ready(); await T.wait(300); await crisp(); same(await strengths([0, 0], 'lines-dark'), 'on the dark sheet, turned dark as it lay there', 55); V.refresh(); await ready(); await whole(); same(await strengths(), 'drawn anew on it', 55); await closer(2); same(await strengths(), 'on it, twice as close');
  await D.choose(false); await ready(); await T.wait(300); await crisp(); same(await strengths(), 'white again, twice as close'); await whole(); same(await strengths(), 'and all of it', 55);
});
await part('two layers, and the memory', async () => {
  await ov.add('Second.pdf', OTHER); await ov.idle(); await ready(); await until(() => ov.layers().length === 2 && ov.layers().every(l => ov.pics.canvases(l).whole), 8000); ok(ov.layers().every(l => ov.pics.canvases(l).whole), 'with a second one both are drawn as strong');
  const first = ov.pics.held.pictures; await closer(3); await until(() => ov.layers().every(l => ov.pics.canvases(l).sharp), 8000); const h = ov.pics.held; ok(h.pictures < 100 && h.steps < 30, `pictures kept with two layers: ${first.toFixed(0)} MB, zoomed in ${h.pictures.toFixed(0)} MB`);
  await whole(); const left = ov.pics.held.pictures; ok(left <= first + 1, `the sharp ones are handed back with the whole sheet in view: ${left.toFixed(0)} MB`);
});
ok(!window.__errs.length, `no error on the way (${window.__errs})`); await D.choose(was); await wipe();
