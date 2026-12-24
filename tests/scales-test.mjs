// Reading the scale of a drawing: the PDF's own views, and the words in the title block. Usage: node tests/scales-test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { readScales, scalesFrom, snapRatio, unitMetres, viewAt, distinct, paperOf, ratiosIn, findPrinted, ratiosHere, asDrawn, agrees, shxItems, lengthIn } from '../app/js/scales.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const { PDFDocument, PDFName, PDFString, PDFHexString } = PDFLib;
const MPP = 0.0254 / 72, MM = 25.4 / 72, W = 2384, H = 1684;
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${what || ''} ${a} is not ${b}`);

/** One page with the given /VP. Each view: { box, c, u } or raw objects. */
async function pageWith(vps, { size = [W, H], userUnit } = {}) {
  const pdf = await PDFDocument.create(), page = pdf.addPage(size), ctx = pdf.context;
  if (vps !== undefined) page.node.set(PDFName.of('VP'), ctx.obj(Array.isArray(vps) ? vps.map(v => (v && v.box ? { Type: 'Viewport', BBox: v.box, Measure: { Type: 'Measure', Subtype: 'RL', X: [{ U: v.u === undefined ? PDFString.of(' ') : v.u === null ? null : v.u.hex ? PDFHexString.fromText(v.u.hex) : PDFString.of(v.u), C: v.c }] } } : v)) : vps));
  if (userUnit) page.node.set(PDFName.of('UserUnit'), ctx.obj(userUnit));
  return PDFDocument.load(await pdf.save());
}
const scales = async (...a) => readScales(PDFLib, await pageWith(...a))[0];
const sheet = { box: [0, 0, W, H], c: MM }, box = [80, 420, 1500, 1600];

await test('snapping to usual ratios', () => {
  assert.equal(snapRatio(100.006), 100); assert.equal(snapRatio(99.1), 100); assert.equal(snapRatio(103), 103); assert.equal(snapRatio(0.999), 1);
  for (const bad of [0, -100, NaN, Infinity, undefined, null, '100']) assert.equal(snapRatio(bad), null);
});
await test('units', () => {
  assert.equal(unitMetres(' '), 0); assert.equal(unitMetres(undefined), 0); assert.equal(unitMetres('mm'), 0.001); assert.equal(unitMetres(' M '), 1);
  assert.equal(unitMetres("ft' in\""), 0.3048); assert.equal(unitMetres('in.'), 0.0254); assert.equal(unitMetres('"'), 0.0254); assert.equal(unitMetres('parsecs'), null);
});
await test('the test drawing: 1:100 and 1:20, 1:50, and metres at 1:200 on a turned page', async () => {
  const s = readScales(PDFLib, await PDFDocument.load(fs.readFileSync(path.join(here, 'test-features.pdf'))));
  assert.deepEqual(s.map(p => p.map(v => v.ratio)), [[100, 20], [50], [200]]);
  assert.deepEqual(s[0][0].box, [80, 420, 1500, 1600]);
  close(s[2][0].mpp, 200 * MPP);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});
await test('AutoCAD: rounded figures, corners in any order, the sheet left out', async () => {
  assert.deepEqual(await scales([sheet, { box: [1500, 1600, 80, 420], c: 35.28 }]), [{ box, mpp: 100 * MPP, ratio: 100 }]);
  assert.equal(await scales([sheet]), null);
  assert.deepEqual((await scales([{ box: [0, 0, W, H], c: 100 * MM }])).map(v => v.ratio), [100], 'a plot straight from model space fills the page');
  assert.deepEqual((await scales([{ ...sheet, c: 2 * MM }, { box, c: 200 * MM }])).map(v => v.ratio), [200], 'an A1 layout printed on A3');
  assert.deepEqual((await scales([sheet, { box: [100, 100, 400, 300], c: MM }])).map(v => v.ratio), [1], 'a small view at 1:1 is a real one');
  const odd = await scales([sheet, { box, c: 103.1 * MM }]);
  close(odd[0].ratio, 103.1); close(odd[0].mpp, 103.1 * MPP);
});
await test('drawings in metres', async () => {
  const m = r => ({ box, c: r * MM / 1000 });
  assert.deepEqual((await scales([sheet, m(100), m(500), m(1000), m(50)])).map(v => v.ratio), [100, 500, 1000, 50]);
  assert.deepEqual((await scales([sheet, { box, c: 100 * MM }, { box, c: 5 * MM }])).map(v => v.ratio), [100, 5], 'millimetres stay as they are');
});
await test('Revu: real units', async () => {
  const at = async (c, u) => (await scales([{ box: [0, 0, W, H], c, u }]))[0].ratio;
  assert.equal(await at(100 * MM / 1000, 'm'), 100); assert.equal(await at(100 * MM, 'mm'), 100); assert.equal(await at(50 * MM / 10, 'cm'), 50);
  assert.equal(await at(20 * MM / 304.8, 'ft'), 20); assert.equal(await at(20 / 72, 'in'), 20); assert.equal(await at(100 * MM / 1000, { hex: 'm' }), 100);
  assert.equal(await scales([{ box, c: 1, u: 'widgets' }]), null);
});
await test('a page in bigger units', async () => {
  assert.deepEqual((await scales([{ box: [10, 10, 500, 500], c: 2 * 100 * MM }], { size: [1192, 842], userUnit: 2 })).map(v => v.ratio), [100]);
});
await test('nonsense is left out and nothing throws', async () => {
  const good = { box, c: 100 * MM };
  const bad = [
    { box, c: 0 }, { box, c: -35 }, { box: [1, 2, 3], c: 35 }, { box: [80, 420, 80, 420], c: 35 }, { box: ['a', 'b', 'c', 'd'], c: 35 }, { box, c: 'x' }, { box, c: 1e12 }, { box, c: 1e-9 },
    7, null, 'text', { Type: 'Viewport' }, { BBox: 5, Measure: 6 }, { BBox: box, Measure: { X: 4 } }, { BBox: box, Measure: { X: [] } }, { BBox: box, Measure: { X: [3] } }, { BBox: box, Measure: { Subtype: 'GEO', GPTS: [1, 2] } },
  ];
  assert.deepEqual((await scales([...bad, good])).map(v => v.ratio), [100]);
  assert.equal(await scales(bad), null);
  for (const vp of [undefined, 5, [], { a: 1 }]) assert.equal(await scales(vp), null);
  assert.deepEqual(readScales(PDFLib, null), []); assert.deepEqual(readScales(PDFLib, {}), []);
  assert.deepEqual(readScales(PDFLib, { getPages: () => [null, {}] }), [null, null]);
  assert.equal((await scales(Array.from({ length: 3000 }, () => good))).length, 500, 'a runaway list is cut short');
});
await test('which view a point is in, and the scales on a page', () => {
  const v = (b, ratio) => ({ box: b, ratio, mpp: ratio * MPP }), vs = [v([0, 0, 100, 100], 100), v([20, 20, 40, 40], 20), v([200, 0, 210, 10], 100)];
  assert.equal(viewAt(vs, 30, 30).ratio, 20); assert.equal(viewAt(vs, 50, 50).ratio, 100); assert.equal(viewAt(vs, 150, 50), null);
  assert.deepEqual(distinct([...vs].reverse()).map(d => d.ratio), [100, 20]);
  assert.deepEqual(distinct([]), []);
});
await test('scales from the measurements in a re-opened file', () => {
  const m = (page, r) => ({ page, mpp: r * MPP }), v = (...rs) => rs.map(r => ({ box, ratio: r, mpp: r * MPP }));
  assert.deepEqual(scalesFrom([m(0, 100), m(2, 100)], null), { def: null, pages: { 0: 100 * MPP, 2: 100 * MPP } }, 'no views, all agree: that says nothing about the sheet between them');
  assert.deepEqual(scalesFrom([m(0, 100), m(2, 100)], [null, [], null]).def, null);
  assert.deepEqual(scalesFrom([m(0, 100), m(1, 50)], undefined), { def: null, pages: { 0: 100 * MPP, 1: 50 * MPP } }, 'no views, they differ');
  assert.deepEqual(scalesFrom([m(0, 100), m(0, 20), m(1, 50)], [v(100, 20), v(50)]), { def: null, pages: {} }, 'nothing the views do not say');
  assert.deepEqual(scalesFrom([m(0, 100), m(1, 100), m(2, 100)], [v(100, 20), v(50), null]), { def: null, pages: { 1: 100 * MPP, 2: 100 * MPP } }, 'set by hand on two');
  assert.deepEqual(scalesFrom([], null), { def: null, pages: {} }); assert.deepEqual(scalesFrom(undefined, 'x'), { def: null, pages: {} });
  assert.deepEqual(scalesFrom([null, { page: 'a', mpp: 1 }, { page: 0, mpp: NaN }, { page: 0, mpp: -1 }], []), { def: null, pages: {} });
});
await test('a scale set by hand is in the file, and only what Redline wrote counts', async () => {
  const pdf = await PDFDocument.create(); for (let i = 0; i < 4; i++) pdf.addPage([W, H]);
  const bytes = await pdf.save(), font = makeFont(PDFLib), out = scale => exportPdf(PDFLib, bytes, [], { font, scale }), back = async b => (await importPdf(PDFLib, b)).scale;
  assert.equal(await back(bytes), null, 'a file that was never in Redline does not say');
  for (const s of [{ def: null, pages: {} }, { def: 100 * MPP, pages: {} }, { def: 100 * MPP, pages: { 1: 0, 3: 12.3456789012345e-3 } }, { def: null, pages: { 2: 1 / 3 } }]) assert.deepEqual(await back(await out(s)), s);
  // Written again with less: nothing of the first time is left.
  const once = await out({ def: 100 * MPP, pages: { 1: 50 * MPP } });
  assert.deepEqual(await back(await exportPdf(PDFLib, once, [], { font, scale: { def: null, pages: {} } })), { def: null, pages: {} });
  // Damaged, or not a number: as if it did not say.
  const bad = await PDFDocument.load(once); bad.catalog.set(PDFName.of('RedlineScale'), PDFName.of('X')); bad.getPage(1).node.set(PDFName.of('RedlineScale'), bad.context.obj(-4));
  assert.equal(await back(await bad.save()), null);
});
await test('paper sizes', () => {
  assert.equal(paperOf(W, H), 'A1'); assert.equal(paperOf(H, W), 'A1'); assert.equal(paperOf(1191, 842), 'A3'); assert.equal(paperOf(595.28, 841.89), 'A4'); assert.equal(paperOf(3370, 2384), 'A0');
  assert.equal(paperOf(1191 + 12, 842 - 10), 'A3', 'a few millimetres out'); assert.equal(paperOf(792, 1224), null); assert.equal(paperOf(0, NaN), null);
});
await test('scales written in a line', () => {
  const t = (s, ...want) => assert.deepEqual(ratiosIn(s).map(r => `${r.ratio}${r.paper ? ` ${r.paper}` : ''}`), want, s);
  t('1:100 @ A1', '100 A1'); t('SCALE 1 : 100 (A1)', '100 A1'); t('1:100@A1', '100 A1'); t('Scale: 1:50 at A3', '50 A3'); t('1:100 A1', '100 A1'); t('A1 @ 1:100', '100 A1'); t('SCALE A1 1:100 A3 1:200', '100 A1', '200 A3');
  t('1:100 @ A1 / 1:200 @ A3', '100 A1', '200 A3'); t('1:100, 1:50 @ A1', '100 A1', '50 A1'); t('1:100 AND 1:20 (A1)', '100 A1', '20 A1'); t('1:1,000 @ A1', '1000 A1'); t('1:33.3', '33.3');
  for (const s of ['1:100/1:200 @ A1/A3', '1:100 / 1:200 (A1 / A3)', '1:100 AND 1:200 AT A1 AND A3', 'SCALE @ A1/A3 1:100/1:200', 'SCALE (A1/A3): 1:100 / 1:200', 'A1/A3 @ 1:100/1:200', 'A1 1:100 / A3 1:200', '1:100 @ A1 (A3 1:200)']) t(s, '100 A1', '200 A3');
  t('1:200/1:100 @ A3/A1', '200 A3', '100 A1'); t('1:100, 1:20 @ A1/A3', '100 A1', '20 A1'); t('1:20, 1:50, 1:100 @ A1/A3', '20 A1', '50 A1', '100 A1'); t('DETAIL A1/A3 1:10/1:20', '10', '20'); t('1:100/1:200', '100', '200');
  for (const s of ['1:50, 1:100 @ A1 (A3 HALF SIZE)', '1:50, 1:100 @ A1 (HALF SIZE @ A3)', '1:50 & 1:100 AT A1, REDUCED AT A3', '1:50, 1:100 @ A1 (A3 NTS)', '1:50, 1:100 @ A1 - A3 IS 50%']) t(s, '50 A1', '100 A1');       // two views: what A3 is for has been said
  t('SCALE 1:50 @ A1, 1:100 @ A3 (HALF SIZE)', '50 A1', '100 A3'); t('1:50 @ A1 (1:100 @ A3 REDUCED)', '50 A1', '100 A3');
  t('DETAIL A1 1:20', '20'); t('1:100 @ A10', '100'); t('SECTION A2 SCALE 1:20', '20');
  t('11:30'); t('AT 1:30 PM'); t('12:1:100'); t('21:100'); t('1:0'); t('NO RATIO'); t('');
  t('CEILING 1:50 100MM', '50'); t('1:100200300');
});

// Words on a page, in view units: [text, x, y (baseline), size, angle in degrees].
const words = (...list) => list.map(([str, x, y, size = 10, deg = 0]) => ({ str, x, y, w: str.length * size * 0.55, size, ang: (deg * Math.PI) / 180 }));
const said = (...list) => { const p = findPrinted(words(...list), W, H); return p && p.text; };
await test('the title block: label beside, above, or in the same line', () => {
  assert.equal(said(['SCALE', 1970, 1519, 9], ['1:100 @ A1', 2014, 1519, 13]), '1:100 @ A1');
  assert.equal(said(['SCALE', 2000, 1500, 7], ['1:100', 2010, 1520, 12]), '1:100');
  assert.equal(said(['Scale @ A1', 2000, 1500, 7], ['1:50', 2010, 1520, 12]), '1:50 @ A1');
  for (const [x, y] of [[2065, 1500], [1960, 1520], [2065, 1520]]) assert.equal(said(['SCALE @ A1/A3', x - 65, y, 7], ['1:100/1:200', y < 1520 ? x - 60 : x, 1520, 12]), '1:100 @ A1 and 1:200 @ A3', 'one scale for each size, the sizes in the heading');
  assert.equal(said(['SCALE @ A1/A3', 2000, 1500, 7], ['1:100, 1:20', 2005, 1520, 12]), '1:100 @ A1 and 1:20 @ A1');
  for (const s of ['SCALE @ A1 (HALF SIZE @ A3)', 'SCALE @ A1 (A3 NTS)', 'SCALE AT A1, REDUCED AT A3', 'SCALE @ A1 (50% @ A3)']) assert.equal(said([s, 1970, 1500, 7], ['1:50, 1:100', 1972, 1520, 12]), '1:50 @ A1 and 1:100 @ A1', `${s}: two views`);
  assert.equal(said(['Scales', 2000, 1520, 8], ['1:100', 2090, 1520, 12], ['@ A1', 2180, 1520, 12]), '1:100 @ A1');
  assert.equal(said(['SCALE', 2000, 1520], ['1:100', 2070, 1520], ['SHEET SIZE', 2200, 1505, 8], ['A1', 2210, 1522]), '1:100 @ A1');
  assert.equal(said(['1:100', 2100, 1600]), '1:100', 'a bare usual ratio in the corner will do');
  assert.equal(said(['SCALE', 2000, 1520], ['1:100 @ A1  1:200 @ A3', 2070, 1520]), '1:100 @ A1 and 1:200 @ A3');
});
await test('the title block wins over view labels and notes', () => {
  const block = [['SCALE', 1970, 1519, 9], ['1:100 @ A1', 2014, 1519, 13]];
  assert.equal(said(['DETAIL A SCALE 1:20 @ A1', 1570, 800, 13], ['KEY PLAN SCALE 1:500', 2050, 1100, 10], ['RAMP 1:14', 600, 600], ...block), '1:100 @ A1');
  const one = findPrinted(words(['GROUND FLOOR PLAN SCALE 1:50', 90, 1300, 13]), W, H), two = findPrinted(words(['PLAN SCALE 1:50', 90, 1300, 13], ['DETAIL SCALE 1:5', 900, 1300, 13]), W, H);
  assert.deepEqual([one.text, one.title], ['1:50', false], 'a label out on the drawing is not the title block');
  assert.deepEqual([two.text, two.title], ['1:50 and 1:5', false]);
  assert.equal(findPrinted(words(['KEY PLAN SCALE 1:500', 2050, 900, 10]), W, H).title, false, 'nor is a key plan beside it');
  assert.equal(said(['SCALE 1:20 @ A1', 600, 900], ['SCALE', 1970, 1519, 9], ['1:100', 2014, 1519, 13]), '1:100');
});
await test('things that only look like a scale', () => {
  for (const t of ['RAMP 1:14', 'FALL 1:100', 'GRADE 1:80 MAX', 'CT RATIO 1:100', 'OPEN 11:30', '1:30 PM', '1:14']) assert.equal(said([t, 2050, 1600]), null, t);
  assert.equal(said(['DO NOT SCALE', 2000, 1500], ['1:14', 2010, 1520]), null);
  assert.equal(said(['1:100', 600, 600]), null, 'a bare figure out on the drawing');
  assert.equal(said(), null); assert.equal(findPrinted(null, W, H), null);
  assert.equal(findPrinted([{ str: 'SCALE 1:100', x: NaN, y: 0, w: 1, size: 1, ang: 0 }, { str: null }, {}], W, H), null);
});
await test('as shown, and not to scale', () => {
  assert.equal(findPrinted(words(['SCALE', 1970, 1519, 9], ['AS SHOWN', 2014, 1519, 13], ['SCALE 1:20', 1600, 800]), W, H).kind, 'shown');
  assert.equal(findPrinted(words(['SCALE: N.T.S.', 1970, 1519, 9]), W, H).kind, 'nts');
  assert.equal(findPrinted(words(['SCALE', 1970, 1519, 9], ['NTS @ A1', 2014, 1519, 13]), W, H).kind, 'nts');
  assert.equal(said(['INSTALL AS SHOWN ON THE PLAN AND TO THE MANUFACTURER\'S INSTRUCTIONS', 2000, 1500]), null);
  assert.equal(said(['NTS', 400, 400]), null, 'one detail not to scale says nothing about the sheet');
});
await test('text that runs up or down the sheet', () => {
  assert.equal(said(['SCALE', 2300, 600, 9, -90], ['1:100 @ A1', 2300, 550, 13, -90]), '1:100 @ A1');
  const p = findPrinted(words(['SCALE', 165, 1969, 9, 90], ['1:200 @ A1', 165, 2014, 13, 90]), H, W);        // a turned page, title block at the bottom left
  assert.deepEqual([p.text, p.title], ['1:200 @ A1', true]);
});
await test('a very busy page is read quickly', () => {
  const many = Array.from({ length: 6000 }, (_, i) => [`GPO ${i} AT 1:${i}`, (i * 37) % W, (i * 91) % H, 8]);
  const t0 = performance.now();
  assert.equal(said(...many, ['SCALE', 1970, 1519, 9], ['1:100 @ A1', 2014, 1519, 13]), '1:100 @ A1');
  assert.ok(performance.now() - t0 < 1500, `took ${Math.round(performance.now() - t0)} ms`);
});
await test('what is printed, on this paper', () => {
  const p = (...list) => ({ kind: 'scale', list: list.map(([ratio, paper = null]) => ({ ratio, paper })) });
  assert.deepEqual(ratiosHere(p([100, 'A1']), 'A3'), [200]); assert.deepEqual(ratiosHere(p([100, 'A3']), 'A1'), [50]); assert.deepEqual(ratiosHere(p([100, 'A1']), 'A1'), [100]);
  assert.deepEqual(ratiosHere(p([100, 'A1'], [200, 'A3']), 'A3'), [200]); assert.deepEqual(ratiosHere(p([100, 'A1']), null), [100]); assert.deepEqual(ratiosHere(p([100]), 'A3'), [100]);
  close(ratiosHere(p([100, 'A1']), 'A2')[0], 100 * Math.SQRT2);
  assert.deepEqual(ratiosHere(null, 'A1'), []); assert.deepEqual(ratiosHere({ kind: 'nts' }, 'A1'), []);
  const v = (...rs) => rs.map(r => ({ box, ratio: r, mpp: r * MPP }));
  assert.equal(agrees(p([100, 'A1']), 'A1', v(100, 20)), true); assert.equal(agrees(p([100, 'A1']), 'A1', v(50)), false); assert.equal(agrees(p([100, 'A1']), 'A3', v(200)), true);
  assert.equal(agrees(p([100]), 'A1', v(101.5)), true); assert.equal(agrees(p([100]), 'A1', v(103)), false, 'printed to fit');
  // A sheet larger than the title block names: as it stands, or enlarged. A smaller one is a reduced print and nothing else.
  assert.deepEqual(asDrawn(p([100, 'A1']), 'A0'), [100]); assert.deepEqual(asDrawn(p([100, 'A1'], [200, 'A3']), 'A0'), [100]); assert.deepEqual(asDrawn(p([100, 'A1'], [20, 'A1']), 'A0'), [100, 20]);
  for (const [says, paper] of [[p([100, 'A1']), 'A1'], [p([100, 'A1']), 'A3'], [p([100, 'A1'], [200, 'A3']), 'A1'], [p([100]), 'A0'], [p([100, 'A1']), null], [null, 'A0'], [{ kind: 'nts' }, 'A0']]) assert.deepEqual(asDrawn(says, paper), []);
  assert.equal(agrees(p([100, 'A1']), 'A0', v(100)), true); assert.equal(agrees(p([100, 'A1']), 'A0', v(70.7)), true); assert.equal(agrees(p([100, 'A1']), 'A0', v(50)), false);
  assert.equal(agrees(p([100]), 'A1', []), null); assert.equal(agrees(null, 'A1', v(100)), null); assert.equal(agrees({ kind: 'shown' }, 'A1', v(100)), null);
});
await test('a length as it is typed, and what is a slip', () => {
  for (const [typed, unit, metres, text] of [['1200', 'mm', 1.2, '1200 mm'], ['1,2', 'm', 1.2, '1,2 m'], ['3 600.5', 'mm', 3.6005, '3 600.5 mm'], ['1.234', 'm', 1.234, '1.234 m'], ['1 200 300', 'mm', 1200.3, '1 200 300 mm'], ['.5', 'm', 0.5, '.5 m'],
    ['12,000 m', 'mm', 12, '12,000 m (12 m)'], ['3,600', 'mm', 3.6, '3,600 mm (3600 mm)'], ['3.600,50', 'mm', 3.6005, '3.600,50 mm (3600.5 mm)'], ['1,234,567', 'mm', 1234.567, '1,234,567 mm (1234567 mm)'], ['0.500', 'mm', 0.0005, '0.500 mm (0.5 mm)'], ['1234,567', 'mm', 1.234567, '1234,567 mm (1234.567 mm)']]) {
    const l = lengthIn(typed, unit); assert.ok(l, typed); close(l.metres, metres, typed); assert.equal(l.text, text);
  }
  for (const typed of ['8.4.2 m', '1,2,3', '1,200,5', '12,34,567', '1..2', '1.2 3', '1,234.567.8', '.', '0', 'nothing']) for (const unit of ['mm', 'm']) assert.equal(lengthIn(typed, unit), null, typed);
});
await test('AutoCAD SHX lettering', () => {
  const note = (rect, str) => ({ subtype: 'Square', titleObj: { str: 'AutoCAD SHX Text' }, contentsObj: { str }, rect });
  const flip = [1, 0, 0, -1, 0, H];
  const items = shxItems([note([2000, 160, 2030, 170], 'SCALE'), note([2050, 160, 2110, 170], '1:100 @ A1'), { subtype: 'Link' }, null, note('x', 'y'), note([1, 2, NaN, 4], 'z'), note([10, 10, 20, 110], 'RISER')], flip);
  assert.equal(items.length, 3); close(items[2].ang, -Math.PI / 2); assert.equal(items[2].w, 100);
  assert.equal(findPrinted(items, W, H).text, '1:100 @ A1');
  assert.deepEqual(shxItems(null, flip), []);
});
console.log(`${n} checks passed`);
