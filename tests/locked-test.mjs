// How a PDF is read (loadDoc): one that its author locked, marked up and saved again and again, and one with numbers written against the rules.
// Usage: node tests/locked-test.mjs [-v]     (every PDF is made on the spot with the pdf-lib in app/vendor, and invented)
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { exportPdf, importPdf, loadDoc } from '../app/js/pdf-export.js';

const { PDFDocument, PDFName, PDFString, PDFHexString, PDFDict, PDFArray, PDFRawStream, PDFInvalidObject, decodePDFRawStream } = PDFLib, N = PDFName.of, font = makeFont(PDFLib);
const latin = b => Buffer.from(b).toString('latin1'), SHEETS = ['E101', 'E102', 'E103'], OWNER = 'owner-example';
let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };

/** Three sheets with their numbers on them, locked unless there is no `algorithm`. packed: the objects, and the index of them, compressed. */
async function sheets({ algorithm = null, open = undefined, packed = true, more = () => {}, last = () => {} } = {}) {
  const pdf = await PDFDocument.create({ updateMetadata: false }), f = await pdf.embedFont('Helvetica');
  for (const t of SHEETS) pdf.addPage([600, 800]).drawText(t, { x: 60, y: 700, font: f });
  await pdf.flush(); await more(pdf);
  if (algorithm) pdf.encrypt({ algorithm, ownerPassword: OWNER, userPassword: open, permissions: { printing: 'highResolution' }, allowWeakCryptography: true });
  last(pdf);
  return pdf.save({ useObjectStreams: packed });
}
/** Three sheets locked the way Acrobat writes it, with a colleague's note: words that are not in a packed object are locked too, and they and the keys of the lock are any bytes at all, between brackets. */
const acrobat = (algorithm, packed, says) => {
  const literal = b => PDFString.of([...b].map(v => ({ 10: '\\n', 13: '\\r', 40: '\\(', 41: '\\)', 92: '\\\\' }[v] || String.fromCharCode(v))).join(''));
  const walk = (o, lock) => { for (const [k, v] of o instanceof PDFDict ? o.entries() : o instanceof PDFArray ? o.asArray().entries() : []) if (v instanceof PDFString || v instanceof PDFHexString) o.set(k, literal(lock(v.asBytes()))); else walk(v, lock); };
  return sheets({ algorithm, packed, more: pdf => pdf.getPage(0).node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Square', NM: literal(Buffer.from('SQUAREXXXXXXXXXX')), Rect: [100, 300, 160, 340], F: 4, C: [1, 0, 0], Contents: literal(Buffer.from(says)) }))),
    last: pdf => { const ctx = pdf.context; for (const [ref, o] of ctx.enumerateIndirectObjects()) if (ref === ctx.trailerInfo.Encrypt) walk(o, b => b); else if (!packed) walk(o, ctx.security.getEncryptFn(ref.objectNumber, ref.generationNumber)); } });
};
/** Saved once more by a program that only adds what is new at the end, with a plain index, as many do: here a note about nothing. */
function added(bytes) {
  const old = latin(bytes), at = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(old)[1]), dict = old.slice(at), get = k => new RegExp(`/${k} (\\d+ 0 R|\\[[^\\]]*\\])`).exec(dict)[1];
  const o = '\n90 0 obj\n<< /Made 2 >>\nendobj\n', x = old.length + o.length;
  return Buffer.from(`${old}${o}xref\n0 1\n0000000000 65535 f \n90 1\n${String(old.length + 1).padStart(10, '0')} 00000 n \ntrailer\n<< /Size 91 /Root ${get('Root')} /Encrypt ${get('Encrypt')} /ID ${get('ID')} /Prev ${at} >>\nstartxref\n${x}\n%%EOF\n`, 'latin1');
}
/** What Redline 0.5 made of a locked PDF: unlocked, but with the old index, which speaks of the lock, still in it. */
async function savedBy05(bytes, packed) { const pdf = await PDFDocument.load(bytes, { updateMetadata: false, password: '' }); delete pdf.context.trailerInfo.Encrypt; return pdf.save({ useObjectStreams: packed }); }

/** The words on every sheet and the number of markups in a PDF. It is read as a file that is not locked: if it still is, this shows. */
async function seen(bytes) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  return pdf.getPages().map(p => {
    let c = p.node.Contents(); c = (c && c.asArray ? c.asArray().map(r => pdf.context.lookup(r)) : [c]).filter(s => s instanceof PDFRawStream);
    let text = ''; try { text = c.map(s => latin(decodePDFRawStream(s).decode())).join('\n'); } catch { return 'unreadable'; }
    const words = [...text.matchAll(/<([0-9A-F]+)> Tj/gi)].map(m => Buffer.from(m[1], 'hex')).join(' '), f = p.node.Resources().lookup(N('Font')), a = p.node.Annots();
    return `${words}${f && f.values().every(r => pdf.context.lookup(r)) ? '' : ' without its font'} ${a ? a.size() : 0}`;
  }).join(', ');
}
const box = i => ({ id: `mBOX${i}`, type: 'rect', page: 0, k: 1, rect: { x: 100 * i, y: 200, w: 60, h: 40 }, color: '#e00000', width: 2, opacity: 1, fill: null });
/** Opened, one more box drawn on E101, saved: `times` over, each time from what was saved before. */
async function again(bytes, times, password) {
  const had = [];
  for (let i = 1; i <= times; i++) {
    const imp = await importPdf(PDFLib, bytes, password);
    if (!imp.writable) return { had: `${had.join()}, then it would not open` };
    had.push(`${imp.markups.length}${imp.secured ? ' (locked)' : ''}`);
    bytes = await exportPdf(PDFLib, imp.baseBytes, [...imp.markups, box(had.length)], { font, author: 'Me', password });
    password = undefined;
  }
  return { had: had.join(), now: await seen(bytes) };
}

// ---- locked: the drawing and every markup are there after each save --------------------------------------------
for (const algorithm of ['AES-256', 'AES-128', 'RC4-128']) {
  const kinds = { 'locked and packed': [await sheets({ algorithm })], 'with a password to open it': [await sheets({ algorithm, open: 'open-example' }), 'open-example'], 'added to later by another program': [added(await sheets({ algorithm }))] };
  for (const [what, [bytes, password]] of Object.entries(kinds)) {
    const { had, now } = await again(bytes, 3, password).catch(e => ({ had: e.message.slice(0, 80) }));
    ok(had === '0 (locked),1,2' && now === 'E101 3, E102 0, E103 0', `${algorithm}, ${what}: opened, marked up and saved three times. Markups found: ${had}. In the file: ${now}`);
  }
  for (const packed of [true, false]) {
    const { had, now } = await again(await savedBy05(kinds['locked and packed'][0], packed), 2).catch(e => ({ had: e.message.slice(0, 80) }));
    ok(had === '0,1' && now === 'E101 2, E102 0, E103 0', `${algorithm}, saved once by Redline 0.5${packed ? '' : ' as a very large set'}: it is not unlocked a second time. Markups found: ${had}. In the file: ${now}`);
  }
}
// Several of each, as the keys are other bytes every time: a bracket among them is luck.
for (const algorithm of ['AES-256', 'AES-128', 'RC4-128']) for (const packed of [true, false]) {
  const says = '1) Move the board (typ', wrong = [];
  for (let i = 0; i < 8; i++) {
    const { had, now } = await again(await acrobat(algorithm, packed, says), 3).catch(e => ({ had: e.message.slice(0, 80) }));
    if (had !== '0 (locked),1,2' || now !== 'E101 4, E102 0, E103 0') wrong.push(`${had} | ${now}`);
  }
  const out = await importPdf(PDFLib, await acrobat(algorithm, packed, says)).then(i => exportPdf(PDFLib, i.baseBytes, [box(1)], { font, author: 'Me' })).then(b => importPdf(PDFLib, b)), read = out.foreign ? out.foreign.markups.map(m => m.says).join() : 'nothing';
  ok(!wrong.length && read === says, `${algorithm}${packed ? ', packed' : ''}, as Acrobat writes it, eight times: no markup is lost (${wrong.length} went wrong${wrong.length ? `, as ${wrong[0]}` : ''}), and the colleague's note still says "${read}"`);
}
{ const pdf = await loadDoc(PDFLib, await sheets({ algorithm: 'AES-128' }));
  const left = pdf.context.enumerateIndirectObjects().filter(([, o]) => /\/Type\s*\/XRef\b/.test(o instanceof PDFInvalidObject ? latin(o.data) : String(o.dict || ''))).length;
  ok(!left && !pdf.context.trailerInfo.Encrypt, `nothing that speaks of the lock is left to be written into the copy (${left} old indexes)`); }
ok(await loadDoc(PDFLib, await sheets({ algorithm: 'AES-128', open: 'open-example' })).then(() => false, () => true), 'without its password a PDF that needs one does not open');

// ---- numbers against the rules: read as viewers read them, and nothing else is read differently ------------------
const value = async v => { const pdf = await PDFDocument.create({ updateMetadata: false }); pdf.addPage([600, 800]); pdf.catalog.set(N('X'), pdf.context.register(PDFInvalidObject.of(Buffer.from(v)))); const b = await pdf.save({ useObjectStreams: false }); return loadDoc(PDFLib, b).then(d => String(d.catalog.lookup(N('X'))).replace(/\s+/g, ' '), e => e.message.slice(0, 60)); };
for (const [v, want] of [['[2.5e-05 1E3 -2.5e+2]', '[ 0.000025 1000 -250 ]'], ['[--0 --12.5 1]', '[ 0 -12.5 1 ]'], ['[-1 +.5 12 0.25]', '[ -1 0.5 12 0.25 ]'], ['[1 0 R 5 7]', '[ 1 0 R 5 7 ]'],
  ['[(1e5 --4) /E1e5 <1e5a>]', '[ (1e5 --4) /E1e5 <1e5a> ]'], ['<</A 5/E 6/B 7>>', '<< /A 5 /E 6 /B 7 >>']]) { const got = await value(v); ok(got === want, `${v} is read as ${got}`); }

/** A title block with a font of its own; the list that names the font has one odd number in it. In a packed file such an object used to take those after it along. */
for (const packed of [false, true]) {
  const made = await sheets({ packed: false, more: pdf => {
    const ctx = pdf.context, f = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Courier' })), odd = ctx.nextRef(), next = ctx.nextRef(), inner = [`<< /Font << /T1 ${f} >> /Odd 1.5e-05 >>`, '(after it)'];
    if (packed) { const heads = `${odd.objectNumber} 0 ${next.objectNumber} ${inner[0].length + 1} `; ctx.register(ctx.stream(heads + inner.join('\n'), { Type: 'ObjStX', N: 2, First: heads.length })); }      // pdf-lib would leave out one with the right name
    else { ctx.assign(odd, PDFInvalidObject.of(Buffer.from(inner[0]))); ctx.assign(next, PDFString.of('after it')); }
    pdf.catalog.set(N('Odd'), odd); pdf.catalog.set(N('After'), next);
  } }), bytes = Buffer.from(latin(made).replace('/ObjStX', '/ObjStm'), 'latin1');
  const imp = await importPdf(PDFLib, bytes), pdf = await loadDoc(PDFLib, await exportPdf(PDFLib, imp.baseBytes, [box(1)], { font, author: 'Me' }));
  const odd = pdf.catalog.lookup(N('Odd')), f = odd && odd.lookup && odd.lookup(N('Font')), t = f && f.lookup(N('T1'));
  ok(t && t.get(N('BaseFont')) === N('Courier') && String(pdf.catalog.lookup(N('After'))) === '(after it)', `one odd number in ${packed ? 'a packed' : 'an ordinary'} object: what it names is still there after a save, and so is what comes after it`);
}
{ // Redline 0.5 could leave an object in a packed file that cannot be read: the keys of a lock, with a bracket too many. What is packed after it is still in the file.
  const made = await sheets({ packed: false, more: pdf => { const ctx = pdf.context, one = ctx.nextRef(), next = ctx.nextRef(), inner = ['<< /O (a)b) >>', '(after it)'], heads = `${one.objectNumber} 0 ${next.objectNumber} ${inner[0].length + 1} `; ctx.register(ctx.stream(heads + inner.join('\n'), { Type: 'ObjStX', N: 2, First: heads.length })); pdf.catalog.set(N('After'), next); } });
  const pdf = await loadDoc(PDFLib, Buffer.from(latin(made).replace('/ObjStX', '/ObjStm'), 'latin1'));
  ok(String(pdf.catalog.lookup(N('After'))) === '(after it)', `an object that cannot be read, in a packed one: what comes after it is read (${pdf.catalog.lookup(N('After'))})`); }
console.log(bad ? `${bad} of ${n} FAILED` : `all good (${n} checks)`);
process.exitCode = bad ? 1 : 0;
