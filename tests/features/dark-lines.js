// Every line that is seen on white is seen on the dark sheet: thin lines in the colours services are drawn in, the whole sheet in view.
// Measured on the picture of the screen, on the drawing itself and on an overlay in its own colours. The drawing is invented.
//   node tests/drive.mjs tests/features/dark-lines.js [--size 1680x950 | --ipad | --phone]
const store = await import('/js/store.js'), { GROUND, contrast } = await import('/js/dark.js'), $ = id => document.getElementById(id), L = app.PDFLib, V = app.viewer, D = app.darkSheet, ov = app.overlay, W = 2384, H = 1684;
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && V.shown === app.doc.pageIndex && !!V.ground === D.on); await T.wait(300); };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closePop(); app.ui.closeSheet({ soft: true }); } };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await T.wait(150); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`, pen = h => L.rgb(...rgb(h).map(v => v / 255));
const NAMES = { '#ffff00': 'yellow', '#00ffff': 'cyan', '#00ff00': 'lime', '#009900': 'green', '#ff00ff': 'magenta', '#ff0000': 'red', '#ffa500': 'orange', '#0000ff': 'blue', '#808080': 'grey', '#000000': 'black' }, INKS = Object.keys(NAMES);
// The weakest lie half on one dot of the screen and half on the next. Grey is half as strong as black on paper, too.
const LEAST = c => (c === '#808080' ? 2.2 : 2.7);
const xOf = (c, i) => 200 + c * 200 + i * 23.37, FILLS = ['#ffff00', '#00ffff', '#00ff00', '#009900', '#ffa500'];
// Notes as people write them on a drawing, words in a colour in a box of another: red on yellow, blue on cyan.
const NOTES = [['#ffff00', '#ff0000'], ['#ffff00', '#0000ff'], ['#00ffff', '#0000ff'], ['#ffff80', '#5959e1']], noteX = n => 200 + n * 500;
async function sheet(full) {
  const d = await L.PDFDocument.create(), p = d.addPage([W, H]), f = await d.embedFont(L.StandardFonts.Helvetica), bold = await d.embedFont(L.StandardFonts.HelveticaBold);
  if (full) {
    INKS.forEach((c, n) => { for (let i = 0; i < 6; i++) p.drawLine({ start: { x: xOf(n, i), y: H - 300 }, end: { x: xOf(n, i), y: H - 500 }, thickness: 0.25, color: pen(c) }); });
    FILLS.forEach((c, n) => { p.drawRectangle({ x: 200 + n * 400, y: H - 1100, width: 300, height: 300, color: pen(c) }); p.drawRectangle({ x: 300 + n * 400, y: H - 1000, width: 100, height: 100, color: pen('#000000') }); });
    NOTES.forEach(([on, ink], n) => { p.drawRectangle({ x: noteX(n), y: H - 1450, width: 400, height: 150, color: pen(on), borderColor: pen(ink), borderWidth: 2 }); ['Services in the riser', 'to be confirmed by', 'the builder on site'].forEach((t, i) => p.drawText(t, { x: noteX(n) + 24, y: H - 1345 - i * 42, size: 30, font: bold, color: pen(ink) })); });
  }
  p.drawText(full ? 'SERVICES' : 'PLAIN', { x: 1900, y: 60, size: 20, font: f });
  return d.save();
}
let shots = 0;
/** How well the weakest line of each colour, and the black on each fill, is seen on the screen: contrast to the paper or the fill. */
async function look(name) {
  await shot(name); const img = await createImageBitmap(await (await fetch(`/tests/out/${name}.png?${++shots}`, { cache: 'no-store' })).blob()), c = document.createElement('canvas'), f = img.width / innerWidth; c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); img.close(); const ground = D.on ? GROUND : '#ffffff', dot = (x, y, n) => { const [X, Y] = T.c(x, y), d = g.getImageData(Math.round(X * f) - n, Math.round(Y * f), 2 * n + 1, 1).data; let best = 0, of = null; for (let i = 0; i < d.length; i += 4) { const h = hex([d[i], d[i + 1], d[i + 2]]), k = contrast(h, ground); if (k >= best) { best = k; of = h; } } return { k: best, h: of }; };
  const lines = INKS.map((_, n) => Math.min(...[0, 1, 2, 3, 4, 5].map(i => dot(xOf(n, i), 400, Math.ceil(2 * f)).k))), words = FILLS.map((_, n) => contrast(dot(350 + n * 400, 950, 0).h, dot(230 + n * 400, 1070, 0).h));
  // The words of a note: what stands out most from its fill, a fiftieth of the dots.
  const notes = NOTES.map((_, n) => { const [x0, y0] = T.c(noteX(n) + 20, 1318), [x1, y1] = T.c(noteX(n) + 380, 1440), w = Math.round((x1 - x0) * f), q = g.getImageData(Math.round(x0 * f), Math.round(y0 * f), w, Math.round((y1 - y0) * f)).data, on = dot(noteX(n) + 392, 1310, 0).h, all = []; for (let i = 0; i < q.length; i += 4) all.push(contrast(hex([q[i], q[i + 1], q[i + 2]]), on)); all.sort((a, b) => b - a); return all[Math.floor(all.length / 50)]; });
  c.width = c.height = 0; return { lines, words, notes };
}
const say = a => a.map(v => v.toFixed(1)).join(', ');

T.snaps(false); const was = D.on; await wipe(); await D.choose(false);
const FULL = await sheet(true), PLAIN = await sheet(false);
await part('lines', async () => {
  await app.openBytes('Services.pdf', FULL); await ready(); V.fit(); await T.wait(500);
  const white = await look('dark-lines-white'); await D.choose(true); await ready(); await T.wait(300); const dark = await look('dark-lines-dark'); log(`on white ${say(white.lines)}; dark ${say(dark.lines)}; black on fills ${say(white.words)}; dark ${say(dark.words)}`);
  INKS.forEach((c, n) => ok(dark.lines[n] >= LEAST(c) && dark.lines[n] >= Math.min(9, white.lines[n]) * 0.97, `${NAMES[c]} lines of 0.25 pt, the whole sheet in view: ${dark.lines[n].toFixed(2)} on the dark ground, ${white.lines[n].toFixed(2)} on white`));
  FILLS.forEach((c, n) => ok(dark.words[n] >= 2.95, `black on ${NAMES[c]}: ${dark.words[n].toFixed(2)}`));
  NOTES.forEach(([on, ink], n) => ok(dark.notes[n] >= 2, `a note in ${ink} on ${on}: ${dark.notes[n].toFixed(2)}, ${white.notes[n].toFixed(2)} on white`));
  // Seen close by the part in view is a picture of its own.
  const r = app.el.stage.getBoundingClientRect(), k = V.view.scale * 3; V.setView({ scale: k, tx: r.width / 2 - (noteX(1) + 200) * k, ty: r.height / 2 - 1380 * k }); await T.wait(900); await ready(); const near = await look('dark-lines-near'); ok(near.notes[1] >= 2.3, `the same seen close by: ${near.notes[1].toFixed(2)}`); V.fit();
});
await part('an overlay in its own colours', async () => {
  await wipe(); await app.openBytes('Plain.pdf', PLAIN); await ready(); await ov.add('Services.pdf', FULL); await ov.idle(); await ready();
  const l = ov.layers()[0]; l.fade = 1; l.color = null; l.pages[0] = { ...l.pages[0], turn: 0, s: 1, dx: 0, dy: 0 }; ov.pics.moved(l); ov.pics.dress(); await ov.pics.draw(l); V.fit(); await T.wait(700); await ready(); await until(() => ov.pics.canvases(l).whole); await T.wait(300);
  const s = await look('dark-lines-overlay'); INKS.forEach((c, n) => ok(s.lines[n] >= LEAST(c), `${NAMES[c]} lines of an overlay, ${s.lines[n].toFixed(2)} on the dark ground`)); FILLS.forEach((c, n) => ok(s.words[n] >= 2.6, `and black on its ${NAMES[c]}: ${s.words[n].toFixed(2)}`)); NOTES.forEach(([on, ink], n) => ok(s.notes[n] >= 2, `and a note in ${ink} on ${on}: ${s.notes[n].toFixed(2)}`));
});
await wipe(); await D.choose(was);
