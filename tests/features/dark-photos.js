// Photos on a dark sheet keep their colours; a scan of a drawing, a logo and a coloured plan go dark. Real pictures in a real PDF, as JPEG and
// as PNG, the whole sheet in view and zoomed in. All of them are invented (tests/pictures.js).
//   node tests/drive.mjs tests/features/dark-photos.js [--size 1680x950 | --ipad | --phone]
const store = await import('/js/store.js'), { GROUND } = await import('/js/dark.js'), { PICTURES, site } = await import('/tests/pictures.js'), $ = id => document.getElementById(id), L = app.PDFLib, V = app.viewer, D = app.darkSheet, W = 1684, H = 1191;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && V.shown === app.doc.pageIndex && !!V.ground === D.on); await T.wait(300); };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };
const paper = [1, 3, 5].map(i => parseInt(GROUND.slice(i, i + 2), 16)), like = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t);
const picture = async (at, type) => {          // three dots for each of the test's own, so that it is as fine as a real one
  const c = document.createElement('canvas'), k = 3; c.width = 260 * k; c.height = 200 * k; const g = c.getContext('2d'), img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const p = at(x / c.width, y / c.height, Math.floor(x / k), Math.floor(y / k)); img.data.set([p[0], p[1], p[2], 255], (y * c.width + x) * 4); }
  g.putImageData(img, 0, 0); return new Uint8Array(await (await new Promise(go => c.toBlob(go, type, 0.85))).arrayBuffer());
};
const NAMES = Object.keys(PICTURES), placeOf = i => ({ x: 30 + (i % 5) * 325, y: 30 + Math.floor(i / 5) * 270, w: 312, h: 240 }), ASKEW = { x: 900, y: 1130, w: 260, h: 190, turn: 15 };
const d = await L.PDFDocument.create(), p = d.addPage([W, H]);
for (const [i, n] of NAMES.entries()) { const jpg = i % 2 === 0, bytes = await picture(PICTURES[n][1], jpg ? 'image/jpeg' : 'image/png'), at = placeOf(i); p.drawImage(jpg ? await d.embedJpg(bytes) : await d.embedPng(bytes), { x: at.x, y: H - at.y - at.h, width: at.w, height: at.h }); }
p.drawImage(await d.embedJpg(await picture(site, 'image/jpeg')), { x: ASKEW.x, y: H - ASKEW.y, width: ASKEW.w, height: ASKEW.h, rotate: L.degrees(ASKEW.turn) });
for (let x = 1300; x < 1560; x += 10) p.drawLine({ start: { x, y: H - 1150 }, end: { x, y: H - 1156 }, thickness: 1 });
const PDF = await d.save(), was = D.on; T.snaps(false); await wipe(); await D.choose(false); await app.openBytes('Photos.pdf', PDF); await ready(); V.fit(); await T.wait(400);
const dots = () => { const c = app.el.base, k = c.width / W, g = c.getContext('2d'); return (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3); };
const spots = i => { const a = placeOf(i); return [[0.22, 0.7], [0.5, 0.55], [0.8, 0.8], [0.41, 0.36], [0.13, 0.55]].map(([u, v]) => [a.x + a.w * u, a.y + a.h * v]); };
const look = () => { const at = dots(); return NAMES.map((_, i) => spots(i).map(s => at(...s))); }, white = look(), t0 = performance.now(); await shot('dark-photos-white');
await D.choose(true); await ready(); await T.wait(300); await shot('dark-photos'); const dark = look();
NAMES.forEach((n, i) => { const [keep] = PICTURES[n], same = white[i].filter((c, k) => like(c, dark[i][k], 3)).length; ok(keep ? same === 5 : same < 3, `${n}: ${keep ? 'its colours stay' : 'it goes dark'} (${same} of 5 places as they were)`); });
{ const at = dots(), i = NAMES.indexOf('a photo with a white frame'), a = placeOf(i); ok(like(at(a.x + 6, a.y + 6), paper, 2) && like(at(a.x + a.w - 6, a.y + a.h / 2), paper, 2), 'the white frame round a photo goes dark with the sheet'); }
{ const at = dots(), i = NAMES.indexOf('a photo with slanted corners'), a = placeOf(i); ok([[5, 5], [a.w - 5, 5], [5, a.h - 5], [a.w - 5, a.h - 5]].every(([x, y]) => like(at(a.x + x, a.y + y), paper, 2)), 'and so do white corners round one that lies askew'); }
const r = ASKEW.turn * Math.PI / 180, on = (u, v) => [ASKEW.x + u * Math.cos(r) - v * Math.sin(r), ASKEW.y - u * Math.sin(r) - v * Math.cos(r)];
{ const at = dots(), mid = at(...on(90, 60)); ok(Math.max(...mid) - Math.min(...mid) > 8 && Math.min(...mid) < 200 && !like(mid, paper, 10) && like(at(...on(-20, 90)), paper, 2) && like(at(...on(130, 205)), paper, 2), `one that is laid askew stays, and the sheet beside it is dark (${mid})`); }
// Zoomed in: the same places, no white rim round them.
const st = app.el.stage, rim = async (x, y, s) => { V.setView({ scale: s, tx: st.clientWidth / 2 - x * s, ty: st.clientHeight / 2 - y * s }, { settle: true }); await T.wait(300); await until(() => app.el.detail.style.display === 'block'); await T.wait(250); const c = app.el.detail, g = c.getContext('2d', { willReadFrequently: true }), k = c.width / (parseFloat(c.style.width) / 100 * W), X = parseFloat(c.style.left) / 100 * W, Y = parseFloat(c.style.top) / 100 * H, q = g.getImageData(Math.round((x - X - 12) * k), Math.round((y - Y - 12) * k), Math.round(24 * k), Math.round(24 * k)).data; let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] > 235 && q[i + 1] > 235 && q[i + 2] > 235) n++; return n / (q.length / 4); };
{ const i = NAMES.indexOf('a photo in colour'), a = placeOf(i), one = await rim(a.x, a.y + a.h * 0.7, 5); await shot('dark-photos-edge'); const two = await rim(...on(0, 95), 5); await shot('dark-photos-askew'); const f = placeOf(NAMES.indexOf('a photo with a white frame')), three = await rim(f.x + f.w * 14 / 260, f.y + f.h * 0.6, 5); await shot('dark-photos-frame'); ok(one < 0.01 && two < 0.03 && three < 0.06, `five times as close no white rim: ${[one, two, three].map(v => (v * 100).toFixed(1)).join(', ')} % of the dots there are white`); }
// To note where the pictures are makes a full sheet a third slower to draw: only for a dark one. Made dark while it is drawn, at any moment, or straight after, the photos stay as well.
{ const page = await app.doc.pdf.getPage(1), proto = Object.getPrototypeOf(page), { render } = proto, asked = []; proto.render = function (o) { asked.push(!!o.recordImages); return render.call(this, o); };
  try {
    const wrong = [], keep = NAMES.map((n, i) => i).filter(i => PICTURES[NAMES[i]][0]);
    for (const wait of [-1, 0, 8, 25, 60, 120, 250, 1500]) { await D.choose(false); await wipe(); await app.openBytes('Photos.pdf', PDF); if (wait < 0) await ready(); V.fit(); if (wait < 0) { await T.wait(300); ok(asked.length > 0 && !asked.includes(true), `a white sheet is drawn without (${asked.length} times)`); } V.refresh(); if (wait > 0) await T.wait(wait); await D.choose(true); await ready(); await until(() => !app.el.layer.classList.contains('loading')); await T.wait(400);
      const now = look(), bad = keep.filter(i => white[i].filter((c, k) => like(c, now[i][k], 3)).length < 5); if (bad.length) wrong.push(`${wait} ms: ${bad.map(i => NAMES[i])}`); }
    ok(!wrong.length, `dark while it is being drawn: every photo keeps its colours (${wrong.join('; ')})`);
  } finally { proto.render = render; } }
log(`${Math.round(performance.now() - t0)} ms in all`); ok(!window.__errs.length, `no error on the way (${window.__errs})`); await wipe(); await D.choose(was);
