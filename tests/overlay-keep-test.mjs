// The overlays of a drawing when it gets other pages than it had, without the screen: which sheet is the same, which has changed, which has gone, and two sets
// of overlays as one. Every drawing in here is invented (overlay-pair.js). Usage: node tests/overlay-keep-test.mjs
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { loadDoc, importPdf } from '../app/js/pdf-export.js';
import { matchSheets, follow, merge, doubt, plain, keysOf, forFile } from '../app/js/overlay-keep.js';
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

// ---- there and back in a file
const FLOOR = { page: 0, w: 1191, h: 842, W: 2384, H: 1684, turn: 0, s: 2, dx: -150, dy: 10, sure: 2, by: 'both' }, plan = await arch(L), laidOver = (more = {}) => ({ v: 1, at: 77, pale: 0.6, cur: 'a', layers: [{ id: 'a', name: 'Architect.pdf', key: 'over.plan', color: '#db2777', fade: 0.7, on: true, under: true, mpps: [0.07, 0.07], pages: { 1: { ...FLOOR }, 2: { ...FLOOR, page: 1 } }, ...more }] });
const write = async (bytes, over, pdfs) => { const pdf = await read(bytes), srcs = {}; for (const [k, b] of Object.entries(pdfs)) srcs[k] = (await read(b)).getPages(); const sheets = pdf.getPages().map((_, index) => ({ index, layers: over.layers.filter(l => l.pages[index]).reverse() })).filter(x => x.layers.length); addOverlayPages(L, pdf, forFile(L, pdf, over, sheets, { pagesOf: k => (k === 'self' ? pdf.getPages() : srcs[k]), name: l => `Overlay: ${l.name}` })); return pdf.save(); };
const count = async b => { const d = await read(b), o = d.catalog.lookup(N('OCProperties')); return { pages: d.getPageCount(), over: d.getPages().filter(p => p.node.get(N('RedlineOver'))).length, layers: o ? o.lookup(N('OCGs')).size() : 0 }; };
const form = async (b, i, k = 0) => { const d = await read(b), f = d.getPage(i).node.Resources().lookup(N('XObject')).lookup(N(`RedlineOver${k}`)); return Buffer.from(L.decodePDFRawStream(f).decode()).toString('latin1'); };
await test('in a file and out again it is the overlay it was', async () => {
  const over = laidOver(), file = await write(base, over, { 'over.plan': plan }); assert.deepEqual(await count(file), { pages: 5, over: 2, layers: 1 });
  const imp = await importPdf(L, file), got = imp.over; assert.deepEqual(await count(imp.baseBytes), { pages: 3, over: 0, layers: 0 }); assert.deepEqual(got.over, over, 'to the letter'); assert.deepEqual([got.changed, got.gone], [[], 0]);
  assert.deepEqual(await count(await write(imp.baseBytes, got.over, { 'over.plan': plan })), { pages: 5, over: 2, layers: 1 }, 'saved again: once, not twice');
  assert.equal((await importPdf(L, base)).over, undefined); assert.equal((await importPdf(L, imp.baseBytes)).over || null, null, 'without the choice the file has nothing of it');
});
await test('on a device that has not got its PDF it is made of what is in the file', async () => {
  const file = await write(base, laidOver(), { 'over.plan': plan }), { over: { over, files }, baseBytes } = await importPdf(L, file), f = files.get('a'), own = await f.bytes(), d = await read(own); assert.deepEqual([f.pages, f.mpps, d.getPageCount()], [[0, 1], [0.07, 0.07], 2]);
  const was = await read(plan); for (const i of [0, 1]) { assert.deepEqual(viewOf(d.getPage(i)), viewOf(was.getPage(i)), 'shown the same way'); }
  assert.equal(own.length, (await (await importPdf(L, file)).over.files.get('a').bytes()).length); assert.deepEqual(Buffer.compare(Buffer.from(own), Buffer.from(await (await importPdf(L, file)).over.files.get('a').bytes())), 0, 'the same file each time, so it is stored once');
  // There it is given on, and again, and comes home: never paler, never twice, and at home it is the one it was.
  const there = { ...over, layers: over.layers.map(l => ({ ...l, key: 'over.made', was: { key: l.key, color: l.color, pages: f.pages }, color: null })) }, second = await write(baseBytes, there, { 'over.made': own }); assert.deepEqual(await count(second), { pages: 5, over: 2, layers: 1 }); assert.equal((await form(second, 2)).replace(/\s+/g, ' ').trim(), `${(await form(file, 2)).replace(/\s+/g, ' ').trim()}`, 'in the same colours');
  assert.deepEqual((await importPdf(L, second)).over.over, laidOver(), 'home again');
});
await test('what another program does to the file in between', async () => {
  const file = await write(base, laidOver(), { 'over.plan': plan }), came = async fn => { const d = await read(file); await fn(d); const imp = await importPdf(L, await d.save({ useObjectStreams: false })); return { ...imp.over, count: await count(imp.baseBytes) }; };
  let g = await came(repack); assert.deepEqual([g.count, g.changed, g.over], [{ pages: 3, over: 0, layers: 0 }, [], laidOver()], 'packed anew');
  // One that rewrites the numbers as well, in the sheet and in the page behind it alike.
  const rewriteAll = d => { for (const p of d.getPages()) { const c = p.node.Contents(), list = c instanceof L.PDFArray ? c.asArray().map(r => d.context.lookup(r)) : [c], t = list.map(x => Buffer.from(L.decodePDFRawStream(x).decode()).toString('latin1')).join('\n').replace(/(\d+\.\d+)(?= )/g, v => String(Number(v))); p.node.set(N('Contents'), d.context.register(d.context.flateStream(t.replace(/(\d) (?=re\b|l\b|m\b)/g, '$1.0 ')))); } };
  g = await came(rewriteAll); assert.deepEqual([g.changed, g.over.layers[0].pages[1].check], [[], undefined], 'rewritten to save space'); g = await came(d => { rewriteAll(d); wall(1)(d); }); assert.deepEqual([g.changed, g.count.pages], [[1], 3], 'and something drawn into it');
  const less = d => { rewriteAll(d); const p = d.getPage(1), c = p.node.Contents(), t = Buffer.from(L.decodePDFRawStream(L.PDFRawStream.of(c.dict, c.getContents())).decode()).toString('latin1'), i = t.lastIndexOf('BT'); p.node.set(N('Contents'), d.context.register(d.context.flateStream(t.slice(0, i) + t.slice(t.indexOf('ET', i) + 2)))); };
  g = await came(less); assert.deepEqual([g.changed, g.count.pages], [[1], 3], 'or one word taken out of it');
  g = await came(wall(1)); assert.deepEqual([g.changed, g.over.layers[0].pages[1].check, g.over.layers[0].pages[2].check, g.count.pages], [[1], 'sheet', undefined, 3], 'something drawn into a sheet');
  g = await came(d => d.insertPage(1, [300, 300])); assert.deepEqual([g.changed, Object.keys(g.over.layers[0].pages), g.count.pages], [[], ['2', '3'], 4], 'a page put in');
  g = await came(async d => { const [p] = await d.copyPages(d, [1]); d.addPage(p); d.removePage(1); }); assert.deepEqual([g.changed, Object.keys(g.over.layers[0].pages), g.count], [[], ['1', '2'], { pages: 3, over: 0, layers: 0 }], 'a sheet moved away from its page');
  g = await came(d => d.getPage(1).setRotation(L.degrees(90))); const p = g.over.layers[0].pages[1], q = apply(matrixOf(p, p.w, p.h), { x: 100, y: 50 }); near(q.x, 1684 - 110, 1e-6); near(q.y, 50, 1e-6); assert.equal(p.check, undefined);
  g = await came(d => d.removePage(1)); assert.deepEqual([Object.keys(g.over.layers[0].pages), g.count], [['2'], { pages: 3, over: 1, layers: 1 }], 'its sheet taken out: that page is all there is of it, and stays');
});
await test('a sheet of the set over another, hidden ones, and two over one', async () => {
  const over = { v: 1, at: 5, pale: 1, cur: 'b', layers: [{ id: 'b', name: 'Next.pdf', key: 'over.next', color: null, fade: 1, on: false, under: false, mpps: null, pages: { 1: { ...FLOOR, dx: -194, dy: -18 } } }, ...laidOver().layers, { id: 's', name: 'E102', key: 'self', color: '#16a34a', fade: 0.8, on: true, under: true, mpps: null, pages: { 1: { page: 2, w: 2384, h: 1684, W: 2384, H: 1684, turn: 0, s: 1, dx: 0, dy: 0, sure: 2, by: 'both' } } }] };
  const file = await write(base, over, { 'over.plan': plan, 'over.next': await arch(L, { changed: true, move: [22, -14] }) }), d = await read(file), off = d.catalog.lookup(N('OCProperties')).lookup(N('D')).lookup(N('OFF')); assert.equal(off.size(), 1, 'the hidden one is a layer that is switched off'); assert.equal(d.getPageCount(), 5);
  const got = (await importPdf(L, file)).over.over, tidy = o => ({ ...o, layers: o.layers.map(l => ({ ...l, mpps: null })) }); assert.deepEqual(tidy(got), tidy(over), 'all three, in their order');
  const put = await read(file); put.insertPage(0, [300, 300]); assert.equal((await importPdf(L, await put.save())).over.over.layers.find(l => l.id === 's').pages[2].page, 3, 'the other sheet has moved as well');
});
console.log(`${n} checks, all good`);
