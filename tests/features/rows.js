// What stands in a row is caught piece by piece; a line with dashes is one line; a figure with corners has corners.
//   node tests/drive.mjs tests/features/rows.js [--ipad | --phone | --size 1680x950] [--dark]
// Battens, tray and piers come out of CAD as single strokes with even gaps, and so do the dashes of a line. All sheets are made
// here with known ends, and every end and middle that the app offers is held against them.
const $ = id => document.getElementById(id), { look } = document.documentElement.dataset, pc = look === 'pc', tag = `rows-${look}-${document.documentElement.dataset.theme}`;
const until = async (f, ms = 6000) => { for (const t0 = performance.now(); performance.now() - t0 < ms;) { if (f()) return true; await T.wait(25); } return false; };
const S = await import('/js/snap-lines.js'), P = app.PDFLib, W = 2384, H = 1684, PT = 72 / 25.4, SHIFT = [-137.5, 62.25];
const f = v => String(Math.round(v * 1e4) / 1e4), site = (mm, scale) => (mm / scale) * PT, times = (n, v) => Array(n).fill(v);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

async function sheet(content, { forms = {}, turn = 0, shift = [0, 0] } = {}) {
  const d = await P.PDFDocument.create(), pg = d.addPage([W, H]), N = P.PDFName.of, c = d.context, [ox, oy] = shift, X = {};
  if (turn) pg.setRotation(P.degrees(turn));
  for (const [k, s] of Object.entries(forms)) X[k] = c.register(c.stream(s, { Type: 'XObject', Subtype: 'Form', BBox: [-W, -H, W, H] }));
  pg.node.normalize(); pg.node.Resources().set(N('XObject'), c.obj(X));
  if (ox || oy) { pg.setMediaBox(ox - 30, oy - 20, W + 70, H + 45); pg.setCropBox(ox, oy, W, H); }
  pg.node.addContentStream(c.register(c.stream(`q 1 0 0 1 ${ox} ${oy} cm\n${content}\nQ`)));
  return d.save();
}
/** The sheet as the app reads it: every end, middle and centre it offers. x and y are those of the content. */
async function read(bytes, [ox, oy] = [0, 0]) {
  const pdf = await app.loadPdfjs(bytes), page = await pdf.getPage(1), vp = page.getViewport({ scale: 1 }), oc = await pdf.getOptionalContentConfig(), M = vp.transform;
  const L = await S.tidy(await S.readLines({ steps: await page.getOperatorList({ annotationMode: 0 }), OPS: app.pdfjs.OPS, vp, shows: w => oc.isVisible(w) })), G = await S.makeIndex(L), all = { end: [], mid: [], cen: [] };
  app.closePdf(pdf);
  for (let i = 0; i < G.lines; i++) { const [a, b, c, d] = G.seg.subarray(i * 4, i * 4 + 4), k = G.flag[i]; if (k & 1) all.end.push([a, b]); if (k & 2) all.end.push([c, d]); if (k & 4) all.mid.push([(a + c) / 2, (b + d) / 2]); }
  for (let i = 0; i < L.arcs; i++) all.cen.push([...L.arc.a.subarray(i * 5, i * 5 + 2)]);
  for (let i = 0, p = L.pts || []; i < p.length; i += 3) all.cen.push(p.slice(i, i + 2));
  const at = (x, y) => [M[0] * (x + ox) + M[2] * (y + oy) + M[4], M[1] * (x + ox) + M[3] * (y + oy) + M[5]], cells = {};
  for (const k in all) { const g = cells[k] = new Map(); for (const p of all[k]) { const c = `${Math.round(p[0])},${Math.round(p[1])}`; if (!g.has(c)) g.set(c, []); g.get(c).push(p); } }
  const has = (k, x, y, by = 0.04) => { const [a, b] = at(x, y); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((cells[k].get(`${Math.round(a) + i},${Math.round(b) + j}`) || []).some(p => Math.hypot(p[0] - a, p[1] - b) < by)) return true; return false; };
  const caught = (x, y, kinds = S.USUAL) => { const [a, b] = at(x, y), q = G.find(a + 1, b - 1, 5, kinds); return q && Math.hypot(q.x - a, q.y - b) < 0.05 ? q.kind : 0; };
  const near = (x, y, dx, dy, R) => { const [a, b] = at(x, y); return G.find(a + dx, b + dy, R, S.USUAL); };          // what is caught beside it, within R
  return { L, all, has, caught, near };
}
/** Pieces [[x1, y1, x2, y2], …] as a CAD writes them: one path each, all in one path, in one form, or a form placed again and again. */
const stroke = ([a, b, c, d]) => `${f(a)} ${f(b)} m ${f(c)} ${f(d)} l`;
function lay(pieces, how, forms) {
  if (how === 'one path') return `${pieces.map(stroke).join(' ')} S\n`;
  const name = `F${Object.keys(forms).length}`;
  if (how === 'one form') { forms[name] = pieces.map(p => `${stroke(p)} S`).join('\n'); return `/${name} Do\n`; }
  if (how === 'a form each') { const [a, b, c, d] = pieces[0]; forms[name] = `0 0 m ${f(c - a)} ${f(d - b)} l S`; return pieces.map(p => `q 1 0 0 1 ${f(p[0])} ${f(p[1])} cm /${name} Do Q\n`).join(''); }
  return pieces.map(p => `${stroke(p)} S\n`).join('');
}
const row = (x, y, lengths, gaps, a = 0) => { let t = 0; return lengths.map((l, i) => { const p = [x + t * Math.cos(a), y + t * Math.sin(a), x + (t + l) * Math.cos(a), y + (t + l) * Math.sin(a)]; t += l + [gaps].flat()[i % [gaps].flat().length]; return p; }); };
const lost = (r, pieces) => pieces.reduce((n, [a, b, c, d]) => n + !r.has('end', a, b) + !r.has('end', c, d) + !r.has('mid', (a + c) / 2, (b + d) / 2), 0);

// ---- walls drawn as two lines ------------------------------------------------------------------------------------------------------
// Piece after piece along one line of the building, side and side in turn: a row of even steps to and fro, which is no hatch. Its corners count in full.
{
  const y0 = 400, t = 2.83, wall = i => [[300 + i * 120, y0, 400 + i * 120, y0], [300 + i * 120, y0 + t, 400 + i * 120, y0 + t]], walls = Array.from({ length: 8 }, (_, i) => wall(i)).flat(), door = [340, y0 + 34, 346, y0 + 60];
  const r = await read(await sheet(lay([...walls, door], 'a path each', {}))), q = r.near(300, y0, 3, 3, 60); ok(!r.L.stat.hatch && q && q.d < 5, `a corner of a wall beside a door: the corner is caught by a finger close to it (${q && q.d.toFixed(1)} points away, ${r.L.stat.hatch} lines taken for a hatch)`);
  // A real hatch goes on in one direction, and still gives way to the line beside it.
  const hatch = Array.from({ length: 26 }, (_, i) => [600 + i * t, 700, 600 + i * t, 760]), h = await read(await sheet(lay([...hatch, [560, 700, 594, 700]], 'a path each', {}))), k = h.near(594, 700, 4.5, 0, 26); ok(h.L.stat.hatch === 26 && k && Math.abs(k.d - 4.5) < 0.1, `a hatch gives way to the line beside it (${h.L.stat.hatch} lines of 26, caught ${k && k.d.toFixed(1)} points away)`);
}

// ---- battens ---------------------------------------------------------------------------------------------------------------------
{
  const wrong = []; let rows = 0, ends = 0; const WAYS = ['a path each', 'one path', 'one form', 'a form each'];
  for (const [w, how] of WAYS.entries()) for (const scale of [20, 50, 100, 200]) {
    const forms = {}, on = []; let s = '', y = 20;
    for (const long of [600, 1200, 1500]) for (const gap of [50, 100, 200, 300, 450, 600, 900, 1200]) for (const n of [3, 5, 14]) {
      const L = site(long, scale), g = site(gap, scale), pieces = row(30, y, times(Math.min(n, Math.floor((W - 60) / (L + g))), L), g); s += lay(pieces, how, forms); on.push([`${how}, 1:${scale}, ${pieces.length} of ${long} with ${gap} between`, pieces]); y += 20 + 6 * rnd();
    }
    const turn = [0, 90, 180, 270][w], shift = scale === 50 || scale === 200 ? SHIFT : [0, 0], r = await read(await sheet(s, { forms, turn, shift }), shift);
    for (const [name, pieces] of on) { rows++; ends += pieces.length * 2; if (lost(r, pieces)) wrong.push(name); }
    if (r.all.mid.length !== on.reduce((n, [, p]) => n + p.length, 0)) wrong.push(`${how}, 1:${scale}: ${r.all.mid.length} middles`);
  }
  ok(!wrong.length, `${rows} rows of battens, ${ends} ends: every batten has its own two ends and its middle, and no row has a middle${wrong.length ? `. Not so: ${wrong.length}, ${wrong.slice(0, 4).join('; ')}` : ''}`);
}
// ---- other things in a row ---------------------------------------------------------------------------------------------------------
const THINGS = {
  'piers of all lengths': row(100, 100, [900, 1500, 1200, 600, 2400, 1100, 900].map(v => site(v, 100)), site(1000, 100)),
  'piers with uneven gaps': row(100, 150, [900, 1500, 1200, 600, 2400, 1100, 900].map(v => site(v, 100)), [820, 1000, 920, 1800].map(v => site(v, 100))),
  'cable tray in 3 m lengths, the last one cut': row(100, 200, [...times(9, 3000), 1730].map(v => site(v, 100)), site(20, 100)),
  'cable tray at 1:200': row(100, 250, [...times(12, 2440), 730].map(v => site(v, 200)), site(50, 200)),
  '1200s and one 600': row(100, 300, [...times(7, 1200), 600].map(v => site(v, 100)), site(600, 100)),
  '1200 and 600 in turn': row(100, 350, [1200, 600, 1200, 600, 1200, 600, 1200, 600].map(v => site(v, 100)), site(450, 100)),
  'wall and pier in turn': row(100, 400, [3000, 600, 3000, 600, 3000, 600, 3000].map(v => site(v, 100)), site(900, 100)),
  'two rows in one line': [...row(100, 450, times(5, 34), 17), ...row(420, 450, times(5, 34), 17)],
  'battens and then a wall': row(100, 500, [...times(6, 1200), 4800].map(v => site(v, 100)), site(600, 100)),
  'battens at an angle': row(1300, 100, times(9, 34), 17, 0.6),
  'battens in a ring': times(12, 0).map((_, i) => { const a = (i * Math.PI) / 6, c = Math.cos(a), s = Math.sin(a); return [1900 + 100 * c + 17 * s, 1000 + 100 * s - 17 * c, 1900 + 100 * c - 17 * s, 1000 + 100 * s + 17 * c]; }),
};
for (const how of ['a path each', 'one path', 'one form']) { const forms = {}, r = await read(await sheet(Object.values(THINGS).map(p => lay(p, how, forms)).join(''), { forms })), wrong = Object.entries(THINGS).filter(([, p]) => lost(r, p)).map(([k, p]) => `${k} (${lost(r, p)} of ${p.length * 3})`); ok(!wrong.length, `${how}: walls, tray and mixed rows keep all their ends${wrong.length ? `. Not so: ${wrong.join('; ')}` : ''}`); }

// ---- lines with dashes ---------------------------------------------------------------------------------------------------------------
const PATTERNS = {        // millimetres on paper: dash, gap, dash, gap …
  hidden: [6.35, 3.175], 'hidden, half': [3.175, 1.5875], 'hidden, twice': [12.7, 6.35], ISO02: [12, 3], '3 and 1.5': [3, 1.5], '2 and 1': [2, 1], '1 and 1': [1, 1], '4 and 2': [4, 2], '6 and 3': [6, 3], '5 and 2': [5, 2], '8 and 3': [8, 3],
  centre: [31.75, 6.35, 6.35, 6.35], 'centre, half': [19.05, 3.175, 3.175, 3.175], '10 2 2 2': [10, 2, 2, 2], '6 1 1 1': [6, 1, 1, 1], ISO08: [24, 3, 6, 3], ISO09: [24, 3, 6, 3, 6, 3],
  'dash dot': [12.7, 6.35, 0, 6.35], 'dash dot, half': [6.35, 3.175, 0, 3.175], ISO04: [24, 3, 0, 3], ISO10: [12, 3, 0, 3], phantom: [31.75, 6.35, 6.35, 6.35, 6.35, 6.35], 'phantom, half': [15.875, 3.175, 3.175, 3.175, 3.175, 3.175], divide: [12.7, 6.35, 0, 6.35, 0, 6.35], 'dash dot dot': [12, 3, 0, 3, 0, 3], border: [12.7, 6.35, 12.7, 6.35, 0, 6.35],
};
/** The strokes of a dashed line as CAD lays them: whole dashes along it, and at both ends the same piece of one. */
function strokes(mm, x, y, len, a) {
  const pat = mm.map(v => v * PT), period = pat.reduce((s, v) => s + v), n = Math.floor(len / period), over = (len + pat[0] - n * period) / 2, out = [], put = (s, e) => out.push([x + s * Math.cos(a), y + s * Math.sin(a), x + e * Math.cos(a), y + e * Math.sin(a)]);
  put(0, over); for (let t = over + pat[1], i = 2; t < len - over - 1e-6; i += 2) { const d = pat[i % pat.length]; put(t, t + d); t += d + pat[(i + 1) % pat.length]; }
  put(len - over, len); return out;
}
for (const how of ['a dash pattern in the PDF', 'a path each', 'one path', 'one form']) {
  const wrong = [];
  for (const [name, mm] of Object.entries(PATTERNS)) {
    const forms = {}, on = []; let s = '';
    for (let i = 0; i < 20; i++) { const len = 300 + rnd() * 700 + 3 * PT * mm.reduce((a, b) => a + b), a = i % 3 ? 0 : 0.3, y = 40 + i * 60; s += how.startsWith('a dash') ? `q [${mm.map(v => f(v * PT)).join(' ')}] 0 d ${stroke([60, y, 60 + len * Math.cos(a), y + len * Math.sin(a)])} S Q\n` : lay(strokes(mm, 60, y, len, a), how, forms); on.push([60, y, 60 + len * Math.cos(a), y + len * Math.sin(a)]); }
    const r = await read(await sheet(s, { forms }));
    if (lost(r, on) || r.all.end.length > 40) wrong.push(`${name}: ${lost(r, on)} points lost, ${r.all.end.length} ends for 20 lines`);
  }
  ok(!wrong.length, `${how}: ${Object.keys(PATTERNS).length} kinds of dashed line, each is one line with two ends and a middle${wrong.length ? `. Not so: ${wrong.join('; ')}` : ''}`);
}
// One long-dashed line by itself is the same on paper as a row of battens. Nobody can tell, so all that is drawn is offered.
{ const p = strokes([6, 3], 100, 300, 612, 0), r = await read(await sheet(lay(p, 'a path each', {}))); ok(r.has('end', 100, 300) && r.has('end', 712, 300), 'a single line of long dashes: its true ends are there, whatever it is taken for'); }

// ---- the lines after a row, and what is painted over -------------------------------------------------------------------------------------
{
  const dashes = times(9, 0).map((_, i) => strokes([6, 3], 60, 40 + i * 30, 317 + i * 43.7, 0)), box = (x, y, w, h) => `1 g ${x} ${y} ${w} ${h} re f 0 g\n`, ring = [100, 900];
  const s = `900 40 m 1000 40 l S\n${dashes.slice(0, 5).map(p => lay(p, 'a path each', {})).join('')}900 100 m 1000 100 l S\n${box(880, 80, 140, 40)}${dashes.slice(5).map(p => lay(p, 'a path each', {})).join('')}920 100 m 980 100 l S\n900 160 m 1000 160 l S\n${box(880, 150, 60, 20)}`;
  const r = await read(await sheet(s));
  ok(dashes.every(p => !lost(r, [[p[0][0], p[0][1], p.at(-1)[2], p.at(-1)[3]]])), 'nine dashed lines among others are nine lines');
  ok(r.caught(900, 40) === S.END && r.caught(1000, 40) === S.END, 'a line before them is where it was');
  ok(!r.has('end', 900, 100) && !r.has('end', 1000, 100) && r.caught(920, 100) === S.END && r.caught(980, 100) === S.END, 'what was painted over is not caught, and what is drawn on top is');
  ok(!r.has('end', 900, 160) && r.has('end', 1000, 160), 'nor is the end that goes under a box after them');
}

// ---- figures with corners, and circles ------------------------------------------------------------------------------------------------------
const ngon = (x, y, r, n) => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * 2 * Math.PI + 0.1), y + r * Math.sin((i / n) * 2 * Math.PI + 0.1)]);
const path = (p, how) => (how === 'one path' ? `${p.map(([x, y], i) => `${f(x)} ${f(y)} ${i ? 'l' : 'm'}`).join(' ')} h S\n` : p.map((q, i) => `${stroke([...q, ...p[(i + 1) % p.length]])} S\n`).join(''));
for (const turn of [0, 90, 180, 270]) for (const how of ['one path', 'a path each']) {
  const FIG = [10, 12, 16].flatMap((n, i) => [15, 40, 120].map((r, j) => [200 + j * 300, 200 + i * 300, r, n])), ROUND = [24, 36, 72, 120].flatMap((n, i) => [8, 40, 120].map((r, j) => [1300 + j * 300, 200 + i * 300, r, n])), shift = turn % 180 ? SHIFT : [0, 0];
  const r = await read(await sheet([...FIG, ...ROUND].map(v => path(ngon(...v), how)).join(''), { turn, shift }), shift), wrong = [];
  for (const v of FIG) { const p = ngon(...v), gone = lost(r, p.map((q, i) => [...q, ...p[(i + 1) % p.length]])); if (gone || !r.has('cen', v[0], v[1])) wrong.push(`${v[3]} sides, ${v[2]} wide: ${gone} lost${r.has('cen', v[0], v[1]) ? '' : ', no centre'}`); }
  for (const v of ROUND) if (!r.has('cen', v[0], v[1], 0.06) || ngon(...v).some(q => r.has('end', ...q))) wrong.push(`${v[3]} short lines, ${v[2]} wide: no circle`);
  ok(!wrong.length, `turned ${turn}, ${how}: a figure of 10, 12 or 16 sides has its corners, middles and centre, a circle of 24 to 120 short lines is a circle${wrong.length ? `. Not so: ${wrong.join('; ')}` : ''}`);
}
{ const cover = '1 g 150 150 100 100 re f 0 g\n', p = path(ngon(200, 200, 40, 12), 'one path'), a = await read(await sheet(p + cover)), b = await read(await sheet(cover + p)); ok(!a.all.cen.length && !a.all.end.length && b.has('cen', 200, 200) && b.all.end.length === 24, 'the centre goes with its figure when that is painted over, and stays when the paint was there first'); }

// ---- in the app: a batten is measured ----------------------------------------------------------------------------------------------------------
{
  const L = site(1200, 100), g = site(600, 100), battens = [200, 260, 320].flatMap(y => row(300, y, times(8, L), g)), COL = ngon(500, 480, 42, 12), y = v => H - v;
  await app.openBytes('battens.pdf', await sheet(battens.map(p => `${stroke(p)} S\n`).join('') + path(COL, 'one path'))); app.setScale(0.0254 / 72 * 100, true); if (app.ui.boxOpen()) app.ui.closeSheet();
  const go = (u, v, s = 1.6) => { const r = app.el.stage; app.viewer.setView({ scale: s }); app.viewer.setView({ tx: r.clientWidth / 2 - u * s, ty: r.clientHeight / 2 - v * s }); };
  const over = (u, v) => { const [a, b] = T.c(u, v); app.el.stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: a + 2, clientY: b - 3, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 0 })); };
  const click = (u, v, dx = 2, dy = -3) => { const s = app.viewer.view.scale; over(u, v); T.tap(u + dx / s, v + dy / s); }, lines = () => app.markups.filter(m => m.type === 'dim');
  app.setTool('dim'); await until(() => app.snap.state === 'on' && app.snap.index); go(500, y(300));
  const [a, b, c] = battens[9], wrong = [];
  over((a + c) / 2, y(b)); await T.wait(40); ok($('snaptip').textContent === 'Midpoint', `over the middle of a batten: "${$('snaptip').textContent}"`);
  for (const i of [0, 3, 7, 8, 12, 23]) { const [x1, y1, x2, y2] = battens[i]; app.markups = []; app.setTool('dim'); click(x1, y(y1)); click(x2, y(y2), -2, 2); const m = lines()[0], says = m && app.shapesOf(m).parts[0].measure; if (says !== '1.20 m') wrong.push(`batten ${i + 1}: ${says}`); }
  ok(!wrong.length, `a 1200 batten in a row measures 1.20 m from end to end${wrong.length ? `. Not so: ${wrong.join('; ')}` : ''}`);
  app.markups = []; app.setTool('dim'); click(battens[2][2], y(200)); await T.wait(20); click(battens[3][0], y(200), 3, 1); { const m = lines()[0], says = m && app.shapesOf(m).parts[0].measure; ok(says === '600 mm', `and the gap between two 600 mm (${says})`); } await T.wait(60); await shot(`${tag}-battens`);
  app.markups = []; app.setTool('dim'); go(500, y(480)); click(COL[0][0], y(COL[0][1])); click(COL[1][0], y(COL[1][1]), -2, 1); { const m = lines()[0], true_ = Math.hypot(COL[0][0] - COL[1][0], COL[0][1] - COL[1][1]) * m.mpp, got = Math.hypot(m.p1.x - m.p2.x, m.p1.y - m.p2.y) * m.mpp; ok(Math.abs(got - true_) < 0.0002, `a side of a twelve-sided column, ${got.toFixed(4)} m of ${true_.toFixed(4)}`); } await T.wait(60); await shot(`${tag}-column`);
}
