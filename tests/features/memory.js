// What pdf.js keeps to draw a sheet again must not pile up: not when leafing, not when the Pages list draws its
// pictures, not for report pictures. An iPad closes the app when it does.
const drawn = async () => { for (let i = 0; i < 2000; i++) { if (!app.el.layer.classList.contains('loading')) return; await T.wait(5); } };
const N = 14, { PDFDocument, rgb } = app.PDFLib;
async function made(lines) {
  const d = await PDFDocument.create();
  for (let p = 0; p < N; p++) {
    const page = d.addPage([842, 595]), a = [];
    for (let i = 0; i < lines; i++) a.push(`${20 + ((i * 37 + p * 11) % 780)} ${20 + ((i * 53) % 540)} m ${30 + ((i * 41) % 780)} ${25 + ((i * 29 + p) % 540)} l S`);
    page.node.addContentStream(d.context.register(d.context.flateStream(a.join('\n'))));
    page.drawRectangle({ x: 40 + p * 50, y: 300, width: 40, height: 60, color: rgb(0.8, 0.1, 0.1) });
  }
  return d.save();
}
/** The pages pdf.js still holds the drawing steps of. */
const held = async () => {
  const out = [];
  for (let i = 0; i < app.doc.pageCount; i++) { const p = await app.doc.pdf.getPage(i + 1); if ([...p._intentStates.values()].some(s => s.operatorList)) out.push(i); }
  return out;
};
const heldSoon = async most => { let k; for (let i = 0; i < 40; i++) { k = await held(); if (k.length <= most) break; await T.wait(50); } return k; };
const picture = () => { const c = app.el.base, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = c.width * 7 + c.height; for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) >>> 0; return s; };

// Canvases made on the side must be handed back too: Safari counts them against a limit of their own.
const real = document.createElement.bind(document), side = [];
document.createElement = (tag, ...a) => { const x = real(tag, ...a); if (tag === 'canvas') side.push(x); return x; };

const store = await import('/js/store.js');
for (const d of await store.listDocs()) await app.removeStored(d.id);
await app.openBytes('leaf.pdf', await made(300)); await drawn(); await T.wait(300);
const room = app.viewer.room;
ok(room && room.pages >= 1, 'the viewer says how many sheets it keeps ready');
const first = picture();
for (let i = 1; i < N; i++) { await app.goPage(i); await drawn(); }
let k = await heldSoon((room ? room.pages : 1) + 1);
ok(k.length <= (room ? room.pages : 1) + 1, `after leafing through ${N} sheets the steps of ${k.length} are kept`);
ok(k.includes(N - 1), 'the sheet in view is one of them');
await app.goPage(0); await drawn();
ok(picture() === first, 'a sheet that was let go is drawn the same again');

// Turning fast, so that sheets are left while they are still being drawn.
for (let i = 0; i < N; i++) app.goPage(i);
await app.goPage(5); await drawn(); await T.wait(400);
k = await heldSoon((room ? room.pages : 1) + 1);
ok(k.length <= (room ? room.pages : 1) + 1 && k.includes(5), `after turning fast: ${k.length} kept, the one in view among them`);
const five = picture();
await app.goPage(6); await drawn(); await app.goPage(5); await drawn();
ok(picture() === five, 'and it was drawn whole');

// The Pages list draws every sheet once.
app.ui.pagesSheet();
const tiles = () => [...document.querySelectorAll('#sheet .page-tile canvas')];
for (const t of tiles()) { t.scrollIntoView({ block: 'center' }); await T.wait(60); }
for (let i = 0; i < 100 && tiles().some(c => c.width <= 4); i++) await T.wait(50);
ok(tiles().length === N && tiles().every(c => c.width > 4), 'the Pages list has a picture of every sheet');
await T.wait(200);
k = await heldSoon((room ? room.pages : 1) + 1);
ok(k.length <= (room ? room.pages : 1) + 1 && k.includes(5), `with the list open: ${k.length} kept`);
const small = tiles();
app.ui.closeSheet();
ok(picture() === five, 'the sheet in view is untouched');

// A picture of part of another sheet, as the report makes them.
const before = await held(), away = [...Array(N).keys()].find(i => !before.includes(i));
const c = await app.viewer.renderRegion(away, { x: 0, y: 0, w: 300, h: 200 }, 2, { background: '#ffffff' });
ok(c.width === 600, 'a picture of part of another sheet');
await T.wait(50);
ok(!(await held()).includes(away), 'that sheet is let go afterwards');
const c2 = await app.viewer.renderRegion(5, { x: 0, y: 0, w: 300, h: 200 }, 2);
ok((await held()).includes(5), 'the one in view is not let go when a picture of it is made');

// Zoomed in: the sharp picture still comes, and no canvas is left lying about.
app.viewer.zoomAt(6, 300, 300); await T.wait(700);
ok(app.el.detail.style.display === 'block' && app.el.detail.width > 100, 'the sharp picture of the part in view');
app.viewer.fit(); await T.wait(400);
const left = side.filter(x => x !== c && x !== c2 && !small.includes(x) && !x.isConnected && x.width * x.height > 40000);

document.createElement = real;
ok(!left.length, `canvases on the side are handed back (${left.length} of ${side.length} left)`);

// Heavy sheets: only the one in view. `mb` is what may be held besides it.
if (room) {
  const was = room.mb; room.mb = 0;
  await app.goPage(8); await drawn(); await app.goPage(9); await drawn();
  k = await heldSoon(1);
  ok(k.length === 1 && k[0] === 9, `when the sheets are heavy only the one in view is kept (${k})`);
  room.mb = was;
}
// Comparing with another PDF: the same goes for its sheets.
const other = await app.loadPdfjs(await made(200));
app.viewer.setCompare(other); await T.wait(300);
for (const i of [10, 11, 12, 13]) { await app.goPage(i); await drawn(); await T.wait(50); }
let theirs = 0;
for (let i = 1; i <= N; i++) { const p = await other.getPage(i); if ([...p._intentStates.values()].some(s => s.operatorList)) theirs++; }
ok(theirs <= 1, `comparing: ${theirs} of the other PDF's sheets are kept`);
app.viewer.setCompare(null); await T.wait(200);
app.closePdf(other);
ok(!window.__errs.length, `nothing went wrong on the way ${window.__errs.join(' | ')}`);
