// Markups that came with a PDF, changed here and saved: what Revu will find in the file.
// Usage: node tests/originals-test.mjs   (writes tests/out/originals-*.pdf for a look)
import fs from 'node:fs';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { translate } from '../app/js/shapes.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { refOf, reader } from '../app/js/foreign.js';
import { movedBy } from '../app/js/foreign-write.js';

const { PDFName, PDFDict, PDFString } = PDFLib, N = PDFName.of;
const here = new URL('.', import.meta.url), font = makeFont(PDFLib);
const src = new Uint8Array(fs.readFileSync(new URL('revu-like.pdf', here)));
fs.mkdirSync(new URL('out/', here), { recursive: true });
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const clone = o => JSON.parse(JSON.stringify(o));
const save = async (base, markups, registry, more = {}) => exportPdf(PDFLib, base, markups, { font, author: 'Me', registry, ...more });
const annotsOf = doc => doc.getPages().flatMap((p, page) => { const a = p.node.Annots(); return a ? Array.from({ length: a.size() }, (_, i) => ({ ref: a.get(i), d: doc.context.lookup(a.get(i)), page })) : []; });
const load = b => PDFLib.PDFDocument.load(b, { updateMetadata: false });
const first = await importPdf(PDFLib, src), F = first.foreign;
ok(first.baseBytes === src && first.markups.length === 0 && F.markups.length === 46, `read: ${F.markups.length} markups, the file itself untouched`);

// 1. Nothing changed.
{
  const out = await load(await save(src, clone(F.markups), F.registry)), was = await load(src);
  const a = annotsOf(was), b = annotsOf(out);
  ok(a.length === b.length && a.every((x, i) => String(x.ref) === String(b[i].ref) && String(x.d) === String(b[i].d)), 'untouched: every markup is exactly as it was');
}
// 2. Everything moved.
{
  const ms = clone(F.markups);
  for (const m of ms) translate(m, 7.25, -11.5);
  const bytes = await save(src, ms, F.registry), back = await importPdf(PDFLib, bytes);
  fs.writeFileSync(new URL('out/originals-moved.pdf', here), bytes);
  ok(back.foreign.markups.length === 46 && back.markups.length === 0, `moved: still ${back.foreign.markups.length} markups of theirs, none of ours`);
  for (const m of back.foreign.markups) {
    const was = F.registry[m.id].was, d = movedBy(was, m);
    ok(d && Math.abs(d[0] - 7.25) < 0.02 && Math.abs(d[1] + 11.5) < 0.02, `moved: ${m.id} (${m.type}) by ${d && d.map(v => v.toFixed(2))}`);
  }
  const x = annotsOf(await load(bytes)), y = annotsOf(await load(src));
  ok(x.length === y.length && x.every((e, i) => String(e.ref) === String(y[i].ref)), 'moved: the same annotations in the same order');
}
// 3. Everything Redline can edit restyled.
{
  const ms = clone(F.markups), touched = ms.filter(m => m.type !== 'ext');
  for (const m of touched) { m.color = '#123456'; delete m.boxColor; }
  const bytes = await save(src, ms, F.registry), back = await importPdf(PDFLib, bytes), doc = await load(bytes);
  fs.writeFileSync(new URL('out/originals-restyled.pdf', here), bytes);
  ok(back.markups.length === touched.length && back.foreign.markups.length === 46 - touched.length, `restyled: ${back.markups.length} are ours now, ${back.foreign.markups.length} still theirs`);
  for (const m of touched) {
    const b = back.markups.find(x => x.id === m.id), d = doc.context.lookup(refOf(PDFLib, F.registry[m.id].ref)), r = d instanceof PDFDict ? reader(PDFLib, doc.context, d) : null;
    ok(b && b.color === '#123456' && b.type === m.type && r && r.text('NM') === m.id && r.text('T') === m.by && r.text('CreationDate') === m.made, `restyled: ${m.id} under its old number, name, author and date`);
  }
  const own = back.foreign.registry.SQUAREFILLEDXXXX;
  ok(own && own.own && own.replies.length && own.notes.some(x => x.text === 'Agreed, will change'), 'restyled: the reply is still there');
  ok(back.markups.find(m => m.id === 'SQUAREFILLEDXXXX').review.state === 'Accepted', 'restyled: and the status');
  // Out again, and the reply points at the markup once more.
  const again = await save(back.baseBytes, back.markups.concat(back.foreign.markups), back.foreign.registry), third = await importPdf(PDFLib, again);
  ok(third.markups.length === back.markups.length && third.foreign.registry.SQUAREFILLEDXXXX.notes.length === own.notes.length, 'restyled: a second save keeps the thread');
  // Read back as Revu would see it: without our own note of what it was.
  const plain = await load(bytes);
  for (const { d } of annotsOf(plain)) { d.delete(N('RedlineData')); d.delete(N('RedlinePart')); }
  const seen = (await importPdf(PDFLib, await plain.save())).foreign.markups;
  for (const m of touched) {
    const s = seen.find(x => x.id === m.id), a = { ...clone(m) }, b = s ? clone(s) : {};
    for (const k of ['drop', 'pad']) { if (Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 0.3) { a[k] = b[k]; } }
    if (a.box && b.box) for (const k of ['ax', 'ay', 'w', 'h']) if (Math.abs((a.box[k] ?? 0) - (b.box[k] ?? 0)) < 1.3) a.box[k] = b.box[k];
    if (m.type === 'text' || m.type === 'callout') for (const x of [a, b]) if (!x.border) delete x.width;
    if (a.review) delete a.review; delete b.review;
    if (!b.fill) { delete a.fillOpacity; delete b.fillOpacity; }
    ok(movedBy(a, b), `restyled: ${m.id} (${m.type}) reads the same from its PDF keys alone${movedBy(a, b) ? '' : `\n        ${JSON.stringify(a)}\n        ${JSON.stringify(b)}`}`);
  }
}
// 4. Deleted, with replies.
{
  const ms = clone(F.markups).filter(m => m.id !== 'SQUAREFILLEDXXXX' && m.id !== 'CLOUDPLUSTEXTXXX'), bytes = await save(src, ms, F.registry), doc = await load(bytes);
  const names = annotsOf(doc).map(a => reader(PDFLib, doc.context, a.d).text('NM'));
  ok(!names.some(x => ['SQUAREFILLEDXXXX', 'REPLYWORDSXXXXXX', 'STATUSACCEPTEDXX', 'CLOUDPLUSTEXTXXX', 'CLOUDPLUSCLOUDXX'].includes(x)), 'deleted: the markup, its reply and status, and both halves of the Cloud+');
  ok(annotsOf(doc).every(a => { const to = reader(PDFLib, doc.context, a.d).ref('IRT'); return !to || doc.context.lookup(to) instanceof PDFDict; }), 'deleted: nothing points at something that is gone');
}
// 5. A status given here.
{
  const ms = clone(F.markups), at = '2026-12-22T06:00:00.000Z';
  const set = (id, state) => { ms.find(m => m.id === id).review = { state, by: 'Checker', at }; };
  set('LINEPLAINXXXXXXX', 'Accepted'); set('CIRCLESTATUSXXXX', 'Completed'); set('PAGETWOARROWXXXX', 'Rejected');
  delete ms.find(m => m.id === 'SQUAREFILLEDXXXX').review;
  const bytes = await save(src, ms, F.registry), back = await importPdf(PDFLib, bytes), g = id => back.foreign.markups.find(m => m.id === id);
  fs.writeFileSync(new URL('out/originals-status.pdf', here), bytes);
  ok(g('LINEPLAINXXXXXXX').review.state === 'Accepted' && g('LINEPLAINXXXXXXX').review.by === 'Checker' && g('PAGETWOARROWXXXX').review.state === 'Rejected', 'status: read back, with who gave it');
  ok(g('CIRCLESTATUSXXXX').review.state === 'Completed' && back.foreign.registry.CIRCLESTATUSXXXX.notes.length === 3, 'status: added to the end of the chain that was there');
  ok(!g('SQUAREFILLEDXXXX').review && back.foreign.registry.SQUAREFILLEDXXXX.notes.some(x => x.state === 'None'), 'status: taken off by saying None, the old one stays on record');
  const twice = await importPdf(PDFLib, await save(back.baseBytes, clone(back.foreign.markups), back.foreign.registry));
  ok(Object.values(twice.foreign.registry).reduce((s, e) => s + (e.notes || []).length, 0) === Object.values(back.foreign.registry).reduce((s, e) => s + (e.notes || []).length, 0), 'status: not added a second time by the next save');
}
// 6. Groups.
{
  const alive = async (ms, what, want) => {
    const back = await importPdf(PDFLib, await save(src, ms, F.registry)), all = [...back.markups, ...back.foreign.markups].filter(m => /^GROUP/.test(m.id));
    const g = all.map(m => m.group);
    ok(want === 0 ? g.every(x => !x) : g.length === want && g[0] && new Set(g).size === 1, `groups: ${what} (${g})`);
  };
  await alive(clone(F.markups).filter(m => m.id !== 'GROUPPARENTXXXXX'), 'without the one that stood for it', 2);
  const recol = clone(F.markups); recol.find(m => m.id === 'GROUPPARENTXXXXX').color = '#ff00ff';
  await alive(recol, 'with that one restyled', 3);
  const rec2 = clone(F.markups); rec2.find(m => m.id === 'GROUPCHILDLINEXX').color = '#ff00ff';
  await alive(rec2, 'with another one restyled', 3);
  const un = clone(F.markups); for (const m of un) delete m.group;
  await alive(un, 'taken apart', 0);
}
// 7. Flattened.
{
  const ms = clone(F.markups); ms.find(m => m.id === 'POLYGONFILLEDXXX').color = '#ff00ff'; translate(ms.find(m => m.type === 'ext'), 20, 0);
  const bytes = await save(src, ms, F.registry, { flatten: true }), doc = await load(bytes);
  fs.writeFileSync(new URL('out/originals-flat.pdf', here), bytes);
  const left = annotsOf(doc).map(a => reader(PDFLib, doc.context, a.d)).filter(r => !['Link', 'Widget', 'Popup'].includes(r.name('Subtype')));
  ok(!left.some(r => (r.num('F', 0) & 34) === 0 && r.text('T') !== 'AutoCAD SHX Text'), `flattened: no markups left (${left.map(r => r.text('NM') || r.name('Subtype'))})`);
}
// 8. Replies to one of Redline's own markups.
{
  const mine = { id: 'mine1', page: 0, type: 'rect', rect: { x: 300, y: 300, w: 80, h: 40 }, color: '#ff0000', width: 2, opacity: 1, k: 1, fill: null };
  const doc = await load(await save(src, [mine, ...clone(F.markups)], F.registry)), a = annotsOf(doc).find(x => reader(PDFLib, doc.context, x.d).text('NM') === 'mine1');
  const reply = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Text', F: 30, Rect: [0, 0, 18, 20], IRT: a.ref, T: PDFString.of('Colleague'), M: PDFString.of("D:20270101120000+11'00'"), StateModel: PDFString.of('Review'), State: PDFString.of('Accepted'), NM: PDFString.of('REPLYTOMINEXXXXX') }));
  doc.getPage(0).node.addAnnot(reply);
  const back = await importPdf(PDFLib, await doc.save());
  ok(back.markups.length === 1 && back.markups[0].review && back.markups[0].review.by === 'Colleague' && back.foreign.registry.mine1.own, 'own markup: a status given in Revu arrives here');
  const again = await importPdf(PDFLib, await save(back.baseBytes, [...back.foreign.markups, ...back.markups], back.foreign.registry));
  ok(again.markups[0].review.by === 'Colleague' && again.foreign.registry.mine1.notes.length === 1, 'own markup: and stays with it');
  const gone = await load(await save(back.baseBytes, back.foreign.markups, back.foreign.registry));
  ok(!annotsOf(gone).some(x => reader(PDFLib, gone.context, x.d).text('NM') === 'REPLYTOMINEXXXXX'), 'own markup: deleted with its reply');
  back.markups[0].review = { state: 'Completed', by: 'Me', at: '2027-02-01T00:00:00.000Z' };
  const third = await importPdf(PDFLib, await save(back.baseBytes, [...back.foreign.markups, ...back.markups], back.foreign.registry));
  ok(third.markups[0].review.state === 'Completed' && third.foreign.registry.mine1.notes.length === 1, 'own markup: a later status from here counts, and is ours to change');
}
// 9. Redline's counts and lengths, changed by somebody else in part.
{
  const mpp = 100 * 0.0254 / 72, base = { page: 0, color: '#ff0000', width: 2, opacity: 1, k: 1 };
  const tick = (id, y, more) => ({ ...base, id, type: 'count', label: 'GPO', pts: [[100, y], [200, y], [300, y], [400, y]], fontSize: 12, ...more });
  const box = { ...base, id: 'box1', type: 'rect', rect: { x: 50, y: 50, w: 40, h: 40 }, fill: null, group: 'g1' };
  const file = async ms => load(await save(src, ms, null)), nmOf = (doc, a) => reader(PDFLib, doc.context, a.d).text('NM');
  const irtOf = (doc, a) => a.d.get(N('IRT')), byNM = (doc, id) => annotsOf(doc).find(a => nmOf(doc, a) === id);
  let doc = await file([box, tick('c1', 100, { group: 'g1' }), tick('c2', 200, { group: 'g1' })]);
  ok(!irtOf(doc, byNM(doc, 'c1')) && !irtOf(doc, byNM(doc, 'c2')), 'count: never hangs on another markup, or Revu takes it for more ticks of that one');
  ok(annotsOf(doc).filter(a => String(irtOf(doc, a)) === String(byNM(doc, 'c1').ref)).length === 3, 'count: its own ticks still point at the first');
  doc = await file([tick('c1', 100, { group: 'g1' }), box]);
  ok(String(irtOf(doc, byNM(doc, 'box1'))) === String(byNM(doc, 'c1').ref), 'count: it can stand for a group');
  ok((await importPdf(PDFLib, await doc.save())).markups.every(m => m.group === 'g1'), 'count: and here the group holds');

  const ticksOf = d => annotsOf(d).filter(a => reader(PDFLib, d.context, a.d).name('IT') === 'PolygonCount');
  const totals = async d => { const b = await importPdf(PDFLib, await d.save()); return { ours: b.markups.length, counts: b.foreign.markups.filter(m => m.type === 'count').map(m => m.pts.length) }; };
  doc = await file([tick('c1', 100)]);
  ok((await totals(doc)).ours === 1, 'count: untouched, it comes back as it was made');
  ticksOf(doc)[2].d.set(N('M'), PDFString.of("D:20270301080000+11'00'"));
  let t = await totals(doc); ok(t.ours === 0 && String(t.counts) === '4', `count: a later tick changed in Revu is noticed (${JSON.stringify(t)})`);
  doc = await file([tick('c1', 100)]);
  doc.getPage(0).node.Annots().remove(doc.getPage(0).node.Annots().indexOf(ticksOf(doc)[3].ref));
  t = await totals(doc); ok(t.ours === 0 && String(t.counts) === '3', `count: a tick deleted in Revu is noticed (${JSON.stringify(t)})`);
  doc = await file([tick('c1', 100)]);
  { const last = ticksOf(doc)[3].d, extra = PDFLib.PDFDict.withContext(doc.context); for (const [k, v] of last.entries()) if (!/Redline/.test(String(k))) extra.set(k, v); extra.set(N('NM'), PDFString.of('ADDEDINREVUXXXXX')); doc.getPage(0).node.addAnnot(doc.context.register(extra)); }
  t = await totals(doc); ok(t.ours === 0 && String(t.counts) === '5', `count: a tick added in Revu is noticed (${JSON.stringify(t)})`);

  // Saved and opened over and over: nothing piles up and nothing drifts.
  let ms = [500, 100, 1000].map((r, i) => ({ ...base, id: `d${i}`, type: 'dim', mpp: r * 0.0254 / 72, p1: { x: 100.123456, y: 100 + i }, p2: { x: 100.123456 + 0.333 / (r * 0.0254 / 72), y: 100 + i }, fontSize: 12 })), bytes = src, sizes = [], drift = 0;
  for (let i = 0; i < 4; i++) {
    const back = await importPdf(PDFLib, await save(bytes, ms, null));
    bytes = back.baseBytes; ms = back.markups;
    sizes.push((await load(bytes)).context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && String(o.get(N('Type'))) === '/Measure').length);
    for (const m of ms) drift = Math.max(drift, Math.abs(Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y) * m.mpp * 1000 - 333));
  }
  ok(sizes.every(s => s === sizes[0]), `lengths: no scales are left behind (${sizes})`);
  ok(drift < 0.05, `lengths: 333 mm stays 333 mm (off by ${drift.toFixed(4)})`);
}
// 10. A colleague's status on one of Redline's own markups, taken off here, stays off.
{
  const box = { id: 'mine1', page: 0, color: '#ff0000', width: 2, opacity: 1, k: 1, type: 'rect', rect: { x: 50, y: 50, w: 40, h: 40 }, fill: null };
  const doc = await load(await save(src, [box], null)), ctx = doc.context, main = annotsOf(doc).find(a => reader(PDFLib, ctx, a.d).text('NM') === 'mine1');
  doc.getPage(0).node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', F: 30, Rect: [0, 0, 18, 20], IRT: main.ref, NM: PDFString.of('COLLEAGUESTATUSX'), T: PDFString.of('A. Colleague'), StateModel: PDFString.of('Review'), State: PDFString.of('Completed'), M: PDFString.of("D:20260301080000+11'00'"), CreationDate: PDFString.of("D:20260301080000+11'00'") })));
  let back = await importPdf(PDFLib, await doc.save()), m = back.markups[0];
  ok(m && m.review && m.review.state === 'Completed' && m.review.by === 'A. Colleague', 'own markup: a colleague\'s status is read');
  for (let i = 0; i < 3; i++) {
    delete m.review;
    back = await importPdf(PDFLib, await save(back.baseBytes, [m], back.foreign.registry)); m = back.markups[0];
    ok(m && !m.review, `own markup: status taken off, saved and opened again (${i + 1}): still off (${JSON.stringify(m && m.review)})`);
  }
}

// 11. Pictures made only to show a markup are not put into the file with it.
{
  const back = await importPdf(PDFLib, src), pic = { id: 'jPICTURE', kind: 'img', mime: 'image/png', w: 1, h: 1, alpha: true, bytes: Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0)) };
  const ms = back.foreign.markups, ext = ms.filter(m => m.type === 'ext'), size = async list => (await exportPdf(PDFLib, src, list, { font, registry: back.foreign.registry, assets: new Map([[pic.id, pic]]), matrices: null })).length;
  ok(ext.length > 0, 'there are pictures in the test file');
  const before = await size(ms), seen = ms.map(m => (m.type === 'ext' ? { ...m, pic: pic.id } : m)), after = await size(seen);
  ok(after === before, `looking at a stamp does not make the file larger (${before} and ${after})`);
}
console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
