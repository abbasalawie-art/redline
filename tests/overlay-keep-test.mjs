// The overlays of a drawing when it gets other pages than it had, without the screen: which sheet is the same, which has changed, which has gone, and two sets
// of overlays as one. Every drawing in here is invented (overlay-pair.js). Usage: node tests/overlay-keep-test.mjs
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { loadDoc } from '../app/js/pdf-export.js';
import { matchSheets, follow, merge, doubt, plain, keysOf } from '../app/js/overlay-keep.js';
import { matrixOf, apply, times } from '../app/js/overlay-fit.js';
import { viewOf, addOverlayPages } from '../app/js/overlay-pdf.js';
import { elec, arch } from './overlay-pair.js';

const N = L.PDFName.of;
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not ${b}`);
const base = await elec(L), read = b => loadDoc(L, b);
const all = m => Object.fromEntries([...m].map(([i, x]) => [i, x.same ? x.to : x.to < 0 ? 'gone' : `${x.to} changed`]));
const match = async (a, b, want = [0, 1, 2], how) => all(await matchSheets(L, await read(a), await read(b), want, how));
const edit = async (fn, from = base) => { const d = await read(from); await fn(d); return d.save({ useObjectStreams: false }); };
const wall = i => d => d.getPage(i).drawLine({ start: { x: 400, y: 400 }, end: { x: 900, y: 700 }, thickness: 3 });
/** Every stream packed anew, its lines ended another way, in pieces, inside q and Q. */
const repack = d => {
  for (const p of d.getPages()) {
    const c = p.node.Contents(), list = c instanceof L.PDFArray ? c.asArray().map(r => d.context.lookup(r)) : [c], text = list.map(s => Buffer.from(L.decodePDFRawStream(s).decode()).toString('latin1')).join('\n').replace(/\n/g, '\r\n');
    const cut = text.indexOf('\r\n', text.length / 2), raw = [`q\nq ${text.slice(0, cut)}`, `${text.slice(cut)} Q\nQ\n`].map(t => { const b = zlib.deflateSync(Buffer.from(t, 'latin1'), { level: 1 }); return d.context.register(L.PDFRawStream.of(d.context.obj({ Length: b.length, Filter: 'FlateDecode' }), new Uint8Array(b))); });
    p.node.set(N('Contents'), d.context.obj(raw));
  }
};

await test('written anew by another program a sheet is the same', async () => {
  assert.deepEqual(await match(base, await edit(() => {})), { 0: 0, 1: 1, 2: 2 });
  assert.deepEqual(await match(base, await edit(repack)), { 0: 0, 1: 1, 2: 2 });
  // Markups, scales, names of pages and the like are not what the sheet draws.
  assert.deepEqual(await match(base, await edit(d => { const p = d.getPage(1), c = d.context; p.node.set(N('Annots'), c.obj([c.register(c.obj({ Type: 'Annot', Subtype: 'Square', Rect: [10, 10, 60, 60] }))])); p.node.set(N('Note'), c.obj(5)); })), { 0: 0, 1: 1, 2: 2 });
});
await test('a line more, and it has changed', async () => {
  assert.deepEqual(await match(base, await edit(wall(1))), { 0: 0, 1: '1 changed', 2: 2 });
  assert.deepEqual(await match(base, await edit(d => { for (const i of [0, 1, 2]) wall(i)(d); })), { 0: '0 changed', 1: '1 changed', 2: '2 changed' });
});
await test('moved, taken out, put in: each goes where its sheet went', async () => {
  const swap = await edit(async d => { const [p] = await d.copyPages(d, [2]); d.insertPage(0, p); d.removePage(3); });
  assert.deepEqual(await match(base, swap), { 0: 1, 1: 2, 2: 0 });
  assert.deepEqual(await match(base, await edit(d => { d.insertPage(1, [400, 400]); wall(2)(d); })), { 0: 0, 1: '2 changed', 2: 3 }, 'one put in and the next one changed');
  assert.deepEqual(await match(base, await edit(d => d.removePage(1))), { 0: 0, 1: 'gone', 2: 1 });
  assert.deepEqual(await match(base, await edit(d => { d.removePage(1); wall(1)(d); })), { 0: 0, 1: 'gone', 2: '1 changed' }, 'one taken out and the next one changed');
  assert.deepEqual(await match(base, await edit(d => { for (const i of [2, 1, 0]) d.removePage(i); d.addPage([300, 300]); d.addPage([300, 300]); })), { 0: 'gone', 1: 'gone', 2: 'gone' });
  // Two sheets that are the same to the letter stay in their order.
  const twice = await edit(async d => { const [p] = await d.copyPages(d, [1]); d.insertPage(2, p); }), more = await edit(d => { d.insertPage(0, [400, 400]); }, twice);
  assert.deepEqual(await match(twice, more, [0, 1, 2, 3]), { 0: 1, 1: 2, 2: 3, 3: 4 });
  assert.deepEqual(await match(twice, await edit(d => d.removePage(1), twice), [1, 3]), { 1: '1 changed', 3: 2 }, 'one of two twins taken out: which one is not known, so it is to be looked at');
  assert.deepEqual(await match(base, swap, [1], { hints: new Map([[1, 2]]) }), { 1: 2 }); assert.deepEqual(await match(base, swap, [1], { hints: new Map([[1, 0]]) }), { 1: '0 changed' }, 'what somebody has said counts');
});
await test('a picture or a form behind the same words has changed', async () => {
  const scan = async (px, how = {}) => { const d = await L.PDFDocument.create(), p = d.addPage([600, 400]), c = d.context, raw = new Uint8Array(64 * 40).fill(255); raw[px] = 0; const z = zlib.deflateSync(raw, { level: how.level ?? 9 }); const ref = c.register(L.PDFRawStream.of(c.obj({ Type: 'XObject', Subtype: 'Image', Width: 64, Height: 40, BitsPerComponent: 8, ColorSpace: 'DeviceGray', Filter: 'FlateDecode', Length: z.length }), new Uint8Array(z)));
    const f = c.register(c.flateStream('q 600 0 0 400 0 0 cm /Im1 Do Q', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 600, 400], Resources: { XObject: { Im1: ref } } })); p.node.set(N('Resources'), c.obj({ XObject: { Fm1: f, ...(how.more ? { Unused: ref } : {}) } })); p.node.set(N('Contents'), c.register(c.flateStream('q /Fm1 Do Q'))); return d.save(); };
  assert.deepEqual(await match(await scan(100), await scan(100, { level: 1, more: true }), [0]), { 0: 0 }); assert.deepEqual(await match(await scan(100), await scan(700), [0]), { 0: '0 changed' });
});
await test('the places go along, turned and cropped too', async () => {
  const at = { W: 2384, H: 1684, w: 1191, h: 842, turn: 0, s: 2, dx: -150, dy: 10, sure: 2, by: 'both' }, over = { v: 1, pale: 1, cur: 'a', layers: [{ id: 'a', name: 'A.pdf', key: 'over.1', on: true, busy: 'x', lost: 'gone', pages: { 1: { ...at, page: 0 }, 2: { ...at, page: 1 } }, next: { 2: 1 } }] };
  const b = await edit(d => { d.insertPage(0, [400, 400]); d.getPage(2).setRotation(L.degrees(90)); wall(3)(d); }), got = await follow(L, over, await read(base), await read(b));
  assert.deepEqual([got.changed, got.gone, Object.keys(got.over.layers[0].pages), got.over.layers[0].next], [[3], 0, ['2', '3'], { 3: 1 }]); assert.ok(!('busy' in got.over.layers[0]) && !('lost' in got.over.layers[0]) && over.layers[0].pages[1].s === 2 && !over.layers[0].pages[2].check, 'the set it came from is not touched');
  const p = got.over.layers[0].pages[2], q = apply(matrixOf(p, p.w, p.h), { x: 100, y: 50 }), was = apply(matrixOf(at, 1191, 842), { x: 100, y: 50 }); near(q.x, 1684 - was.y, 1e-6); near(q.y, was.x, 1e-6); assert.deepEqual([p.W, p.H, p.check], [1684, 2384, undefined]); assert.equal(got.over.layers[0].pages[3].check, 'sheet');
  const none = await follow(L, over, await read(base), await read(await edit(d => { d.removePage(2); d.removePage(1); }))); assert.deepEqual([none.gone, none.over.layers.length, none.over.layers[0].left], [2, 1, true]);
});
await test('a sheet of the set over another', async () => {
  const at = { page: 2, W: 2384, H: 1684, w: 2384, h: 1684, turn: 0, s: 1, dx: 5, dy: 0, sure: 2 }, over = { v: 1, cur: 's', layers: [{ id: 's', name: 'S', key: 'self', on: true, pages: { 1: at } }] }, one = async fn => { const g = await follow(L, over, await read(base), await read(await edit(fn))); return g; };
  let g = await one(d => d.insertPage(0, [400, 400])); assert.deepEqual([g.over.layers[0].pages[2].page, g.changed], [3, []]);
  g = await one(wall(2)); assert.deepEqual([g.over.layers[0].pages[1].check, g.changed], ['over', [1]]);
  g = await one(d => d.removePage(2)); assert.deepEqual([g.over.layers[0].pages, g.over.layers[0].left, g.gone], [{}, true, 1]);
  g = await one(d => d.getPage(2).setRotation(L.degrees(90))); const m = matrixOf(g.over.layers[0].pages[1], 1684, 2384), v = apply(m, apply([0, 1, -1, 0, 1684, 0], { x: 300, y: 200 })); near(v.x, 305, 1e-6); near(v.y, 200, 1e-6);
});
await test('two sets of one drawing become one', () => {
  const l = (id, more = {}) => ({ id, name: `${id}.pdf`, key: `over.${id}`, fade: 0.8, pages: { 1: { page: 0, s: 1 } }, ...more }), set = (at, layers, more = {}) => ({ v: 1, at, cur: layers[0] ? layers[0].id : null, layers, ...more }), ids = o => o.layers.map(x => x.id).join();
  const here = set(5, [l('a', { fade: 0.3 })]), there = set(9, [l('a', { pages: { 2: { page: 1, s: 1 } } }), l('b')]), m = merge(here, there);
  assert.equal(ids(m), 'a,b'); assert.equal(m.layers[0].fade, 0.8, 'the newer one counts'); assert.deepEqual(Object.keys(m.layers[0].pages), ['1', '2'], 'and no place is lost'); assert.equal(merge(there, here).layers[0].fade, 0.8);
  assert.equal(ids(merge(set(9, [], { out: ['a'] }), set(5, [l('a')]))), '', 'taken off here, it stays off'); assert.equal(ids(merge(set(5, [l('a')]), set(9, [l('b')], { out: ['a'] }))), 'b', 'taken off there later'); assert.equal(ids(merge(set(9, [l('a')]), set(5, [], { out: ['a'] }))), 'a', 'laid on again since'); assert.equal(ids(merge(set(9, [l('a')]), set(5, [l('c')]))), 'a,c', 'one that only this one has stays');
  assert.equal(merge(null, there), there); assert.equal(merge(here, null), here); assert.equal(merge(null, null), null);
  assert.deepEqual(keysOf(set(1, [l('a'), l('s', { key: 'self' })])), ['over.a']); assert.deepEqual(keysOf(null), []); assert.deepEqual(plain({ id: 'a', busy: 'x', fitting: true, lost: 'gone' }), { id: 'a' }); assert.equal(doubt(here).layers[0].pages[1].check, 'maybe'); assert.equal(here.layers[0].pages[1].check, undefined);
});
await test('in the exported file it lies where it lies on the screen, on any sheet', async () => {
  // As pdf.js shows a page: the crop box as far as it is on the paper, times the unit of the page.
  const d = await L.PDFDocument.create(), odd = d.addPage([600, 400]), plainOne = d.addPage([600, 400]), c = d.context; odd.node.set(N('CropBox'), c.obj([-50, -30, 560, 420])); odd.node.set(N('UserUnit'), c.obj(2));
  for (const p of [odd, plainOne]) p.drawRectangle({ x: 0, y: 0, width: 10, height: 10 });
  assert.deepEqual(viewOf(odd).map(v => v + 0), [2, 0, 0, -2, 0, 800], 'the corner of the paper is the corner of the sheet, twice as large'); assert.deepEqual(viewOf(plainOne).map(v => v + 0), [1, 0, 0, -1, 0, 400]);
  const pdf = await read(await d.save()), m = [1, 0, 0, 1, 30, 20]; addOverlayPages(L, pdf, [{ index: 0, pale: 1, layers: [{ id: 'x', page: pdf.getPage(1), m, colour: null, fade: 1, name: 'x' }] }]);
  const list = pdf.getPage(1).node.lookup(N('Contents')).asArray().map(r => pdf.context.lookup(r)), text = Buffer.from(L.decodePDFRawStream(L.PDFRawStream.of(list.at(-1).dict, list.at(-1).getContents())).decode()).toString('latin1'), cm = /gs ([-\d. ]+) cm \/RedlineOver0/.exec(text)[1].split(' ').map(Number);
  const shown = times(viewOf(pdf.getPage(0)), cm), want = times(m, viewOf(pdf.getPage(2))); shown.forEach((v, i) => near(v, want[i], 0.001)); near(cm[0], 0.5, 1e-6, 'half as large in the points of the page');
});
console.log(`${n} checks, all good`);
