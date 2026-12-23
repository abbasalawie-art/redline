// What must never get lost when a drawing goes to a colleague and comes back: pictures, comments, groups, places, the scale.
// Usage: node tests/safety-test.mjs [-v]     (tests/features/safety.js does the same for the app itself)
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';
import { reader } from '../app/js/foreign.js';
import { scalesFrom } from '../app/js/scales.js';
import { sampleAssets } from './sample-assets.mjs';

const { PDFName, PDFDict, PDFString, PDFHexString, PDFRef, PDFArray } = PDFLib, N = PDFName.of, font = makeFont(PDFLib), PT = 0.0254 / 72;
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const clone = o => JSON.parse(JSON.stringify(o)), near = (a, b, t = 0.02) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
const load = b => PDFLib.PDFDocument.load(b, { updateMetadata: false });

/** Open a PDF the way the app does. */
async function open(bytes) {
  const i = await importPdf(PDFLib, bytes);
  return { base: i.baseBytes, own: i.markups, theirs: i.foreign.markups, markups: clone([...i.foreign.markups, ...i.markups]), registry: i.foreign.registry, vps: i.vps, scale: i.scale, assets: new Map(i.assets.map(a => [a.id, a])) };
}
const save = (s, more = {}) => exportPdf(PDFLib, s.base, s.markups, { font, author: 'Me', registry: s.registry, assets: s.assets, ...more });
/** Every annotation in a PDF by its name: { d, r, page }. */
const annotsOf = doc => new Map(doc.getPages().flatMap((p, page) => { const a = p.node.Annots(); return a ? Array.from({ length: a.size() }, (_, i) => { const d = a.lookup(i), r = reader(PDFLib, doc.context, d); return [r.text('NM'), { d, r, page, ref: a.get(i) }]; }) : []; }));
/** What a colleague's program does when it changes a markup: new values, and a new date. */
const change = (doc, a, keys) => { for (const [k, v] of Object.entries({ M: PDFString.of("D:20270101090000+11'00'"), ...keys })) a.d.set(N(k), Array.isArray(v) ? doc.context.obj(v) : v); };
const slide = (doc, a, dx, dy) => { const R = a.r.nums('Rect'); change(doc, a, { Rect: [R[0] + dx, R[1] + dy, R[2] + dx, R[3] + dy] }); };
/** An empty drawing with a few squares of a colleague's: { name: [x0, y0, x1, y1] }. */
async function drawing(squares = {}, { pages = 1, turn = 0, setUp = () => {} } = {}) {
  const doc = await PDFLib.PDFDocument.create(), ctx = doc.context, refs = {};
  for (let i = 0; i < pages; i++) { const p = doc.addPage([600, 800]); p.drawText(`Sheet ${i + 1}`, { x: 40, y: 40, size: 12 }); p.setRotation(PDFLib.degrees(turn)); }
  for (const [name, Rect] of Object.entries(squares)) doc.getPage(0).node.addAnnot(refs[name] = square(doc, name, Rect));
  setUp(doc, refs, ctx);
  return doc.save();
}
const square = (doc, name, Rect, more = {}) => doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Square', F: 4, NM: PDFString.of(name), T: PDFString.of('Colleague'), M: PDFString.of("D:20261101090000+11'00'"), C: [1, 0, 0], BS: { W: 2, S: 'S' }, Rect, ...more }));

/** Everything that hangs under an object and is not there. */
function missing(ctx, start) {
  const seen = new Set(), out = [];
  for (const todo = [start]; todo.length;) {
    let v = todo.pop();
    if (v instanceof PDFRef) { if (seen.has(v)) continue; seen.add(v); const o = ctx.lookup(v); if (!o) { out.push(String(v)); continue; } v = o; }
    if (v && v.dict instanceof PDFDict) v = v.dict;
    if (v instanceof PDFArray) todo.push(...v.asArray());
    else if (v instanceof PDFDict) for (const [k, x] of v.entries()) if (k !== N('Parent') && k !== N('P')) todo.push(x);
  }
  return out;
}

const look = { k: 1, page: 0, color: '#e11d2a', width: 2, opacity: 1, fill: null, fillOpacity: 0.25 }, words = { textColor: '#e11d2a', fontSize: 12, head: 'none', border: false };
const pics = new Map(sampleAssets().list.map(a => [a.id, a])), pic = [...pics.values()].find(a => a.mime === 'image/jpeg'), disc = [...pics.values()].find(a => a.mime === 'image/png'), exit = [...pics.values()].find(a => a.kind === 'vec');
const symbol = (id, x, sym = exit.id, more = {}) => ({ id, type: 'stamp', page: 0, k: 1, sym, name: 'Downlight', rect: { x, y: 200, w: 40, h: 30 }, nw: 40, nh: 30, rot: 0, opacity: 1, tint: null, ...more });
const box = (id, x, more = {}) => ({ ...look, id, type: 'rect', rect: { x, y: 300, w: 50, h: 40 }, ...more });
const pin = (id, photos) => ({ id, type: 'pin', page: 0, k: 1, n: 1, size: 1, p: { x: 200, y: 200 }, color: '#e11d2a', opacity: 1, note: 'Cracked cover', photos });

// 1. Markups share their pictures, their font and their strength. A colleague changes one of them: it keeps what it is drawn with.
{
  const s = await open(await drawing());
  s.assets = pics;
  const note = (id, y) => ({ ...look, ...words, id, type: 'text', text: 'Move this', box: { align: 'l', ax: 100, ay: y } }), hl = (id, y) => ({ id, type: 'hl', page: 0, k: 1, pts: [[100, y], [200, y]], color: '#facc15', width: 14, opacity: 0.45 });
  s.markups.push(symbol('photoA', 60, pic.id), symbol('photoB', 120, pic.id), symbol('discA', 180, disc.id), symbol('discB', 240, disc.id), symbol('redA', 300, disc.id, { tint: '#e11d2a' }), symbol('redB', 360, disc.id, { tint: '#e11d2a' }),
    note('noteA', 350), note('noteB', 400), hl('hlA', 450), hl('hlB', 500));
  const doc = await load(await save(s)), were = annotsOf(doc);
  for (const id of ['photoB', 'discB', 'redB']) change(doc, were.get(id), { CA: PDFLib.PDFNumber.of(0.5) });       // paler: no longer as Redline made it
  for (const id of ['noteB', 'hlB']) slide(doc, were.get(id), 30, 0);
  // And one is made part of the page in Revu: the page draws it from now on.
  const page = doc.getPage(0), flat = page.node.newXObject('Flat', were.get('photoA').r.sub('AP').raw('N'));
  page.pushOperators(PDFLib.drawObject(flat));
  const annots = page.node.Annots(); annots.remove(annots.indexOf(were.get('photoA').ref));
  const t = await open(await doc.save()), out = await load(await save(t));
  ok(t.theirs.length === 5, `shared: the five that were changed are the colleague's now (${t.theirs.map(m => m.id)})`);
  for (const [where, d] of [['on opening', await load(t.base)], ['in the next export', out]]) for (const id of ['photoB', 'discB', 'redB', 'noteB', 'hlB']) {
    const gone = missing(d.context, annotsOf(d).get(id).r.sub('AP').raw('N'));
    ok(!gone.length, `shared: ${where}, ${id} still has everything it is drawn with${gone.length ? ` (gone: ${gone})` : ''}`);
  }
  ok(!missing(out.context, out.getPage(0).node.Resources()).length, 'shared: and so has the one that became part of the page');
}

// 2. A length made in Revu has a scale of its own. Recoloured here, it says so, and the scale of the drawing is not guessed from it.
{
  const s = await open(await drawing({}, { setUp: (doc, _, ctx) => {
    const nf = (u, c) => ({ Type: 'NumberFormat', U: PDFString.of(u), C: c, D: 100 });
    doc.getPage(0).node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Line', IT: 'LineDimension', F: 4, NM: PDFString.of('THEIRLENGTHXXXXX'), T: PDFString.of('Colleague'), L: [100, 300, 300, 300], LE: ['None', 'None'], Rect: [95, 295, 305, 315], C: [1, 0, 0], BS: { W: 1 },
      Measure: { Type: 'Measure', Subtype: 'RL', R: PDFString.of('1:20'), X: [nf('m', PT * 20)], D: [nf('m', 1)], A: [nf('sq m', 1)] } })));
  } }));
  const m = s.markups[0];
  ok(m && m.type === 'dim' && Math.abs(m.mpp / PT - 20) < 0.01, 'own scale: a length at 1:20 is read');
  m.color = '#00aa00';
  const mine = { ...look, id: 'mine', type: 'dim', fontSize: 10, mpp: PT * 100, p1: { x: 100, y: 600 }, p2: { x: 300, y: 600 } };
  s.markups.push(mine);
  const t = await open(await save(s)), back = t.own.find(x => x.id === m.id);
  ok(back && back.ownScale === true && Math.abs(back.mpp / PT - 20) < 0.01, 'own scale: recoloured, it says that the scale is its own');
  ok(t.own.some(x => x.id === 'mine' && !x.ownScale), 'own scale: a length made here does not');
  ok(t.scale === null && JSON.stringify(scalesFrom(t.own.filter(x => !x.ownScale), t.vps)) === JSON.stringify({ def: null, pages: { 0: PT * 100 } }), 'own scale: a file that says nothing about the scale takes it from the lengths made here');
}

// 3. The scale set by hand is in the file, to the last digit.
{
  const s = await open(await drawing({}, { pages: 4 })), odd = PT * 99.637;
  ok(s.scale === null, 'scale: a drawing Redline never saved says nothing');
  const t = await open(await save(s, { scale: { def: PT * 100, pages: { 1: odd, 2: 0 } } }));
  ok(JSON.stringify(t.scale) === JSON.stringify({ def: PT * 100, pages: { 1: odd, 2: 0 } }), `scale: every page, one page, and "as the drawing says" (${JSON.stringify(t.scale)})`);
  // Pages put in, taken out and moved in another program: each sheet keeps its own.
  const doc = await load(await save(s, { scale: { def: null, pages: { 1: odd } } }));
  doc.insertPage(0, [600, 800]); doc.removePage(1);
  ok(JSON.stringify((await open(await doc.save())).scale) === JSON.stringify({ def: null, pages: { 1: odd } }), 'scale: it stays with its sheet when pages come and go');
  ok(JSON.stringify((await open(await save(t, { scale: { def: null, pages: {} } }))).scale) === JSON.stringify({ def: null, pages: {} }), 'scale: taken off again, it is out of the file as well');
  ok(JSON.stringify((await open(await save(t, { flatten: true, scale: { def: null, pages: { 3: odd } } }))).scale) === JSON.stringify({ def: null, pages: { 3: odd } }), 'scale: a flattened copy has it too');
  const junk = await load(await save(s, { scale: { def: PT * 100, pages: {} } }));
  junk.catalog.set(N('RedlineScale'), PDFString.of('1:100')); junk.getPage(0).node.set(N('RedlineScale'), PDFLib.PDFNumber.of(-3)); junk.getPage(1).node.set(N('RedlineScale'), junk.context.obj([1]));
  ok((await open(await junk.save())).scale === null, 'scale: nonsense counts as nothing');
}

// 4. A sheet copied in another program brings its markups along: the copies are markups of their own.
{
  const s = await open(await drawing());
  s.markups.push(box('own1', 100, { group: 'g' }), box('own2', 200, { group: 'g' }), box('own3', 300));
  const bytes = await save(s), doc = await load(bytes);
  for (let k = 0; k < 2; k++) doc.addPage((await doc.copyPages(await load(bytes), [0]))[0]);
  const t = await open(await doc.save()), ids = t.own.map(m => m.id), on = p => t.own.filter(m => m.page === p);
  ok(ids.length === 9 && new Set(ids).size === 9, `copied sheet: every markup has an id of its own (${ids})`);
  ok([0, 1, 2].every(p => on(p).filter(m => m.group).length === 2) && new Set(t.own.map(m => m.group).filter(Boolean)).size === 3, 'copied sheet: and each sheet a group of its own');
  t.markups = t.markups.filter(m => m.id !== on(2).find(x => x.rect.x === 300).id);
  const left = (await open(await save(t))).own;
  ok(left.length === 8 && left.filter(m => m.rect.x === 300).map(m => m.page).join() === '0,1', 'copied sheet: deleting one leaves the others');
}

// 5. A colleague writes on the page of a photo. The page stays, with what was written and with the photo.
{
  const s = await open(await drawing());
  s.assets = pics; s.markups.push(pin('pin1', [pic.id]));
  const doc = await load(await save(s));
  ok(doc.getPageCount() === 2, 'photo page: one page for the photo');
  ok((await load((await open(await doc.save())).base)).getPageCount() === 1, 'photo page: nobody wrote on it, so it goes and is made again');
  doc.getPage(1).node.addAnnot(square(doc, 'ONTHEPHOTOXXXXXX', [100, 100, 300, 200], { Contents: PDFString.of('This one is the wrong fitting') }));
  const t = await open(await doc.save()), out = await load(await save(t));
  ok(t.theirs.length === 1 && t.theirs[0].page === 1 && t.theirs[0].says === 'This one is the wrong fitting' && t.own.length === 1, 'photo page: the comment can be read, on its page');
  ok(annotsOf(out).has('ONTHEPHOTOXXXXXX') && out.getPageCount() === 3 && !missing(out.context, out.getPage(1).node.Resources()).length, 'photo page: it is in the next export, photo and all, and the pin has a page as before');
  const again = await open(await out.save());
  ok(again.theirs.length === 1 && (await load(await save(again))).getPageCount() === 3, 'photo page: and once more, without another page each time');
}

// 6. Groups of Redline's own and a colleague's markups hold together, round after round.
{
  const start = await drawing({ LEADXXXXXXXXXXXX: [200, 300, 260, 340], CHILDXXXXXXXXXXX: [100, 300, 160, 340], ALONEXXXXXXXXXXX: [400, 300, 460, 340] }, { setUp: (doc, refs, ctx) => { const d = ctx.lookup(refs.CHILDXXXXXXXXXXX); d.set(N('IRT'), refs.LEADXXXXXXXXXXXX); d.set(N('RT'), N('Group')); } });
  const together = (s, ids) => { const g = ids.map(id => (s.markups.find(m => m.id === id) || {}).group); return !!g[0] && g.every(x => x === g[0]) && s.markups.filter(m => m.group === g[0]).length === ids.length; };
  const loose = async b => { const doc = await load(b); return [...annotsOf(doc).values()].filter(a => a.r.ref('IRT') && !(doc.context.lookup(a.r.ref('IRT')) instanceof PDFDict)).length; };
  for (const [what, ids, edit] of [
    ['its first one recoloured', ['LEADXXXXXXXXXXXX', 'CHILDXXXXXXXXXXX'], s => { s.markups.find(m => m.id === 'LEADXXXXXXXXXXXX').color = '#0000ff'; }],
    ['one of ours grouped with one of theirs', ['ALONEXXXXXXXXXXX', 'own1'], s => { s.markups.find(m => m.id === 'ALONEXXXXXXXXXXX').group = 'mix'; s.markups.push(box('own1', 300, { group: 'mix' })); }],
    ['ours under theirs', ['ALONEXXXXXXXXXXX', 'own1', 'own2'], s => { s.markups.find(m => m.id === 'ALONEXXXXXXXXXXX').group = 'mix'; s.markups.unshift(box('own1', 300, { group: 'mix' }), box('own2', 350, { group: 'mix' })); }],
  ]) {
    let s = await open(start), held = 0, ends = 0;
    edit(s);
    for (let round = 0; round < 3; round++) { const b = await save(s); ends += await loose(b); s = await open(b); held += together(s, ids) ? 1 : 0; }
    ok(held === 3 && !ends, `group, ${what}: one group after each of three rounds (${held}), and nothing points at what is not there (${ends})`);
  }
}

// 7. The part of a sheet that shows is the CropBox as far as it lies on the paper. Markups are read from there.
for (const [what, crop, at] of [['larger than the paper', [-20, -30, 640, 900], [200, 460]], ['partly off it', [50, 60, 700, 900], [150, 460]], ['nowhere on it', [1000, 1000, 1200, 1200], [200, 460]], ['inside it', [50, 60, 500, 700], [150, 360]]]) {
  const s = await open(await drawing({ SQUAREXXXXXXXXXX: [200, 300, 260, 340] }, { setUp: doc => doc.getPage(0).node.set(N('CropBox'), doc.context.obj(crop)) })), r = s.markups[0].rect;
  ok(near([r.x, r.y], [at[0] + 1, at[1] + 1]), `cut-out ${what}: the square is where it shows (${r.x}, ${r.y})`);
}

// 8. A sticky note in a group is a member of it, not a reply.
{
  const s = await open(await drawing({ SQUAREXXXXXXXXXX: [200, 300, 260, 340] }, { setUp: (doc, refs, ctx) => {
    const text = (name, more) => doc.getPage(0).node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', F: 28, NM: PDFString.of(name), T: PDFString.of('Colleague'), M: PDFString.of("D:20261101090000+11'00'"), Contents: PDFString.of(name), Rect: [300, 300, 320, 320], IRT: refs.SQUAREXXXXXXXXXX, ...more })));
    text('STICKYNOTEXXXXXX', { RT: N('Group') }); text('REPLYXXXXXXXXXXX', {}); text('REPLYTOOXXXXXXXX', { RT: N('R') });
  } }));
  const [a, b] = ['SQUAREXXXXXXXXXX', 'STICKYNOTEXXXXXX'].map(id => s.markups.find(m => m.id === id));
  ok(s.markups.length === 2 && b && b.group && a.group === b.group, 'sticky note: it is read, in its group');
  ok(s.registry.SQUAREXXXXXXXXXX.notes.map(x => x.text).join() === 'REPLYXXXXXXXXXXX,REPLYTOOXXXXXXXX', 'sticky note: replies are still replies');
}

// 9. A symbol somebody only moved is still that symbol, and goes on being counted. On a turned sheet too.
for (const turn of [0, 90, 180, 270]) {
  const s = await open(await drawing({}, { turn }));
  s.assets = pics; s.markups.push(symbol('one', 100), symbol('two', 200), symbol('three', 300));
  const doc = await load(await save(s)), a = annotsOf(doc), was = a.get('two').r.nums('Rect');
  slide(doc, a.get('two'), 40, -25);
  change(doc, a.get('three'), { CA: PDFLib.PDFNumber.of(0.3) });
  const t = await open(await doc.save()), two = t.own.find(m => m.id === 'two'), now = annotsOf(await load(await save(t))).get('two').r.nums('Rect');
  ok(two && two.type === 'stamp' && two.sym === exit.id && two.name === 'Downlight', `moved symbol, sheet turned ${turn}: still that symbol`);
  ok(near(now, [was[0] + 40, was[1] - 25, was[2] + 40, was[3] - 25]), `moved symbol, sheet turned ${turn}: where the colleague put it (${now})`);
  ok(t.theirs.some(m => m.id === 'three'), `moved symbol, sheet turned ${turn}: one that was made paler is the colleague's`);
}

console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
