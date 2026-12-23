// More of what a colleague's program can do to a drawing between two saves: a symbol moved AND written on, photo pages, attachments,
// sheets that were copied, turned or cropped there, groups that hold a count, and what lies over what when a drawing is flattened.
// Usage: node tests/pdf-more-test.mjs [-v]     (tests/safety-test.mjs holds the first part; everything here is invented)
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf, viewToPdfMatrix } from '../app/js/pdf-export.js';
import { reader, shownBox } from '../app/js/foreign.js';
import { buildShapes } from '../app/js/shapes.js';
import { sampleAssets } from './sample-assets.mjs';
import { sampleMarkups } from './sample-markups.mjs';

const { PDFName, PDFDict, PDFString, PDFHexString, PDFRef, PDFArray, PDFNumber, degrees } = PDFLib, N = PDFName.of, font = makeFont(PDFLib), TURNS = [0, 90, 180, 270];
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const clone = o => JSON.parse(JSON.stringify(o)), near = (a, b, t = 0.06) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
const load = b => PDFLib.PDFDocument.load(b, { updateMetadata: false });

/** Open a PDF the way the app does. have = the symbols and pictures this device knows (null: not asked). */
async function open(bytes, have = null) {
  const i = await importPdf(PDFLib, bytes, undefined, have);
  return { base: i.baseBytes, own: i.markups, theirs: i.foreign.markups, markups: clone([...i.foreign.markups, ...i.markups]), registry: i.foreign.registry, assets: new Map(i.assets.map(a => [a.id, a])) };
}
/** Save the way the app does: with the place of every page as it is shown. */
async function save(s, more = {}) {
  const matrices = {};
  (await load(s.base)).getPages().forEach((p, i) => { matrices[i] = viewToPdfMatrix(p.getRotation().angle, shownBox(p)); });
  return exportPdf(PDFLib, s.base, s.markups, { font, author: 'Me', registry: s.registry, assets: s.assets, matrices, ...more });
}
const again = async (s, times = 1) => { for (; times; times--) s = await open(await save(s)); return s; };
/** Every annotation in a PDF, in order: { nm, d, r, page, ref }. */
const list = doc => doc.getPages().flatMap((p, page) => { const a = p.node.Annots(); return a ? Array.from({ length: a.size() }, (_, i) => { const d = a.lookup(i), r = reader(PDFLib, doc.context, d); return { nm: r.text('NM'), d, r, page, ref: a.get(i) }; }) : []; });
const named = (doc, nm, page = null) => list(doc).find(a => a.nm === nm && (page === null || a.page === page));
/** What a colleague's program does when it changes a markup: new values, and a new date. */
const change = (doc, a, keys = {}) => { for (const [k, v] of Object.entries({ M: PDFString.of("D:20270101090000+11'00'"), ...keys })) a.d.set(N(k), Array.isArray(v) ? doc.context.obj(v) : v); };
const slide = (doc, a, dx, dy) => change(doc, a, { Rect: a.r.nums('Rect').map((v, i) => v + (i % 2 ? dy : dx)) });
/** A drawing with a colleague's squares on its first sheet: { name: [x0, y0, x1, y1] }. */
async function drawing(squares = {}, { pages = 1, turn = 0, size = [600, 800] } = {}) {
  const doc = await PDFLib.PDFDocument.create();
  for (let i = 0; i < pages; i++) { const p = doc.addPage(size); p.drawText(`Sheet ${i + 1}`, { x: 40, y: 40, size: 12 }); p.setRotation(degrees(turn)); }
  for (const [name, Rect] of Object.entries(squares)) put(doc, 0, { Subtype: 'Square', NM: PDFString.of(name), Rect, C: [1, 0, 0], BS: { W: 2, S: 'S' } });
  return doc.save();
}
/** One annotation of a colleague's. ap: how it is drawn, in the page's own numbers. */
function put(doc, page, o, ap = null) {
  const ctx = doc.context, a = ctx.obj({ Type: 'Annot', F: 4, T: PDFString.of('Colleague'), M: PDFString.of("D:20261101090000+11'00'"), ...o });
  if (ap) a.set(N('AP'), ctx.obj({ N: ctx.register(ctx.flateStream(ap, { Type: 'XObject', Subtype: 'Form', BBox: o.Rect })) }));
  const ref = ctx.register(a);
  doc.getPage(page).node.addAnnot(ref);
  return ref;
}
/** A sheet copied, or put in from another file, in another program: it goes to the end. */
const addSheet = async (doc, bytes, i = 0) => { doc.addPage((await doc.copyPages(await load(bytes), [i]))[0]); return doc; };
const text = v => (v && v.contents !== undefined && !(v instanceof PDFRef) ? Buffer.from(PDFLib.decodePDFRawStream(v).decode()).toString('latin1') : '');
const contentOf = (doc, p) => { const c = p.node.Contents(); return (c instanceof PDFArray ? c.asArray().map(r => doc.context.lookup(r)) : [c]).map(text).join('\n'); };
/** The photos that have a page to be seen on, by the number of their pin. */
const photosIn = doc => doc.getPages().flatMap(p => { const m = /<50686F746F20([0-9A-F]+)>/i.exec(contentOf(doc, p)); return m ? [Buffer.from(m[1], 'hex').toString()] : []; }).sort().join();
/** Every point of a markup that marks a place on the drawing, on the paper itself: the same however the sheet is turned or cropped. */
function placeOf(m, page) {
  const M = viewToPdfMatrix(page.getRotation().angle, shownBox(page)), at = (x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]], out = [];
  if (m.rect) {
    const r = m.rect, a = ((m.rot || 0) * Math.PI) / 180, [ux, uy] = [Math.cos(a), Math.sin(a)];
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const x = (u * r.w) / 2, y = (v * r.h) / 2; return at(r.x + r.w / 2 + x * ux - y * uy, r.y + r.h / 2 + x * uy + y * ux); });
    if (m.type === 'stamp' || m.type === 'sketch') out.push(...c); else out.push([Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1]))], [Math.max(...c.map(p => p[0])), Math.max(...c.map(p => p[1]))]);
    for (const s of m.strokes || []) for (const [u, v] of s) out.push(at(r.x + u * r.w, r.y + v * r.h));
  }
  for (const k of ['tip', 'p', 'p1', 'p2']) if (m[k]) out.push(at(m[k].x, m[k].y));
  for (const p of m.pts || []) out.push(at(...p));
  if (m.box || m.at) { const s = buildShapes(m, font, pics), b = s.textBox || s.bbox; out.push(at(b.x + b.w / 2, b.y + b.h / 2)); }       // words and legends stay level: it is their middle that keeps its place
  return out.flat();
}

const look = { k: 1, page: 0, color: '#e11d2a', width: 2, opacity: 1, fill: null, fillOpacity: 0.25 }, words = { textColor: '#e11d2a', fontSize: 12, head: 'none', border: false };
const pics = new Map(sampleAssets().list.map(a => [a.id, a])), pic = [...pics.values()].find(a => a.mime === 'image/jpeg'), exit = [...pics.values()].find(a => a.kind === 'vec');
const symbol = (id, x, more = {}) => ({ id, type: 'stamp', page: 0, k: 1, sym: exit.id, name: 'Exit sign', rect: { x, y: 200, w: 40, h: 30 }, nw: 40, nh: 30, rot: 0, opacity: 1, tint: null, ...more });
const box = (id, x, more = {}) => ({ ...look, id, type: 'rect', rect: { x, y: 300, w: 50, h: 40 }, ...more });
const pin = (id, no = 1, photos = [], more = {}) => ({ id, type: 'pin', page: 0, k: 1, n: no, size: 1, p: { x: 100 + 80 * no, y: 120 }, color: '#e11d2a', opacity: 1, note: 'Cracked cover', photos, ...more });
const cloudplus = (id, more = {}) => ({ ...look, ...words, id, type: 'cloudplus', rect: { x: 200, y: 400, w: 90, h: 60 }, text: 'Move this', box: { align: 'l', ax: 350, ay: 420 }, ...more });
const count = (id, more = {}) => ({ ...look, id, type: 'count', pts: [[100, 550], [140, 550], [180, 550]], label: 'GPO', size: 1, ...more });
/** One of every kind of markup, with names that say what they are. */
const everything = () => sampleMarkups(0).filter(m => m.sym !== 'gone').map((m, i) => ({ ...m, id: `${m.type}${i}` }));
const start = async (markups, ...how) => { const s = await open(await drawing(...how)); s.assets = pics; s.markups.push(...markups); return s; };

// 1. A symbol or a pin that somebody moved AND changed in some other way: the change is not lost with the next save.
for (const [what, key, value] of [
  ['written on', 'Contents', PDFHexString.fromText('Wrong fitting here')], ['given a subject', 'Subj', PDFHexString.fromText('Lighting')], ['locked', 'F', PDFNumber.of(132)],
  ['turned', 'Rotation', PDFNumber.of(90)], ['filled in in the columns', 'BSIColumnData', [PDFString.of('Level 1')]], ['put on another layer', 'OC', null],
]) {
  const doc = await load(await save(await start([symbol('sym', 100), pin('pin')]))), said = (d, a) => { const v = d.context.lookup(a.d.get(N(key))); return String(v instanceof PDFDict ? v.get(N('Name')) : v); }, want = {};
  for (const id of ['sym', 'pin']) {
    const layer = value || doc.context.register(doc.context.obj({ Type: 'OCG', Name: PDFString.of('Checked') }));
    if (!value) doc.catalog.set(N('OCProperties'), doc.context.obj({ OCGs: [layer], D: { Order: [layer] } }));
    slide(doc, named(doc, id), 30, -20); change(doc, named(doc, id), { [key]: layer });
    want[id] = [said(doc, named(doc, id)), named(doc, id).r.nums('Rect')];
  }
  const out = await load(await save(await again(await open(await doc.save()))));
  for (const id of ['sym', 'pin']) { const a = named(out, id); ok(a && said(out, a) === want[id][0] && near(a.r.nums('Rect'), want[id][1]), `moved and ${what}: the ${id === 'sym' ? 'symbol' : 'pin'} is still so after two saves`); }
}

// 2. The page of a photo goes only if its pin is back and can make it again. Whatever was done to the pins, every photo can be seen, once.
for (const [what, act, stay] of [
  ['nothing was done', () => {}, ''], ['a pin was only moved', doc => slide(doc, named(doc, 'pin2'), 9, 5), ''],
  ['a pin was written on', doc => change(doc, named(doc, 'pin2'), { Contents: PDFHexString.fromText('Seen') }), '2'],
  ['a pin was deleted', doc => { const a = doc.getPage(0).node.Annots(); a.remove(a.indexOf(named(doc, 'pin2').ref)); }, '2'],
  ['the sheet was flattened', doc => doc.getPage(0).node.delete(N('Annots')), '1,2,3'],
]) for (const old of [false, true]) {
  const photos = [1, 2, 3].map(i => ({ ...pic, id: `photo${i}` })), first = await start([1, 2, 3].map(i => pin(`pin${i}`, i, [`photo${i}`])));
  first.assets = new Map(photos.map(a => [a.id, a]));
  const doc = await load(await save(first));
  if (old) for (const p of doc.getPages().slice(1)) p.node.set(N('RedlinePage'), doc.context.obj(true));       // the version before did not say whose page it is
  act(doc);
  const s = await open(await doc.save()), left = photosIn(await load(s.base)), once = photosIn(await load(await save(s))), twice = photosIn(await load(await save(await again(s))));
  ok(left === stay && once === '1,2,3' && twice === '1,2,3', `photos${old ? ' (file of the version before)' : ''}, ${what}: only the page nobody can make again stays (${left || 'none'}), and every photo is there once in the next saves (${once} then ${twice})`);
}
{ // Flattened by Redline itself, and a new pin put on it later.
  const s = await open(await save(await start([pin('one', 1, [pic.id]), pin('two', 2, [pic.id])]), { flatten: true }));
  s.assets = pics; s.markups.push(pin('new', 7, [pic.id]));
  ok(photosIn(await load(await save(await again(s)))) === '1,2,7', 'photos: those of a flattened drawing stay when a new pin comes');
}

// 3. A file or a link hung on a markup in another program stays on it, on Redline's own markups and on the colleague's.
{
  const doc = await load(await save(await start([box('own', 100), symbol('sym', 200), pin('pin')], { THEIRSXXXXXXXXXX: [300, 300, 360, 340] }))), ctx = doc.context;
  const file = ctx.register(ctx.obj({ Type: 'Filespec', F: PDFString.of('photo.jpg') })), act = ctx.obj([{ S: 'URI', URI: PDFString.of('https://example.com') }]);
  for (const id of ['own', 'sym', 'pin', 'THEIRSXXXXXXXXXX']) { const a = named(doc, id); a.d.set(N('Attachments'), ctx.obj([file])); a.d.set(N('BSIActions'), act); }
  slide(doc, named(doc, 'sym'), 10, 10);
  let s = await open(await doc.save());
  for (const m of s.markups) if (m.type === 'rect') m.color = '#0a5a0b';
  for (let round = 1; round <= 3; round++) {
    const b = await save(s), d = await load(b), lost = ['own', 'sym', 'pin', 'THEIRSXXXXXXXXXX'].filter(id => { const a = named(d, id); return !a || !a.r.has('Attachments') || !a.r.has('BSIActions') || !(d.context.lookup(a.d.get(N('Attachments'))).lookup(0) instanceof PDFDict); });
    ok(!lost.length, `hung on: file and link are there after save ${round}${lost.length ? ` (not on ${lost})` : ''}`);
    s = await open(b);
  }
}

// 4. A sheet put into another PDF by another program leaves Redline's symbols behind. A device that does not have them keeps the drawing of them.
{
  const doc = await addSheet(await PDFLib.PDFDocument.create(), await save(await start([symbol('sym', 100), box('own', 200)]))), there = await doc.save();
  const drawn = d => { const a = named(d, 'sym'), ap = a && a.r.sub('AP'); return ap ? text(d.context.lookup(ap.raw('N'))) : ''; };
  const s = await open(there, new Set()), bytes = await save(s);
  ok(s.theirs.some(m => m.id === 'sym') && s.own.map(m => m.id).join() === 'own', `unknown symbol: it is shown as it is in the file (${s.markups.map(m => `${m.id} ${m.type}`)})`);
  ok(drawn(await load(bytes)) && drawn(await load(bytes)) === drawn(doc), 'unknown symbol: saved there, it looks the same');
  const home = (await open(bytes, new Set([exit.id]))).own.find(m => m.id === 'sym');
  ok(home && home.type === 'stamp' && home.sym === exit.id, 'unknown symbol: back on a device that has it, it is that symbol again');
}

// 5. A sheet copied in another program: a Cloud+, a count and a group come along whole. Also if the copy was then turned.
for (const turn of TURNS) {
  const s = await start([cloudplus('cp', { group: 'G' }), count('ct', { group: 'G' }), box('own', 100, { group: 'G' })]), bytes = await save(s), doc = await addSheet(await load(bytes), bytes);
  doc.getPage(1).setRotation(degrees(turn));
  const file = await doc.save(), t = await open(file), on = p => t.own.filter(m => m.page === p), marks = async b => list(await load(b)).filter(a => a.r.name('Subtype') !== 'FreeText' && !a.nm.startsWith('ct')).map(a => [a.page, ...a.r.nums('Rect').map(v => Math.round(v * 10) / 10)].join(' ')).sort().join('|');
  ok(t.own.length === 6 && !t.theirs.length && [0, 1].every(p => on(p).find(m => m.type === 'count').pts.length === 3), `copied sheet, turned ${turn}: both Cloud+ and both counts are Redline's, whole (${t.markups.map(m => `${m.id} ${m.type}`)})`);
  ok([0, 1].every(p => on(p)[0].group && new Set(on(p).map(m => m.group)).size === 1) && on(0)[0].group !== on(1)[0].group, `copied sheet, turned ${turn}: one group on each sheet`);
  const out = await save(t);
  ok(list(await load(out)).length === list(await load(file)).length && await marks(out) === await marks(file), `copied sheet, turned ${turn}: the next save has every part, in its place`);
}
{ // Two exports of the same drawing, put together. In the second one a markup was added to the group.
  const first = await save(await start([box('a', 100, { group: 'G' }), box('b', 200, { group: 'G' })])), s = await open(first);
  s.markups.push(box('c', 300, { group: 'G' }));
  const t = await open(await (await addSheet(await load(first), await save(s))).save()), names = [0, 1].map(p => [...new Set(t.own.filter(m => m.page === p).map(m => m.group))]);
  ok(t.own.length === 5 && names.every(g => g.length === 1 && g[0]) && names[0][0] !== names[1][0], `joined exports: one group on each sheet (${names.map(g => g.join('+')).join(' and ')})`);
}

{ // One of the two sheets is worked on after the copying, there. Nothing may go, on either sheet, whatever was done to it.
  const drop = (doc, a) => { const l = doc.getPage(a.page).node.Annots(); l.remove(l.indexOf(a.ref)); }, blue = { C: [0, 0, 1] }, seen = { review: { state: 'Accepted', by: 'Me', at: '2026-12-01T00:00:00.000Z' } };
  const onSheets = async b => list(await load(b)).map(a => `${a.r.has('StateModel') ? a.r.text('State') : a.r.name('Subtype')} on ${a.page + 1} at ${a.r.nums('Rect').map(Math.round)}`).sort();
  const first = await save(await start([cloudplus('cp', seen), count('ct', seen), box('own', 100, seen)])), twice = await (await addSheet(await load(first), first)).save();
  for (const [what, act] of [
    ['the note of a Cloud+ was rewritten', (doc, p) => change(doc, named(doc, 'cp', p), { Contents: PDFHexString.fromText('By the office') })],
    ['the cloud of a Cloud+ was recoloured', (doc, p) => change(doc, named(doc, 'cp-0', p), blue)], ['the cloud of a Cloud+ was deleted', (doc, p) => drop(doc, named(doc, 'cp-0', p))],
    ['a count was recoloured', (doc, p) => change(doc, named(doc, 'ct', p), blue)], ['a tick of a count was deleted', (doc, p) => drop(doc, named(doc, 'ct-1', p))], ['a box was recoloured', (doc, p) => change(doc, named(doc, 'own', p), blue)],
  ]) for (const p of [0, 1]) {
    const doc = await load(twice); act(doc, p);
    const file = await doc.save(), want = await onSheets(file), one = await save(await open(file)), two = await save(await open(one)), off = [await onSheets(one), await onSheets(two)].map(l => want.filter(x => !l.includes(x)).length + l.filter(x => !want.includes(x)).length);
    ok(off.join() === '0,0', `copied sheet, then on sheet ${p + 1} ${what}: everything is there after two saves${off.join() === '0,0' ? '' : ` (${off} markups gone or new)`}`);
  }
}
{ // The same sheet copied again in another session, the copy right behind it: a group is on one sheet, and nothing points at another sheet.
  let file = await save(await start([box('a', 100, { group: 'G' }), box('b', 200, { group: 'G' })]));
  for (let copy = 2; copy <= 4; copy++) {
    const doc = await load(file); doc.insertPage(1, (await doc.copyPages(await load(file), [0]))[0]);
    const s = await open(await doc.save()), on = [...new Set(s.own.map(m => `${m.group} on ${m.page + 1}`))];
    file = await save(s);
    const all = list(await load(file)), away = all.filter(a => a.r.ref('IRT') && all.find(b => b.ref === a.r.ref('IRT')).page !== a.page);
    ok(on.length === copy && new Set(s.own.map(m => m.group)).size === copy && !away.length, `the same sheet copied ${copy - 1} times, a save in between: one group on each sheet (${on.join(', ')}; ${away.length} point at another sheet)`);
  }
}

// 6. A sheet turned or cropped in another program: every kind of markup stays on its place on the drawing, and turned back it is as it was.
const legend = { id: 'legend', type: 'legend', page: 0, k: 1, at: { x: 500, y: 60 }, size: 10, title: 'Legend', scope: 'page', show: { counts: true, colours: true }, rows: [{ kind: 'count', label: 'Downlights', color: '#16a34a', n: 5 }], color: '#16181d', opacity: 1 };
for (const from of TURNS) for (const to of TURNS) {
  const crop = (from + to) % 180 ? [50, 60, 800, 500] : null, s = await start([...everything(), legend], {}, { size: [842, 595], turn: from }), what = `turned from ${from} to ${to}${crop ? ' and cropped' : ''}`;
  const doc = await load(await save(s, { photoPages: false })), page = doc.getPage(0), was = new Map(s.markups.map(m => [m.id, placeOf(m, page)]));
  page.setRotation(degrees(to)); if (crop) page.node.set(N('CropBox'), doc.context.obj(crop));
  const t = await open(await doc.save()), sheet = (await load(t.base)).getPage(0), off = s.markups.filter(m => { const b = t.own.find(x => x.id === m.id); return !b || !near(placeOf(b, sheet), was.get(m.id)); });
  ok(!off.length, `${what}: every markup is on its place${off.length ? ` (not ${off.map(m => m.id)})` : ''}`);
  const back = await load(await save(t, { photoPages: false })); back.getPage(0).setRotation(degrees(from)); back.getPage(0).node.delete(N('CropBox'));
  const u = await open(await back.save()), nums = m => (JSON.stringify({ ...m, id: 0, rot: ((m.rot || 0) % 360 + 360) % 360 }).match(/-?\d+(\.\d+)?(e-?\d+)?/g) || []).map(Number);
  const other = s.markups.filter(m => { const b = u.own.find(x => x.id === m.id); return !b || !['text', 'type', 'color', 'group', 'label'].every(k => m[k] === b[k]) || ['rect', 'box', 'at', 'p', 'p1', 'p2', 'tip', 'pts', 'strokes', 'rot'].some(k => (k in m || k === 'rot') && !near(nums({ v: m[k], rot: m.rot }), nums({ v: b[k], rot: b.rot }), 0.1)); });
  ok(!other.length, `${what}, and back: as it was${other.length ? ` (not ${other.map(m => m.id)})` : ''}`);
}

{ // A callout out of Revu that was recoloured here has the line it had there. Its box stays level when the sheet is turned: the line still has to end at it.
  const doc = await load(await drawing({}, { size: [842, 595] }));
  put(doc, 0, { Subtype: 'FreeText', IT: 'FreeTextCallout', NM: PDFString.of('CALLOUTXXXXXXXXX'), Rect: [180, 290, 520, 340], RD: [2, 5, 160, 5], CL: [518, 295, 380, 332, 360, 332], LE: 'ClosedArrow', Contents: PDFString.of('Move this board'), DA: PDFString.of('1 0 0 rg /Helv 12 Tf'), DS: PDFString.of('font: Helvetica 12pt; color:#FF0000'), BS: { W: 1, S: 'S' } });
  const gap = m => { const s = buildShapes(m, font), b = s.textBox, p = s.parts.find(x => x.leader).leader.at(-1); return Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h)); };
  const s = await open(await doc.save()), m = s.markups[0];
  ok(s.markups.length === 1 && m.type === 'callout' && m.lead && gap(m) < 2, 'Revu callout: read with its own line, which ends at its box');
  m.color = '#0000ff';
  for (const turn of [90, 180, 270]) {
    const there = await load(await save(s)); there.getPage(0).setRotation(degrees(turn));
    const t = await open(await there.save());
    ok(t.own.length === 1 && gap(t.own[0]) < 2, `Revu callout, recoloured here and turned by ${turn} elsewhere: its line ends at its box${t.own.length ? ` (${Math.round(gap(t.own[0]))} pt off)` : ''}`);
  }
}

// 7. Symbols and pins moved on a sheet that is turned as well, round after round.
for (const turn of TURNS) {
  let s = await start([symbol('still', 100), symbol('moved', 200, { rot: 30 }), pin('pin', 1, [pic.id])], {}, { turn }), held = 0, want = null;
  for (let round = 0; round < 3; round++) {
    const doc = await load(await save(s)), rects = () => ['still', 'moved', 'pin'].map(id => named(doc, id).r.nums('Rect'));
    if (want) held += rects().slice(0, 2).every((r, i) => near(r, want[i])) ? 1 : 0;
    slide(doc, named(doc, 'moved'), 17, -9); slide(doc, named(doc, 'pin'), -11, 23);
    want = rects();
    doc.getPage(0).setRotation(degrees((turn + 90 * (round + 1)) % 360));
    s = await open(await doc.save());
    held += s.own.length === 3 && !s.theirs.length ? 1 : 0;
  }
  ok(held === 5, `moved and turned, from ${turn}: after three rounds all are Redline's and where they were put (${held} of 5)`);
}

// 8. A count in one group with a colleague's markup and one of ours stays in it.
for (const first of ['count', 'box']) {
  let s = await start(first === 'count' ? [count('ct'), box('own', 100)] : [box('own', 100), count('ct')], { THEIRSXXXXXXXXXX: [300, 300, 360, 340] });
  for (const m of s.markups) m.group = 'mix';
  const held = [];
  for (let round = 0; round < 3; round++) { s = await again(s); held.push(s.markups.length === 3 && !!s.markups[0].group && new Set(s.markups.map(m => m.group)).size === 1); }
  ok(held.every(Boolean), `mixed group, our ${first} first: all three are together after each of three rounds (${held})`);
}

// 9. Flattened, a colleague's drawing looks as it did: what lay on top lies on top.
{
  const doc = await load(await drawing({}, { pages: 2 })), note = { Subtype: 'FreeText', ITEx: 'PolyText', DS: PDFString.of('font: Helvetica 12pt; color:#FF0000'), Rect: [150, 170, 360, 230], NM: PDFString.of('NOTEXXXXXXXXXXXX'), Contents: PDFString.of('MOVE THIS'), DA: PDFString.of('1 0 0 rg /Helv 12 Tf') };
  // Sheet 1: a filled cloud with its note, the cloud below and pointing at the note. Sheet 2: a white square, and a locked stamp on it.
  const cloud = put(doc, 0, { Subtype: 'Polygon', IT: 'PolygonCloud', ITEx: 'PolyText', FillOpacity: 1, BS: { W: 2, S: 'S' }, BE: { S: 'C', I: 2 }, Rect: [100, 100, 400, 300], Vertices: [110, 110, 390, 110, 390, 290, 110, 290], C: [1, 0, 0], IC: [1, 1, 0], NM: PDFString.of('CLOUDXXXXXXXXXXX') }, '1 1 0 rg 101 101 298 198 re f');
  const top = put(doc, 0, { ...note }, '1 0 0 rg 151 171 208 58 re f');
  doc.context.lookup(cloud).set(N('IRT'), top); doc.context.lookup(cloud).set(N('RT'), N('Group'));
  put(doc, 1, { Subtype: 'Square', Rect: [100, 100, 400, 300], C: [0, 0, 0], IC: [1, 1, 1], NM: PDFString.of('WHITEXXXXXXXXXXX') }, '1 1 1 rg 102 102 296 196 re f');
  put(doc, 1, { Subtype: 'Stamp', Rect: [150, 150, 350, 250], F: 132, NM: PDFString.of('LOCKEDSTAMPXXXXX') }, '0 0.6 0 rg 152 152 196 96 re f');
  const out = await load(await save(await open(await doc.save()), { flatten: true }));
  const layers = out.getPages().map(p => { const x = p.node.Resources().lookup(N('XObject')); return [...contentOf(out, p).matchAll(/\/(\S+) Do/g)].map(m => (/^(\d+) \1 /.exec((/rg (.*)/.exec(text(x.lookup(N(m[1])))) || [])[1] || '') || [])[1] || text(x.lookup(N(m[1]))).split(' ')[4]); });
  ok(layers[0].join() === '101,151', `flattened: the note is over its filled cloud (${layers[0]})`);
  ok(layers[1].join() === '102,152', `flattened: a locked stamp is over the white square it was put on (${layers[1]})`);
}

// 10. A bit of everything, by chance but always the same: two people take turns. What one leaves in the file is there after the other has saved it.
let lost = [], steps = 0;
for (let seed = 1; seed <= 12; seed++) {
  let a = seed * 2654435761, s = await start([], { THEIRS1XXXXXXXXX: [60, 60, 120, 100], THEIRS2XXXXXXXXX: [160, 60, 220, 100] }, { pages: 2, size: [842, 595] }), turned = false, copied = false;
  const chance = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, any = l => l[Math.floor(chance() * l.length)];
  for (let round = 1; round <= 4; round++) {
    // here
    for (let k = 0; k < 3; k++) s.markups.push({ ...any(everything()), id: `new${seed}x${round}x${k}`, page: Math.floor(chance() * 2), group: undefined });
    const pair = s.markups.filter(m => m.page === 0 && !m.group && m.type !== 'count').slice(-2);
    if (pair.length === 2 && chance() < 0.5) for (const m of pair) m.group = `pair${seed}x${round}`;
    if (chance() < 0.4) s.markups.splice(Math.floor(chance() * s.markups.length), 1);
    // there: a sheet is copied once at the most
    const doc = await load(await save(s, { photoPages: false })), whole = l => l.filter(x => !x.r.has('RedlinePart'));
    for (let k = 0; k < 2; k++) {
      const x = any(whole(list(doc))), what = Math.floor(chance() * 6), p = any(doc.getPages());
      if (what === 0 && x.r.name('Subtype') === 'Stamp') slide(doc, x, 12, -8);
      else if (what === 1) change(doc, x, { Contents: PDFHexString.fromText(`Seen ${round}`) });
      else if (what === 2) change(doc, x, { F: PDFNumber.of(132) });
      else if (what === 3) x.d.set(N('Attachments'), doc.context.obj([PDFString.of('photo.jpg')]));
      else if (what === 4) { p.setRotation(degrees((p.getRotation().angle + 90) % 360)); turned = true; }
      else if (what === 5 && !copied) { await addSheet(doc, await doc.save(), 1); copied = true; }
      steps++;
    }
    // here again. Words stay level when a sheet is turned, so there only their number counts.
    const file = await doc.save(), now = list(await load(file));
    s = await open(file); for (const [id, v] of pics) s.assets.set(id, v);
    const after = list(await load(await save(s, { photoPages: false })));
    for (const x of now) {
      const i = after.findIndex(y => y.page === x.page && y.r.name('Subtype') === x.r.name('Subtype') && ['Attachments', 'RedlinePart'].every(k => y.r.has(k) === x.r.has(k)) && (x.r.has('RedlinePart') || (y.r.num('F', 0) === x.r.num('F', 0) && y.r.text('Contents') === x.r.text('Contents'))) && (turned || near(y.r.nums('Rect'), x.r.nums('Rect'))));
      if (i < 0) lost.push(`seed ${seed}, round ${round}: ${x.nm} on sheet ${x.page + 1}`); else after.splice(i, 1);
    }
    for (const y of after) lost.push(`seed ${seed}, round ${round}: ${y.nm} is new on sheet ${y.page + 1}`);
  }
}
ok(!lost.length, `taking turns: after ${steps} changes by the colleague nothing is lost and nothing is there twice${lost.length ? ` (${lost.length}: ${lost.slice(0, 4).join('; ')})` : ''}`);

console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
