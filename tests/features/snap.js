// Snap to the lines of the drawing, the reading while measuring, and the magnifier.
//   node tests/drive.mjs tests/features/snap.js [--ipad | --phone | --size 1680x950] [--dark]
// The pages are made here with known corners, so every point caught and every length read can be checked against them.
const $ = id => document.getElementById(id), { look } = document.documentElement.dataset, touch = look !== 'pc', tag = `${look}-${document.documentElement.dataset.theme}`;
const shown = id => !!$(id) && !$(id).hidden && $(id).getClientRects().length > 0;
const until = async (f, ms = 6000) => { for (const t0 = performance.now(); performance.now() - t0 < ms;) { if (f()) return true; await T.wait(25); } return false; };

// ---- a new device ------------------------------------------------------------------------------------------------------------
ok(app.snap.on && app.snap.level && app.snap.kinds.filter(k => k.on).map(k => k.id).join() === 'end,mid,int,cen,per', 'a new device starts with snaps on, all kinds but Quadrant and Nearest');

const S = await import('/js/snap-lines.js'), P = app.PDFLib;
const W = 800, H = 600;
// A sheet need not begin at 0, 0: here it is a window in a larger one, and what is drawn is moved with it.
const SHIFT = [-137.5, 62.25], KINDS = [[0, 0], SHIFT].flatMap(shift => [0, 90, 180, 270].map(turn => ({ turn, shift, says: `turned ${turn}${shift[0] ? ', the page box moved' : ''}` })));
const window_ = (pg, [ox, oy], w, h) => { if (ox || oy) { pg.setMediaBox(ox - 30, oy - 20, w + 70, h + 45); pg.setCropBox(ox, oy, w, h); } return `q 1 0 0 1 ${ox} ${oy} cm\n`; };
async function make(turn = 0, layerOn = false, shift = [0, 0]) {
  const d = await P.PDFDocument.create(), pg = d.addPage([W, H]), N = P.PDFName.of, c = d.context;
  if (turn) pg.setRotation(P.degrees(turn));
  const move = window_(pg, shift, W, H);
  const font = await d.embedFont(P.StandardFonts.Helvetica);
  pg.drawText('WORDS ARE NOT LINES', { x: 520 + shift[0], y: 520 + shift[1], size: 14, font });
  const form = c.stream('0 0 m 40 0 l S', { Type: 'XObject', Subtype: 'Form', BBox: [-1, -1, 41, 41], Matrix: [0, 2, -2, 0, 600, 100] });
  const ocg = c.register(c.obj({ Type: 'OCG', Name: P.PDFString.of('HIDDEN') }));
  d.catalog.set(N('OCProperties'), c.obj({ OCGs: [ocg], D: { Order: [ocg], ON: layerOn ? [ocg] : [], OFF: layerOn ? [] : [ocg] } }));
  const k = 0.5522847498, circ = (x, y, r) => `${x + r} ${y} m ${x + r} ${y + k * r} ${x + k * r} ${y + r} ${x} ${y + r} c ${x - k * r} ${y + r} ${x - r} ${y + k * r} ${x - r} ${y} c ${x - r} ${y - k * r} ${x - k * r} ${y - r} ${x} ${y - r} c ${x + k * r} ${y - r} ${x + r} ${y - k * r} ${x + r} ${y} c h S\n`;
  let s = `${move}q 1 w 0 G\n100 100 m 300 100 l S\n`;                                   // a level wall, 200 long
  s += 'q .5 0 0 .5 100 200 cm 0 0 200 100 re S Q\n';                             // a box by way of a transform: 100,200 to 200,250
  s += '200 60 m 200 140 l S\n';                                                    // crosses the wall in its middle
  s += circ(450, 300, 40);                                                          // a circle of curves
  { let q = ''; for (let i = 0; i <= 36; i++) q += `${(600 + 30 * Math.cos((i * Math.PI) / 18)).toFixed(2)} ${(400 + 30 * Math.sin((i * Math.PI) / 18)).toFixed(2)} ${i ? 'l' : 'm'} `; s += `${q}S\n`; }      // and one of chords
  for (let x = 100; x < 300; x += 10) s += `${x} 400 m ${x + 6} 400 l S\n`;         // dashes, drawn one by one: 100 to 296
  s += '100 500 200 0.5 re f\n';                                                    // a line drawn as a thin box: middle at 500.25
  s += 'q 0 0 50 50 re W n 10 20 m 90 20 l S Q\n';                                  // cut by a view at x = 50
  s += '1 G 400 100 m 480 100 l S 0 G\n';                                           // white on white
  s += '/OC /L1 BDC 400 150 m 480 150 l S EMC\n';                                   // on a layer
  s += '700 300 m 700 309 l S\n';                                                      // a short line: two ends close together
  s += '340 40 m 380 40 l S 340 75 m 380 75 l S 1 g 330 30 60 20 re f 350 45 m 370 45 l S\n';      // a line painted over in white, and one drawn on top of that
  s += 'q /Half gs 330 65 60 20 re f Q\n';                                             // half the strength: what is under it still shows
  { // A box with dashes that go round its corners, each drawn by itself, as ArchiCAD plots them: 500,30 to 580,76.
    const C = [[500, 30], [580, 30], [580, 76], [500, 76], [500, 30]], at = t => { for (let i = 0; i < 4; i++) { const l = Math.abs(C[i + 1][0] - C[i][0]) + Math.abs(C[i + 1][1] - C[i][1]); if (t <= l) return [C[i][0] + ((C[i + 1][0] - C[i][0]) * t) / l, C[i][1] + ((C[i + 1][1] - C[i][1]) * t) / l]; t -= l; } return C[4]; };
    for (let t = 0; t < 252; t += 7) { const e = Math.min(252, t + 4), turn = [80, 126, 206].find(c => c > t && c < e); s += `${[at(t), ...(turn ? [at(turn)] : []), at(e)].map((p, i) => `${p.map(v => v.toFixed(3)).join(' ')} ${i ? 'l' : 'm'}`).join(' ')} S\n`; } }
  for (const a0 of [0, 18]) s += `${Array.from({ length: 19 }, (_, i) => { const a = ((a0 + i) * Math.PI) / 18; return `${(740 + 20 * Math.cos(a)).toFixed(3)} ${(50 + 20 * Math.sin(a)).toFixed(3)} ${i ? 'l' : 'm'}`; }).join(' ')} S\n`;      // a circle in two halves
  s += '/F1 Do Q Q\n';
  const st = c.register(c.stream(s));
  pg.node.normalize ? pg.node.normalize() : null;
  const res = pg.node.Resources(); res.set(N('XObject'), c.obj({ F1: c.register(form) })); res.set(N('Properties'), c.obj({ L1: ocg })); res.set(N('ExtGState'), c.obj({ Half: { ca: 0.5 } }));
  pg.node.addContentStream(st);
  return d.save();
}
async function read(bytes, [ox, oy] = [0, 0]) {
  const pdf = await app.loadPdfjs(bytes), page = await pdf.getPage(1), vp = page.getViewport({ scale: 1 }), oc = await pdf.getOptionalContentConfig();
  const steps = await page.getOperatorList({ annotationMode: 0 });
  const L = await S.tidy(await S.readLines({ steps, OPS: app.pdfjs.OPS, vp, shows: w => oc.isVisible(w) }));
  const G = await S.makeIndex(L), T = vp.transform, at = (x, y) => [T[0] * (x + ox) + T[2] * (y + oy) + T[4], T[1] * (x + ox) + T[3] * (y + oy) + T[5]];
  const near = (x, y, kinds = S.USUAL, opt) => { const [a, b] = at(x, y), q = G.find(a + 2, b - 1.5, 6, kinds, opt); return q && { kind: q.kind, off: Math.hypot(q.x - a, q.y - b) }; };
  app.closePdf(pdf);
  return { G, L, near, at };
}
for (const { turn, shift, says } of KINDS) {
  const { near, G, at } = await read(await make(turn, false, shift), shift), hit = (x, y, k, o) => { const q = near(x, y, S.USUAL | S.QUA, o); return q && q.kind === k && q.off < 0.02; };
  ok(hit(100, 100, S.END) && hit(300, 100, S.END), `${says}: both ends of the wall`);
  ok(hit(200, 200, S.END) && hit(200, 250, S.END) && hit(150, 200, S.MID), `${says}: corners and middle of a box drawn through a transform`);
  ok(hit(200, 100, S.INT) || hit(200, 100, S.MID), `${says}: the crossing`);
  ok(hit(450, 300, S.CEN) && hit(450, 340, S.QUA), `${says}: centre and quadrant of a circle made of curves`);
  { const q = near(600, 400, S.CEN); ok(q && q.off < 0.05, `${says}: centre of a circle made of short lines`); }
  ok(hit(100, 400, S.END) && hit(296, 400, S.END) && !hit(156, 400, S.END), `${says}: dashes are one line, 100 to 296`);
  ok(hit(100, 500.25, S.END) && hit(300, 500.25, S.END), `${says}: a line drawn as a thin box`);
  ok(!near(50, 20) && !near(90, 20) && hit(10, 20, S.END), `${says}: a line cut by the edge of a view has no end there`);
  ok(!near(400, 100) && !near(480, 100), `${says}: white lines are not caught`);
  ok(!near(400, 150), `${says}: a layer that is off is not caught`);
  ok(hit(600, 100, S.END) && hit(600, 180, S.END), `${says}: a line inside a form, with the form's own matrix`);
  ok(!near(340, 40) && !near(380, 40) && hit(350, 45, S.END) && hit(340, 75, S.END), `${says}: what is painted over is not caught, what is drawn on top of it is`);
  const on = (x, y, k) => { const [a, b] = at(x, y), q = G.find(a + 0.3, b - 0.2, 1, S.USUAL); return !!q && q.kind === k && Math.hypot(q.x - a, q.y - b) < 0.02; };
  ok([[500, 30], [580, 30], [580, 76], [500, 76]].every(p => on(...p, S.END)) && hit(540, 30, S.MID) && ![[504, 30], [574, 30], [577, 30], [580, 34], [580, 38]].some(p => on(...p, S.END)), `${says}: a dashed box has four corners, however its dashes go round them`);
  ok(hit(740, 50, S.CEN) && !hit(760, 50, S.END) && !hit(720, 50, S.END) && hit(760, 50, S.QUA), `${says}: two halves are one circle, with no ends`);
  const [ax, ay] = at(250, 160), [fx, fy] = at(250, 100), q = G.find(fx, fy, 6, S.PER, { from: { x: ax, y: ay } });
  ok(q && q.kind === S.PER && Math.hypot(q.x - fx, q.y - fy) < 0.01, `${says}: square to the wall`);
}
{ const { near } = await read(await make(0, true)); ok(near(400, 150) && near(400, 150).kind === S.END, 'the layer shown: caught'); }

// ---- helpers for the app itself ------------------------------------------------------------------------------------------------
const MPP = 0.0254 / 72 * 100, y = v => H - v, kind = t => app.markups.filter(m => m.type === t), len = m => Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y);
const px = n => n / app.viewer.view.scale, is = (p, x, q, by = 0.0011) => !!p && Math.abs((p.x ?? p[0]) - x) < by && Math.abs((p.y ?? p[1]) - q) < by;
const ready = () => until(() => app.snap.state === 'on' && app.snap.index), away = () => { if (app.ui.boxOpen()) app.ui.closeSheet(); };
/** The mouse over a point of the page, a few pixels off it, with no button down. */
const over = (x, q, dx = 3, dy = -2, more = {}) => { const [a, b] = T.c(x, q); app.el.stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: a + dx, clientY: b + dy, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 0, ...more })); };
const zoomTo = (x, q, scale) => { const r = app.el.stage, s = Math.max(scale, app.viewer.view.scale); app.viewer.setView({ scale: s }); app.viewer.setView({ tx: r.clientWidth / 2 - x * s, ty: r.clientHeight / 2 - q * s }); };
/** A click that misses the point by a few pixels. */
const click = (x, q, dx = 3, dy = -2) => { over(x, q, dx, dy); T.tap(x + px(dx), q + px(dy)); };
const drag = (a, b, c, d, by = 3) => T.drag(a + px(by), b - px(by), c - px(by), d + px(by));
const tip = () => (shown('snaptip') ? $('snaptip').textContent : ''), plate = () => (shown('snapread') ? $('snapread') : shown('loupesay') ? $('loupesay').querySelector('.v') : null), figure = () => (plate() ? plate().querySelector('b').textContent : '');
/** The marks left and right of the figure: 'end 3.74 m mid'. */
const said = () => { const p = plate(); return p ? [...p.children].map(e => (e.tagName === 'B' ? e.textContent : e.dataset.kind || '')).join(' ').trim() : ''; };
const words = () => [...app.el.marks.querySelectorAll('.mk-text'), ...app.el.draft.querySelectorAll('.mk-text')].length;
const mark = () => { const g = document.querySelector('#snapmark g'); return g && g.getAttribute('data-kind'); };
const box = e => e.getBoundingClientRect(), hint = () => ($('hint').hidden ? '' : $('hint').textContent);
const key = async (k, more) => { await hand.key(k, more); await T.wait(30); };
const nothing = () => !shown('snaptip') && !shown('snapread') && !shown('loupe') && !shown('loupesay') && !mark();
const clear = () => { app.setTool('select'); app.markups = []; app.undoStack.length = 0; app.changed(); };

// ---- in the app -----------------------------------------------------------------------------------------------------------------
let asked = 0;          // the sheet must not be read a second time for its lines
const openPdf = app.pdfjs.getDocument;
await app.openBytes('snap.pdf', await make());
{ const page = await app.doc.pdf.getPage(1), real = page.getOperatorList; page.getOperatorList = function (...a) { asked++; return real.apply(this, a); }; }
ok(app.snap.state === 'on' && !app.snap.index, 'nothing is read before a tool needs it');
const states = []; app.on('snap', () => { if (states.at(-1) !== app.snap.state) states.push(app.snap.state); });
app.setTool('cloud'); await T.wait(50); ok(!states.length, 'a cloud does not need the lines');
app.setTool('dim'); ok(await ready(), 'the lines of the page are read once Length is in hand');
ok(states[0] === 'reading' && states.at(-1) === 'on', `and it says so (${states})`);
ok(!asked, 'from the steps pdf.js kept, without reading the sheet again');
await T.wait(300); away();
app.setScale(MPP, true);

// Length: a drag, two clicks, a click and a miss.
app.setTool('dim'); drag(100, y(100), 300, y(100));
ok(kind('dim').length === 1 && len(kind('dim')[0]) === 200 && kind('dim')[0].p1.x === 100, `a sloppy drag measures exactly 200 (${kind('dim')[0] && len(kind('dim')[0])})`);
ok(kind('dim')[0] && app.shapesOf(kind('dim')[0]).parts[0].measure === '7.06 m' && nothing(), 'and has its own figure, with nothing left over');
app.setTool('dim'); click(100, y(200));
ok(app.tools.tapping && kind('dim').length === 1 && (touch ? /^Tap the second point/ : /^Click the second point\. Tab for the next snap, Esc to stop\.$/).test(hint()), `after the first click it asks for the second: "${hint()}"`);
over(200, y(250)); await T.wait(30);
ok(mark() === 'end' && tip() === 'Endpoint', `the mark and its name at the other corner (${mark()}, "${tip()}")`);
ok(said() === 'end 3.94 m end', `the reading: "${said()}"`);
ok(words() === 1 && kind('dim').length === 1, `one figure for it on the screen, on the plate; the length drawn before keeps its own (${words()})`);
await shot(`snap-length-${tag}`);
over(260, y(170)); await T.wait(30); ok(!mark() && !tip() && /^end [\d.]+ m$/.test(said()), `an end that is not on a snap has no mark: "${said()}"`);
click(200, y(250)); ok(kind('dim').length === 2 && Math.abs(len(kind('dim')[1]) - Math.hypot(100, 50)) < 0.002 && !app.tools.tapping, 'two clicks, corner to corner');
await T.wait(50); ok(nothing() && words() === 2 && app.tool === 'select' && app.selected() === kind('dim')[1], 'done: the plate is away, the length has its figure and is picked');
// From right to left: the mark stays on the side its end is on.
app.setTool('dim'); click(300, y(100)); over(200, y(500), 0, 0); await T.wait(30); ok(/ m end$/.test(said()), `the end on the right has its mark on the right: "${said()}"`);
over(100, y(500.25)); click(100, y(500.25)); clear();

// ---- half-way: Esc, undo, another tool -----------------------------------------------------------------------------------------------
app.setTool('rect'); T.drag(400, y(200), 480, y(250)); const before = app.markups.length;
{ const half = async () => { app.setTool('dim'); click(100, y(100)); over(300, y(100)); await T.wait(30); return app.tools.tapping && !!figure(); }, gone = () => !app.tools.tapping && nothing() && !app.el.draft.childNodes.length && app.markups.length === before;
  ok(await half(), 'half-way through a length'); await key('Esc'); ok(gone() && app.tool === 'dim', 'Esc drops it, and Length stays in hand'); await key('Esc'); ok(app.tool === 'select', 'the next Esc puts the tool down');
  ok(await half(), 'half-way again'); await key('Ctrl+Z'); ok(gone() && app.tool === 'dim', 'undo takes back the first point and nothing else'); app.undo(); ok(app.markups.length === before - 1, 'the next undo is for what was drawn before'); app.redo();
  ok(await half() && !$('btn-undo').disabled, 'half-way, and Undo can be pressed'); app.setTool('area'); ok(gone() && app.tool === 'area', 'another tool drops it too');
  app.setTool('path'); click(100, y(100)); click(300, y(100)); click(200, y(200)); app.undo(); ok(app.tools.tapping && app.markups.length === before, 'half-way through a run, undo takes back the last point'); app.tools.polyDone(); ok(kind('path')[0] && kind('path')[0].pts.length === 2, `and the run goes on with the rest (${kind('path')[0] && kind('path')[0].pts.length})`);
  app.setTool('dim'); click(100, y(100)); await key('Enter'); ok(app.tools.tapping, 'Enter does not end a length with one end'); click(100, y(100)); ok(app.tools.tapping && !kind('dim').length, 'nor does a second click on the same point'); }
clear();

// ---- every tool that takes points ---------------------------------------------------------------------------------------------------------
for (const [tool, type] of [['line', 'arrow'], ['arrow', 'arrow'], ['dim', 'dim']]) { clear(); app.setTool(tool); click(100, y(100)); click(200, y(250)); const m = app.markups[0]; ok(m && m.type === type && is(m.p1, 100, y(100)) && is(m.p2, 200, y(250)) && (tool !== 'line' || m.head === 'none'), `${tool}: click, click`); }
for (const tool of ['rect', 'ellipse']) {
  clear(); app.setTool(tool); drag(100, y(100), 200, y(250)); let r = app.markups[0] && app.markups[0].rect; ok(r && is(r, 100, y(250)) && Math.abs(r.w - 100) < 0.002 && Math.abs(r.h - 150) < 0.002, `${tool}: a drag, corner to corner`);
  clear(); app.setTool(tool); click(100, y(100)); ok(app.tools.tapping, `${tool}: a click sets the first corner ("${hint()}")`); click(200, y(250)); r = app.markups[0] && app.markups[0].rect; ok(r && is(r, 100, y(250)) && Math.abs(r.w - 100) < 0.002, `${tool}: and another the second`);
}
for (const [tool, closed] of [['path', false], ['polyline', false], ['area', true], ['polygon', true]]) {
  clear(); app.setTool(tool); click(100, y(100)); click(300, y(100)); click(200, y(200)); if (closed) click(100, y(100)); else app.tools.polyDone();
  const m = app.markups[0]; ok(m && m.type === tool && m.pts.length === 3 && is(m.pts[0], 100, y(100)) && is(m.pts[1], 300, y(100)) && is(m.pts[2], 200, y(200)), `${tool}: three corners${closed ? ', closed by a click on the first' : ''}`);
}
// Run and Area: what is read is the whole run and the area.
clear(); app.setTool('path'); click(100, y(100)); click(300, y(100)); over(300, y(300), 0, 0); await T.wait(30); { const a = 400 * MPP; ok(figure() === `${a.toFixed(2)} m` && said().split(' ').length === 3, `a run reads the whole of it: "${said()}"`); } await shot(`snap-run-${tag}`); app.tools.cancelPending({ discard: true });
app.setTool('area'); click(100, y(200)); click(200, y(200)); over(200, y(250)); await T.wait(30); { const a = 2500 * MPP * MPP; ok(figure() === `${a.toFixed(2)} m²` && words() === 0, `an area reads the area: "${said()}"`); } await shot(`snap-area-${tag}`); clear();
// To scale: a tap lies on the snap, dragged out it takes the size of what it was drawn over, to the millimetre.
app.setTool('sketch'); await T.wait(60); drag(100, y(250), 200, y(200)); { const m = kind('sketch')[0], w = 100 * MPP * 1000, hh = 50 * MPP * 1000; ok(m && Math.abs(m.mm.w - w) <= 0.5 && Math.abs(m.mm.h - hh) <= 0.5 && is(m.rect, 100, y(250), 0.02), `To scale from corner to corner is ${m && m.mm.w} x ${m && m.mm.h} mm (${w.toFixed(1)} x ${hh.toFixed(1)})`); }
clear(); app.setTool('sketch'); await T.wait(60); T.tap(450 + px(3), y(300) - px(2)); { const m = kind('sketch')[0]; ok(m && is([m.rect.x + m.rect.w / 2, m.rect.y + m.rect.h / 2], 450, y(300), 0.05), 'and a tap puts its middle on the centre of the circle'); }
// Not for these.
for (const tool of ['cloud', 'pen', 'hl', 'text', 'eraser', 'count', 'stamp']) { clear(); app.setTool(tool); over(100, y(100)); if (!nothing()) ok(false, `${tool} shows a snap`); }
clear(); app.setTool('cloud'); drag(100, y(100), 200, y(250), 6); ok(kind('cloud')[0] && !is(kind('cloud')[0].rect, 100, y(250), 0.5), 'a cloud lies where it was drawn'); clear();

// ---- dragging an end ------------------------------------------------------------------------------------------------------------------------
app.setTool('dim'); app.snap.toggle(false); T.drag(110, y(110), 360, y(160)); { const d = kind('dim')[0]; ok(d && Math.abs(d.p1.x - 110) < 0.5, 'with snaps off the points stay where they were put'); app.snap.toggle(true); await ready();
  app.setTool('select'); app.select(d.id); await T.wait(60);
  const grab = async (fx, fy, tx, ty, during) => { const [a, b] = T.c(fx, fy), [c, e] = T.c(tx, ty), t = document.elementFromPoint(a, b); T.ev('pointerdown', a, b, t); for (let i = 1; i <= 4; i++) T.ev('pointermove', a + ((c - a) * i) / 4, b + ((e - b) * i) / 4); await T.wait(40); if (during) await during(); T.ev('pointerup', c, e); await T.wait(30); };
  await grab(d.p1.x, d.p1.y, 450 + px(3), y(300) + px(3), async () => { ok(mark() === 'cen' && tip() === 'Centre' && /^(cen [\d.]+ m|[\d.]+ m cen)$/.test(said()), `dragging an end: "${tip()}", "${said()}"`); ok(words() === 0, `one figure on the screen (${words()} besides the plate)`); await shot(`snap-handle-${tag}`); });
  ok(is(d.p1, 450, y(300)), 'the end stays on the centre of the circle'); ok(nothing() && words() === 1, 'let go: the length has its figure again');
  // The other end stands on the drawing already: it keeps its mark while this one is moved.
  app.select(d.id); await grab(d.p2.x, d.p2.y, 300 + px(3), y(100) - px(2)); app.select(d.id); await T.wait(40); await grab(d.p1.x, d.p1.y, 100 + px(3), y(200) - px(3), async () => ok(said() === 'end 7.89 m end', `the end that is not moved shows what it stands on: "${said()}"`)); ok(is(d.p1, 100, y(200)) && is(d.p2, 300, y(100)), 'both ends on the drawing');
  // Esc while an end is held.
  app.select(d.id); await T.wait(40); await grab(d.p1.x, d.p1.y, 450, y(300), async () => { await key('Esc'); }); ok(is(d.p1, 100, y(200)) && nothing() && words() === 1, 'Esc while it is held puts it back'); }
clear(); app.setTool('path'); click(100, y(100)); click(300, y(100)); click(320, y(180), 0, 0); app.tools.polyDone(); { const m = kind('path')[0]; app.select(m.id); await T.wait(50); const [a, b] = m.pts[2]; T.drag(a, b, 200 + px(3), y(250) + px(2)); ok(is(m.pts[2], 200, y(250)), 'a corner of a run'); }
clear(); app.setTool('rect'); drag(400, y(330), 480, y(270)); { const m = kind('rect')[0]; app.select(m.id); await T.wait(50); T.drag(m.rect.x, m.rect.y, 300 + px(3), y(400) - px(2)); const c = app.selected() || m; ok(Math.abs(c.rect.x - 296) < 0.01 && Math.abs(c.rect.y - y(400)) < 0.01, `a corner of a box, onto the end of the dashed line (${c.rect.x}, ${c.rect.y})`); }
// Moving the whole of it is not caught.
clear(); app.snap.toggle(false); app.setTool('line'); T.drag(120, y(160), 260, y(170)); app.snap.toggle(true); { const m = app.markups[0], was = { ...m.p1 }; app.select(m.id); await T.wait(50); const mx = (m.p1.x + m.p2.x) / 2, my = (m.p1.y + m.p2.y) / 2; T.drag(mx, my, mx + 40, my + 30); ok(Math.abs(m.p1.x - was.x - 40) < 0.01 && Math.abs(m.p1.y - was.y - 30) < 0.01, 'moving a whole markup is as before'); }

// ---- its own markups, a layer, a scan ------------------------------------------------------------------------------------------------------------
clear(); app.snap.toggle(false); app.setTool('line'); T.drag(520, y(200), 560, y(240)); app.snap.toggle(true); { const m = app.markups[0]; app.setTool('dim'); click(m.p2.x, m.p2.y); click(300, y(100)); const d = kind('dim')[0]; ok(d && is(d.p1, m.p2.x, m.p2.y, 0.002), 'the end of a markup is caught too'); }
clear(); app.setTool('dim'); over(400, y(150)); await T.wait(30); ok(!mark() || mark() === 'per', 'a hidden layer gives nothing'); ok(!app.snap.index.find(401, y(151), 6, S.USUAL), 'not in the lines either');
app.doc.layers = { HIDDEN: true }; app.emit('layers'); await ready(); ok(!!app.snap.index.find(401, y(151), 6, S.USUAL), 'shown: its line is caught'); app.doc.layers = null; app.emit('layers'); await ready(); ok(!app.snap.index.find(401, y(151), 6, S.USUAL), 'hidden again: no longer');

// ---- the keys ------------------------------------------------------------------------------------------------------------------------------------
clear(); app.setTool('dim'); over(100, y(100)); await T.wait(30); ok(mark() === 'end' && tip() === 'Endpoint', 'the mark and its name show before the first click');
await key('F3'); ok(!app.snap.on && app.snap.state === 'off' && !mark(), 'F3: snaps off, and the mark goes at once'); await key('F3'); ok(app.snap.on && mark() === 'end', 'F3 again: it is back without a move of the mouse');
over(200, y(100)); await T.wait(30); app.snap.setKind('int', false); app.snap.setKind('mid', false); app.snap.setKind('per', false); await T.wait(30); ok(!mark(), `a kind that is switched off is not caught (${mark()})`); for (const k of ['int', 'mid', 'per']) app.snap.setKind(k, true); await T.wait(30); ok(!!mark(), 'on again');
{ const alt = type => document.dispatchEvent(new KeyboardEvent(type, { key: 'Alt', code: 'AltLeft', altKey: type === 'keydown', bubbles: true, cancelable: true }));
  over(100, y(100)); const went = !alt('keydown'); await T.wait(30); ok(!mark() && !tip() && went, 'Alt held: nothing is caught, and the browser keeps its menu to itself'); over(100, y(100), 4, -3, { altKey: true }); await T.wait(30); ok(!mark(), 'not while the mouse moves either');
  { const [a, b] = T.c(100, y(100)), press = (type, buttons) => app.el.stage.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: a + 5, clientY: b - 4, pointerId: 7, pointerType: 'mouse', button: 0, buttons, isPrimary: true, altKey: true })); press('pointerdown', 1); press('pointerup', 0); } ok(app.tools.tapping, 'a click with Alt'); alt('keyup'); over(300, y(100)); await T.wait(30); ok(mark() === 'end' && / m end$/.test(said()) && said().split(' ').length === 3, `Alt let go: caught again, and the first end has no mark ("${said()}")`); app.tools.cancelPending({ discard: true }); }
{ const where = () => { const g = document.querySelector('#snapmark g'); return g && g.getAttribute('transform'); };
  zoomTo(700, y(300), 0.8); app.setTool('dim'); over(700, y(300), 1, -1); await T.wait(30); const A = where(); await key('Tab'); const B = where(); await key('Tab'); const C = where(); ok(A && B && A !== B && app.tool === 'dim', `Tab goes to the other end of a short line (${A} to ${B})`); let round = C === A; for (let i = 0; i < 4 && !round; i++) { await key('Tab'); round = where() === A; } ok(round, 'and round to the first again');
  await key('Tab'); const D = where(); over(700, y(300), 3, -2); await T.wait(20); ok(where() === D, 'a hand that shakes does not lose it'); T.tap(700 + px(3), y(300) - px(2)); over(640, y(330), 0, 0); await T.wait(20); { const g = app.el.draft.querySelector('path').getAttribute('d'); const [, u, v] = /M([\d.]+) ([\d.]+)/.exec(g); ok(D && D.includes(`translate(${Math.round(u)}`) && Math.abs(Number(/ ([\d.]+)\)/.exec(D)[1]) - v) < 0.02, `and a click takes it (${u}, ${v} for ${D})`); }
  ok(app.snap.next() === true && app.tools.tapping, 'half-way through a length Tab is never for the markups'); app.tools.cancelPending({ discard: true }); over(620, y(230), 0, 0); await T.wait(20); ok(app.snap.next() === false, 'with nothing near, and nothing begun, it is'); app.viewer.fit(); app.setTool('select'); ok(app.snap.next() === false, 'nor with Select in hand'); }
// Level and upright.
clear(); app.setTool('dim'); click(100, y(100)); over(520, y(103), 0, 0); await T.wait(20); T.tap(520, y(103)); ok(kind('dim')[0] && kind('dim')[0].p2.y === y(100) && kind('dim')[0].p2.x > 510, 'nearly level is level'); clear();
await key('F8'); ok(!app.snap.level, 'F8 switches level and upright'); app.setTool('dim'); click(100, y(100)); T.tap(520, y(103)); ok(kind('dim')[0] && Math.abs(kind('dim')[0].p2.y - y(103)) < 0.5, 'off: as it was put'); await key('F8'); ok(app.snap.level, 'and on again'); clear();
zoomTo(100, y(215), 2); app.setTool('dim'); click(40, y(215)); over(100, y(215), 4, 2); await T.wait(30); { const t = tip(); click(100, y(215), 4, 2); const d = kind('dim')[0]; ok(t === 'Perpendicular' && d && d.p1.y === d.p2.y && d.p2.x === 100, `level, as far as the wall and square to it: "${t}"`); } app.viewer.fit(); clear();

// ---- the keys with a real mouse and real keys, as F1 says them -----------------------------------------------------------------------------------
// The tool is clicked first, as one does: then its button has the cursor of the keyboard, and the mouse goes on to the drawing.
if (look === 'pc') {
  const send = (...what) => new Promise(res => { const k = Math.random().toString(36).slice(2); window.__shots[k] = res; window.__say(JSON.stringify({ send: what, key: k })); });
  const go = async (x, q, dx = 0, dy = 0, modifiers = 0) => { const [a, b] = T.c(x, q); await send(['Input.dispatchMouseEvent', { type: 'mouseMoved', x: a + dx, y: b + dy, modifiers }]); await T.wait(40); };
  const alt = (type, modifiers) => send(['Input.dispatchKeyEvent', { type, key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers }]);
  const tool = l => [...document.querySelectorAll('#rail button')].find(b => b.getClientRects().length && [b.getAttribute('aria-label'), b.textContent.trim()].includes(l)), where = () => { const g = document.querySelector('#snapmark g'); return g && g.getAttribute('transform'); };
  const said = async k => { app.keys.help(); await T.wait(30); const r = [...$('sheet').querySelectorAll('table.keys tr')].find(t => [...t.querySelectorAll('kbd')].some(b => b.textContent === k)); app.ui.closeSheet(); return r ? r.cells[0].textContent : null; };
  for (const step of ['the first point', 'the second point']) {
    clear(); app.viewer.fit(); zoomTo(700, y(300), 0.8); await T.wait(80); await hand.click(tool('Length')); await T.wait(40); const el = document.activeElement;
    if (step === 'the second point') { const [a, b] = T.c(640, y(330)); await hand.click(a, b); await T.wait(40); }
    const free = () => app.tool === 'dim' && (step === 'the first point' ? !app.tools.tapping : app.tools.tapping);
    await go(700, y(300), 1, -1); const A = where(); await key('Tab'); const B = where(); ok(A && B && A !== B && free(), `Tab, "${await said('Tab')}": at ${step} it goes from one snap to the other (${A} to ${B}, ${app.tool}, the cursor on ${document.activeElement === document.body ? 'nothing' : document.activeElement.getAttribute('aria-label')})`);
    // One snap and no other near: Tab does not put the tool down for that.
    await go(620, y(230)); await key('Tab'); ok(free(), `with no other near it leaves the tool in hand at ${step} (${app.tool})`);
    await go(700, y(300), 1, -1); await key('F3'); const off = !app.snap.on && !mark(); await key('F3'); ok(off && app.snap.on && !!mark() && free(), `F3, "${await said('F3')}": off and on again at ${step}`);
    const lv = app.snap.level; await key('F8'); const other = app.snap.level !== lv; await key('F8'); ok(other && app.snap.level === lv && free(), `F8, "${await said('F8')}": off and on again at ${step}`);
    await go(700, y(300), 1, -1); const had = mark(); await alt('rawKeyDown', 1); await T.wait(40); const none = !mark(); await go(700, y(300), 2, -1, 1); const still = !mark(); await alt('keyUp', 0); await go(700, y(300), 1, -1); ok(had && none && still && !!mark() && free(), `Alt, "${await said('Alt')}": no snap while it is held at ${step}, and it is back after`);
  }
  // Level and upright does something to the line in hand, and Alt lets it go too.
  { clear(); app.viewer.fit(); await T.wait(60); app.setTool('dim'); click(100, y(200)); const end = () => { const d = app.el.draft.querySelector('path').getAttribute('d'), n = d.match(/-?[\d.]+/g).map(Number); return Math.round((n[3] - n[1]) * 10) / 10; }; await go(520, y(203)); const flat = end(); await key('F8'); const as = end(); await key('F8'); ok(flat === 0 && as !== 0 && end() === 0, `a line that is nearly level is made so, and F8 shows it at once (${flat}, ${as}, ${end()})`); app.tools.cancelPending({ discard: true }); }
  // Matches of Find to go through: F3 is for them, but never in the middle of a shape, which would be thrown away.
  { clear(); await app.search.open(); await until(() => document.activeElement.type === 'search'); const f = document.activeElement; f.value = 'words'; f.dispatchEvent(new Event('input', { bubbles: true })); ok(await until(() => app.search.found > 0), 'a word is found'); let n = 0; const real = app.search.step; app.search.step = d => { n++; return real(d); };
    app.setTool('polyline'); T.tap(300, y(330)); T.tap(360, y(330)); const on = app.snap.on; await key('F3'); ok(app.tools.tapping && !n && app.snap.on !== on, 'F3 with a shape half drawn is the snaps, and the shape stays'); app.snap.toggle(on); app.tools.cancelPending({ discard: true }); app.setTool('select'); await key('F3'); ok(n === 1 && app.snap.on === on, 'with nothing half drawn it is the next match'); app.search.step = real; if (app.ui.panel) await app.ui.togglePanel(app.ui.panel); }
  // What the tools say first.
  { const want = { dim: 'Click the first point, or drag.', line: 'Click the first point, or drag.', arrow: 'Click the first point, or drag.', rect: 'Click the first point, or drag.', ellipse: 'Click the first point, or drag.', select: 'Click a markup to change it.' }, bad = []; clear(); app.setScale(MPP, true); for (const [t, w] of Object.entries(want)) { app.setTool(t); await T.wait(40); if (hint() !== w) bad.push(`${t}: "${hint()}"`); } ok(!bad.length, `the first words of Length, Line, Arrow, Box, Ellipse and Select${bad.length ? `; not ${bad.join(', ')}` : ''}`); }
  clear(); app.viewer.fit();
}

// ---- the settings ------------------------------------------------------------------------------------------------------------------------------------
await app.ui.settingsSheet(); { const sheet = $('sheet'), boxes = app.snap.kinds.map(k => $(`set-snap-${k.id}`)); ok($('set-snap') && boxes.every(Boolean) && boxes.map(b => b.checked).join() === 'true,true,true,true,false,true,false', 'Settings has the seven snaps, beside Level and upright');
  boxes[6].click(); ok(app.snap.kinds[6].on, 'a tick switches one on'); boxes[6].click(); ok(!app.snap.kinds[6].on, 'and off'); ok(['Endpoint', 'Midpoint', 'Intersection', 'Centre', 'Quadrant', 'Perpendicular', 'Nearest'].every(n => sheet.textContent.includes(n)), 'by name'); $('set-snap-on').click(); ok(!app.snap.on && boxes.every(b => b.closest('label').matches('.off')), 'all of them off with one'); $('set-snap-on').click(); $('set-snap-end').scrollIntoView({ block: 'center' }); await T.wait(80); await shot(`snap-settings-${tag}`); app.ui.closeSheet(); }

// ---- calibrate with two clicks --------------------------------------------------------------------------------------------------------------------------
clear(); app.setScale(null, true); app.setTool('dim'); await T.wait(400); away(); app.setTool('select'); await T.wait(50); away(); app.scales.known(); await T.wait(60); ok(/dimension you know/.test(hint()), 'measuring something known'); click(100, y(100)); ok(app.tools.tapping, 'the first click'); click(300, y(100));
ok(await until(() => $('cal-len')), 'the second asks for its real length'); if ($('cal-len')) { $('cal-len').value = '5'; [...$('sheet').querySelectorAll('button')].find(b => b.textContent === 'Set for this page').click(); } ok(Math.abs(app.scaleOf(0) - 5 / 200) < 1e-12, `the scale is exactly 5 m over 200 points (${app.scaleOf(0)})`); clear(); app.setScale(MPP, true);

// ---- started from the menu ----------------------------------------------------------------------------------------------------------------------------------
app.tools.startAt('dim', { x: 100 + px(5), y: y(100) - px(4) }); ok(app.tool === 'dim' && app.tools.tapping, 'Length started at a point: its first end is down'); click(300, y(100)); { const d = kind('dim')[0]; ok(d && is(d.p1, 100, y(100)) && len(d) === 200, 'on the snap that is there'); } clear();
for (const t of ['path', 'area']) { app.tools.startAt(t, { x: 100 + px(5), y: y(100) - px(4) }); ok(app.tool === t && app.tools.tapping, `${t} too`); app.tools.cancelPending({ discard: true }); } clear();
{ await app.openBytes('snap-late.pdf', await make()); await until(() => !app.el.layer.classList.contains('loading')); app.setScale(MPP, true); app.tools.startAt('dim', { x: 100 + px(5), y: y(100) - px(4) }); ok(app.snap.state === 'reading' && app.tools.tapping, 'started before the lines have been read'); await ready(); await T.wait(30); click(300, y(100)); const d = kind('dim')[0]; ok(d && is(d.p1, 100, y(100)) && len(d) === 200, `its first end goes onto the snap when they are there (${d && JSON.stringify(d.p1)})`); clear(); }

// ---- with a finger ------------------------------------------------------------------------------------------------------------------------------------------------
{ const st = app.el.stage, at = (x, q, dx = 0, dy = 0) => { const [a, b] = T.c(x, q); return [a + dx, b + dy]; }, fin = (type, p) => T.finger(type, p[0], p[1], st);
  app.setTool('dim'); T.touch(100 + px(8), y(100) - px(9)); T.touch(300 - px(10), y(100) + px(8)); ok(kind('dim').length === 1 && len(kind('dim')[0]) === 200, `two quick taps are caught (${kind('dim')[0] && len(kind('dim')[0])})`); await T.wait(30); ok(!shown('loupe'), 'without the magnifier'); clear();
  // Hold, slide, let go; twice.
  app.setTool('dim'); fin('pointerdown', at(130, y(400), 0, 14)); await T.wait(120); ok(!shown('loupe'), 'not at once'); await T.wait(220); ok(shown('loupe') && /[Ss]lide to the first point, then lift/.test(hint()), `held still, the magnifier opens: "${hint()}"`);
  fin('pointermove', at(100, y(400), 5, 14)); await T.wait(120); { const l = box($('loupe')), f = at(100, y(400), 5, 14), s = box($('loupesay')); ok(Math.round(l.width) === 148 && Math.round(l.height) === 148 && getComputedStyle($('loupe')).borderRadius === '50%', 'round, 148 across'); ok(l.bottom < f[1] - 40 && s.bottom <= f[1] - 46 && Math.abs(l.left + 74 - f[0]) < 2 || l.left < box(st).left + 13, `above the finger (${Math.round(f[1] - s.bottom)} clear)`); }
  ok(/Endpoint/.test($('loupesay').textContent) && !plate().textContent.trim() && !shown('snapread') && !shown('snaptip'), 'the name of the snap is on it, and nothing on the line'); await shot(`snap-loupe-first-${tag}`);
  fin('pointerup', at(100, y(400), 5, 14)); await T.wait(40); ok(app.tools.tapping && !shown('loupe') && !shown('loupesay'), 'lifted: the first point is down');
  fin('pointerdown', at(260, y(400), 0, 20)); await T.wait(330); fin('pointermove', at(296, y(400), -9, 8)); await T.wait(120); ok(shown('loupe') && said() === `end ${(196 * MPP).toFixed(2)} m end` && /[Ss]lide to the second point, then lift/.test(hint()), `the reading is on it: "${said()}", "${hint()}"`); ok(words() === 0, 'one figure on the screen'); await shot(`snap-loupe-${tag}`);
  { // What the magnifier shows: the mark in its middle, and the drawing under it.
    const m = $('loupe').querySelector('[data-kind]'), l = box($('loupe')), b = m && box(m); ok(b && Math.hypot(b.left + b.width / 2 - l.left - 74, b.top + b.height / 2 - l.top - 74) < 2.5 && b.width > 19, 'the mark stands in the middle of it, where the point will go'); const c = $('loupe').querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 140) dark++; ok(dark > 100, `with the lines of the drawing in it (${dark} dark pixels)`); }
  fin('pointerup', at(296, y(400), -9, 8)); await T.wait(40); ok(kind('dim').length === 1 && Math.abs(len(kind('dim')[0]) - 196) < 0.002, `by finger, end to end of the dashed line (${kind('dim')[0] && len(kind('dim')[0])})`); ok(nothing() && words() === 1, 'the magnifier closes'); clear();
  // A drag without the wait: from where it began to where it is lifted.
  app.setTool('dim'); fin('pointerdown', at(100, y(100), 6, -8)); fin('pointermove', at(180, y(100), 0, -8)); await T.wait(30); ok(shown('loupe'), 'a drag opens it at once'); fin('pointermove', at(300, y(100), -7, 9)); await T.wait(60); ok(said() === 'end 7.06 m end', `"${said()}"`); fin('pointerup', at(300, y(100), -7, 9)); ok(kind('dim').length === 1 && len(kind('dim')[0]) === 200, 'end to end in one go'); clear();
  // Run: a slide without the wait still moves the sheet, a hold aims.
  app.setTool('path'); const v = { ...app.viewer.view }; fin('pointerdown', at(300, y(300))); fin('pointermove', at(300, y(300), 30, 40)); fin('pointermove', at(300, y(300), 60, 40)); ok(!shown('loupe') && app.viewer.view.ty !== v.ty, 'with Run a slide moves the sheet'); fin('pointerup', at(300, y(300))); app.viewer.fit(); await T.wait(50); fin('pointerdown', at(120, y(200), 0, 10)); await T.wait(330); fin('pointermove', at(100, y(200), 6, 7)); await T.wait(60); ok(shown('loupe'), 'and a hold opens the magnifier'); fin('pointerup', at(100, y(200), 6, 7)); ok(app.tools.tapping, 'lifted: a corner');
  { const [a, b] = at(250, y(330)); fin('pointerdown', [a, b]); await T.wait(330); const had = shown('loupe'); T.finger('pointerdown', a + 60, b, st, 12); ok(had && !shown('loupe') && app.tools.tapping, 'a second finger is a pinch: the magnifier goes, the run stays'); T.finger('pointerup', a + 60, b, st, 12); fin('pointerup', [a, b]); } clear(); app.viewer.fit(); await T.wait(50);
  // An end dragged by its handle.
  app.setTool('dim'); app.snap.toggle(false); T.drag(110, y(110), 340, y(180)); app.snap.toggle(true); { const d = kind('dim')[0]; app.setTool('select'); app.select(d.id); await T.wait(60); const p = T.c(d.p2.x, d.p2.y), t = document.elementFromPoint(...p); T.finger('pointerdown', ...p, t); fin('pointermove', at(420, y(260))); fin('pointermove', at(450, y(300), 9, 9)); await T.wait(80); ok(shown('loupe') && /Centre/.test($('loupesay').textContent) && words() === 0, `the magnifier for an end: "${$('loupesay').textContent}"`); fin('pointerup', at(450, y(300), 9, 9)); await T.wait(30); ok(is(d.p2, 450, y(300)) && !shown('loupe') && words() === 1, 'and it lies on the centre'); } clear();
  // The Pencil: no magnifier, the tag and the plate as with a mouse.
  { const pen = (type, p, buttons = 1) => st.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], pointerId: 21, pointerType: 'pen', button: 0, buttons, isPrimary: true })); app.setTool('dim'); pen('pointerdown', at(100, y(100), 5, 5)); pen('pointermove', at(200, y(100))); pen('pointermove', at(300, y(100), -6, 6)); await T.wait(40); ok(!shown('loupe') && tip() === 'Endpoint' && said() === 'end 7.06 m end', `the Pencil: "${tip()}", "${said()}"`); pen('pointerup', at(300, y(100), -6, 6), 0); ok(kind('dim')[0] && len(kind('dim')[0]) === 200, 'end to end'); app.penSeen = false; await T.wait(400); } clear();
  // At the four edges of the screen, and in the corners, all of it stays 12 px inside.
  app.viewer.setView({ scale: app.viewer.fitScale * 1.6 }); await T.wait(60); app.setTool('dim'); const r = box(st), bad = []; let beside = 0;
  for (const [name, fx, fy] of [['left', 4, r.height / 2], ['right', r.width - 4, r.height / 2], ['top', r.width / 2, 5], ['bottom', r.width / 2, r.height - 4], ['top left', 4, 4], ['top right', r.width - 4, 4], ['bottom right', r.width - 4, r.height - 4]]) {
    const p = [r.left + fx, r.top + fy]; fin('pointerdown', p); await T.wait(300); const l = box($('loupe')), s = box($('loupesay')); if (!shown('loupe')) bad.push(`${name}: not open`);
    for (const [w, q] of [['magnifier', l], ['plate', s]]) if (q.width && (q.left < r.left + 11.5 || q.top < r.top + 11.5 || q.right > r.right - 11.5 || q.bottom > r.bottom - 11.5)) bad.push(`${name}: ${w} at ${[q.left - r.left, q.top - r.top, r.right - q.right, r.bottom - q.bottom].map(Math.round)}`);
    const cx = Math.max(l.left, Math.min(p[0], l.right)), cy = Math.max(l.top, Math.min(p[1], l.bottom)); if (Math.hypot(cx - p[0], cy - p[1]) < 24) bad.push(`${name}: under the finger`); if (fy < 10 && Math.abs(l.left + 74 - p[0]) > 74) beside++;
    fin('pointercancel', p); await T.wait(20); if (shown('loupe')) bad.push(`${name}: still open`); }
  ok(!bad.length && beside === 3, `the magnifier at the edges of the screen${bad.length ? `: ${bad.join('; ')}` : ', beside the finger at the top'} (${beside})`); app.viewer.fit(); clear(); }

// ---- the plate at the edges, and zoomed in with the middle of the line off the screen -------------------------------------------------------------------------------
app.setTool('dim'); click(100, y(100)); app.viewer.setView({ scale: app.viewer.fitScale * 6 }); { const s = app.viewer.view.scale, r = box(app.el.stage); app.viewer.setView({ tx: r.width / 2 - 300 * s, ty: r.height / 2 - y(100) * s }); await T.wait(60); over(300, y(100)); await T.wait(40); const p = shown('snapread') && box($('snapread')), t = box($('snaptip')); ok(p && p.left >= r.left + 7 && p.right <= r.right - 7 && p.top >= r.top + 7, 'the reading stays on the screen'); ok(p && (p.right < t.left || p.bottom < t.top || p.top > t.bottom || p.left > t.right), 'and beside the name'); ok(Math.abs(box(document.querySelector('#snapmark g')).width - (touch ? 25 : 20)) < 8, `the mark is as large as before (${Math.round(box(document.querySelector('#snapmark g')).width)})`); await shot(`snap-zoomed-${tag}`); app.tools.cancelPending({ discard: true }); app.viewer.fit(); } clear();

// ---- a plan of known size, turned: what is measured is what CAD says -------------------------------------------------------------------------------------------------
const mm = v => (v / 100) * (72 / 25.4);          // millimetres on site to points on a sheet at 1:100
const ROOM = [4000, 5000, 12420, 11270], LAMP = [[6103, 7003], [8503, 7003], [10903, 9403]];
async function plan(turn, shift) {
  const d = await P.PDFDocument.create(), pg = d.addPage([1190.55, 841.89]), n = (...v) => v.map(q => mm(q).toFixed(4)).join(' '), [x0, y0, x1, y1] = ROOM; if (turn) pg.setRotation(P.degrees(turn));
  let s = `${window_(pg, shift, 1190.55, 841.89)}.5 w 0 G ${n(x0, y0)} m ${n(x1, y0)} l S ${n(x1, y0)} m ${n(x1, y1)} l S ${n(x1, y1)} m ${n(x0, y1)} l S ${n(x0, y1)} m ${n(x0, y0)} l S ${n(14250, 5000)} m ${n(19871, 9333)} l S\n`; const k = 0.5522847498;
  for (const [a, b] of LAMP) { const r = 300; s += `${n(a + r, b)} m ${n(a + r, b + k * r, a + k * r, b + r, a, b + r)} c ${n(a - k * r, b + r, a - r, b + k * r, a - r, b)} c ${n(a - r, b - k * r, a - k * r, b - r, a, b - r)} c ${n(a + k * r, b - r, a + r, b - k * r, a + r, b)} c h S\n`; }
  pg.node.addContentStream(d.context.register(d.context.stream(`${s}Q`))); return d.save();
}
for (const { turn, shift, says } of KINDS) {
  await app.openBytes(`plan-${turn}.pdf`, await plan(turn, shift)); app.setScale(MPP, true); app.setTool('dim'); await ready(); const vp = (await app.doc.pdf.getPage(1)).getViewport({ scale: 1 }), at = (a, b) => vp.convertToViewportPoint(mm(a) + shift[0], mm(b) + shift[1]), wrong = [], [x0, y0, x1, y1] = ROOM; let worst = 0;
  app.viewer.setView({ scale: Math.max(app.viewer.view.scale, 0.55) });
  for (const [name, a, b] of [['wall', [x0, y0], [x1, y0]], ['side', [x1, y1], [x1, y0]], ['across', [x0, y0], [x1, y1]], ['slope', [14250, 5000], [19871, 9333]], ['lamp to lamp', LAMP[0], LAMP[1]], ['lamp to lamp, slanted', LAMP[1], LAMP[2]], ['corner to lamp', [x0, y1], LAMP[0]]]) {
    const true_ = Math.hypot(a[0] - b[0], a[1] - b[1]) / 1000; app.setTool('dim'); app.markups = []; for (const p of [a, b]) { const [u, v] = at(...p), s = app.viewer.view.scale, r = app.el.stage; app.viewer.setView({ tx: r.clientWidth / 2 - u * s, ty: r.clientHeight / 2 - v * s }); click(u, v, 3, -4); }
    const m = kind('dim')[0], got = m ? len(m) * m.mpp : NaN, text = m && app.shapesOf(m).parts[0].measure; worst = Math.max(worst, Math.abs(got - true_)); if (!(Math.abs(got - true_) < 0.0001) || text !== `${true_.toFixed(2)} m`) wrong.push(`${name}: ${got} (${text}) for ${true_}`);
  }
  ok(!wrong.length, `${says}: seven lengths as CAD has them, the worst ${(worst * 1000).toFixed(3)} mm off${wrong.length ? `. ${wrong.join('; ')}` : ''}`);
  // Square from the middle of a lamp to the wall: 7,003 less 5,000 is 2,003 mm.
  app.setTool('dim'); app.markups = []; app.viewer.fit(); app.viewer.setView({ scale: Math.max(app.viewer.view.scale, 0.55) }); { const go = (u, v) => { const s = app.viewer.view.scale, r = app.el.stage; app.viewer.setView({ tx: r.clientWidth / 2 - u * s, ty: r.clientHeight / 2 - v * s }); }; let p = at(...LAMP[0]); go(...p); click(...p, 2, -2); p = at(LAMP[0][0], y0); go(...p); over(...p, 2, 2); await T.wait(20); const t = tip(); click(...p, 2, 2); const m = kind('dim')[0]; ok(m && Math.abs(len(m) * m.mpp - 2.003) < 0.0001 && t === 'Perpendicular', `${says}: square to the wall, ${m && (len(m) * m.mpp).toFixed(4)} m ("${t}")`); }
  // Level (or upright, on a sheet that is turned) from the middle of the wall to the slanted line: 5,000 + 3,135 / 4,333 of its rise.
  app.setTool('dim'); app.markups = []; { const lie = app.viewer.view.scale, go = p => { const r = app.el.stage; app.viewer.setView({ tx: r.clientWidth / 2 - p[0] * lie, ty: r.clientHeight / 2 - p[1] * lie }); }, from = at(x1, 8135), x = 14250 + (3135 / 4333) * 5621, to = at(x, 8135); go(from); click(...from, 2, -2); go(to); over(...to, 2, 3); await T.wait(20); const t = tip(); if (turn === 90 && !shift[0]) await shot(`snap-turned-${tag}`); click(...to, 2, 3); const m = kind('dim')[0], got = m && len(m) * m.mpp;
    ok(m && Math.abs(got - (x - x1) / 1000) < 0.0001 && t === `${turn % 180 ? 'Upright' : 'Level'}, to the line`, `${says}: straight across to the slanted line, ${got && got.toFixed(4)} m ("${t}")`); }
}

// ---- leafing on while the lines are read; the sheets kept ----------------------------------------------------------------------------------------------------------------------
async function heavy() { const d = await P.PDFDocument.create(); for (let p = 0; p < 6; p++) { const pg = d.addPage([842, 595]), a = []; for (let i = 0; i < (p === 1 ? 120000 : 40); i++) a.push(`${(20 + ((i * 37.13 + p * 11) % 780)).toFixed(2)} ${(20 + ((i * 53.7) % 540)).toFixed(2)} m ${(24 + ((i * 41.9) % 780)).toFixed(2)} ${(25 + ((i * 29.3 + p) % 540)).toFixed(2)} l S`); a.push(`${100 + p} 300 m 400 300 l S`); pg.node.addContentStream(d.context.register(d.context.flateStream(a.join('\n')))); } return d.save(); }
app.setTool('select'); await app.openBytes('heavy.pdf', await heavy()); await until(() => !app.el.layer.classList.contains('loading')); app.setScale(MPP, true); await app.goPage(1); await until(() => !app.el.layer.classList.contains('loading'), 30000); await T.wait(200);
{ let gap = 0, was = performance.now(), on = true; const beat = () => { const c = new MessageChannel(); c.port1.onmessage = () => { const t = performance.now(); gap = Math.max(gap, t - was); was = t; if (on) beat(); }; c.port2.postMessage(0); }; app.setTool('dim'); beat(); const t0 = performance.now(); ok(app.snap.state === 'reading', 'a heavy sheet takes a moment'); await T.wait(40); await app.goPage(2); await ready(); on = false; const s = app.snap.index; ok(app.doc.pageIndex === 2 && s && s.lines < 60 && !!s.find(103, 295, 5, S.END), `leafing on gives it up, and the next sheet has its own lines (${s && s.lines}, ${Math.round(performance.now() - t0)} ms)`);
  await app.goPage(1); await until(() => !app.el.layer.classList.contains('loading'), 30000); gap = 0; was = performance.now(); on = true; beat(); const t1 = performance.now(); await until(() => app.snap.state === 'on' && app.snap.index, 20000); on = false; log(`${app.snap.index && app.snap.index.lines} lines, ready after ${Math.round(performance.now() - t1)} ms, the longest stretch without a pause ${Math.round(gap)} ms (${JSON.stringify(app.snap.took)})`); ok(app.snap.index && app.snap.index.lines > 100000 && app.snap.took.pauses > 12 && app.snap.took.longest < 250, `read in slices, ${app.snap.took.pauses} pauses (${app.snap.took.longest.toFixed(0)} ms the longest; other work on this computer adds to it)`);
  await app.goPage(2); ok(app.snap.index && app.snap.index.lines < 60, 'turned back: its lines are there at once, however heavy the sheet was that came between'); for (const i of [3, 4, 5, 0]) { await app.goPage(i); await ready(); } ok(app.snap.kept.sheets <= app.viewer.room.pages + 1 && app.snap.kept.mb < 40, `the lines of the last ${app.snap.kept.sheets} sheets are kept, ${app.snap.kept.mb.toFixed(1)} MB`); }

// ---- a scan --------------------------------------------------------------------------------------------------------------------------------------------------------------------------
{ const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 300); g.strokeRect(50, 50, 300, 200); const png = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()), d = await P.PDFDocument.create(), im = await d.embedPng(png); d.addPage([W, H]).drawImage(im, { x: 0, y: 0, width: W, height: H }); d.addPage([W, H]).drawLine({ start: { x: 100, y: 100 }, end: { x: 300, y: 100 } });
  app.setTool('select'); await app.openBytes('scan.pdf', await d.save()); app.setScale(MPP, true); app.setTool('dim'); ok(await until(() => app.snap.state === 'none'), 'a scan has no lines, and it says so'); if (look === 'phone') ok(shown('toast') && /A picture, no lines to snap to/.test($('toast').textContent), `in a message, as the phone has no status bar ("${$('toast').textContent}")`);
  drag(200, 200, 400, 300, 0); drag(500, 200, 400, 300); const d2 = kind('dim'); ok(d2.length >= 1 && Math.hypot(d2.at(-1).p2.x - d2[0].p2.x, d2.at(-1).p2.y - d2[0].p2.y) < 0.002, 'measuring still works, and markups are caught on it'); await app.goPage(1); app.setTool('dim'); ok(await ready(), 'the next sheet has lines: on again'); }
app.setTool('select'); ok(nothing(), 'nothing is left on the screen');
ok(!window.__errs.length, `no errors (${window.__errs})`);
