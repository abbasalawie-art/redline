// Sheet numbers read off title blocks, and layers a joined PDF forgot to list. Everything in here is invented.
import assert from 'node:assert/strict';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { codeIn, numberSpot, numberAt, titleSpot, titleAt, spread } from '../app/js/titleblock.js';
import { lostLayers, FullConfig } from '../app/js/ocg.js';
import { importPdf } from '../app/js/pdf-export.js';

let n = 0;
const ok = (c, what) => { n++; assert.ok(c, what); }, is = (a, b, what) => { n++; assert.deepEqual(a, b, what); };

for (const [t, code] of [['E102', 'E102'], ['A-0-2040', 'A-0-2040'], ['KD07.04 a', 'KD07.04'], ['Drawing No. E-101', 'E-101'], ['DWG NO: H-201 REV B', 'H-201'], ['102', '102'], ['A1', null], ['REV 2', null], ['SEE E102', null], ['UNIT 12', null], ['GROUND FLOOR', null], ['NSW 2000', null], ['', null]]) is(codeIn(t), code, `"${t}"`);

const W = 2384, H = 1684, w = (text, x, y, size = 12) => ({ text, x, y, size });
const TITLES = [['E101', 'GROUND FLOOR', 'LIGHTING'], ['E102', 'LEVEL 1', 'LIGHTING'], ['E201', 'GROUND FLOOR', 'POWER & COMMS'], ['E202', 'LEVEL 1', 'POWER & COMMS'], ['E301', 'ELECTRICAL', 'SCHEMATIC']];
// On every sheet: tags larger than the sheet number, one of them in the same place each time, the firm's name, a job number.
const sheet = ([no, a, b], i, off = 0) => ({ w: W, h: H, words: [w('W05', 60, 300, 40), w('DB1', 100 + 180 * i, 200, 60), w('J2045', 2200, 1500, 20), w('EXAMPLE ENGINEERS', 2050, 1650, 20), w(no, 2210 + off, 1620 - off, 14), w(a, 2060, 1560, 12), w(b, 2060, 1575, 12), w('Scale', 2060, 1600, 8), w('SEE E102', 900, 900, 14)] });
const set = TITLES.map((t, i) => sheet(t, i, i === 1 ? 25 : 0)), spot = numberSpot(set), words = titleSpot(set, spot);
is(set.map(p => numberAt(p, spot)), TITLES.map(t => t[0]), 'each sheet has its own number, one of them plotted a little off');
is(set.map(p => titleAt(p, words)), TITLES.map(t => `${t[1]} ${t[2]}`), 'and its title, both lines of it');
is(numberAt({ w: W, h: H, words: [w('W05', 60, 300, 40)] }, spot), null, 'a sheet without one there has none');
is(numberSpot(set.slice(0, 2)), null, 'two sheets do not say enough');

// Numbers with the job in front, and a riser on every floor whose board has a tag at one spot, larger than the number.
for (const [t, code] of [['2134-E101', 'E101'], ['DRAWING No. 21-034-E101', 'E101'], ['2134-101', null], ['DB1', null], ['MSB-1', null], ['FFL 12', null], ['L101', 'L101']]) is(codeIn(t), code, `${t}: ${code || 'not a sheet number'}`);
const floors = ['E001', 'E101', 'E102', 'E103', 'E104', 'E201'].map((no, i) => ({ w: W, h: H, words: [w('2134', 2200, 1540, 9), w(`2134-${no}`, 2080, 1615, 14), ...(no[1] === '1' ? [w(`DB${i}`, 1700, 260, 30)] : [])] }));
is(floors.map(p => numberAt(p, numberSpot(floors))), ['E001', 'E101', 'E102', 'E103', 'E104', 'E201'], 'a board tag is not taken for the number of the floor it is on');
const boards = ['E601', 'E602', 'E603', 'E604'].map((no, i) => ({ w: W, h: H, words: [w(`DB${i + 1}`, 100, 90, 24), w(no, 2150, 1615, 11)] }));
is(boards.map(p => numberAt(p, numberSpot(boards))), ['E601', 'E602', 'E603', 'E604'], 'nor is the board a schedule is for');

// Two firms' sets joined: where the first has its number, the second has its job number.
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });         // sheets.js asks how wide the screen is
const { readTitleBlocks } = await import('../app/js/sheets.js');
const inPdf = pages => ({ numPages: pages.length, getPage: async i => ({ getViewport: () => ({ width: W, height: H, transform: [1, 0, 0, -1, 0, H] }), getTextContent: async () => ({ items: pages[i - 1].map(([str, x, y, size = 12]) => ({ str, transform: [size, 0, 0, size, x, H - y] })) }) }) });
const names = async (pages, got = pages.map(() => null)) => (await readTitleBlocks(inPdf(pages), { names: got.slice(), codes: got.slice() }, async () => [])).codes;
const ours = Array.from({ length: 8 }, (_, i) => [[`E10${i + 1}`, 2150, 1612]]), theirs = Array.from({ length: 4 }, (_, i) => [[`H-20${i + 1}`, 2260, 230, 20], ['J88421', 2150, 1612]]);
is((await names([...ours, ...theirs])).slice(7), ['E108', null, null, null, null], 'a job number is not the number of four sheets');
is(await names([...ours.slice(0, 4), [['E104', 2150, 1612]]]), ['E101', 'E102', 'E103', 'E104', 'E104'], 'one number on two sheets of the set itself stays');
is(numberSpot(TITLES.map((t, i) => ({ w: W, h: H, words: [w('W05', 60, 300, 40), w('J2045', 2200, 1500), w(`EM${i}`, 200 + 300 * i, 60 + 150 * i)] }))), null, 'nothing that differs in one place: no number at all');
is(numberSpot(TITLES.map((t, i) => ({ w: W, h: H, words: i < 3 ? [w(`${1200 + 35 * i}`, 2200, 1500)] : [] }))), null, 'bare figures on some of the sheets are dimensions');
is(numberSpot([{ w: 0, h: 0, words: [w('E1', 1, 1)] }, {}, { w: W, h: H, words: null }]), null, 'pages with nothing to go by');
is(spread(5), [0, 1, 2, 3, 4], 'a short set is read whole'); is([spread(300).length, spread(300)[0], spread(300)[11]], [12, 0, 299], 'a long one here and there');

// ---- layers that are not on the list ----
const { PDFDocument, PDFName: N, PDFHexString } = PDFLib, doc = await PDFDocument.create(), ctx = doc.context;
doc.addPage([200, 200]);
const layer = name => ctx.register(ctx.obj({ Type: 'OCG', Name: PDFHexString.fromText(name) }));
const a = layer('E-LIGHTING'), b = layer('XREF-GROUND$0$A-WALL'), c = layer('XREF-GROUND$0$A-WALL'), d = layer('constructor');
is(lostLayers(PDFLib, doc).map(l => [l[0], l[1].length]), [['E-LIGHTING', 1], ['XREF-GROUND$0$A-WALL', 2], ['constructor', 1]], 'no list at all: every layer is found, together by name');
doc.catalog.set(N.of('OCProperties'), ctx.obj({ OCGs: [a], D: { Order: [a] } }));
const lost = lostLayers(PDFLib, doc);
is(lost.map(l => l[0]), ['XREF-GROUND$0$A-WALL', 'constructor'], 'only what the list leaves out');
is((await importPdf(PDFLib, await doc.save())).lost, lost, 'and it is known when a drawing is opened');
doc.catalog.set(N.of('OCProperties'), ctx.obj({ OCGs: [a, b, c, d], D: {} }));
is(lostLayers(PDFLib, doc), null, 'a whole list has nothing missing');

const id = r => `${r.objectNumber}R`, A = id(a), B = id(b), C = id(c);
const listed = new Map([[A, { name: 'E-LIGHTING', visible: true }]]);
const inner = { getGroup: k => listed.get(k) || null, setVisibility: (k, on) => { listed.get(k).visible = on; }, getHash: () => String(listed.get(A).visible), hasInitialVisibility: true, getOrder: () => [A], [Symbol.iterator]: () => listed.entries(), serializable: 1 };
const full = new FullConfig(inner, lost), one = k => ({ type: 'OCG', id: k }), some = (policy, ...ids) => ({ type: 'OCMD', policy, ids });
ok(full.isVisible(one(A)) && full.isVisible(one(B)) && full.isVisible(one('999R')) && full.isVisible(null), 'everything shows to begin with');
is([...full].map(([k]) => k).slice(0, 3), [A, B, C], 'they are all listed');
const before = full.getHash(); full.setVisibility(B, false); full.setVisibility(A, false);
ok(!full.isVisible(one(B)) && !full.isVisible(one(A)) && full.isVisible(one(C)) && full.getHash() !== before && !full.hasInitialVisibility, 'each can be switched');
is(['AnyOn', 'AllOn', 'AnyOff', 'AllOff'].map(p => full.isVisible(some(p, B, C))), [true, false, true, false], 'rules about several');
ok(full.isVisible({ type: 'OCMD', expression: ['Or', ['Not', B], A] }) && !full.isVisible({ type: 'OCMD', expression: ['And', C, ['Or', A, B]] }), 'and rules within rules');

// ---- sheets that are taken out leave nothing behind that leads to them ----
const { dropPages, tidy } = await import('../app/js/pages.js');
{
  const pdf = await PDFDocument.create(), c = pdf.context, hex = t => PDFHexString.fromText(t), str = PDFLib.PDFString.of, pages = [1, 2, 3, 4].map(() => pdf.addPage([200, 200]));
  pages.forEach((p, i) => p.node.set(N.of('Contents'), c.register(c.stream(`% SHEET ${i + 1}`))));
  const link = dest => c.register(c.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], ...dest })), to = i => [pages[i].ref, 'Fit'];
  pages[0].node.set(N.of('Annots'), c.obj([link({ Dest: to(1) }), link({ A: { S: 'GoTo', D: str('third') } }), link({ Dest: str('fourth') }), link({ A: { S: 'URI', URI: str('https://example.com') } })]));
  pdf.catalog.set(N.of('Names'), c.obj({ Dests: { Kids: [c.register(c.obj({ Names: [str('fourth'), c.obj({ D: to(3) }), str('third'), to(2)] }))] } }));
  // Power (sheet 2, open) > [Data (sheet 3) > [Rack (sheet 4)], Fire (sheet 2)];  Second (sheet 2);  Fourth (sheet 4)
  const root = c.nextRef(), [power, data, rack, fire, second, fourth] = Array.from({ length: 6 }, () => c.nextRef());
  const put = (ref, title, parent, dest, more = {}) => c.assign(ref, c.obj({ Title: hex(title), Parent: parent, ...dest, ...more }));
  put(power, 'Power', root, { Dest: to(1) }, { First: data, Last: fire, Count: 3, Next: second });
  put(data, 'Data', power, { Dest: str('third') }, { First: rack, Last: rack, Count: 1, Next: fire });
  put(rack, 'Rack', data, { A: { S: 'GoTo', D: to(3) } });
  put(fire, 'Fire', power, { Dest: to(1) }, { Prev: data });
  put(second, 'Second', root, { Dest: to(1) }, { Prev: power, Next: fourth });
  put(fourth, 'Fourth', root, { Dest: str('fourth') }, { Prev: second });
  c.assign(root, c.obj({ Type: 'Outlines', First: power, Last: fourth, Count: 6 }));
  pdf.catalog.set(N.of('Outlines'), root); pdf.catalog.set(N.of('OpenAction'), c.obj(to(2)));
  dropPages(PDFLib, pdf, [1, 2]); tidy(PDFLib, pdf);
  const got = await PDFDocument.load(await pdf.save()), g = got.context, dict = r => g.lookup(r), at = (d, k) => d && d.get(N.of(k));
  const tree = first => { const out = []; let was = null; for (let r = first; r; r = at(dict(r), 'Next')) { const d = dict(r); assert.equal(String(at(d, 'Prev')), String(was || undefined)); was = r; out.push([d.lookup(N.of('Title')).decodeText(), !!(at(d, 'Dest') || at(d, 'A')), ...(at(d, 'First') ? [tree(at(d, 'First'))] : [])]); } return out; };
  const top = got.catalog.lookup(N.of('Outlines'));
  is(tree(at(top, 'First')), [['Power', false, [['Data', false, [['Rack', true]]]]], ['Fourth', true]], 'bookmarks to a sheet that went are gone, or a heading over those that still lead somewhere');
  is([String(top.lookup(N.of('Count'))), String(at(top, 'Last')), String(at(dict(at(top, 'First')), 'Count'))], ['4', String(at(dict(at(top, 'First')), 'Next')), '2'], 'counted and tied together anew');
  is(got.getPage(0).node.Annots().asArray().map(r => { const d = g.lookup(r), a = d.lookup(N.of('A')); return a ? a.lookup(N.of('S')).decodeText() : 'Dest'; }), ['Dest', 'URI'], 'links as well: the one to a sheet that is there and the one to the web stay');
  ok(!got.catalog.has(N.of('OpenAction')), 'the file no longer opens at a sheet it has not got');
  const bytes = [...g.enumerateIndirectObjects()].map(([, o]) => (o instanceof PDFLib.PDFRawStream ? new TextDecoder('latin1').decode(PDFLib.decodePDFRawStream(o).decode()) : '')).join(' ');
  is([1, 2, 3, 4].filter(i => bytes.includes(`SHEET ${i}`)), [1, 4], 'and nothing of the two sheets is in the file any more');
  const bare = await PDFDocument.create(); [0, 1].forEach(() => bare.addPage()); const r2 = bare.context.nextRef(), one2 = bare.context.nextRef();
  bare.context.assign(one2, bare.context.obj({ Title: hex('Only'), Parent: r2, Dest: [bare.getPage(1).ref, 'Fit'] })); bare.context.assign(r2, bare.context.obj({ First: one2, Last: one2, Count: 1 })); bare.catalog.set(N.of('Outlines'), r2);
  dropPages(PDFLib, bare, [1]); ok(!bare.catalog.has(N.of('Outlines')), 'no bookmark left: no list of them');
}
console.log(`${n} checks passed`);
