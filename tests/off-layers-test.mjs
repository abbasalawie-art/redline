// What lies on a layer that is switched off comes off a sheet, and nothing else does.   node tests/off-layers-test.mjs
import assert from 'node:assert/strict';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { steps, without, unsaid, dropHidden, dropMarks } from '../app/js/off-layers.js';
import { plainJpeg, plainJpx } from '../app/js/bare-sheets.js';

let n = 0;
const ok = (c, what) => { n++; assert.ok(c, what); }, is = (a, b, what) => { n++; assert.deepEqual(a, b, what); };
const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255), str = b => String.fromCharCode(...b), flat = s => s.replace(/\s+/g, ' ').trim();
const cut = s => { const b = without(bytes(s), name => name === 'Off'); return b && str(b); };

{
  const said = []; steps(bytes('q 1 0 0 1 5 5 cm (a \\) (b) c) Tj [(x) -20 <41 42>] TJ /F1 12 Tf << /A [1 2] /B (>>) >> DP % remark S\ntrue ri\nBI /W 2 /H 1 ID \x01 EI\xff\x02 EI Q'), (op, a, z, args) => said.push([op, args.length]));
  is(said, [['q', 0], ['cm', 6], ['Tj', 1], ['TJ', 1], ['Tf', 2], ['DP', 1], ['ri', 1], ['BI', 1], ['Q', 0]], 'the steps of a stream, with strings, lists, remarks and a picture in it');
}
is(cut('q 1 1 m 2 2 l S /OC /On BDC (seen) Tj EMC Q'), null, 'nothing hidden: nothing is written anew');
is(cut('0 g (before) Tj /OC /Off BDC (secret) Tj EMC (after) Tj'), '0 g (before) Tj  (after) Tj', 'what stands before and after stays to the byte');
is(flat(cut('/OC /Off BDC q 1 0 0 1 9 9 cm 0.5 w 1 g 1 1 m 9 9 l S 3 3 4 4 re f* /X1 Do BI /W 1 ID x EI /Sh sh Q 2 w EMC 5 5 m 6 6 l S')), 'q 1 0 0 1 9 9 cm 0.5 w 1 g Q 2 w 5 5 m 6 6 l S', 'lines, faces, forms and pictures go, and what counts for later stays');
is(flat(cut('/OC /Off BDC 1 1 8 8 re W n 1 1 m 2 2 l S EMC 0 0 9 9 re f')), '1 1 8 8 re W n 0 0 9 9 re f', 'a border that holds for what comes after stays');
is(flat(cut("/OC /Off BDC BT /F1 9 Tf 1 0 0 1 3 3 Tm (one) Tj (two) ' 1 2 (three) \" [(four)] TJ ET EMC BT (five) Tj ET")), 'BT /F1 9 Tf 1 0 0 1 3 3 Tm T* 1 Tw 2 Tc T* ET BT (five) Tj ET', 'text goes, the lines move on');
is(flat(cut('/OC /Off BDC /Span <</ActualText (secret)>> BDC (a) Tj EMC /OC /On BDC (b) Tj EMC (c) Tj EMC /P BMC (d) Tj EMC')), '/P BMC (d) Tj EMC', 'marks within marks: all that lies in it goes, and its end is the right one');
is(flat(cut('/P BMC /OC /Off BDC (a) Tj EMC (b) Tj EMC /OC /Off BDC (c) Tj EMC (d) Tj')), '/P BMC (b) Tj EMC (d) Tj', 'and the other way round, twice');
is(flat(cut('(seen) Tj /OC /Off BDC (secret) Tj')), '(seen) Tj', 'one that never ends');
is(flat(cut('/OC/Off BDC(a)Tj EMC/OC/On BDC(b)Tj EMC')), '/OC/On BDC(b)Tj EMC', 'written without spaces');
is(flat(cut('/OC /O#66f BDC (a) Tj EMC (b) Tj')), '(b) Tj', 'a name written another way');

// ---- a whole file ----
{
  const { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } = PDFLib, N = PDFName.of, make = async ({ conf, more = () => {} }) => {
    const pdf = await PDFDocument.create(), c = pdf.context, ocg = s => c.register(c.obj({ Type: 'OCG', Name: PDFLib.PDFString.of(s) })), on = ocg('On'), off = ocg('Off');
    const form = (body, extra = {}, res = {}) => c.register(c.flateStream(body, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9], Resources: res, ...extra }));
    const rule = c.register(c.obj({ Type: 'OCMD', OCGs: [on, off], P: 'AllOn' })), either = c.register(c.obj({ Type: 'OCMD', OCGs: [on, off] })), not = c.register(c.obj({ Type: 'OCMD', VE: ['Not', off] }));
    const deep = form('/OC /In BDC (word nine) Tj EMC (word ten) Tj', {}, { Properties: { In: off } });
    const page = pdf.addPage([200, 200]), res = { Properties: { A: on, B: off, R: rule, E: either, V: not }, XObject: { Gone: form('(word four) Tj'), Off: form('(word five) Tj', { OC: off }), Stay: form('(word six) Tj'), Deep: deep } };
    page.node.set(N('Resources'), c.obj(res));
    // The mark begins in one part of the contents and ends in the next, as programs do it.
    const parts = ['/OC /A BDC (word one) Tj EMC /OC /B BDC (word two) Tj /Gone Do', 'EMC /OC /R BDC (word three) Tj EMC /OC /E BDC (word seven) Tj EMC /OC /V BDC (word eight) Tj EMC /Off Do /Stay Do /Deep Do'].map(s => c.register(c.flateStream(s)));
    page.node.set(N('Contents'), c.obj(parts));
    pdf.catalog.set(N('OCProperties'), c.obj({ OCGs: [on, off], D: conf({ on, off }) }));
    more(pdf);
    return PDFDocument.load(await pdf.save());
  };
  const { tidy } = await import('../app/js/pages.js'), said = pdf => { tidy(PDFLib, pdf); return [...pdf.context.enumerateIndirectObjects()].map(([, o]) => (o instanceof PDFRawStream ? str(decodePDFRawStream(o).decode()) : '')).join(' ').match(/word \w+/g).map(s => s.slice(5)).sort(); };
  let pdf = await make({ conf: ({ off }) => ({ OFF: [off] }) });
  is(dropHidden(PDFLib, pdf), 2, 'the sheet and the form that have something of it are written anew');
  is(said(pdf), ['eight', 'one', 'seven', 'six', 'ten'], 'what is off is gone from every stream: marked, in a form of its own, in a form in a form, and by a rule about several');
  pdf = await make({ conf: ({ on }) => ({ BaseState: 'OFF', ON: [on] }) }); dropHidden(PDFLib, pdf); ok(!said(pdf).includes('two') && said(pdf).includes('one'), 'all off but one');
  // A form without names of its own goes by those of the sheet, and a stream that cannot be read stays: what is off in them must not come to light because the names went.
  pdf = await make({ conf: ({ off }) => ({ OFF: [off] }) });
  { const c = pdf.context, res = pdf.getPage(0).node.Resources(); res.lookup(N('XObject')).set(N('Old'), c.register(c.flateStream('/OC /B BDC (word old) Tj EMC (word new) Tj', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9] }))); pdf.getPage(0).node.addContentStream(c.register(c.flateStream('/Old Do'))); }
  dropHidden(PDFLib, pdf); { const w = said(pdf); ok(!w.includes('old') && w.includes('new'), `a form that goes by the names of the sheet: ${w.join(', ')}`); }
  pdf = await make({ conf: ({ off }) => ({ OFF: [off] }) });
  { const c = pdf.context, bad = PDFRawStream.of(c.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9], Filter: 'NoSuchDecode', Resources: { Properties: { B: pdf.getPage(0).node.Resources().lookup(N('Properties')).get(N('B')) } } }), bytes('/OC /B BDC (x) Tj EMC')), r = c.register(bad); pdf.getPage(0).node.Resources().lookup(N('XObject')).set(N('Bad'), r); pdf.getPage(0).node.addContentStream(c.register(c.flateStream('/Bad Do')));
    is(dropHidden(PDFLib, pdf), 2, 'one that cannot be read keeps nobody from the others'); ok(c.lookup(r).dict.lookup(N('Resources')).lookup(N('Properties')).has(N('B')), 'and it keeps its names, so that what is off stays off'); ok(!pdf.getPage(0).node.Resources().lookup(N('Properties')).has(N('B')), 'which the sheet no longer has'); }
  pdf = await make({ conf: () => ({}) }); const before = await pdf.save(); is(dropHidden(PDFLib, pdf), 0, 'none is off'); is((await pdf.save()).length, before.length, 'nothing is touched');
}

// ---- what programs write beside what they draw ----
{
  const plain = s => { const b = unsaid(bytes(s)); return b && str(b); };
  is(plain('/OC /MC0 BDC (a) Tj EMC /P <</MCID 3>> BDC (b < c) Tj EMC /Artifact BMC EMC /S <<>> BDC EMC'), null, 'layers, marks without words and plain ones: nothing is written anew');
  is(flat(plain('/Span<</ActualText(se\\)cret)/E <</F [(x>>)]>>>>BDC (a) Tj EMC % a remark (\n/T <</T <414243>>> DP 1 1 m (100%) Tj')), '/Span<<>> BDC (a) Tj EMC /T <<>> DP 1 1 m (100%) Tj', 'words go, marks stay, and what is drawn is the same');
  is(flat(plain('q BI /W 1 /H 1 ID %<<\x01 EI /A <</B /C>> BDC EMC Q')), 'q BI /W 1 /H 1 ID %<<\x01 EI /A <<>> BDC EMC Q', 'a picture in the stream is not read as steps');
  is(plain('(x) >> BDC /A <</B (c)'), null, 'one that is cut off in the middle of a mark is left alone');
  const { PDFDocument, PDFName: { of: N }, decodePDFRawStream } = PDFLib, pdf = await PDFDocument.create(), c = pdf.context, page = pdf.addPage([99, 99]), s = b => c.register(c.flateStream(b)), body = '/A <</T (word)>> BDC 1 1 m EMC';
  const form = c.register(c.flateStream(body, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9] })), tile = c.register(c.flateStream(body, { PatternType: 1, BBox: [0, 0, 9, 9] })), other = c.register(c.flateStream(body)), first = s('q Q'), second = s(body);
  page.node.set(N('Contents'), c.obj([first, second]));
  const got = await PDFDocument.load(await pdf.save()), says = r => str(decodePDFRawStream(got.context.lookup(r)).decode()), before = got.context.lookup(first);
  is(dropMarks(PDFLib, got), 3, 'sheets, forms and patterns'); is([second, form, tile].map(says).map(flat), Array(3).fill('/A <<>> BDC 1 1 m EMC')); is([says(other), got.context.lookup(first) === before, String(got.context.lookup(form).dict.lookup(N('BBox')))], [body, true, '[ 0 0 9 9 ]'], 'nothing else is touched');
}
// ---- what a camera writes into a picture ----
{
  const seg = (id, s) => `\xff${String.fromCharCode(id, (s.length + 2) >> 8, (s.length + 2) & 255)}${s}`, jpeg = s => { const b = plainJpeg(bytes(s)); return b && str(b); };
  const SOI = '\xff\xd8', EOI = '\xff\xd9', jfif = seg(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'), icc = seg(0xe2, 'ICC_PROFILE\0\x01\x01abc'), adobe = seg(0xee, 'Adobe\0d\0\0\0\0\x01'), tables = seg(0xdb, 'q') + seg(0xc2, 'f') + seg(0xc4, 'h'), scan = `${seg(0xda, 's')}ab\xff\x00c\xff\xd0d`;
  const good = SOI + jfif + icc + adobe + tables + scan + seg(0xc4, 'g') + scan + EOI;
  is(jpeg(good), null, 'one with nothing in it but the picture stays as it is, in all its passes');
  is(jpeg(SOI + jfif + seg(0xe1, 'Exif\0\0where') + seg(0xe0, 'JFXX\0small') + icc + seg(0xe2, 'MPF\0more') + seg(0xed, 'Photoshop 3.0\0who') + adobe + seg(0xfe, 'remark') + tables + scan + seg(0xfe, 'remark') + seg(0xc4, 'g') + scan + EOI + SOI + seg(0xe1, 'Exif\0\0a second picture') + EOI), good, 'place, date, person, remarks and whatever lies behind the end are gone, and nothing else');
  is(jpeg(SOI + '\xff\xff' + seg(0xe1, 'Exif\0\0where').slice(1) + tables + scan), SOI + tables + scan, 'filled up, and without an end');
  is([jpeg(SOI + jfif + 'broken'), jpeg(`${SOI}\xff\xe1\xff\xffshort`), jpeg('GIF89a')], [null, null, null], 'what is not written as it should be is left alone');
  const box = (k, s) => { const l = s.length + 8; return String.fromCharCode(l >>> 24, (l >> 16) & 255, (l >> 8) & 255, l & 255) + k + s; }, jpx = s => { const b = plainJpx(bytes(s)); return b && str(b); }, a = box('jP  ', '\r\n\x87\n') + box('ftyp', 'jp2 '), z = box('jp2h', 'head') + `\0\0\0\0jp2cpicture`;
  is([jpx(a + z), jpx(a + box('uuid', 'where') + box('xml ', '<who/>') + z), jpx('\xff\x4f\xff\x51')], [null, a + z, null], 'JPEG 2000: the boxes that are the picture stay');
  { // A remark stands in the picture itself as well, before the first tile and in the head of each. Its room stays, so that every length in there is still right.
    const part = (head, data, all = head.length + data.length + 14) => `\xff\x90\0\x0a\0\0\0\0${String.fromCharCode(all >> 8, all & 255)}\0\x01${head}\xff\x93${data}`, said = s => seg(0x64, `\0\x01${s}`), picture = (...w) => `\xff\x4f${seg(0x51, 'size')}${said(w[0])}${seg(0x5c, 'q')}${part(said(w[1]), `\xff\x64\0\x09\0\x01data`)}${part(seg(0x58, 'p') + said(w[2]), 'more')}\xff\xd9`;
    const bare = picture('     ', '    ', '   '), full = picture('where', 'when', 'who');
    is([jpx(full), jpx(bare)], [bare, null], 'and a picture without boxes keeps its dots, and says nothing');
    is([jpx(`${full}behind`), jpx(a + box('jp2c', full)), jpx(a + box('jp2c', full) + box('uuid', 'where'))], [bare, a + box('jp2c', bare), a + box('jp2c', bare)], 'nor behind its end, nor in a box');
    is([jpx(full.slice(0, 20)), jpx('\xff\x4f\xff\x64\xff\xffshort'), jpx(`\xff\x4f${seg(0x51, 'size')}\xff\x90\0\x0a\0\0\xff\xff\xff\xff\0\x01\xff\x93x`)], [null, null, null], 'one that is cut short is left alone');
  }
}
console.log(`${n} checks passed`);
