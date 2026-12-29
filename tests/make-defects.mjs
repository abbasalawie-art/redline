// Makes the made-up drawing the checks on defects by trade run on:  node tests/make-defects.mjs
//   tests/defects.pdf          three A1 sheets at 1:100: two floors with rooms, and a notes sheet nobody puts a pin on
//   tests/defects-theirs.pdf   the same with everything in it that no trade is to get of another: six comments by two other people, one of them locked, a
//                              hidden one, four replies, an attached file, bookmarks, layers, links, form fields and what programs note about a file
// The building, the firm and every name in it are invented. The pins that go on it are in tests/defects-set.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';

const here = path.dirname(fileURLToPath(import.meta.url)), { PDFDocument, StandardFonts, PDFName, PDFHexString, rgb } = L;
const W = 2384, H = 1684, M = 72 / 25.4 * 10;                    // one metre at 1:100, in points
const X0 = 170, Y0 = 520;                                           // the corner of the building
const grey = rgb(0.55, 0.58, 0.6), ink = rgb(0.1, 0.1, 0.12), wall = rgb(0.2, 0.22, 0.25);

/** Rooms in metres from the bottom left of the building: [name, x, y, w, h]. */
const ROOMS = [
  ['OFFICE 01', 0, 20, 11, 13], ['OFFICE 02', 11, 20, 11, 13], ['MEETING 01', 22, 20, 9, 13], ['MEETING 02', 31, 20, 9, 13], ['KITCHEN', 40, 20, 12, 13], ['STORE', 52, 20, 10, 13],
  ['CORRIDOR', 0, 15, 62, 5],
  ['LOBBY', 0, 0, 16, 15], ['LIFT', 16, 8, 5, 7], ['STAIR 1', 16, 0, 5, 8], ['COMMS', 21, 0, 7, 15], ['MAIN SWITCH ROOM', 28, 0, 9, 15], ['FEMALE WC', 37, 0, 7, 15], ['MALE WC', 44, 0, 7, 15], ['PLANT', 51, 0, 11, 15],
];

const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
const names = [['E101', 'GROUND FLOOR', 'POWER AND LIGHTING PLAN'], ['E102', 'LEVEL 1', 'POWER AND LIGHTING PLAN'], ['E900', 'NOTES', 'GENERAL NOTES AND LEGEND']];
names.forEach(([no, a, b], n) => {
  const p = pdf.addPage([W, H]), text = (s, x, y, size, f = font, color = ink) => p.drawText(s, { x, y, size, font: f, color }), rect = (x, y, w, h, o = {}) => p.drawRectangle({ x, y, width: w, height: h, borderColor: ink, borderWidth: 1, ...o });
  const line = (x1, y1, x2, y2, thickness = 0.7, color = ink, dash) => p.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color, dashArray: dash });
  rect(28, 28, W - 56, H - 56, { borderWidth: 2.5 });
  rect(W - 420, 28, 392, H - 56, { borderWidth: 1.5 });
  text('NORTHSHORE HOUSE', W - 400, H - 90, 26, bold); text('45 EXAMPLE STREET, SYDNEY', W - 400, H - 116, 15);
  text(`${a}`, W - 400, 190, 22, bold); text(b, W - 400, 166, 14); text('SCALE 1:100 AT A1', W - 400, 130, 13); text(no, W - 400, 62, 44, bold); text('REV C', W - 130, 62, 22, bold);
  if (n === 2) { ['1. ALL WORK TO AS/NZS 3000.', '2. THIS SHEET IS MADE UP FOR TESTS.', '3. DO NOT SCALE FROM THE DRAWING.'].forEach((s, i) => text(s, 120, H - 160 - i * 34, 20)); return; }
  // Grid lines, walls, doors, names, and what an electrical plan has in its rooms.
  for (let i = 0; i <= 7; i++) { const x = X0 + i * (62 / 7) * M; line(x, Y0 - 60, x, Y0 + 33 * M + 60, 0.4, grey, [14, 5, 3, 5]); p.drawCircle({ x, y: Y0 + 33 * M + 76, size: 16, borderColor: ink, borderWidth: 1 }); text(String(i + 1), x - 5, Y0 + 33 * M + 70, 16); }
  ['A', 'B', 'C'].forEach((s, i) => { const y = Y0 + [0, 15, 33][i] * M; line(X0 - 60, y, X0 + 62 * M + 60, y, 0.4, grey, [14, 5, 3, 5]); p.drawCircle({ x: X0 - 76, y, size: 16, borderColor: ink, borderWidth: 1 }); text(s, X0 - 81, y - 6, 16); });
  for (const [name, x, y, w, h] of ROOMS) {
    const rx = X0 + x * M, ry = Y0 + y * M, rw = w * M, rh = h * M, label = n && name === 'LOBBY' ? 'OPEN OFFICE' : name;
    rect(rx, ry, rw, rh, { borderColor: wall, borderWidth: 3.2 });
    text(label, rx + rw / 2 - bold.widthOfTextAtSize(label, 9) / 2, ry + rh / 2 + 4, 9, bold);
    const no2 = `${n}.${String(ROOMS.findIndex(r => r[0] === name) + 1).padStart(2, '0')}`; text(no2, rx + rw / 2 - font.widthOfTextAtSize(no2, 7) / 2, ry + rh / 2 - 6, 7);
    for (let lx = 1.8; lx < w - 0.8; lx += 3) for (let ly = 1.6; ly < h - 0.8; ly += 3.4) { const cx = rx + lx * M, cy = ry + ly * M; if (Math.abs(cx - rx - rw / 2) < 34 && Math.abs(cy - ry - rh / 2) < 18) continue; rect(cx - 17, cy - 4.2, 34, 8.4, { borderWidth: 0.7 }); line(cx - 17, cy, cx + 17, cy, 0.4); }
    if (name !== 'CORRIDOR') { const up = y < 15, dy = up ? ry + rh : ry, dx = rx + 16; p.drawRectangle({ x: dx, y: dy - 2.4, width: 26, height: 4.8, color: rgb(1, 1, 1) }); line(dx, dy, dx, dy + (up ? -26 : 26), 1); p.drawSvgPath(`M 0 ${up ? 26 : -26} A 26 26 0 0 ${up ? 0 : 1} 26 0`, { x: dx, y: dy, borderColor: ink, borderWidth: 0.5 }); }
    for (let k = 0; k < 3; k++) { const cx = rx + (k + 1) * rw / 4, cy = ry + (y < 15 ? 6 : rh - 6); p.drawCircle({ x: cx, y: cy, size: 4, borderColor: ink, borderWidth: 0.8 }); line(cx - 4, cy, cx + 4, cy, 0.8); }
  }
});
pdf.catalog.set(PDFName.of('PageLabels'), pdf.context.obj({ Nums: names.flatMap(([no], i) => [i, pdf.context.obj({ P: PDFHexString.fromText(no) })]) }));
pdf.setTitle('Northshore House'); pdf.setCreationDate(new Date(0)); pdf.setModificationDate(new Date(0));
fs.writeFileSync(path.join(here, 'defects.pdf'), await pdf.save());

// ---- what other people left in it ----
{
  const { PDFString, PDFName: { of: N } } = L, doc = await PDFDocument.load(fs.readFileSync(path.join(here, 'defects.pdf'))), ctx = doc.context, [one, two, three] = doc.getPages(), T = s => PDFHexString.fromText(s), at = (x, y) => [X0 + x * M, Y0 + y * M];
  const helv = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' })), D = 'D:20261210090000+11\'00\'';
  const ap = (w, h, code) => ctx.register(ctx.flateStream(code, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h], Resources: { Font: { Helv: helv } } }));
  /** A box of words, magenta all over so that one sees in a picture whether it is there. */
  const says = (page, x, y, by, text, more = {}) => {
    const [px, py] = at(x, y), w = 150, h = 30, ref = ctx.register(ctx.obj({
      Type: 'Annot', Subtype: 'FreeText', P: page.ref, Rect: [px, py, px + w, py + h], F: 4, T: T(by), Contents: T(text), NM: PDFString.of(`T${x}${y}`), M: PDFString.of(D), CreationDate: PDFString.of(D), DA: PDFString.of('/Helv 9 Tf 0 g'), C: [1, 0, 1],
      AP: { N: ap(w, h, `1 0 1 rg 0 0 ${w} ${h} re f BT 0 g /Helv 9 Tf 4 11 Td (${text}) Tj ET`) }, ...more,
    }));
    page.node.addAnnot(ref);
    return ref;
  };
  const reply = (page, to, by, text) => { const ref = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Text', P: page.ref, Rect: [90, 90, 108, 110], F: 28, T: T(by), Contents: T(text), IRT: to, RT: 'R', M: PDFString.of(D), CreationDate: PDFString.of(D), Name: 'Comment', AP: { N: ap(18, 20, '1 0 1 rg 0 0 18 20 re f') } })); page.node.addAnnot(ref); return ref; };
  const c1 = says(one, 4, 29.4, 'A. Colleague', 'Quokkas ask for a dimmer here'), c2 = says(one, 21.5, 16, 'B. Builder', 'Wombat stair door moves west'), c3 = says(one, 55.5, 7, 'A. Colleague', 'Numbat fan is quoted twice');
  says(one, 47.5, 8.5, 'B. Builder', 'Bandicoot tap is on hold'); says(two, 24, 27, 'A. Colleague', 'Platypus wall is glass');
  says(one, 31, 8, 'B. Builder', 'Echidna board is locked', { F: 4 | 128 });                                       // locked: Redline leaves it where it is
  says(one, 2, 20, 'B. Builder', 'Bilby sum is a secret', { F: 2 });                                               // and one that is hidden
  reply(one, c1, 'B. Builder', 'Cassowary will pay'); reply(one, reply(one, c1, 'A. Colleague', 'Brolga said no'), 'B. Builder', 'Lorikeet then'); reply(one, c3, 'B. Builder', 'Galah has the quote');
  const file = ctx.register(ctx.obj({ Type: 'Filespec', F: PDFString.of('Mechanical quote Dingo Air.txt'), UF: T('Mechanical quote Dingo Air.txt'), Desc: T('Quote of Dingo Air'), EF: { F: ctx.register(ctx.flateStream('Dingo Air, 0491 570 006, 48 200 dollars', { Type: 'EmbeddedFile' })) } }));
  one.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'FileAttachment', P: one.ref, Rect: [60, 60, 74, 80], F: 4, T: T('A. Colleague'), Contents: T('Taipan quote'), FS: file, NM: PDFString.of('att'), M: PDFString.of(D), AP: { N: ap(14, 20, '1 0 1 rg 0 0 14 20 re f') } })));
  // Links: to the other floor, to the notes, to a web page and to a file. Bookmarks, one to each sheet.
  const link = (page, x, y, more) => { const [px, py] = at(x, y); page.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [px, py, px + 40, py + 14], Border: [0, 0, 0], F: 4, Contents: T('Possum link'), ...more }))); };
  link(one, 20, 1, { Dest: [two.ref, N('Fit')] }); link(two, 20, 1, { Dest: T('ground') }); link(one, 24, 1, { Dest: [three.ref, N('Fit')] });
  link(one, 28, 1, { A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://dingoair.example/quote') } }); link(two, 28, 1, { A: { Type: 'Action', S: 'Launch', F: PDFString.of('Dingo prices.xlsx') } });
  const marks = [['Fire: Ibis Sprinklers, call Kookaburra', one], ['Mechanical: Dingo Air', two], ['Notes for Taipan', three]].map(([s, p]) => ctx.register(ctx.obj({ Title: T(s), Dest: [p.ref, N('Fit')] }))), tree = ctx.nextRef();
  marks.forEach((r, i) => { const d = ctx.lookup(r); d.set(N('Parent'), tree); if (i) d.set(N('Prev'), marks[i - 1]); if (marks[i + 1]) d.set(N('Next'), marks[i + 1]); });
  ctx.assign(tree, ctx.obj({ Type: 'Outlines', First: marks[0], Last: marks[2], Count: 3 }));
  // Layers: one that is shown, one that is switched off and says something about somebody, one only the notes have.
  const layer = name => ctx.register(ctx.obj({ Type: 'OCG', Name: T(name), Usage: { CreatorInfo: { Creator: T('Jabiru CAD'), Subtype: N('Artwork') }, User: { Type: N('Ind'), Name: T('Ocelot') } } })), [on, off, notes] = ['E-FIRE-Ibis Sprinklers', 'Prices Dingo Air', 'Taipan notes'].map(layer);
  const onto = (page, name, ref, code) => { page.node.normalize(); page.node.Resources().set(N('Properties'), ctx.obj({ ...Object.fromEntries((page.node.Resources().lookup(N('Properties')) || { entries: () => [] }).entries().map(([k, v]) => [k.decodeText(), v])), [name]: ref })); page.node.addContentStream(ctx.register(ctx.flateStream(`/OC /${name} BDC q ${code} Q EMC`))); };
  const [ox, oy] = at(6, 28); onto(one, 'LyOn', on, `0 0.6 0.6 rg ${ox} ${oy} 60 10 re f`); onto(one, 'LyOff', off, `1 1 0 rg ${ox} ${oy - 40} 120 40 re f BT /None 9 Tf ${ox} ${oy - 60} Td (Magpie price 120) Tj ET`); onto(three, 'LyNotes', notes, '0 0.6 0.6 rg 100 100 60 10 re f');
  doc.catalog.set(N('OCProperties'), ctx.obj({ OCGs: [on, off, notes], D: { Name: T('Jabiru layers'), Creator: T('Ocelot'), ON: [on, notes], OFF: [off], Order: [T('Fire by Ibis'), [on], off, notes] } }));
  // A field in the title block, and one that is hidden.
  const form = doc.getForm(), field = (name, text, x, y) => { const f = form.createTextField(name); f.setText(text); f.addToPage(one, { x, y, width: 120, height: 14 }); return f; };
  field('checked', 'Checked by Tester', W - 400, 230); const hid = field('secret', 'Goanna rate 90', W - 400, 250).acroField.getWidgets()[0].dict; hid.set(N('F'), ctx.obj(2));
  // Named places, attached files of the whole drawing, and what programs write about it.
  const notesOf = s => ctx.register(ctx.stream(`<?xpacket?><x>${s}</x>`, { Type: 'Metadata', Subtype: 'XML' }));
  doc.catalog.set(N('Names'), ctx.obj({ Dests: { Names: [T('ground'), [one.ref, N('Fit')], T('wallaby'), [three.ref, N('Fit')]] }, EmbeddedFiles: { Names: [T('Mechanical quote Dingo Air.txt'), file] } }));
  doc.catalog.set(N('Outlines'), tree); doc.catalog.set(N('Metadata'), notesOf('Kestrel Projects')); doc.catalog.set(N('PieceInfo'), ctx.obj({ Jabiru: { LastModified: PDFString.of(D), Private: T('Kestrel margin') } }));
  one.node.set(N('Metadata'), notesOf('Kestrel sheet')); one.node.set(N('PieceInfo'), ctx.obj({ Jabiru: { Private: T('Kestrel page') } })); one.node.set(N('BSIThing'), T('Kestrel space'));
  doc.setTitle('Kestrel job 77'); doc.setAuthor('Ocelot'); doc.setSubject('Kestrel fee'); doc.setKeywords(['Kestrel']); doc.setCreationDate(new Date(0)); doc.setModificationDate(new Date(0));
  fs.writeFileSync(path.join(here, 'defects-theirs.pdf'), await doc.save({ useObjectStreams: false }));
}
console.log('made tests/defects.pdf and tests/defects-theirs.pdf');
