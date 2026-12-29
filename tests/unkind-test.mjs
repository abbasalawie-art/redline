// What comes in from somebody unkind: a PDF, a tool set, a symbol or settings with something in them that Redline would never write. It is shown as
// what it is or left out, and what can be read beside it is read. (tests/features/unkind.js does the same in the app.)
// Usage: node tests/unkind-test.mjs [-v]
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { markupFrom, symbolFrom, settingsFrom, besideFrom } from '../app/js/info.js';
import { dropHidden } from '../app/js/off-layers.js';
import { makeToolsets } from '../app/js/toolsets.js';
import { sampleMarkups } from './sample-markups.mjs';

const { PDFName, PDFHexString, PDFString, PDFDict } = PDFLib, N = PDFName.of, X = t => PDFHexString.fromText(t), font = makeFont(PDFLib), assets = { get: () => null };
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const load = b => PDFLib.PDFDocument.load(b, { updateMetadata: false }), warn = console.warn, quiet = async fn => { console.warn = console.log = () => {}; try { return await fn(); } finally { console.warn = warn; console.log = log; } }, log = console.log;
const EVIL = '"><img src=x onerror="window.__bad=1"><script>window.__bad=1</script>', plan = new Uint8Array(fs.readFileSync(new URL('test-features.pdf', import.meta.url)));
const write = (markups, more = {}) => exportPdf(PDFLib, plan, markups, { font, author: 'M. Tester', assets, photoPages: false, matrices: null, ...more });
const took = async fn => { const t = Date.now(), got = await fn(); return [got, Date.now() - t]; };

// ---- Redline's own record of a markup, with every value changed to one that nobody would put there ----
const kinds = new Set(), base = sampleMarkups(0).filter(m => m.type !== 'stamp' && !m.photo && !kinds.has(m.type) && kinds.add(m.type));
ok(base.every(m => markupFrom(m) === m) && base.length > 12, `one of each kind is taken as it is (${base.length})`);
{
  const pdf = await load(await write(base)), page = pdf.getPages()[0], mains = page.node.Annots().asArray().map(r => pdf.context.lookup(r)).filter(d => d.get(N('RedlineData')));
  const ODD = [null, EVIL, 1e308, 9e7, {}, [], { x: null, y: 'a' }, { state: 5, by: 5, at: 5 }, [[null, 'x']], [[1, 1]], true], list = [];
  for (const d of mains) {
    const rec = JSON.parse(d.lookup(N('RedlineData')).decodeText());
    for (const key of [...Object.keys(rec.m), 'photo', 'photos', 'group', 'review', 'talk', 'rs', 'dash', 'cols']) for (const v of ODD) {
      const c = d.clone(), id = `f${list.length}`; c.delete(N('RedlinePart')); c.set(N('NM'), PDFString.of(id));
      c.set(N('RedlineData'), X(JSON.stringify({ ...rec, m: { ...rec.m, id, [key]: v } }))); list.push(pdf.context.register(c));
    }
  }
  for (const m of [null, 5, [], 'x', {}, { type: '__proto__', id: 'a' }, { type: 'constructor', id: 'b', k: 1 }, { type: 'rect', id: 'c', rect: { x: 0, y: 0, w: 1 }, k: 1 }]) { const c = mains[0].clone(); c.delete(N('RedlinePart')); c.set(N('RedlineData'), X(JSON.stringify({ m }))); list.push(pdf.context.register(c)); }
  page.node.set(N('Annots'), pdf.context.obj([...page.node.Annots().asArray(), ...list]));
  const bytes = await pdf.save(), got = await quiet(() => importPdf(PDFLib, bytes)).catch(e => ({ error: e.message, markups: [], foreign: { markups: [] } }));
  ok(!got.error && base.every(m => got.markups.some(x => x.id === m.id)), `a PDF with ${list.length} records that are not sound opens, and those that are sound are read (${got.error || got.markups.length})`);
  ok(got.foreign.markups.length > 500, `and the others are still there, as what they are in the file (${got.foreign.markups.length})`);
  const failed = []; await quiet(async () => { for (const m of got.markups) for (const flatten of [false, true]) try { await write([m], { flatten }); } catch (e) { failed.push(`${m.type}: ${e.message}`); } });
  ok(got.markups.length > base.length && !failed.length, `each of the ${got.markups.length} that were taken can be drawn into a PDF ${[...new Set(failed)].slice(0, 3)}`);
}

// ---- symbols, and settings out of a backup ----
const line = { d: [['M', 0, 0], ['L', 5, 5]], stroke: '#000000', fill: null, w: 1 }, word = { t: 'text', s: 'P1', x: 2, y: 2, size: 5, color: '#000000' }, sym = items => symbolFrom({ w: 10, h: 10, items });
ok(sym([line, word, { ...line, stroke: null, fill: 'hatch', dash: [2, 1] }]) && sym([]), 'a symbol of lines, words and a hatch is taken');
ok([null, 7, 'x', [null], [{ ...line, d: 'M0 0' }], [{ ...line, d: [['M', '"><', 0]] }], [{ ...line, stroke: EVIL }], [{ ...line, fill: 'url(//x)"' }], [{ ...line, w: '1' }], [{ ...line, dash: ['a'] }], [{ ...word, s: {} }], [{ ...word, x: null }], [{ ...word, size: 1e300 }]].every(i => !sym(i)) && !symbolFrom({ w: 1e300, h: 1, items: [line] }) && !symbolFrom({ w: 0, h: 1, items: [] }), 'one that could not be drawn is not');
{
  const sound = { author: 'M. Tester', signature: { aspect: 2, strokes: [[[0, 0], [1, 1]]] }, stamps: ['HOLD'], favourites: [{ id: 'a', tool: 'rect', name: 'Red box', style: { color: '#e11d2a', width: 2 } }], reviewStamps: [{ id: 'r', title: 'Seen', color: '#15803d', note: '', name: true }], me: { also: ['Tester, M'], not: [], phone: '1', email: 'a@b.example' }, jobs: [{ key: 'n:1', number: '1' }], trades: ['Fire'], setFine: { a: ['b'] }, setBlocks: [{ mark: 'x' }], report: { title: 'T', company: 'C', logoW: 5, logoH: 5, logo: 'data:image/png;base64,AAAA' }, snap: true };
  ok(JSON.stringify(Object.entries(settingsFrom(sound)).sort()) === JSON.stringify(Object.entries(sound).sort()), 'settings that are sound come out as they went in');
  for (const odd of [null, 7, EVIL, [], [null, 5, EVIL, {}], { a: EVIL }, true]) for (const key of Object.keys(sound)) { const s = settingsFrom({ ...sound, [key]: odd }), t = { ...s, author: [].concat(s.author) };
    if (!(['stamps', 'favourites', 'reviewStamps', 'jobs', 'setBlocks'].every(k => Array.isArray(s[k]) && s[k].every(x => x && (typeof x === 'string') === (k === 'stamps'))) && t.author.every(x => typeof x === 'string') && (s.signature == null || s.signature.strokes) && (s.trades === null || s.trades.every(x => typeof x === 'string')) && (s.me === null || Array.isArray(s.me.also)))) ok(false, `${key} = ${JSON.stringify(odd)}: ${JSON.stringify(s[key])}`); }
  ok(settingsFrom({ report: { logo: 'https://tracker.example/x.png', title: 'T' } }).report.logo === null, 'a logo that would be fetched from the web is not one');
  ok(settingsFrom(null).stamps.length === 0 && settingsFrom('x').favourites.length === 0, 'and no settings at all are none');
}

// ---- what a backup has beside the markups of a drawing ----
{
  const l = { id: 'A', name: 'Arch.pdf', key: 'over.1', color: '#ce5400', fade: 0.8, on: true, under: true, mpps: [null, null], pages: { 0: { page: 0, w: 1, h: 1 } } }, self = { ...l, id: 'B', key: 'self', color: null, next: { 1: 2 }, was: { key: 'x', color: null, pages: [0] } };
  const d = { over: { v: 1, pale: 1, layers: [l, self], cur: 'A', out: ['C'] }, drafts: { 'reply:x': { text: 'Soon', at: 1 } }, vps: [[{ box: [0, 0, 5, 5], mpp: 0.03, ratio: 100 }], null, []],
    trades: { Fire: { last: { at: 5, pins: [['a', 1]], n: 1 }, firm: 'B. Builder' } }, revu: { q: { ref: '5R', page: 0, at: 0, was: {}, notes: [{ ref: '6R', text: 'Hi' }], also: ['7R'] } } }, of = more => besideFrom({ ...d, ...more }), layers = o => of({ over: { ...d.over, layers: [{ ...l, ...o }, self] } }).over.layers.length;
  ok(JSON.stringify(of({})) === JSON.stringify(d), 'overlays, words not sent and scales that are sound come out as they went in');
  ok(layers({ color: 'red;background-image:url(https://tracker.example/x)' }) === 1 && layers({ color: EVIL }) === 1, 'an overlay with an address for a colour stays out: it would go into a style as it is, and what is there is fetched');
  ok([{ pages: 5 }, { pages: { 0: null } }, { name: {} }, { key: null }, { mpps: 'x' }, { fade: 'x' }].every(o => layers(o) === 1) && of({ over: { layers: [null, 5, {}] } }).over.layers.length === 0 && [{ layers: 5 }, 7, null].every(over => of({ over }).over === undefined) && of({ over: { ...d.over, out: 5 } }).over.out === undefined, 'so does one that lies nowhere: one such would keep the whole backup out');
  ok(JSON.stringify(of({ drafts: { a: null, b: 5, c: { text: 5 }, d: { text: 'Soon' } } }).drafts) === '{"d":{"text":"Soon"}}' && of({ drafts: 'x' }).drafts === undefined, 'of the words not sent those that are words');
  ok(JSON.stringify(of({ trades: { Fire: null, Power: { ...d.trades.Fire, last: { at: 5, pins: 'x' }, saved: 7, before: { at: null, pins: [] } }, Data: { last: { at: 5, pins: [null] } } } }).trades) === '{"Power":{"firm":"B. Builder"},"Data":{}}' && JSON.stringify(of({ revu: { q: { ...d.revu.q, notes: 5, also: {} }, r: null } }).revu) === '{"q":{"ref":"5R","page":0,"at":0,"was":{}}}', 'lists that were handed over and replies: what is none is left out, and the comment they belong to stays known');
  ok(['x', 5, [5], [[null]], [[{ box: 5, mpp: 1 }]], [[{ box: [0, 0, 1, 1], mpp: 'x' }]]].every(vps => of({ vps }).vps === undefined), 'scales that are none are read from the PDF again');
}

// ---- annotations of others: loops, thousands of replies, numbers without end ----
const drawing = async fn => { const pdf = await load(plan), ctx = pdf.context, page = pdf.getPages()[0], add = o => { const r = ctx.register(ctx.obj({ Type: 'Annot', Rect: [60, 60, 120, 90], F: 4, ...o })); page.node.addAnnot(r); return r; }; await fn({ pdf, ctx, page, add, on: (r, k, v) => ctx.lookup(r, PDFDict).set(N(k), v) }); return pdf.save(); };
const box = { Subtype: 'Square', C: [1, 0, 0], T: X('A. Colleague'), Contents: X('Look here') };
for (const [what, up] of [['each an answer to the one before', (last) => last], ['all to the markup', (last, first) => first]]) {
  const bytes = await drawing(({ add }) => { const first = add(box); let last = first; for (let i = 0; i < 10000; i++) last = add({ Subtype: 'Text', T: X(`P${i % 7}`), Contents: X(`Reply ${i}`), IRT: up(last, first), RT: 'R', NM: X(`n${i}`), M: X('D:20261210090000Z'), F: 28 }); });
  const [got, ms] = await took(() => importPdf(PDFLib, bytes)), m = got.foreign.markups[0];
  ok(got.foreign.markups.length === 1 && got.foreign.registry[m.id].notes.length === 10000 && ms < 12000, `10,000 replies, ${what}: all are read, in ${ms} ms`);
}
{
  const bytes = await drawing(({ pdf, ctx, add, on }) => {
    const a = add(box), b = add({ Subtype: 'Text', Contents: X('one'), IRT: a, RT: 'R' }), c = add({ Subtype: 'Text', Contents: X('two'), IRT: b, RT: 'R' }), g = add({ ...box, RT: 'Group' }), g2 = add({ ...box, RT: 'Group', IRT: g }), p = add({ Subtype: 'Popup', Parent: a });
    on(b, 'IRT', c); on(g, 'IRT', g2); on(a, 'IRT', a); on(a, 'Popup', p); on(p, 'Popup', p);
    const o = ctx.register(ctx.obj({ Title: X('Loop') })); for (const k of ['Next', 'First', 'Last']) on(o, k, o); pdf.catalog.set(N('Outlines'), ctx.register(ctx.obj({ First: o, Last: o, Count: 9e9 })));
  });
  const [got, ms] = await took(() => importPdf(PDFLib, bytes));
  ok(got.foreign.markups.length === 3 && ms < 3000, `replies, groups and bookmarks that lead to themselves: the ${got.foreign.markups.length} boxes are read`);
  for (const flatten of [false, true]) { const b = await exportPdf(PDFLib, got.baseBytes, got.foreign.markups, { font, author: 'M. Tester', assets, flatten, registry: got.foreign.registry }); ok((await load(b)).getPageCount() === (await load(plan)).getPageCount(), `and the drawing goes out again${flatten ? ', flattened' : ''}`); }
}
{
  const bytes = await drawing(({ add }) => { for (const v of [1e30, -1e30, 1e300]) { add({ ...box, Rect: [0, 0, v, v] }); add({ Subtype: 'Line', L: [0, 0, v, v], C: [v, v, v] }); add({ Subtype: 'Ink', InkList: [[0, 0, v, v]], BS: { W: v } }); add({ Subtype: 'FreeText', Contents: X('x'), DA: X(`/Helv ${v} Tf 0 g`) }); } add({ ...box, Rect: ['a', 'b'] }); add({ Subtype: 'Line', L: [1] }); add({ ...box, M: X(EVIL) }); });
  const got = await quiet(() => importPdf(PDFLib, bytes)), out = await quiet(() => exportPdf(PDFLib, got.baseBytes, got.foreign.markups, { font, author: 'M. Tester', assets, flatten: true, registry: got.foreign.registry }));
  ok(!got.error && out.length > 1000, 'numbers without end: the drawing opens and goes out again');
}
{
  // A layer rule that stands in itself forty times over, forty deep: more steps than there is time for.
  const pdf = await load(await drawing(({ pdf, ctx, page }) => {
    const o = ctx.register(ctx.obj({ Type: 'OCG', Name: X('L') })), rule = ctx.obj([N('And')]), ref = ctx.register(rule); for (let i = 0; i < 40; i++) rule.push(ref);
    pdf.catalog.set(N('OCProperties'), ctx.obj({ OCGs: [o], D: { OFF: [o] } })); page.node.normalize(); page.node.Resources().set(N('Properties'), ctx.obj({ A: ctx.register(ctx.obj({ Type: 'OCMD', OCGs: [o], VE: ref })) })); page.node.addContentStream(ctx.register(ctx.flateStream('/OC /A BDC 0 0 5 5 re f EMC')));
  }));
  const [, ms] = await took(() => dropHidden(PDFLib, pdf)); ok(ms < 5000, `a layer rule that stands in itself many times over: ${ms} ms`);
}

{
  // The note at a page with an overlay says how it lies. It may lie nowhere, or on a sheet with a number that no set has.
  const { addOverlayPages } = await import('../app/js/overlay-pdf.js'), size = { page: 0, w: 1191, h: 842, W: 1191, H: 842, turn: 0, s: 1, dx: 5, dy: 5, sure: 0, by: 'none', votes: 0 }, sound = { v: 1, at: 1, pale: 1, off: false, cur: 'a', sum: '', view: [1, 0, 0, -1, 0, 842], added: 0, layers: [{ id: 'a', n: 0, name: 'Other.pdf', key: 'over.1.2.3', color: '#ce5400', fade: 0.8, on: true, under: true, mpp: null, at: size, rot: 0, unit: 1, box: [0, 0, 1191, 842] }] };
  const main = await PDFLib.PDFDocument.create(), sheet = main.addPage([1191, 842]); for (let i = 0; i < 30; i++) sheet.drawLine({ start: { x: 20 + 30 * i, y: 20 }, end: { x: 40 + 31 * i, y: 800 } });
  const other = await load(await main.save()); addOverlayPages(PDFLib, main, [{ index: 0, pale: 1, layers: [{ id: 'a', page: other.getPage(0), m: [1, 0, 0, 1, 5, 5], colour: '#ce5400', fade: 0.8, name: 'Overlay: Other' }], note: sound }]);
  const plain = await main.save(), read = async change => { const d = await load(plain), p = d.getPages().find(x => x.node.get(N('RedlineOver'))), note = JSON.parse(p.node.lookup(N('RedlineOver')).decodeText()); change(note, note.layers[0]); p.node.set(N('RedlineOver'), X(JSON.stringify(note))); const r = await importPdf(PDFLib, await d.save()); return r.over && r.over.over ? r.over.over.layers.length : 0; };
  ok(await read(() => {}) === 1, 'an overlay in a file is read'); const said = [];
  for (const [what, change] of Object.entries({ view: n => { n.view = EVIL; }, 'no view': n => { n.view = {}; }, page: (_, l) => { l.at.page = 2e8; }, place: (_, l) => { l.at.dx = null; l.at.s = EVIL; }, 'no place': (_, l) => { l.at = 5; }, size: (_, l) => { l.at.w = 1e300; }, turn: (_, l) => { l.rot = 7; }, colour: (_, l) => { l.color = EVIL; }, layers: n => { n.layers = [null, 5, EVIL]; }, name: (_, l) => { l.name = {}; } }))
    try { await quiet(() => read(change)); } catch (e) { said.push(`${what}: ${e.message}`); }
  ok(!said.length, `and one with a note that makes no sense does not keep the drawing from opening${said.length ? `: ${said.slice(0, 3).join('; ')}` : ''}`);
}

// ---- a page whose list of annotations is none, or has something else in it: other programs pass over that ----
for (const [what, n, of] of [['a number', 0, c => c.obj(5)], ['one annotation and no list', 1, (c, d) => d], ['a number in it', 1, (c, d) => c.obj([5, d])], ['a list in it', 1, (c, d) => c.obj([c.register(c.obj([d])), d])], ['nothing in it', 1, (c, d) => c.obj([PDFLib.PDFNull, d])]]) {
  const bytes = await drawing(({ ctx, page, add }) => { const d = add(box); page.node.set(N('Annots'), of(ctx, d)); }), got = await importPdf(PDFLib, bytes).catch(e => ({ error: e.message, foreign: { markups: [] } }));
  const out = got.error ? null : await load(await exportPdf(PDFLib, got.baseBytes, got.foreign.markups, { font, author: 'M. Tester', assets, registry: got.foreign.registry })); ok(!got.error && got.foreign.markups.length === n && (out.getPages()[0].node.Annots()?.size() || 0) >= n, `a list of annotations with ${what}: the drawing opens (${got.error || got.foreign.markups.length}) and goes out again`);
}

// ---- a cloud round a whole town: every bump is drawn, and with a place of a billion points there is not the room for them ----
{
  const { cloud } = await import('../app/js/geometry.js'), square = w => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: w }, { x: 0, y: w }];
  ok(cloud(square(3000), 1).tips.length > 7000 && cloud(square(1e5), 1).tips.length < 25000 && cloud(square(2e6), 1).tips.length === 4, `a cloud of the size of a sheet has the bumps it always had, one of 35 m has no more than can be drawn, one of 700 m none (${[1e5, 2e6].map(w => cloud(square(w), 1).tips.length)})`);
  const far = v => drawing(({ add }) => { add({ ...box, Subtype: 'Polygon', IT: 'PolygonCloud', BE: { S: 'C', I: 0.1 }, Vertices: [v, -v, 0, 0, 100, 100, 1, 1] }); add({ ...box, Rect: [0, 0, v, v], BE: { S: 'C', I: 0.1 } }); add(box); });
  for (const v of [1e6, 1e39]) { const [[got, a, b], ms] = await took(() => quiet(async () => { const got = await importPdf(PDFLib, await far(v)), of = flatten => exportPdf(PDFLib, got.baseBytes, got.foreign.markups, { font, author: 'M. Tester', assets, flatten, registry: got.foreign.registry }); return [got, await of(false), await of(true)]; }));
    ok(got.foreign.markups.length === 3 && Math.max(a.length, b.length) < 4e6 && ms < 15000, `clouds that reach ${v} points from the sheet: the drawing opens and goes out again (${ms} ms, ${b.length} bytes)`); }
}

// ---- a tool set of Revu's in which a line runs to nowhere ----
{
  const pack = s => zlib.deflateSync(Buffer.from(s, 'latin1')).toString('hex'), T = makeToolsets(PDFLib), item = raw => `<ToolChestItem Version="1"><Name>A</Name><Type>Bluebeam.PDF.Annotations.AnnotationLine</Type><Raw>${pack(raw)}</Raw><X>0</X><Y>0</Y><Index>0</Index><Mode>drawing</Mode></ToolChestItem>`;
  const tool = to => T.read(`<?xml version="1.0" encoding="utf-8"?><BluebeamRevuToolSet Version="1"><Title>${pack('Set')}</Title>${item(`<</Subtype/Line/L[0 0 ${to} 5]/Rect[0 0 30 20]/BS<</W 2/S/S>>/C[1 0 0]>>`)}</BluebeamRevuToolSet>`).map(s => T.convert(s.items[0], s))[0];
  ok(tool('25').uses && tool('99999999999').why === 'its size makes no sense', `a line of 25 points is a symbol, one of 35,000 km is not (${tool('99999999999').why})`);
}

console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
