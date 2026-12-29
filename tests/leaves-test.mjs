// What leaves with a PDF: a flattened copy is searched, object by object, for what is no longer to be seen as text, and an editable one for
// what was taken back. Whether anything still leads to an object does not matter: whoever opens the file with another program finds it.
// Usage: node tests/leaves-test.mjs [-v]   (writes tests/out/leaves-*.pdf for a look). Names and words are invented.
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf } from '../app/js/pdf-export.js';

const { PDFName, PDFDict, PDFArray, PDFString, PDFHexString, PDFRef, PDFStream, PDFRawStream } = PDFLib, N = PDFName.of, X = t => PDFHexString.fromText(t);
const here = new URL('.', import.meta.url), font = makeFont(PDFLib);
fs.mkdirSync(new URL('out/', here), { recursive: true });
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const load = b => PDFLib.PDFDocument.load(b, { updateMetadata: false }), keep = (name, b) => fs.writeFileSync(new URL(`out/leaves-${name}.pdf`, here), b);

/** All words of all objects of a PDF, whether or not anything leads to them, in small letters: { kept, drawn }, drawn: those in streams. */
async function wordsIn(bytes) {
  const doc = await load(bytes), kept = [], drawn = [];
  const walk = v => {
    if (v instanceof PDFString || v instanceof PDFHexString) kept.push(v.decodeText()); else if (v instanceof PDFName) kept.push(v.decodeText());
    else if (v instanceof PDFArray) v.asArray().forEach(walk); else if (v instanceof PDFDict) for (const [k, x] of v.entries()) { walk(k); walk(x); }
  };
  for (const [, o] of [...doc.context.enumerateIndirectObjects(), ...Object.values(doc.context.trailerInfo).map(v => [0, v])]) {
    if (!(o instanceof PDFStream)) { walk(o); if (o && o.data instanceof Uint8Array) kept.push(Buffer.from(o.data).toString('latin1')); continue; }
    walk(o.dict);
    const raw = Buffer.from(o instanceof PDFRawStream ? o.contents : o.getContents());
    let s; try { s = (/Flate/.test(String(o.dict.get(N('Filter')))) ? zlib.inflateSync(raw) : raw).toString('latin1'); } catch { s = raw.toString('latin1'); }
    drawn.push(s, s.replace(/<([0-9A-Fa-f]+)>/g, (_, x) => Buffer.from(x, 'hex').toString('latin1')));
  }
  return { kept: kept.join('\n').toLowerCase(), drawn: drawn.join('\n').toLowerCase(), doc };
}
/** What a page draws, unpacked. */
const unzipped = (doc, c) => (c instanceof PDFArray ? c.asArray().map(r => doc.context.lookup(r)) : [c]).map(o => Buffer.from(o instanceof PDFRawStream ? PDFLib.decodePDFRawStream(o).decode() : o.getUnencodedContents()).toString('latin1')).join('\n');
/** An update as other programs append it: these objects have other words from now on, those are gone. The old ones stay in the file. */
function update(bytes, changed, gone = []) {
  const old = Buffer.from(bytes), text = old.toString('latin1'), prev = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)[1]), root = /\/Root (\d+ \d+ R)/.exec(text.slice(text.lastIndexOf('trailer')))[1];
  let out = '\n', xref = 'xref\n0 1\n0000000000 65535 f \n';
  for (const [num, body] of changed) { xref += `${num} 1\n${String(old.length + out.length).padStart(10, '0')} 00000 n \n`; out += `${num} 0 obj\n${body}\nendobj\n`; }
  for (const num of gone) xref += `${num} 1\n0000000000 00001 f \n`;
  const at = old.length + out.length, size = /\/Size (\d+)/.exec(text.slice(text.lastIndexOf('trailer')))[1];
  return new Uint8Array(Buffer.concat([old, Buffer.from(`${out}${xref}trailer\n<< /Size ${size} /Root ${root} /Prev ${prev} >>\nstartxref\n${at}\n%%EOF\n`, 'latin1')]));
}

/**
 * A sheet with what others left on it, each with a word of its own, and with an update behind it that took one comment out and changed another.
 */
async function theirs() {
  const doc = await PDFLib.PDFDocument.create({ updateMetadata: false }), ctx = doc.context, page = doc.addPage([800, 600]), helv = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  page.drawText('Sheet E101', { x: 40, y: 560, size: 14, font: helv });
  const look = (w, h, body) => ctx.register(ctx.flateStream(body, { Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: [0, 0, w, h], Resources: { Font: { Helv: helv.ref } } }));
  const refs = {};
  /** One comment: on the page it only draws a box, or the words of a note. */
  const put = (id, kind, who, says, more = {}, { ap = true, direct = false } = {}) => {
    const i = Object.keys(refs).length, x = 40 + (i % 6) * 110, y = 60 + Math.floor(i / 6) * 60;
    const d = ctx.obj({ Type: 'Annot', Subtype: kind, NM: PDFString.of(id), Rect: [x, y, x + 90, y + 40], F: 4, T: X(who), Contents: X(says), C: [1, 0, 0], P: page.ref, CreationDate: PDFString.of("D:20261201090000+11'00'"), M: PDFString.of("D:20261201090000+11'00'"), ...(ap ? { AP: { N: look(90, 40, '1 0 0 RG 2 w 1 1 88 38 re S') } } : {}), ...more });
    if (direct) { page.node.addAnnot(d); return d; }
    refs[id] = ctx.register(d); page.node.addAnnot(refs[id]);
    return refs[id];
  };
  const cloud = put('CLOUD', 'Polygon', 'A. Colleague', 'Quokka wall moves', { Vertices: [50, 65, 120, 65, 120, 95, 50, 95], BE: { S: 'C', I: 1 }, RC: X('<body><p>Quokka wall moves</p></body>'), Subj: X('Quoll cloud') });
  const popup = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Popup', Rect: [600, 400, 780, 500], Parent: cloud, F: 28 })); page.node.addAnnot(popup); ctx.lookup(cloud).set(N('Popup'), popup);
  put('SIGN', 'Stamp', 'B. Builder', 'Wombat is on hold', { Name: 'Draft' });
  put('REPLY', 'Text', 'B. Builder', 'Cassowary will pay', { IRT: cloud, F: 30 });
  put('HIDDEN', 'Square', 'B. Builder', 'Bilby sum is a secret', { F: 2 });
  put('SCREEN', 'Square', 'B. Builder', 'Brolga is not on the screen', { F: 32 });
  put('LOCKED', 'Square', 'B. Builder', 'Echidna board is locked', { F: 132 });
  const quote = ctx.register(ctx.stream('Dingo Air, 48 200 dollars', { Type: 'EmbeddedFile' }));
  put('FILE', 'FileAttachment', 'A. Colleague', 'Taipan quote', { FS: ctx.register(ctx.obj({ Type: 'Filespec', F: PDFString.of('Dingo quote.txt'), EF: { F: quote } })), Name: 'PushPin' });
  put('DIRECT', 'Square', 'A. Colleague', 'Potoroo stands in the list itself', {}, { direct: true });
  put('NOPICTURE', 'Square', 'B. Builder', 'Kookaburra box', {}, { ap: false });
  put('NOTE', 'Text', 'B. Builder', 'Magpie note', {}, { ap: false });
  put('PAPER', 'Square', 'B. Builder', 'Wallaby is only for paper', { F: 36 });
  put('OLD', 'Square', 'A. Colleague', 'Galah said this first');
  put('OUT', 'FreeText', 'A. Colleague', 'Lorikeet was taken out', { AP: { N: look(90, 40, 'BT /Helv 9 Tf 4 11 Td (Cockatoo is what it looks like) Tj ET') } });
  // A tagged PDF names its comments once more.
  const root = ctx.nextRef(), part = ctx.register(ctx.obj({ Type: 'StructElem', S: 'Annot', P: root, Pg: page.ref, K: { Type: 'OBJR', Obj: cloud, Pg: page.ref } }));
  ctx.assign(root, ctx.obj({ Type: 'StructTreeRoot', K: [part] })); doc.catalog.set(N('StructTreeRoot'), root);
  const bytes = await doc.save({ useObjectStreams: false }), a = page.node.Annots();
  // The update: OLD says something else, OUT is off the page.
  const now = ctx.lookup(refs.OLD); now.set(N('Contents'), X('Numbat is what it says now'));
  for (let i = a.size() - 1; i >= 0; i--) if (a.get(i) === refs.OUT) a.remove(i);
  return update(bytes, [[refs.OLD.objectNumber, String(now)], [page.ref.objectNumber, String(page.node)]], [refs.OUT.objectNumber]);
}
const all = r => [...r.foreign.markups, ...r.markups], save = (r, more = {}, markups = all(r)) => exportPdf(PDFLib, r.baseBytes, markups, { font, author: 'M. Tester', registry: r.foreign.registry, ...more });
const src = await theirs(); keep('theirs', src);
const heard = (text, list) => list.filter(w => text.includes(w)).join(', ');
const PEOPLE = ['colleague', 'builder'], SAID = ['quokka', 'quoll', 'wombat', 'cassowary', 'bilby', 'brolga', 'echidna', 'taipan', 'dingo', 'potoroo', 'numbat', 'galah', 'lorikeet', 'cockatoo', 'kookaburra', 'magpie', 'wallaby'];

// 1. The search finds what is there.
{
  const { kept, drawn } = await wordsIn(src), hex = t => Buffer.from(t, 'utf16le').swap16().toString('hex').toUpperCase(), lack = [...PEOPLE, ...SAID].filter(w => w !== 'galah' && !(kept + drawn).includes(w));
  ok(!lack.length && Buffer.from(src).toString('latin1').includes(hex('Galah')), `the drawing as it came has every one of the words, and the search finds them${lack.length ? `: not ${lack.join(', ')}` : ''}`);          // the galah is what an object said before the update: it is only in the bytes
}

// 2. Flattened: the boxes are drawn, and nothing says any more who drew them or what was said.
{
  const r = await importPdf(PDFLib, src), flat = await save(r, { flatten: true }); keep('flat', flat);
  const { kept, drawn, doc } = await wordsIn(flat), left = heard(kept + drawn, [...PEOPLE, ...SAID]), page = doc.getPage(0), a = page.node.Annots();
  ok(!left, `flattened: no word and no name of a comment is left in it${left && `: ${left}`}`);
  const on = a ? a.asArray().map(q => doc.context.lookup(q)).map(d => String(d.get(N('Subtype'))) + d.get(N('F'))) : [];
  ok(on.join() === '/Text4,/Square36', `flattened: what cannot be drawn and what is only for paper still lies there, without a word, and nothing else (${on})`);
  const x = page.node.Resources().lookup(N('XObject')), boxes = x ? x.keys().length : 0; ok(boxes === 7, `flattened: seven boxes are part of the page: cloud, stamp, locked, file, the one in the list itself, the one that came without a picture, and the one that was changed (${boxes})`);
  ok(drawn.includes('sheet e101'), 'flattened: the sheet itself is there');
}

// 3. Editable: everything that lies on the sheet is there, and nothing of what another program took out before.
{
  const { kept, drawn } = await wordsIn(await save(await importPdf(PDFLib, src))), text = kept + drawn, GONE = ['galah', 'lorikeet', 'cockatoo'], lack = SAID.filter(w => !GONE.includes(w) && !text.includes(w)), left = heard(text, GONE);
  ok(!lack.length, `editable: all that others left is in it${lack.length ? `: not ${lack.join(', ')}` : ''}`);
  ok(!left, `editable: not the comment that was deleted before it came here${left && `: ${left}`}`);
}

// 4. A form: what is hidden in it does not come to light when the rest is made part of the page, and an answer that was changed is gone.
{
  const doc = await PDFLib.PDFDocument.create({ updateMetadata: false }), page = doc.addPage([800, 600]), form = doc.getForm(), hide = (f, i = 0, flag = 2) => f.acroField.getWidgets()[i].dict.set(N('F'), doc.context.obj(flag));
  const field = (name, says, y, more = null) => { const f = form.createTextField(name); f.setText(says); f.addToPage(page, { x: 40, y, width: 240, height: 24 }); if (more) f.addToPage(page, { x: 400, y, width: 240, height: 24 }); return f; };
  field('checked', 'Checked by Heron', 520); field('level', 'Ground', 480); hide(field('rate', 'Goanna rate 90', 440)); hide(field('screen', 'Possum only on paper', 400), 0, 36); hide(field('site', 'Kestrel Street', 360, true), 1);
  hide(field('none', 'Dugong is in no view', 320), 0, 32);
  const rich = form.getTextField('checked').acroField.dict; rich.set(N('RV'), X('<body><p>Checked by <b>Heron</b></p></body>')); form.updateFieldAppearances();
  const src = await doc.save(), r = await importPdf(PDFLib, src), answers = { checked: 'Checked by Ibis' };
  const flat = await save(r, { flatten: true, form: answers }); keep('form-flat', flat);
  const a = await wordsIn(flat), left = heard(a.kept + a.drawn, ['goanna', 'dugong', 'heron']), times = (a.drawn.match(/kestrel street/g) || []).length;
  ok(a.drawn.includes('checked by ibis') && a.drawn.includes('ground'), 'form, flattened: the answers are on the page');
  ok(!left, `form, flattened: nothing of the fields that are hidden, and nothing of the answer before${left && `: ${left}`}`);
  const page1 = a.doc.getPage(0).node, boxes = page1.Resources().lookup(N('XObject')).keys().length, on = page1.Annots() ? page1.Annots().size() : 0;
  ok(!on && boxes === 4 && times > 0, `form, flattened: four boxes are part of the page, one of them a field that is there twice and hidden once, and one that is only for paper (${boxes}, and ${on} fields left)`);
  const now = await wordsIn(await save(r, { form: answers })), old = heard(now.kept + now.drawn, ['heron']);
  ok(now.kept.includes('checked by ibis') && !old, `form, editable: the answer before is not in it, not as text with lettering either${old && `: ${old}`}`);
}

// 5. A sheet with its overlay. What lies on a layer that is switched off in the other PDF is not on the screen: it is neither to be seen in the file nor in it.
{
  /** A sheet with a word on a layer that is on, a word and a comment on one that is off, and a form that lies on that one as a whole. */
  const layered = async (on, off) => {
    const doc = await PDFLib.PDFDocument.create({ updateMetadata: false }), ctx = doc.context, helv = await doc.embedFont(PDFLib.StandardFonts.Helvetica), layer = name => ctx.register(ctx.obj({ Type: 'OCG', Name: X(name) })), A = layer(`${on} layer`), B = layer(`${off} layer`);
    doc.catalog.set(N('OCProperties'), ctx.obj({ OCGs: [A, B], D: { Order: [A, B], ON: [A], OFF: [B] } }));
    for (const no of [1, 2]) {
      const p = doc.addPage([800, 600]); p.node.normalize(); p.node.Resources().set(N('Properties'), ctx.obj({ A, B }));
      const say = (key, word, y) => { p.pushOperators(PDFLib.PDFOperator.of('BDC', [N('OC'), N(key)])); p.drawText(`${word} ${no}`, { x: 60, y, size: 14, font: helv }); p.pushOperators(PDFLib.PDFOperator.of('EMC')); };
      say('A', on, 500); say('B', off, 460);
      const look = ctx.register(ctx.flateStream(`BT /Helv 9 Tf 4 11 Td (${off} says ${no}) Tj ET`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 90, 20], Resources: { Font: { Helv: helv.ref } } }));
      p.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'FreeText', Rect: [60, 400, 150, 420], F: 4, T: X('B. Builder'), Contents: X(`${off} says ${no}`), OC: B, AP: { N: look } })));
    }
    return doc.save();
  };
  const { addOverlayPages } = await import('../app/js/overlay-pdf.js'), base = await load(await layered('Emu', 'Dingo')), other = await load(await layered('Heron', 'Goanna')), m = [1, 0, 0, 1, 30, 20];
  addOverlayPages(PDFLib, base, [{ index: 0, pale: 1, layers: [{ id: 'a', page: other.getPage(0), m, colour: '#ce5400', fade: 0.8, name: 'Overlay: Other' }, { id: 's', page: base.getPage(1), m, colour: null, fade: 1, name: 'Overlay: Sheet 2' }] }]);
  const bytes = await base.save(); keep('overlay', bytes);
  const { kept, drawn, doc } = await wordsIn(bytes), text = kept + drawn;
  ok(text.includes('heron 1') && !text.includes('goanna'), `overlay: what its own PDF does not show is not in the file${text.includes('goanna') ? ': goanna' : ''}`);
  // Every layer that something is drawn on is on the list of layers: one that is not counts as switched on wherever the file is opened.
  const listed = new Set(doc.catalog.lookup(N('OCProperties')).lookup(N('OCGs')).asArray().map(String)), named = (ref, o) => { const d = o && (o.dict || o), pr = d instanceof PDFDict && (d.lookup(N('Resources')) || d).lookup(N('Properties')); return pr instanceof PDFDict ? pr.values().map(v => [doc.context.lookup(v).lookup(N('Name')).decodeText(), String(v)]) : []; };
  const loose = [...doc.context.enumerateIndirectObjects(), ...doc.getPages().map(p => [p.ref, p.node.Resources()])].flatMap(([r, o]) => named(r, o)).filter(([name, r]) => /Dingo|Emu/.test(name) && !listed.has(r)).map(([name]) => name);
  ok(!loose.length, `overlay: the layers of the drawing are the same layers when one sheet of it lies over another${loose.length ? `: not ${[...new Set(loose)].join(', ')}` : ''}`);
  // And the comments that lie on a layer lie on it here too.
  const page = doc.getPages()[1], forms = page.node.Resources().lookup(N('XObject')), own = unzipped(doc, page.node.lookup(N('Contents'))), marks = forms.keys().map(String).filter(k => k.startsWith('/RedlineM'));
  ok(marks.length === 1 && marks.every(k => new RegExp(`/OC /\\S+ BDC[^]*?${k} Do[^]*?EMC`).test(own)), `overlay: a markup on a layer that is off is drawn on that layer (${marks.length})`);
}

// 6. A markup of Redline's that somebody changed in Revu: it stays what they made of it, and what it said before does not go along unseen.
{
  const doc = await PDFLib.PDFDocument.create(); doc.addPage([800, 600]); const look = { page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, textColor: '#e11d2a', fontSize: 12, fill: null };
  const mine = [{ ...look, id: 'a1', type: 'text', text: 'Heron was here', box: { ax: 60, ay: 80, align: 'l', w: null } }, { ...look, id: 'a2', type: 'rect', rect: { x: 300, y: 300, w: 80, h: 40 }, note: 'Goanna wall' }, { ...look, id: 'a3', type: 'rect', rect: { x: 500, y: 300, w: 80, h: 40 }, note: 'Emu wall' }];
  const sent = await load(await exportPdf(PDFLib, await doc.save(), mine, { font, author: 'M. Tester' })), annots = sent.getPage(0).node.Annots(), byName = new Map(annots.asArray().map(r => sent.context.lookup(r)).map(d => [d.lookup(N('NM')).decodeText(), d]));
  for (const id of ['a1', 'a2']) { const d = byName.get(id); d.set(N('Contents'), X('Ibis')); d.set(N('M'), PDFString.of('D:20271231090000Z')); d.delete(N('RC')); d.delete(N('DS')); if (id === 'a1') d.lookup(N('AP')).set(N('N'), sent.context.register(sent.context.flateStream('BT (Ibis) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 90, 20] }))); }
  const r = await importPdf(PDFLib, await sent.save()); ok(r.markups.length === 1 && r.foreign.markups.length === 2, `changed in Revu: they are markups of the file now (${r.markups.length} and ${r.foreign.markups.length})`);
  const b = await exportPdf(PDFLib, r.baseBytes, [...r.markups, ...r.foreign.markups], { font, author: 'M. Tester', registry: r.foreign.registry }), { kept, drawn } = await wordsIn(b), old = heard(kept + drawn, ['goanna', ...(drawn.includes('heron') ? [] : ['heron'])]);
  ok(kept.includes('ibis') && !old, `changed in Revu, editable: what they said before is not in it${old && `: ${old}`}`);
  ok(kept.includes('emu wall') && (await importPdf(PDFLib, b)).markups.length === 1, 'and the one nobody touched is still Redline\'s own, words and all');
}

// 7. A drawing with nothing in it that is drawn or hidden: a flattened copy has it as it came, to the byte. And what an earlier Redline copy held of a pin
// that was taken off since, its photo and who was to mend it, is in neither copy.
{
  for (const f of ['test-2page', 'test-a1', 'test-form', 'test-features']) {
    const base = fs.readFileSync(new URL(`${f}.pdf`, here)), [flat, plain] = [await exportPdf(PDFLib, base, [], { font, flatten: true }), await exportPdf(PDFLib, base, [], { font })];
    ok(Buffer.compare(Buffer.from(flat), Buffer.from(plain)) === 0, `${f}, nothing to hide: flattened, nothing in it is touched (${flat.length} and ${plain.length} bytes)`);
  }
  const doc = await PDFLib.PDFDocument.create(); doc.addPage([800, 600]);
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
  const photo = { id: 'ph', kind: 'img', mime: 'image/jpeg', alpha: false, w: 1, h: 1, bytes: new Uint8Array(jpg) }, pin = { id: 'p1', type: 'pin', page: 0, k: 1, n: 1, p: { x: 90, y: 90 }, color: '#e11d2a', size: 1, opacity: 1, note: 'Heron leak', photo: 'ph', photos: ['ph'], trade: 'Plumbing' }, wall = { id: 'r1', type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, fill: null, rect: { x: 300, y: 300, w: 80, h: 40 } };
  const sent = await exportPdf(PDFLib, await doc.save(), [pin, wall], { font, author: 'M. Tester', assets: { get: id => (id === 'ph' ? photo : null) }, trades: { Plumbing: { firm: 'Goanna Pipes' } }, info: { job: {}, trades: { Plumbing: { firm: 'Goanna Pipes' } } } });
  const holds = b => load(b).then(d => d.context.enumerateIndirectObjects().some(([, o]) => o instanceof PDFRawStream && Buffer.from(o.contents).includes(jpg))), was = await wordsIn(sent); ok((await holds(sent)) && heard(was.kept + was.drawn, ['heron', 'goanna']) === 'heron, goanna', `the copy that was sent has the pin, its photo and its firm (${heard(was.kept + was.drawn, ['heron', 'goanna'])})`);
  const r = await importPdf(PDFLib, sent);
  for (const flatten of [true, false]) { const b = await exportPdf(PDFLib, r.baseBytes, r.markups.filter(m => m.type !== 'pin'), { font, author: 'M. Tester', flatten }), { kept, drawn } = await wordsIn(b), old = heard(kept + drawn, ['heron', 'goanna']); ok(!old && !(await holds(b)), `${flatten ? 'flattened' : 'editable'}: nothing of it once the pin is off${old && `: ${old}`}`); }
}

console.log(`${n} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
