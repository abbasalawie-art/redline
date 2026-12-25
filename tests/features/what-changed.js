// What changed: what is new or gone is seen on any ground, also a figure that is another one, and what both sheets have stays grey, also when
// they are out by half a dot. "As before" is the way 0.7.0 did it: the plain difference, which saw all of it and coloured every line that was
// out by a hair. The drawings are invented.
//   node tests/drive.mjs tests/features/what-changed.js [--size 1680x950 | --ipad | --phone] [--dark]
const V = await import('/js/viewer.js'), store = await import('/js/store.js'), { PDFDocument, StandardFonts, rgb, grayscale } = app.PDFLib, $ = id => document.getElementById(id), ov = app.overlay, W = 842, H = 595;
const until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(80); };
const GROUNDS = { 'white paper': null, 'light grey': [229, 229, 229], 'middle grey': [128, 128, 128], green: [204, 240, 204], yellow: [255, 240, 120], hatching: 'hatch' };
const FIGURES = [['10A', '16A'], ['1500', '1600'], ['C32', 'C20'], ['P1', 'P2'], ['3.8', '3.3'], ['100', '180']], SIZES = [5, 7, 10];
/** What is new on each ground, by its place there (x, y from the lower left): a board, its words, a red wire. */
const NEW = { 'a black box': [6, 110, 24, 30], words: [7, 78, 45, 10], 'a red line': [5, 58, 90, 4] };
/** `news`: with what is new, and the other figures. */
const made = async (news, { pale = false } = {}) => {
  const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([W, H]), K = rgb(0, 0, 0);
  Object.values(GROUNDS).forEach((c, i) => {
    const x = 20 + i * 134, y = 400;
    if (Array.isArray(c)) p.drawRectangle({ x, y, width: 105, height: 170, color: rgb(...c.map(v => v / 255)) });
    if (c === 'hatch') for (let k = 0; k < 42; k++) p.drawLine({ start: { x, y: y + k * 4 + 1 }, end: { x: x + 105, y: y + k * 4 + 4 }, thickness: 0.25, color: grayscale(0.4) });
    p.drawText('ROOM', { x: x + 5.3, y: y + 155.2, size: 7, font: f, color: K }); p.drawLine({ start: { x: x + 40, y: y + 100 }, end: { x: x + 40, y: y + 168 }, thickness: 0.5, color: K });
    if (!news) return;
    p.drawRectangle({ x: x + 6.2, y: y + 110.3, width: 24, height: 30, color: K }); p.drawText('MSB 32A', { x: x + 8, y: y + 80, size: 7, font: f, color: K });
    p.drawLine({ start: { x: x + 5, y: y + 60 }, end: { x: x + 95, y: y + 60.6 }, thickness: 0.7, color: rgb(1, 0, 0) });
  });
  SIZES.forEach((z, r) => FIGURES.forEach((t, i) => { const x = 30 + i * 125, y = 350 - r * 40; p.drawText(t[news ? 1 : 0], { x: x + 0.37 * i, y: y + 0.21 * i, size: z, font: f, color: K }); p.drawText('m of cable', { x: x + 40, y, size: z, font: f, color: K }); }));
  for (let k = 0; k < 40; k++) p.drawLine({ start: { x: 40 + k * 18, y: 30 }, end: { x: 40 + k * 18 + (k - 20) * 2, y: 200 }, thickness: [0.1, 0.25, 0.5, 1, 2][k % 5], color: K });          // on both
  if (pale && news) p.drawLine({ start: { x: 700, y: 215 }, end: { x: 820, y: 215 }, thickness: 0.5, color: grayscale(0.8) });
  return pdf.save();
};
const NOW = await made(true, { pale: true }), WAS = await made(false), page = async b => (await app.loadPdfjs(b.slice())).getPage(1), now = await page(NOW), was = await page(WAS);
/** How dark each dot of a sheet is at a scale, `out` dots beside its place. */
const ink = async (p, s, out = [0, 0]) => { const c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(H * s); const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p.render({ canvas: c, canvasContext: x, viewport: p.getViewport({ scale: s, offsetX: out[0], offsetY: out[1] }) }).promise; return V.inkOf(x, c.width, c.height); };
const mix = (a, b, w, h, s) => { const o = new Uint8ClampedArray(w * h * 4); V.changesOf(a, b, w, h, (d, y) => o.set(d, y * w * 4), s); return o; };
/** As 0.7.0 mixed them. */
const before = (a, b, w, h) => { const o = new Uint8ClampedArray(w * h * 4).fill(255); for (let j = 0, i = 0; j < w * h; j++, i += 4) { if (a[j] < 20 && b[j] < 20) continue; const both = Math.min(a[j], b[j]), n = a[j] - both, g = b[j] - both; o[i] = 255 - both * 0.5 - n * 0.86 - g * 0.12; o[i + 1] = 255 - both * 0.5 - n * 0.62 - g * 0.86; o[i + 2] = 255 - both * 0.5 - n * 0.06 - g * 0.86; } return o; };
/** Dots with a colour that is seen, blue and orange (red before), in a part of the sheet: x, y of its lower left corner, width, height. */
const dots = (o, s, [x, y, bw, bh]) => { const w = Math.round(W * s), n = [0, 0]; for (let v = Math.floor((H - y - bh) * s); v < Math.ceil((H - y) * s); v++) for (let u = Math.floor(x * s); u < Math.ceil((x + bw) * s); u++) { const i = (v * w + u) * 4, d = o[i + 2] - o[i]; if (d >= 40) n[0]++; else if (d <= -40) n[1]++; } return n; };

for (const [s, name] of [[96 / 72, '100 %'], [2, '150 %'], [4, '300 %']]) {
  const w = Math.round(W * s), h = Math.round(H * s), a = await ink(now, s), b = await ink(was, s), o = mix(a, b, w, h), old = before(a, b, w, h), less = [];
  Object.keys(GROUNDS).forEach((g, i) => Object.entries(NEW).forEach(([what, [x, y, bw, bh]]) => { const box = [20 + i * 134 + x, 400 + y, bw, bh], [n, back] = dots(o, s, box), [m] = dots(old, s, box); if (n < m || back) less.push(`${what} on ${g}: ${n} of ${m}`); }));
  ok(!less.length, `${name}: a new box, words and a red line are blue on every ground${less.length ? ` (${less.join(', ')})` : ''}`);
  const few = []; let seen = 0;
  SIZES.forEach((z, r) => FIGURES.forEach((t, i) => { const box = [28 + i * 125, 346 - r * 40, 38, 18], n = dots(o, s, box), m = dots(old, s, box); seen += n[0] + n[1]; if (n[0] < m[0] || n[1] < m[1]) few.push(`${t.join(' to ')} in ${z} pt: ${n.join(' and ')}, before ${m.join(' and ')}`); }));
  ok(!few.length && seen > 0, `${name}: another figure in 5, 7 or 10 pt has at least as many coloured dots as in 0.7.0${few.length ? ` (${few.join('; ')})` : ''}`);
  const same = await ink(was, s); ok(dots(mix(same, b, w, h), s, [0, 0, W, H]).join() === '0,0', `${name}: the same sheet twice is grey`);
  for (const by of [[0.12, 0.07], [0.5, 0.3], [0.3, 0], [1, 0.6]]) { const n = dots(mix(b, await ink(was, s, by), w, h), s, [2, 2, W - 4, H - 4]), all = b.reduce((k, v) => k + (v > 40), 0); ok(n[0] + n[1] < all * 0.01, `${name}: out by ${by.join(' and ')} dots it stays grey (${n[0] + n[1]} of ${all} dots are coloured, in 0.7.0 ${dots(before(b, await ink(was, s, by), w, h), s, [2, 2, W - 4, H - 4]).reduce((x, y) => x + y)})`); }
  if (s >= 2) { const x = Math.round(760 * s), y = Math.round((H - 215) * s); let best = 0; for (let v = y - 2; v <= y + 2; v++) best = Math.max(best, o[(v * w + x) * 4 + 2] - o[(v * w + x) * 4]); ok(best >= 40, `${name}: a pale new line can be seen (${best})`); }
}

// A hatched ceiling, looked at as a whole. Fittings are new, gone or moved by 12 points, some of them beside hatching that is another one: that is a change,
// not a sheet that lies badly, and nothing of it may be grey that was coloured in 0.7.0.
{ const CW = 1684, CH = 1190, RW = 246, RH = 340, boxes = [];
  const ceiling = async (news, { heavy = 1 } = {}) => {
    const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([CW, CH]), K = rgb(0, 0, 0), line = (x, y, u, v, t, c = K) => p.drawLine({ start: { x, y }, end: { x: u, y: v }, thickness: t * heavy, color: c });
    const hatch = (x, y, w, h, step, t, c) => { for (let d = -h; d < w; d += step) { const a = Math.max(0, d), b = Math.min(w, d + h); line(x + a, y + a - d, x + b, y + b - d, t, c); } };
    for (let n = 0; n < 18; n++) {
      const x = 40 + (n % 6) * 270, y = 40 + Math.floor(n / 6) * 380, big = n % 3 === 0;
      for (const o of [0, 5]) { line(x - o, y - o, x + RW + o, y - o, 0.7); line(x - o, y + RH + o, x + RW + o, y + RH + o, 0.7); line(x - o, y - o, x - o, y + RH + o, 0.7); line(x + RW + o, y - o, x + RW + o, y + RH + o, 0.7); }
      hatch(x, y, RW, RH, 5, 0.35, grayscale(0.35)); if (big && news) hatch(x + 60, y + 60, 120, 120, 3.5, 0.5, K);
      for (let i = 0; i < 30; i++) {
        const u = x + 24 + (i % 5) * 46, v = y + 26 + Math.floor(i / 5) * 56, how = (i * 7 + n * 5) % 6, put = a => { if (i % 3 === 0) p.drawCircle({ x: a, y: v, size: 3, color: K }); else if (i % 3 === 1) p.drawCircle({ x: a, y: v, size: 4.5, borderWidth: 0.7 * heavy, borderColor: K }); else p.drawText(`L${i}`, { x: a - 5, y: v - 3, size: 7, font: f, color: K }); };
        if (how > 2 || (how === 0 && news) || (how === 1 && !news)) put(u); if (how === 2) put(news ? u + 12 : u);
        if (news && how < 3 && heavy === 1) for (const a of how === 2 ? [u, u + 12] : [u]) boxes.push([big, a - 6, v - 5, 12, 10]);
      }
    }
    return page(await pdf.save());
  };
  const here = await ceiling(true), there = await ceiling(false), heavy = await ceiling(false, { heavy: 1.6 }), draw = async (p, s, out = 0) => { const c = document.createElement('canvas'); c.width = Math.round(CW * s); c.height = Math.round(CH * s); const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p.render({ canvas: c, canvasContext: x, viewport: p.getViewport({ scale: s, offsetX: out, offsetY: out * 0.6 }) }).promise; return V.inkOf(x, c.width, c.height); };
  for (const pct of [44, 60, 75]) {
    const s = (pct / 100) * (96 / 72), w = Math.round(CW * s), h = Math.round(CH * s), a = await draw(here, s), b = await draw(there, s), old = before(a, b, w, h);
    const many = (o, [, x, y, bw, bh]) => { let n = 0; for (let v = Math.floor((CH - y - bh) * s); v < (CH - y) * s; v++) for (let u = Math.floor(x * s); u < (x + bw) * s; u++) { const i = (v * w + u) * 4; if (Math.abs(o[i + 2] - o[i]) >= 40) n++; } return n; }, was = boxes.map(q => many(old, q)), seen = (o, least = 0.8) => [true, false].map(big => boxes.reduce((k, q, i) => k + (q[0] === big && was[i] > 0 && many(o, q) >= was[i] * least), 0)), all = [true, false].map(big => boxes.reduce((k, q, i) => k + (q[0] === big && was[i] > 0), 0));
    const got = seen(mix(a, b, w, h)); ok(got.join() === all.join() && all[0] > 50, `${pct} %: a hatched ceiling, every fitting that changed is coloured (${got[0]} of ${all[0]} beside another hatch, ${got[1]} of ${all[1]} elsewhere)`);
    const thick = seen(mix(a, await draw(heavy, s), w, h)); ok(thick[0] + thick[1] >= 0.9 * (all[0] + all[1]), `${pct} %: also when the old issue has heavier lines (${thick.join(' and ')})`);
    const beside = seen(mix(a, await draw(there, s, 0.1 * s), w, h), 0.5); ok(beside[0] + beside[1] >= 0.85 * (all[0] + all[1]), `${pct} %: also when it lies a tenth of a point off (${beside.join(' and ')})`);
  } }

// The plan under the services is often screened: its walls are grey there, and thin, and black on the architect's sheet. That is no change, and what did
// change is coloured all the same. Nor may something new be taken for it that was laid exactly on a line both have, a fitting on a ceiling grid.
{ const CW = 1400, CH = 1000, STEP = 17, at = (x, y) => [60 + x * STEP, 60 + y * STEP];
  const plan = async ({ news = false, wall = 0, thick = 0.9, only = false } = {}) => {
    const pdf = await PDFDocument.create(), f = await pdf.embedFont(StandardFonts.Helvetica), p = pdf.addPage([CW, CH]), K = rgb(0, 0, 0), line = (x, y, u, v, t, c = K) => p.drawLine({ start: { x, y }, end: { x: u, y: v }, thickness: t, color: c });
    for (const x of [40, 300, 610, 1000, 1360]) for (const o of [0, 5]) line(x + o, 40, x + o, 965, thick, grayscale(wall)); for (const y of [40, 480, 700, 960]) for (const o of [0, 5]) line(40, y + o, 1365, y + o, thick, grayscale(wall)); if (only) return page(await pdf.save());
    for (let i = 0; i <= 14; i++) line(at(i, 0)[0], 60, at(i, 0)[0], 468, 0.25, grayscale(0.55)); for (let i = 0; i <= 24; i++) line(60, at(0, i)[1], 298, at(0, i)[1], 0.25, grayscale(0.55));          // a ceiling grid
    for (const [x, w] of [[318, 280], [628, 360], [1018, 330]]) for (let d = -430; d < w; d += 5) { const a = Math.max(0, d), b = Math.min(w, d + 430); line(x + a, 48 + a - d, x + b, 48 + b - d, 0.25, grayscale(0.45)); }
    if (news) for (const [x, y, w, h] of LAID) { const [u, v] = at(x, y); for (const e of [[u, v, u + w * STEP, v], [u, v + h * STEP, u + w * STEP, v + h * STEP], [u, v, u, v + h * STEP], [u + w * STEP, v, u + w * STEP, v + h * STEP]]) line(...e, 0.5); }
    for (let i = 0; i < 24; i++) { const x = 340 + (i % 8) * 125, y = 90 + Math.floor(i / 8) * 130; if (i % 3 !== 1 || news) p.drawRectangle({ x, y, width: 24, height: 6, borderWidth: 0.5, borderColor: K }); p.drawText(i % 4 === 1 && news ? '16A' : '10A', { x, y: y + 20, size: 7, font: f, color: K }); p.drawText('OFFICE', { x: 60 + i * 50, y: 800, size: 7, font: f, color: K }); }
    return page(await pdf.save());
  }, LAID = [[1, 2, 2, 1], [6, 2, 4, 2], [2, 6, 1, 4], [5, 8, 8, 1], [1, 14, 12, 6]];
  const new1 = await plan({ news: true }), same = await plan(), walls = await plan({ only: true }), draw = async (p, s) => { const c = document.createElement('canvas'); c.width = Math.round(CW * s); c.height = Math.round(CH * s); const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p.render({ canvas: c, canvasContext: x, viewport: p.getViewport({ scale: s }) }).promise; return V.inkOf(x, c.width, c.height); };
  const grey = await plan({ wall: 0.5 }); for (const [what, old] of [['walls in mid grey', grey], ['thin ones in light grey', await plan({ wall: 0.7, thick: 0.35 })]]) for (const pct of [33, 60, 100, 200]) {
    const s = (pct / 100) * (96 / 72), w = Math.round(CW * s), h = Math.round(CH * s), a = await draw(new1, s), z = await draw(same, s), b = await draw(old, s), m = await draw(walls, s), o = mix(a, b, w, h, s), e = mix(a, z, w, h, s), n = { wall: 0, grey: 0, news: 0, seen: 0 }, seen = (o, i) => Math.abs(o[i + 2] - o[i]) >= 40;
    for (let j = 0, i = 0; j < w * h; j++, i += 4) if (Math.abs(a[j] - z[j]) > 50) { n.news++; if (seen(e, i)) n.seen++; } else if (m[j] > 60) { n.wall++; if (!seen(o, i)) n.grey++; }
    ok(n.grey >= n.wall * (pct < 50 ? 0.85 : 0.95), `${pct} %, ${what}: the walls stay grey (${n.grey} of ${n.wall} dots)`); if (old === grey) ok(n.seen >= n.news * 0.99 && n.news > 500, `${pct} %, walls equal: what is new is coloured, also on the lines of a ceiling grid (${n.seen} of ${n.news})`);
  } }

// Through the app: the new issue is open, the one before lies over it.
for (const d of await store.listDocs()) await app.removeStored(d.id);
T.snaps(false); await app.openBytes('Issue B.pdf', NOW.slice()); await ready(); await ov.add('Issue A.pdf', WAS.slice(), { mode: 'changes' }); await ov.idle(); await until(() => app.viewer.comparing); await ready();
const at = ov.placeOf(ov.layers()[0]), dark = app.darkSheet.on; ok(at.s === 1 && Math.abs(at.dx) < 0.02 && Math.abs(at.dy) < 0.02, `the two issues lie on each other (${at.dx}, ${at.dy})`);
/** The colour on the screen at a point of the sheet. */
const seen = async (x, y) => {
  const s = 3, st = app.el.stage, c = app.el.detail; app.viewer.setView({ scale: s, tx: st.clientWidth / 2 - x * s, ty: st.clientHeight / 2 - (H - y) * s }, { settle: true }); let got = null;
  await until(() => { const r = c.getBoundingClientRect(), [u, v] = T.c(x, H - y); if (!r.width || c.style.display === 'none' || u < r.left || u > r.right || app.viewer.busy) return false; const f = c.width / r.width; got = [...c.getContext('2d').getImageData(Math.round((u - r.left) * f), Math.round((v - r.top) * f), 1, 1).data].slice(0, 3); return got[2] > got[0] + 80; }, 5000); return got;
};
for (const [i, g] of Object.keys(GROUNDS).entries()) { const c = await seen(20 + i * 134 + 18, 525); ok(c && c[2] > c[0] + 80, `on the screen the new board on ${g} is blue (${c})`); }
// While it is being worked out it says so: the plain drawing beside the two colours would read as "nothing has changed".
{ const bar = $('overbar'), shown = e => !!e && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0, key = () => [...bar.querySelectorAll('.over-key > span')], wait = () => (bar.querySelector('.over-key > b') || {}).textContent || '';
  app.viewer.fit(); await ready(); ok(key().length === 2 && key().every(shown) && !wait(), 'in colour: the key says what they are'); ov.setMode(null); await until(() => !app.viewer.comparing); await ready();
  // The other sheet takes a second to come, as a dense one does.
  const slow = await ov.pdfOf(ov.layers()[0]), get = slow.getPage; slow.getPage = async function (...a) { await T.wait(1000); return get.apply(this, a); };
  const put = CanvasRenderingContext2D.prototype.putImageData; let coloured = 0; CanvasRenderingContext2D.prototype.putImageData = function (...a) { coloured++; return put.apply(this, a); };
  const seg = bar.querySelector('[data-key="What changed"]'), x0 = seg.getBoundingClientRect().left; seg.click(); await until(() => bar.querySelector('.over-key'), 2000); ok(!coloured && wait() === 'Comparing…' && !key().some(shown), `not in colour yet: "${wait()}" and no key`); await shot(`what-changed-waits-${app.look.name}`); const x1 = bar.querySelector('[data-key="What changed"]').getBoundingClientRect().left;
  await until(() => !wait()); ok(coloured > 0 && key().every(shown) && !app.el.layer.classList.contains('loading'), 'the key comes with the colours'); CanvasRenderingContext2D.prototype.putImageData = put; slow.getPage = get; ok(Math.abs(bar.querySelector('[data-key="What changed"]').getBoundingClientRect().left - x1) < 1, `and nothing moves under the pointer (${x0}, ${x1})`);
  // A page of it that cannot be drawn: the drawing stays in view, and the bar says why there is no colour.
  ov.setMode(null); await until(() => !app.viewer.comparing); await ready(); const { warn } = console; console.warn = () => {}; slow.getPage = async n => { const p = await get.call(slow, n); return new Proxy(p, { get: (o, k) => (k === 'render' ? () => ({ promise: Promise.reject(new Error('broken')), cancel() {} }) : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); };
  ov.setMode('changes'); await until(() => /would not open/.test(bar.textContent)); await ready(); slow.getPage = get; console.warn = warn; ok(/would not open/.test(bar.textContent) && !/Comparing/.test(bar.textContent), `a page that cannot be drawn: "${bar.querySelector('.over-said').textContent}"`);
  delete ov.layers()[0].lost; ov.setMode(null); await ready(); }
ov.setMode('changes'); await until(() => app.viewer.comparing); await ready();
app.viewer.fit(); await ready(); await T.wait(500); await shot(`what-changed-${app.look.name}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`);
for (const d of await store.listDocs()) await app.removeStored(d.id);
