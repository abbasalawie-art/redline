// The overlay without the screen: the maths of a place, a picture that has moved, the changed colours, and the page in the PDF with
// its way back. Every drawing in here is invented (overlay-pair.js). Usage: node tests/overlay-test.mjs [out.pdf]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf, loadDoc } from '../app/js/pdf-export.js';
import { matrixOf, times, invert, apply, byPoints, shiftOf, transformOf, overlap, lines } from '../app/js/overlay-fit.js';
import { rewrite, viewOf, addOverlayPages, takeOff } from '../app/js/overlay-pdf.js';
import { carryLabels } from '../app/js/sheets.js';
import { changesOf, CHANGED } from '../app/js/viewer.js';
import { arch, elec } from './overlay-pair.js';

const N = L.PDFName.of, out = process.argv[2];
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not ${b}`);
const latin = b => Buffer.from(b).toString('latin1');

await test('a place: turned in quarters, larger, moved', () => {
  // A sheet of 100 x 60. Its top left corner goes where a quarter turn clockwise takes it.
  const at = (fit, x, y) => { const p = apply(matrixOf(fit, 100, 60), { x, y }); return [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6]; };
  assert.deepEqual(at({ turn: 0, s: 2, dx: 5, dy: 7 }, 10, 20), [25, 47]);
  assert.deepEqual(at({ turn: 1, s: 1, dx: 0, dy: 0 }, 0, 0), [60, 0]); assert.deepEqual(at({ turn: 1, s: 1, dx: 0, dy: 0 }, 0, 60), [0, 0]);
  assert.deepEqual(at({ turn: 2, s: 1, dx: 0, dy: 0 }, 0, 0), [100, 60]); assert.deepEqual(at({ turn: 3, s: 1, dx: 0, dy: 0 }, 100, 0), [0, 0]);
  const m = matrixOf({ turn: 3, s: 1.7, dx: -4, dy: 90 }, 100, 60), i = times(m, invert(m));
  [1, 0, 0, 1, 0, 0].forEach((v, k) => near(i[k], v, 1e-9, 'there and back'));
});
await test('one pair of points moves it, two set size and turn as well', () => {
  const was = [1, 0, 0, 1, 0, 0], one = byPoints([{ from: { x: 10, y: 10 }, to: { x: 40, y: 15 } }], was);
  assert.deepEqual(one.m, [1, 0, 0, 1, 30, 5]);
  // Taps are out by a point: the usual size and the square turn are meant.
  const two = byPoints([{ from: { x: 0, y: 0 }, to: { x: 101, y: 50 } }, { from: { x: 500, y: 0 }, to: { x: 100, y: 1051.2 } }], was);
  near(two.s, 2, 1e-9, 'size'); near(two.angle, Math.PI / 2, 1e-9, 'turn');
  const p = apply(two.m, { x: 250, y: 0 }); near(p.x, 100.5, 0.01); near(p.y, 550.6, 0.01);
  assert.equal(byPoints([{ from: { x: 0, y: 0 }, to: { x: 5, y: 5 } }, { from: { x: 0.2, y: 0 }, to: { x: 5, y: 5 } }], was), null, 'two points in one place say nothing');
  // An odd size stays what the points say.
  near(byPoints([{ from: { x: 0, y: 0 }, to: { x: 0, y: 0 } }, { from: { x: 1000, y: 0 }, to: { x: 1130, y: 0 } }], was).s, 1.13, 1e-9);
});
await test('line work that has moved is found, and a wrong place is told from the right one', () => {
  const S = 256, a = new Float32Array(S * S), b = new Float32Array(S * S);
  const wall = (o, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) o[y * S + x] = 1; };
  for (const [x0, y0, x1, y1] of [[40, 40, 200, 40], [40, 40, 40, 170], [200, 40, 200, 170], [40, 170, 200, 170], [90, 40, 90, 110], [140, 70, 140, 170], [40, 110, 140, 110]]) { wall(a, x0, y0, x1, y1); wall(b, x0 - 13, y0 + 9, x1 - 13, y1 + 9); }
  const r = shiftOf(transformOf(lines(a, S), S), transformOf(lines(b, S), S));
  near(r.dx, 13, 0.1); near(r.dy, -9, 0.1); assert.ok(r.peak > 1.8, `it stands out (${r.peak})`);
  assert.ok(overlap(a, a, S).gain > 2 && overlap(a, b, S).gain < 1.6, 'lines on lines, and lines beside them');
});
await test('what changed: grey, blue and orange, and no more than a point of slack', () => {
  assert.deepEqual(CHANGED, { here: '#0060be', there: '#ce5400' });
  const w = 12, h = 5, mine = new Uint8Array(w * h), other = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { mine[y * w + 1] = other[y * w + 1] = 255; mine[y * w + 4] = 255; other[y * w + 7] = 255; mine[y * w + 9] = 200; other[y * w + 10] = 255; }
  mine[0] = 0; const px = []; changesOf(mine, other, w, h, (d, y, rows) => { px[0] = d; assert.equal(y, 0); assert.equal(rows, h); });
  const at = x => [...px[0].slice((2 * w + x) * 4, (2 * w + x) * 4 + 3)];
  assert.deepEqual(at(0), [255, 255, 255]); assert.deepEqual(at(1), [128, 128, 128]); assert.deepEqual(at(4), [0, 96, 190]); assert.deepEqual(at(7), [206, 84, 0]);
  assert.ok(at(9)[0] === at(9)[2] && at(10)[0] === at(10)[2], 'a point beside it is no change');
  // Pale on both is the same on both, not a change of each.
  const p = new Uint8Array(9).fill(22); changesOf(p, p.slice(), 3, 3, d => assert.ok(d[0] === d[2], 'pale stays grey'));
});
await test('what changed: new on a grey floor too, and a wall drawn thinner or half a dot out is no change', () => {
  const w = 90, h = 60, floor = 27;
  /** A floor, ruled lines; `out` by part of a dot. `more`: a box, a stroke. */
  const sheet = ({ out = 0, more = false, wall = 255, thick = 1 } = {}) => { const o = new Uint8Array(w * h).fill(floor); for (let y = 0; y < h; y++) { for (const x of [10, 30, 50, 70]) for (let t = 0; t <= thick; t++) o[y * w + x + t - (thick >> 1)] = floor + Math.round((wall - floor) * (thick === 1 ? (t ? out : 1 - out) : t && t < thick ? 1 : 0.5)); if (more && y > 20 && y < 40) for (let x = 36; x < 46; x++) o[y * w + x] = 255; if (more && y > 10 && y < 50) o[y * w + 60] = 200; } return o; };
  const colours = (a, b) => { const n = [0, 0]; changesOf(a, b, w, h, d => { for (let i = 0; i < d.length; i += 4) { const v = d[i + 2] - d[i]; if (v >= 40) n[0]++; else if (v <= -40) n[1]++; } }); return n; };
  assert.deepEqual(colours(sheet({ more: true }), sheet()), [190 + 39, 0], 'all of the box and the stroke are blue'); assert.deepEqual(colours(sheet(), sheet({ more: true })), [0, 190 + 39], 'and orange the other way round');
  for (const out of [0.2, 0.5, 0.8]) assert.deepEqual(colours(sheet({ out }), sheet()), [0, 0], `out by ${out} of a dot is no change`);
  assert.deepEqual(colours(sheet({ thick: 5 }), sheet({ thick: 2, wall: 120 })).map(n => n <= 4 * h), [true, true], 'black and thick here, thin and grey there: at most one edge of it');
  const [n, back] = colours(sheet({ more: true, out: 0.5 }), sheet()); assert.ok(n > 150 && !back, `the box is seen as well when the sheets are half a dot out (${n}, ${back})`);
});
await test('what changed, zoomed in: a wall that is grey on one sheet is no floor, however many dots it is wide', () => {
  const w = 160, h = 120, s = 5, blank = () => new Uint8Array(w * h), box = (o, x0, y0, x1, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) o[y * w + x] = v; return o; };
  const at = (a, b, x, y) => { let c; changesOf(a, b, w, h, (d, from, rows) => { if (y >= from && y < from + rows) c = [...d.slice(((y - from) * w + x) * 4, ((y - from) * w + x) * 4 + 3)]; }, s); return c; };
  // Upright, level, and as wide as a wall of 200 mm at 1:100.
  for (const wide of [5, 11, 28]) for (const up of [true, false]) {
    const put = (more, v) => { const a = 60 - (wide >> 1) - more, b = 60 - (wide >> 1) + wide + more; return up ? box(blank(), a, 0, b, h, v) : box(blank(), 0, a, w, b, v); }, thin = put(0, 115), thick = put(4, 255), dots = Array.from({ length: wide }, (_, i) => 60 - (wide >> 1) + i);
    for (const i of dots) for (const [a, b] of [[thin, thick], [thick, thin]]) { const [r, , c] = at(a, b, up ? i : 40, up ? 50 : i); assert.equal(r, c, `${wide} dots wide, ${up ? 'upright' : 'level'}: ${i} is grey`); }
  }
  // A new line across a grey room is new from one side of it to the other.
  const room = () => box(blank(), 20, 10, 140, 110, 115), line = box(room(), 78, 0, 83, h, 255); for (let y = 0; y < h; y += 7) assert.deepEqual(at(line, room(), 80, y), [0, 96, 190], `at ${y}`);
});
await test('only the colours of a content stream change', () => {
  const src = Buffer.from('q 1 0 0 RG 0.5 g (a \\) 1 1 0 rg) 0 0 1 rg <4142> Tj /P1 gs % 1 0 0 rg\nBI /W 2 ID xx1 0 0 rgxx EI 0 0 0 1 k f Q'), seen = [];
  const put = rewrite(new Uint8Array(src), (op, a) => { seen.push(op); return op === 'RG' ? '9 9 9 RG' : null; });
  assert.equal(latin(put), src.toString().replace('1 0 0 RG', '9 9 9 RG'));
  assert.deepEqual(seen.filter(o => ['g', 'k', 'rg', 'BI'].includes(o)), ['g', 'rg', 'BI', 'k'], 'nothing in strings, notes and pictures is taken for a colour');
});

const base = await elec(L), over = await arch(L), font = makeFont(L);
const A = { type: 'rect', id: 'r1', page: 1, rect: { x: 300, y: 300, w: 200, h: 100 }, color: '#e11d2a', width: 2, opacity: 1 };
/** The electrical drawing with the plan of the architect over sheets 2 and 3. */
async function laid({ labels = null, bytes = base, extra = null } = {}) {
  const pdf = await loadDoc(L, await exportPdf(L, bytes, [A], { font, author: 'Test' })), src = await loadDoc(L, over), more = extra && await loadDoc(L, extra);
  const layer = (i, m) => ({ id: 'a', page: src.getPage(i), m, colour: '#ce5400', fade: 0.8, name: 'Overlay: Architect' });
  const got = addOverlayPages(L, pdf, [
    { index: 1, pale: 1, layers: [layer(0, [2, 0, 0, 2, -150, 10]), ...(more ? [{ ...layer(0, [2, 0, 0, 2, -194, -18]), id: 'b', page: more.getPage(0), colour: null, name: 'Overlay: Next issue' }] : [])] },
    { index: 2, pale: 0.5, layers: [layer(1, [2, 0, 0, 2, -150, 10])] },
  ]);
  carryLabels(L, pdf, labels, got.to);
  return { bytes: await pdf.save(), ...got };
}
const all = d => [...d.context.enumerateIndirectObjects()], ocgs = d => { const p = d.catalog.lookup(N('OCProperties')); return p ? p.lookup(N('OCGs')).asArray().map(r => d.context.lookup(r)) : []; };
await test('in the PDF: a page more behind each sheet, one layer for each overlay, nothing turned into a picture', async () => {
  const { bytes, left } = await laid({ extra: await arch(L, { changed: true, move: [22, -14] }) }), d = await L.PDFDocument.load(bytes);
  if (out) fs.writeFileSync(out, bytes);
  assert.equal(d.getPageCount(), 5); assert.deepEqual(left, { shadings: 0, pictures: 0, spaces: 0 });
  assert.deepEqual(ocgs(d).map(o => o.lookup(N('Name')).decodeText()), ['Overlay: Architect', 'Overlay: Next issue'], 'two overlays on two sheets are two layers');
  const p = d.getPage(2), forms = p.node.Resources().lookup(N('XObject')), form = forms.lookup(N('RedlineOver0')), text = latin(L.decodePDFRawStream(form).decode());
  assert.ok(!/\d (RG|rg)\b/.test(text.replace(/[\d.]+ [\d.]+ [\d.]+ (RG|rg)/g, '')) && /0\.808 0\.329 0 RG/.test(text) && !/^0 0 0 (rg|RG)/m.test(text), 'black lines are in the colour of the overlay');
  assert.match(latin(L.decodePDFRawStream(forms.lookup(N('RedlineOver1'))).decode()), /0 0 0 RG/, 'its own colours stay');
  const refs = i => d.getPage(i).node.lookup(N('Contents')).asArray().map(String), sheet = refs(1);
  assert.ok(sheet.some(r => refs(2).includes(r)), 'the drawing under it is not in the file twice');
  assert.ok(forms.keys().some(k => /^\/RedlineM/.test(String(k))), 'the markup on the sheet is on this one too');
  assert.equal(d.getPage(2).node.Annots(), undefined, 'as it looks, not as a markup');
});
await test('opened in Redline again the pages are off, and nothing of them is left', async () => {
  const plain = await exportPdf(L, base, [A], { font, author: 'Test' }), { bytes } = await laid(), back = await importPdf(L, bytes), was = await importPdf(L, plain), d = await L.PDFDocument.load(back.baseBytes), e = await L.PDFDocument.load(was.baseBytes);
  assert.equal(d.getPageCount(), 3); assert.equal(ocgs(d).length, 0); assert.ok(!d.catalog.get(N('OCProperties')));
  assert.deepEqual(back.markups, was.markups); assert.equal(back.markups[0].page, 1);
  assert.ok(Math.abs(back.baseBytes.length - was.baseBytes.length) < 400, `${back.baseBytes.length} bytes, without it ${was.baseBytes.length}`);
  assert.equal(all(d).length, all(e).length, 'no more objects than without');
});
await test('what somebody has written on such a page belongs to the sheet', async () => {
  const pdf = await L.PDFDocument.load((await laid()).bytes), page = pdf.getPage(2), c = pdf.context;
  page.node.set(N('Annots'), c.obj([c.register(c.obj({ Type: 'Annot', Subtype: 'Square', Rect: [10, 10, 60, 60], C: [1, 0, 0], NM: L.PDFString.of('x1') }))]));
  const back = await importPdf(L, await pdf.save()), d = await L.PDFDocument.load(back.baseBytes);
  assert.equal(d.getPageCount(), 3, 'the page is no sheet of the drawing'); assert.equal(ocgs(d).length, 0); assert.equal(back.foreign.markups.length, 1); assert.equal(back.foreign.markups[0].page, 1, 'the markup is on the sheet, where it was on the page');
  assert.equal(d.getPage(1).node.Annots().size(), 1); assert.equal(String(d.getPage(1).node.Annots().lookup(0).get(N('P'))), String(d.getPage(1).ref));
});
await test('taken out of the file without its sheet, the page is all there is and stays: a page like any other from then on', async () => {
  const from = await L.PDFDocument.load((await laid()).bytes), alone = await L.PDFDocument.create(), [p] = await alone.copyPages(from, [2]); alone.addPage(p);
  const back = await importPdf(L, await alone.save()), d = await L.PDFDocument.load(back.baseBytes); assert.equal(d.getPageCount(), 1);
  const again = await L.PDFDocument.load(await exportPdf(L, back.baseBytes, back.markups, { font, registry: back.foreign.registry })); assert.ok(!again.getPages().some(x => x.node.get(N('RedlineOver'))), 'it is not marked any more');
});
await test('the numbers of the sheets stay with them, there and back', async () => {
  const d = await L.PDFDocument.load(base), c = d.context, nums = ['COVER', 'E101', 'E102'].flatMap((t, i) => [i, c.obj({ P: L.PDFHexString.fromText(t) })]);
  d.catalog.set(N('PageLabels'), c.obj({ Nums: nums }));
  const from = await d.save(), read = p => { const a = p.catalog.lookup(N('PageLabels')).lookup(N('Nums')), o = {}; for (let i = 0; i < a.size(); i += 2) { const t = a.lookup(i + 1).lookup(N('P')); o[a.lookup(i).asNumber()] = t ? t.decodeText() : null; } return o; };
  const { bytes } = await laid({ bytes: from, labels: ['COVER', 'E101', 'E102'] }), there = await L.PDFDocument.load(bytes);
  assert.deepEqual(read(there), { 0: 'COVER', 1: 'E101', 2: null, 3: 'E102', 4: null });
  const home = await L.PDFDocument.load((await importPdf(L, bytes)).baseBytes);
  assert.deepEqual(read(home), { 0: 'COVER', 1: 'E101', 2: 'E102' }); assert.ok(!home.catalog.get(N('RedlineLabels')));
});
await test('a PDF with layers of its own keeps those', async () => {
  const d = await L.PDFDocument.load(base), c = d.context, ref = c.register(c.obj({ Type: 'OCG', Name: L.PDFString.of('E-LITE') }));
  d.catalog.set(N('OCProperties'), c.obj({ OCGs: [ref], D: { Order: [ref], ON: [ref] } }));
  const { bytes } = await laid({ bytes: await d.save() }), back = await L.PDFDocument.load((await importPdf(L, bytes)).baseBytes);
  assert.equal(ocgs(await L.PDFDocument.load(bytes)).length, 2); assert.deepEqual(ocgs(back).map(o => o.lookup(N('Name')).decodeText()), ['E-LITE']);
  assert.equal(back.catalog.lookup(N('OCProperties')).lookup(N('D')).lookup(N('Order')).size(), 1);
});
await test('a file without them is not touched', async () => {
  const d = await L.PDFDocument.load(base); assert.equal(takeOff(L, d), false);
  assert.equal((await importPdf(L, base)).baseBytes, base);
});
await test('where a turned page has its points', async () => {
  const d = await L.PDFDocument.load(over), m = viewOf(d.getPage(0)), p = apply(m, { x: 842, y: 0 });          // stored: right and at the bottom; shown: left at the bottom
  near(p.x, 0, 1e-9); near(p.y, 842, 1e-9);
});
console.log(`${n} checks, all good`);
