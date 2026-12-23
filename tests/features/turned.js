// Page tools: a sheet turned here with the Turn button and one turned in another program show the same thing, words stay where
// they were on the drawing, and what is on a sheet that is added is on that sheet in the file too. Everything here is invented.
const { PDFDocument, PDFName, PDFString, degrees } = app.PDFLib, N = PDFName.of, $ = id => document.getElementById(id);
const until = async (test, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (test()) return true; await T.wait(40); } return false; };
const phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `turned${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const load = b => PDFDocument.load(b, { updateMetadata: false }), W = 842, H = 595;
/** One sheet with a colleague's markups on it: { Subtype, NM, Rect, … }. */
async function sheet(theirs = []) {
  const pdf = await PDFDocument.create(), page = pdf.addPage([W, H]), c = pdf.context;
  page.drawText('SHEET', { x: 40, y: 40, size: 20 });
  for (const o of theirs) {
    const [x0, y0, x1, y1] = o.Rect, ap = c.register(c.flateStream(`1 0 0 RG 2 w ${x0 + 1} ${y0 + 1} ${x1 - x0 - 2} ${y1 - y0 - 2} re S`, { Type: 'XObject', Subtype: 'Form', BBox: o.Rect }));
    page.node.addAnnot(c.register(c.obj({ Type: 'Annot', F: 4, T: PDFString.of('Office'), M: PDFString.of("D:20261101090000+11'00'"), C: [1, 0, 0], BS: { W: 2, S: 'S' }, AP: { N: ap }, ...o })));
  }
  return pdf.save();
}
const show = async (name, bytes) => { await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name && app.doc.pageInfo); await T.wait(150); };

// ---- turning ---------------------------------------------------------------------------------------------------
const look = { k: 1, page: 0, color: '#e11d2a', width: 2, opacity: 1, fill: null, fillOpacity: 0.25, textColor: '#e11d2a', fontSize: 14, head: 'closed', border: true };
const words = [
  { ...look, id: 'note', type: 'text', text: 'Confirm the ceiling heights before the first fix starts', box: { align: 'l', ax: 480, ay: 60, w: 260 } },
  { ...look, id: 'middle', type: 'text', text: 'In the middle', talign: 'center', valign: 'middle', box: { align: 'c', ax: 420, ay: 300, w: 120, h: 60 } },
  { ...look, id: 'callout', type: 'callout', tip: { x: 180, y: 200 }, text: 'Move this board to the other wall', box: { align: 'l', ax: 40, ay: 60, w: 180 } },
  { ...look, id: 'cloudplus', type: 'cloudplus', rect: { x: 600, y: 400, w: 90, h: 60 }, text: 'Not to the latest plan', box: { align: 'r', ax: 760, ay: 500 } }];
const rest = [
  { ...look, id: 'box', type: 'rect', rect: { x: 100, y: 480, w: 80, h: 40 } }, { ...look, id: 'ticks', type: 'count', label: 'Downlights', size: 1, pts: [[240, 500], [280, 500], [320, 520]] },
  { ...look, id: 'pin', type: 'pin', n: 1, size: 1, note: 'Cracked cover', photos: [], p: { x: 380, y: 500 } }];
const callout = { Subtype: 'FreeText', IT: 'FreeTextCallout', NM: PDFString.of('OFFICECALLOUTXXX'), Rect: [240, 390, 580, 440], RD: [2, 5, 160, 5], CL: [578, 395, 440, 432, 420, 432], LE: 'ClosedArrow', C: [1, 1, 1], Contents: PDFString.of('Check this board'), DA: PDFString.of('1 0 0 rg /Helv 12 Tf'), DS: PDFString.of('font: Helvetica 12pt; color:#FF0000'), BS: { W: 1, S: 'S' } };
const boxOf = m => { const s = app.shapesOf(m); return s.textBox || s.bbox; }, middle = m => { const b = boxOf(m); return [b.x + b.w / 2, b.y + b.h / 2]; };
/** Where a point of the sheet as it was is after some quarter turns clockwise. */
const turned = ([x, y], quarters) => { for (let q = 0, h = H, w = W; q < quarters; q++, [w, h] = [h, w]) [x, y] = [h - y, x]; return [x, y]; };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How far the line of a callout ends from its box. */
const gap = m => { const b = boxOf(m), p = app.shapesOf(m).parts.find(x => x.leader).leader.at(-1); return Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h)); };
/** How far words reach beside the sheet. */
const beside = m => { const b = boxOf(m), p = app.doc.pageInfo; return Math.max(0, -b.x, -b.y, b.x + b.w - p.w, b.y + b.h - p.h); };
const numbers = () => app.markups.map(m => [m.id, ...middle(m), ...(m.tip ? [m.tip.x, m.tip.y] : []), ...(m.pts || []).flat()]);
const same = (a, b, t) => a.length === b.length && a.every(x => { const y = b.find(z => z[0] === x[0]); return y && x.slice(1).every((v, i) => Math.abs(v - y[i + 1]) < t); });

await show('turn.pdf', await sheet([callout]));
const theirs = app.markups[0], own = [...words, ...rest].map(m => m.id), levels = [...words.map(m => m.id), theirs.id];
theirs.color = '#0000ff';                                    // from here on Redline draws it, with the line it had in Revu
app.markups.push(...JSON.parse(JSON.stringify([...words, ...rest]))); app.changed(); await T.wait(150);
const start = numbers(), middles = new Map(app.markups.map(m => [m.id, middle(m)])), exported = await app.buildPdf({});
ok(app.markups.length === own.length + 1 && theirs.type === 'callout' && gap(theirs) < 2, 'one of each kind of words on the sheet, and a callout out of Revu that was recoloured');

const button = label => [...document.querySelectorAll('#sheet .page-tools button')].find(b => b.textContent.trim() === label), here = [];
$('btn-pages').click(); await until(() => button('Turn'));
for (const quarters of [1, 2, 3]) {
  const before = app.doc.bytes;
  button('Turn').click();
  ok(await until(() => app.doc.bytes !== before && app.doc.pageInfo && Math.round(app.doc.pageInfo.w) === (quarters % 2 ? H : W) && button('Turn')), `Turn pressed ${quarters} times: the sheet is turned`);
  await T.wait(250);
  const off = app.markups.filter(m => levels.includes(m.id) && far(middle(m), turned(middles.get(m.id), quarters)) > 0.1).map(m => m.id);
  ok(!off.length, `turned by ${quarters * 90} here: words keep their middle on the drawing${off.length ? ` (not ${off})` : ''}`);
  ok(app.markups.filter(m => m.type === 'callout').every(m => gap(m) < 2), `turned by ${quarters * 90} here: the lines of the callouts end at their boxes`);
  ok(app.markups.every(m => beside(m) < boxOf(m).w / 2), `turned by ${quarters * 90} here: no words are mostly beside the sheet`);
  here[quarters] = numbers();
  if (quarters === 1) { app.ui.closeSheet(); app.viewer.fit(); await T.wait(300); await shot(`${tag}-90`); $('btn-pages').click(); await until(() => button('Turn')); }
}
app.ui.closeSheet();
await app.pagesTool.turn(1); await until(() => Math.round(app.doc.pageInfo.w) === W); await T.wait(200);
ok(same(start, numbers(), 0.05), 'turned all the way round: everything is where it was');

for (const quarters of [1, 2, 3]) {
  const pdf = await load(exported); pdf.getPage(0).setRotation(degrees(90 * quarters));
  await show(`elsewhere${quarters}.pdf`, await pdf.save());
  ok(app.markups.length === own.length + 1 && same(here[quarters], numbers(), 0.1), `turned by ${quarters * 90} in another program: the same picture as with the Turn button here`);
}

// ---- Add a PDF ---------------------------------------------------------------------------------------------------
// The export of this drawing is added to it again. In between, a colleague's box that was recoloured here has been deleted.
const square = (nm, x) => ({ Subtype: 'Square', NM: PDFString.of(nm), Rect: [x, 100, x + 100, 200] }), one = 'OFFICEBOXONEXXXX', two = 'OFFICEBOXTWOXXXX';
const inFile = async bytes => (await load(bytes)).getPages().flatMap((p, i) => { const a = p.node.Annots(); return a ? a.asArray().map((_, k) => a.lookup(k)).map(d => `${i + 1}: ${d.lookup(N('Subtype')).decodeText()} at ${Math.round(d.lookup(N('Rect')).asArray()[0].asNumber())}`) : []; }).sort().join(', ');
for (const [what, gone] of [['the recoloured box was deleted', [one]], ['nothing was deleted', []], ['both boxes were deleted', [one, two]]]) {
  await show(`${what}.pdf`, await sheet([square(one, 100), square(two, 300)]));
  app.getMarkup(one).color = '#0000ff'; app.changed(); await T.wait(100);
  const url = URL.createObjectURL(new Blob([await app.buildPdf({})], { type: 'application/pdf' }));
  app.markups = app.markups.filter(m => !gone.includes(m.id)); app.changed(); await T.wait(100);
  await T.choose('file-merge', url, 'export.pdf', 'application/pdf');
  await until(() => app.doc.pageCount === 2); await T.wait(300);
  const seen = app.markups.map(m => `${m.page + 1}: Square at ${Math.round(m.rect.x - m.width / 2)}`).sort().join(', '), file = await inFile(await app.buildPdf({}));
  ok(app.markups.length === 4 - gone.length && seen === file, `an export added again after ${what}: the file has on each sheet what the screen shows (${seen} on the screen; ${file} in the file)`);
}
