// Revu tool sets: what each tool becomes, checked against two invented sets and against sets made here.
// Usage: node tests/toolsets-test.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { makeToolsets, sample, xmlTree } from '../app/js/toolsets.js';

const T = makeToolsets(PDFLib), font = makeFont(PDFLib);
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not ${b}`);
const fixture = f => T.read(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const become = sets => sets.flatMap(s => s.items.map(i => T.convert(i, s)));

// ---- a writer of tool sets ------------------------------------------------------------------------------
const pack = s => zlib.deflateSync(typeof s === 'string' ? Buffer.from(s, 'latin1') : s).toString('hex');
const res = r => `<Resources><ID>${pack(r.id)}</ID><Data>${pack(r.data)}</Data></Resources>`;
const part = ({ type = 'Square', raw, x = 0, y = 0, index = 0 }) => `<Type>Bluebeam.PDF.Annotations.Annotation${type}</Type><Raw>${pack(raw)}</Raw><X>${x}</X><Y>${y}</Y><Index>${index}</Index>`;
const item = ({ mode = 'drawing', id = 'AAAA', resources = [], kids = [], ...one }) => `<ToolChestItem Version="1">${resources.map(res).join('')}<Name>${id}</Name>${part(one)}${kids.map(k => `<Child>${part(k)}</Child>`).join('')}<Mode>${mode}</Mode></ToolChestItem>`;
const setOf = (title, items, more = '') => `<?xml version="1.0" encoding="utf-8"?><BluebeamRevuToolSet Version="1"><Title>${pack(title)}</Title>${more}${items.join('')}</BluebeamRevuToolSet>`;
const only = (o, more) => { const s = T.read(setOf('Set', [item(o)], more)); return T.convert(s[0].items[0], s[0]); };
const BS = '/BS<</W 2/S/S/Type/Border>>/C[1 0 0]';
const box = (more = '') => `<</Subtype/Square/Rect[0 0 30 20]${BS}${more}>>`;
const stream = (dict, body) => `<<${dict}/Length ${body.length}>>\nstream\n${body}\nendstream`;

// ---- the two fixtures ------------------------------------------------------------------------------------
await test('the first fixture: a name, seven tools, every one of the kind it should be', () => {
  const sets = fixture('sample.btx');
  assert.deepEqual(sets.map(s => [s.title, s.mmPerPt, s.items.length]), [['Sample Tools', null, 7]]);
  const got = become(sets);
  assert.deepEqual(got.map(g => g.why || g.uses.map(u => u.tool || (u.picture ? 'picture' : 'symbol')).join('+')), ['cloud', 'callout', 'symbol', 'picture', 'sketch', 'count+symbol', 'symbol']);
  const [cloud, callout, pump, , sketch, count] = got;
  assert.deepEqual(cloud.uses[0].style, { k: 1, color: '#ff8000', fill: '#ffff00', fillOpacity: 0.2, width: 1, opacity: 1, also: { bump: 2 } });
  assert.deepEqual(cloud.lost, ['its dashes']);
  const c = callout.uses[0].style;
  assert.deepEqual([c.color, c.textColor, c.fill, c.fontSize, c.head, c.border, c.width], ['#ff0000', '#000080', '#ffffff', 12, 'open', true, 1]);
  assert.equal(pump.name, 'Sample Pump');
  assert.deepEqual([pump.uses[0].w, pump.uses[0].h, pump.uses[0].vec.items.length, pump.uses[0].mm], [29.625, 43.125, 3, undefined]);
  assert.deepEqual([sketch.uses[0].style.mm, sketch.uses[0].style.shape, sketch.uses[0].style.width], [{ w: 600, h: 600 }, 'rect', 0.5]);
  assert.deepEqual([count.tag, count.name, count.uses[0].style.label, count.uses[0].style.color], ['Type A', 'Sample Outlet', 'Type A', '#008000']);
  assert.ok(count.uses[0].vec && count.lost.some(l => /counts with a tick/.test(l)), 'its own mark is a symbol besides, and that is said');
});

await test('the second fixture: a set with a scale, turned text, a tool without its picture', () => {
  const sets = fixture('sample2.btx'), got = become(sets);
  close(sets[0].mmPerPt, 176.39, 0.01, 'the scale of the set');
  const [fan, turned, count, lost] = got;
  close(fan.uses[0].mm * fan.uses[0].w, 21 * 176.39, 0.1, 'the real width of the fan in mm: its box less the margin on both sides');
  const t = turned.uses[0].vec.items.find(i => i.t === 'text');
  assert.equal(t.rot, -90);
  assert.ok(Math.abs(t.x - 9) < 3 && Math.abs(t.y - 17.5) < 4, `in the middle of an 18 x 35 box: ${t.x}, ${t.y}`);
  assert.deepEqual([count.uses.length, count.uses[0].style.opacity, count.uses[0].style.also.tick], [1, 0.7, 'square']);
  assert.equal(lost.why, 'its picture is not in the file');
});

await test('every tool has a small picture for the tray', () => {
  for (const g of [...become(fixture('sample.btx')), ...become(fixture('sample2.btx'))]) for (const u of g.uses || []) if (u.tool) {
    const v = sample(u, font);
    assert.ok(v.w > 0 && v.h > 0 && v.items.length, u.tool);
    for (const it of v.items) assert.ok(it.t === 'text' ? [it.x, it.y, it.size].every(Number.isFinite) : it.d.every(c => c.slice(1).every(Number.isFinite)), 'numbers all the way through');
  }
});

// ---- a copy or a style --------------------------------------------------------------------------------------
await test('the same box: a copy goes down as a symbol, a style picks up the Box tool', () => {
  const copy = only({ raw: box('/IC[0 0 1]/CA 0.5') }), style = only({ raw: box('/IC[0 0 1]/CA 0.5/FillOpacity 0.25'), mode: 'properties' });
  assert.ok(copy.uses[0].vec && !copy.uses[0].tool);
  assert.equal(style.uses[0].tool, 'rect');
  const s = style.uses[0].style;
  assert.deepEqual([s.color, s.fill, s.width, s.opacity, s.k], ['#ff0000', '#0000ff', 2, 0.5, 1]);
  close(s.fillOpacity * s.opacity, 0.25, 0.01, 'the fill as strong as it was');
});

await test('styles: line, arrow, polyline, pen, highlighter, text, dimension, run, area', () => {
  const P = 'properties', tool = o => { const g = only({ mode: P, ...o }); return g.uses ? [g.uses[0].tool, g.uses[0].style] : [g.why, {}]; };
  let [t, s] = tool({ type: 'Line', raw: `<</Subtype/Line/Rect[0 0 50 20]/L[2 2 48 18]/LE[/None/None]${BS}>>` });
  assert.deepEqual([t, s.color, s.width], ['line', '#ff0000', 2]);
  [t, s] = tool({ type: 'Line', raw: `<</Subtype/Line/IT/LineArrow/Rect[0 0 50 20]/L[2 2 48 18]/LE[/None/OpenArrow]${BS}>>` });
  assert.deepEqual([t, s.head], ['arrow', 'open']);
  [t] = tool({ type: 'PolyLine', raw: `<</Subtype/PolyLine/Rect[0 0 50 20]/Vertices[2 2 20 18 48 4]${BS}>>` });
  assert.equal(t, 'polyline');
  [t] = tool({ type: 'Ink', raw: `<</Subtype/Ink/Rect[0 0 50 20]/InkList[[2 2 20 18 48 4]]${BS}>>` });
  assert.equal(t, 'pen');
  [t] = tool({ type: 'Ink', raw: '<</Subtype/Ink/Rect[0 0 50 20]/InkList[[2 2 48 4]]/C[1 1 0]/BM/Multiply/BS<</W 12/S/S/Type/Border>>>>' });
  assert.equal(t, 'hl');
  [t, s] = tool({ type: 'FreeText', raw: '<</Subtype/FreeText/Rect[0 0 80 20]/Contents(Words)/C[1 1 1]/DA(0 0 1 rg /Helv 14 Tf)/DS(font: Helvetica 14pt; text-align:left; color:#0000FF)/BS<</W 0/S/S/Type/Border>>>>' });
  assert.deepEqual([t, s.fontSize, s.textColor], ['text', 14, '#0000ff']);
  const M = '/Measure<</Type/Measure/Subtype/RL/R(1:100)/X[<</Type/NumberFormat/U(m)/C 0.0352778/D 1000/F/D>>]/D[<</Type/NumberFormat/U(m)/C 1/D 1000/F/D>>]/A[<</Type/NumberFormat/U(m2)/C 1/D 1000/F/D>>]>>';
  [t, s] = tool({ type: 'MeasureLength', raw: `<</Subtype/Line/IT/LineDimension/Rect[0 0 50 20]/L[2 2 48 18]${BS}${M}>>` });
  assert.deepEqual([t, s.color, s.width], ['dim', '#ff0000', 2]);
  [t, s] = tool({ type: 'MeasurePolylength', raw: `<</Subtype/PolyLine/IT/PolyLineDimension/Rect[0 0 50 20]/Vertices[2 2 20 18 48 4]${BS}${M}>>` });
  assert.deepEqual([t, s.color], ['path', '#ff0000']);
  [t, s] = tool({ type: 'MeasureArea', raw: `<</Subtype/Polygon/IT/PolygonDimension/Rect[0 0 50 20]/Vertices[2 2 20 18 48 4]/IC[0 1 0]/FillOpacity 0.3${BS}${M}>>` });
  assert.deepEqual([t, s.color, s.fill, s.fillOpacity], ['area', '#ff0000', '#00ff00', 0.3]);
});

await test('two arrowheads become one, and that is said', () => {
  const g = only({ mode: 'properties', type: 'Line', raw: `<</Subtype/Line/IT/LineArrow/Rect[0 0 50 20]/L[2 2 48 18]/LE[/OpenArrow/OpenArrow]${BS}>>` });
  assert.equal(g.uses[0].tool, 'arrow');
  assert.deepEqual(g.lost, ['one of its two arrowheads']);
});

await test('what Redline has no tool for is left out, with the reason', () => {
  const why = (type, it) => only({ mode: 'properties', type, raw: `<</Subtype/Polygon/IT/${it}/Rect[0 0 50 50]/Vertices[0 0 50 0 50 50]${BS}>>` }).why;
  assert.match(why('MeasureRadius', 'PolygonRadius'), /measures a radius/);
  assert.match(why('MeasureDiameter', 'CircleDimension'), /measures a diameter/);
  assert.match(why('MeasureAngle', 'PolyLineAngle'), /measures an angle/);
  assert.match(only({ mode: 'properties', type: 'Arc', raw: `<</Subtype/Circle/IT/CircleArc/Rect[0 0 50 50]${BS}>>` }).why, /no arc tool/);
  assert.match(only({ mode: 'properties', type: 'Link', raw: '<</Subtype/Link/Rect[0 0 50 50]>>' }).why, /links/);
  assert.match(only({ raw: box('/BSILegend<</A 1>>') }).why, /legends/);
});

// ---- groups and pictures ----------------------------------------------------------------------------------------
await test('a group stays in one piece: placed by its anchors, piled in its own order', () => {
  // The blue box is listed first and lies on top (index 1); its anchor puts it 40 to the right.
  const g = only({ raw: '<</Subtype/Square/Rect[100 100 110 110]/C[0 0 1]/IC[0 0 1]/BS<</W 1/S/S/Type/Border>>>>', x: 60, y: 100, index: 1, kids: [{ raw: '<</Subtype/Square/Rect[0 0 60 20]/C[1 0 0]/IC[1 0 0]/BS<</W 1/S/S/Type/Border>>>>', x: 0, y: 0, index: 0 }] });
  assert.equal(g.uses.length, 1);
  const { vec } = g.uses[0], fills = vec.items.filter(i => i.fill), blue = fills[1];
  assert.deepEqual(fills.map(i => i.fill), ['#ff0000', '#0000ff']);
  close(vec.w, 60, 1, 'width'); close(vec.h, 20, 1, 'height');
  const xs = blue.d.filter(c => c.length > 1).map(c => c.at(-2)), ys = blue.d.filter(c => c.length > 1).map(c => c.at(-1));
  close(Math.min(...xs), 40, 1, 'where the blue box starts'); close(Math.max(...ys), 20, 1, 'it stands on the bottom');
});

await test('a sketch with a scale of its own sets the size of the group it is in', () => {
  const g = only({ raw: '<</Subtype/Square/IT/RectangleSketchToScale/Rect[0 0 20 10]/C[1 0 0]/BS<</W 1/S/S/Type/Border>>/Measure<</Type/Measure/Subtype/RL/X[<</Type/NumberFormat/U(mm)/C 50>>]/D[<</Type/NumberFormat/U(mm)/C 1>>]/A[<</Type/NumberFormat/U(mm2)/C 1>>]>>>>', type: 'RectangleSketchToScale', kids: [{ raw: box(), index: 1 }] });
  assert.ok(g.uses[0].vec, 'a symbol');
  assert.equal(g.uses[0].mm, 50, 'at 50 real mm to a point');
});

await test('a stamp drawn with lines and letters is line work; one with a photo in it asks for a picture', () => {
  const stamp = (body, more = '', extra = []) => only({ type: 'BRXStamp', raw: '<</Subtype/Stamp/Rect[0 0 40 20]/AP<</N/BBObjPtr_F>>/Subj(Plate)>>', resources: [{ id: 'F', data: stream(`/Subtype/Form/BBox[0 0 80 40]/Resources<<${more}>>`, body) }, ...extra] });
  const lines = stamp('1 0 0 RG 2 w 4 4 72 32 re S');
  const it = lines.uses[0].vec.items[0];
  assert.deepEqual([it.stroke, it.w], ['#ff0000', 1], 'scaled to its place');
  close(lines.uses[0].vec.w, 40, 4.5, 'width');
  const photo = stamp('q 80 0 0 40 0 0 cm /I Do Q', '/XObject<</I/BBObjPtr_I>>', [{ id: 'I', data: stream('/Subtype/Image/Width 1/Height 1/ColorSpace/DeviceGray/BitsPerComponent 8', '\x80') }]);
  assert.equal(photo.uses[0].picture, true);
  const shaded = stamp('/Pattern cs /P scn 0 0 80 40 re f', '/Pattern<</P/BBObjPtr_P>>', [{ id: 'P', data: '<</PatternType 2>>' }]);
  assert.equal(shaded.uses[0].picture, true);
});

await test('a tool that needs a picture comes as a one page PDF', async () => {
  const s = fixture('sample.btx')[0], { bytes, w, h } = await T.page(s.items[3]);
  const doc = await PDFLib.PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.ok(w >= 36 && h >= 24);
});

// ---- as Revu draws it -------------------------------------------------------------------------------------------
const sizeOf = g => [g.uses[0].w, g.uses[0].h];
await test('the line of a box, a circle and a text box runs inside its box', () => {
  for (const sub of ['Square', 'Circle']) assert.deepEqual(sizeOf(only({ type: sub, raw: `<</Subtype/${sub}/Rect[0 0 100 50]/RD[2 2 2 2]/C[1 0 0]/BS<</W 4>>>>` })), [96, 46], sub);
  for (const rd of ['', '/RD[1 1 1 1]']) assert.deepEqual(sizeOf(only({ type: 'FreeText', raw: `<</Subtype/FreeText/Rect[0 0 100 50]${rd}/C[1 1 1]/DA(1 0 0 rg)/Contents(a)/BS<</W 4>>>>` })), [100, 50], `a text box ${rd}`);
});

await test('/BE makes a cloud, whatever it is called; a round tag is round', () => {
  const P = (it, more = '', mode = 'properties') => only({ mode, type: 'Polygon', raw: `<</Subtype/Polygon${it}/Rect[0 0 120 80]/Vertices[10 10 110 10 110 70 10 70]${BS}${more}>>` }), BE = '/BE<</S/C/I 2>>';
  assert.deepEqual([P('/IT/PolygonCloud', BE), P('', BE), P('/IT/PolygonCloud')].map(g => g.uses[0].tool), ['cloud', 'cloud', 'polygon']);
  assert.deepEqual(P('/IT/PolygonCloud', '', 'drawing').uses[0].vec.items[0].d.map(c => c[0]).join(''), 'MLLLZ');
  assert.deepEqual(P('/IT/PolygonCloud', `${BE}/Invert true`).lost, ['its bumps turned inwards']);
  const tag = (shape, mode) => only({ mode, type: 'FreeText', raw: `<</Subtype/FreeText/Shape/${shape}/Rect[0 0 30 30]/C[1 1 1]/DA(1 0 0 rg)/Contents(A1)/BS<</W 1>>>>` });
  assert.equal(tag('Circle', 'drawing').uses[0].vec.items[0].d.map(c => c[0]).join(''), 'MCCCCZ');
  assert.deepEqual([tag('Star', 'drawing').lost, tag('Circle', 'properties').lost], [['the outline round its words'], ['the outline round its words']]);
});

const plate = (body, more = '') => only({ type: 'BRXStamp', raw: '<</Subtype/Stamp/Rect[0 0 80 40]/AP<</N/BBObjPtr_F>>>>', resources: [{ id: 'F', data: stream(`/Subtype/Form/BBox[0 0 80 40]/Resources<<${more}>>`, body) }] }).uses[0];
const helv = (more = '/BaseFont/Helvetica/Encoding/WinAnsiEncoding') => `/Font<</F<</Type/Font/Subtype/Type1${more}>>>>`;
await test('colours that are not plain numbers take a picture, the rest stay line work', () => {
  const ink = '/ColorSpace<</CS[/Separation/Black/DeviceCMYK<</FunctionType 2/Domain[0 1]/C0[0 0 0 0]/C1[0 0 0 1]/N 1>>]>>';
  assert.deepEqual(plate('/CS cs 1 scn 0 0 20 20 re f', ink).why, ['colour']);
  assert.deepEqual(plate('/CS CS 1 SCN 4 4 20 20 re S', ink).why, ['colour']);
  assert.deepEqual(plate('/CS cs 1 scn 0 0 20 20 re f', '/ColorSpace<</CS[/Indexed/DeviceRGB 1<FFFFFFFF0000>]>>').why, ['colour']);
  assert.deepEqual(plate('/CS cs 1 0 0 /P scn 0 0 40 40 re f', '/ColorSpace<</CS[/Pattern/DeviceRGB]>>/Pattern<</P<</PatternType 2>>>>').why, ['hatch']);
  assert.equal(plate('/CS cs 1 scn 0 0 5 5 re n 1 0 0 rg 0 0 20 20 re f', ink).vec.items[0].fill, '#ff0000', 'an ink that is set and not used does no harm');
  assert.equal(plate('1 0 0 rg /DeviceGray cs 0 0 20 20 re f').vec.items[0].fill, '#000000');
  assert.equal(plate('/CS cs 1 0 0 scn 0 0 20 20 re f', '/ColorSpace<</CS[/CalRGB<</WhitePoint[1 1 1]>>]>>').vec.items[0].fill, '#ff0000');
  assert.deepEqual(plate('/G gs 4 4 m 60 4 l S', '/ExtGState<</G<</D[[4 2]0]/LC 2>>>>').vec.items.map(i => [i.dash, i.cap]), [[[4, 2], 'square']]);
});

await test('words stand where they stood, and as they were', () => {
  const words = (body, font) => { const u = plate(`BT /F 10 Tf ${body} ET`, font || helv()); return u.picture ? u.why.join() : u.vec.items.map(i => i.s).join('|'); };
  assert.equal(words('5 20 Td [(PUMP)-300(ROOM)] TJ'), 'PUMP|ROOM', 'the gap stays a gap');
  assert.equal(words('5 20 Td [(PU)20(MP)] TJ'), 'PUMP', 'a nudge between letters does not split a word');
  assert.equal(words('12 TL 5 30 Td (One) Tj 0 0 (Two) "'), 'One|Two');
  assert.equal(words('3 Tc 5 20 Td (Apart) Tj'), 'font');
  assert.equal(words('50 Tz 5 20 Td (Squeezed) Tj'), 'font');
  assert.equal(words('1 Tr 5 20 Td (Outline) Tj'), 'font');
  assert.equal(words('5 20 Td (Narrow) Tj', helv('/BaseFont/ArialNarrow/Encoding/WinAnsiEncoding')), 'font');
  assert.equal(words('5 20 Td (AAA) Tj', helv('/BaseFont/ABCDEF+Arial/Encoding<</Differences[65/X]>>')), 'font', 'a font that numbers its letters afresh');
  assert.equal(words('5 20 Td (AAA) Tj', helv('/BaseFont/ABCDEF+Arial/Encoding<</Differences[65/A]>>')), 'AAA');
  assert.deepEqual(plate('q 0 0 30 40 re W n BT /F 10 Tf 5 20 Td (Words that run on and on) Tj ET Q', helv()).why, ['clip']);
  assert.equal(plate('q 0 20 80 20 re W n BT /F 10 Tf 5 25 Td (Seen) Tj 0 -24 Td (Hidden) Tj ET Q', helv()).vec.items.map(i => i.s).join(), 'Seen');
});

await test('a count with one of the marks Redline has keeps it, in the tray too, and is not called plainer', () => {
  const C = style => only({ mode: 'properties', type: 'MeasureCount', raw: `<</Subtype/Polygon/IT/PolygonCount/Rect[0 0 18 18]/Vertices[0 0 18 0 18 18 0 18]/C[0 0 1]/CountStyle/${style}/CountScale 1/Label(A)>>` });
  const drawn = ['Checkmark', 'Circle', 'Diamond', 'Square', 'Triangle'].map(s => { const g = C(s); assert.deepEqual(g.lost, [], s); return JSON.stringify(sample(g.uses[0], font).items); });
  assert.equal(new Set(drawn).size, 5);
  assert.match(C('Custom').lost.join(), /counts with a tick/);
});

await test('a big group keeps all its pieces, or says that it did not', () => {
  const many = n => only({ raw: box(), kids: Array.from({ length: n }, (_, i) => ({ raw: box(), x: -i, index: i + 1 })) });
  const g = many(500);
  assert.deepEqual([g.uses[0].vec.items.length, g.lost], [501, []]);
  assert.match(many(2100).lost.join(), /some of its pieces/);
});

await test('tools that Revu calls "CopyItem" are told apart by what is in them', () => {
  const id = raw => T.read(setOf('S', [item({ id: 'CopyItem', raw })]))[0].items[0].id;
  assert.equal(id(box('/Subj(A)')), id(box('/Subj(A)')));
  assert.notEqual(id(box('/Subj(A)')), id(box('/Subj(B)')));
  assert.equal(T.read(setOf('S', [item({ id: 'KEEP', raw: box() })]))[0].items[0].id, 'KEEP');
});

// ---- files that are not as they should be ------------------------------------------------------------------------------
const whole = fs.readFileSync(new URL('sample.btx', import.meta.url), 'utf8');
await test('anything else is refused in one way, and never with a crash', () => {
  for (const s of ['', 'words', '<a/>', '{"json":1}', '<html><body>', '%PDF-1.7', '\u0000\u0001\u0002', '<'.repeat(5000), '<a>'.repeat(5000)]) assert.throws(() => T.read(s), /not a tool set/, JSON.stringify(s.slice(0, 12)));
});

await test('a file cut short gives what is whole, wherever it is cut', () => {
  let read = 0;
  for (let i = 1; i < 60; i++) {
    let sets;
    try { sets = T.read(whole.slice(0, (whole.length * i) / 60)); } catch (e) { assert.match(e.message, /not a tool set/); continue; }
    for (const g of become(sets)) { assert.ok(g.why || g.uses.length); read++; }
  }
  assert.ok(read > 50);
});

await test('a file cut short says so, and does not guess at the tool it was cut in', () => {
  const s = setOf('S', [item({ raw: box(), id: 'a' }), item({ raw: box(), id: 'b', mode: 'properties' })]), at = s.lastIndexOf('<Mode>');
  assert.deepEqual([T.read(s)[0].cut, T.read(s.slice(0, at))[0].cut], [false, true]);
  assert.deepEqual(become(T.read(s.slice(0, at))).map(g => g.why || 'symbol'), ['symbol', 'could not be read'], 'without the word "properties" it would have come in as a copy');
});

await test('a file with bytes knocked out of it still reads, or says why not', () => {
  let seed = 7;
  const rnd = k => { seed = (seed * 48271) % 2147483647; return seed % k; };
  for (let round = 0; round < 120; round++) {
    const b = [...whole];
    for (let i = 0; i < 12; i++) b[rnd(b.length)] = String.fromCharCode(32 + rnd(90));
    let sets;
    try { sets = T.read(b.join('')); } catch (e) { assert.match(e.message, /not a tool set|too big/); continue; }
    for (const g of become(sets)) assert.ok(typeof g.why === 'string' || g.uses.length > 0);
  }
});

await test('names come through as they were written, markup and all, and never as markup', () => {
  const s = T.read(setOf('<b>Set</b> & more', [item({ raw: box('/Subj(<img src=x onerror=alert\\(1\\)>)') })]))[0], g = T.convert(s.items[0], s);
  assert.equal(s.title, '<b>Set</b> & more');
  assert.match(g.name, /<img src=x/);
  assert.ok(T.convert(T.read(setOf('S', [item({ raw: box(`/Subj(${'long '.repeat(400)})`) })]))[0].items[0]).name.length <= 120, 'and not endless');
});

await test('a profile holds any number of sets', () => {
  const inner = t => setOf(t, [item({ raw: box() })]).replace(/^<\?xml.*?\?>/, '');
  assert.deepEqual(T.read(`<Profile><A><B>${inner('One')}</B></A>${inner('Two')}<C>${inner('Three')}</C></Profile>`).map(s => s.title), ['One', 'Two', 'Three']);
});

await test('objects that hold themselves come to an end', () => {
  const loop = '<</Subtype/Form/BBox[0 0 10 10]/Resources<</XObject<</X/BBObjPtr_X>>>>', t0 = performance.now();
  const g = only({ type: 'BRXStamp', raw: '<</Subtype/Stamp/Rect[0 0 40 20]/AP<</N/BBObjPtr_X>>>>', resources: [{ id: 'X', data: stream(loop.slice(2), '/X Do '.repeat(40)) }] });
  assert.ok(g.why || g.uses[0].picture || g.uses[0].vec);
  const many = `[${'/BBObjPtr_Y '.repeat(60)}]`;
  const h = only({ raw: box('/Junk/BBObjPtr_Y'), resources: [{ id: 'Y', data: many }] });
  assert.ok(h.why || h.uses.length);
  // One big object, named twenty thousand times by a file of 1 kB.
  const junk = `[${'[0 0 0 0 0 0 0 0] '.repeat(3000)}]`, state = plate(`${'/G gs '.repeat(20000)}0 0 9 9 re f`, `/ExtGState<</G<</ca 0.5/Junk ${junk}>>>>`);
  assert.equal(state.vec.items[0].opacity, 0.5);
  assert.ok(performance.now() - t0 < 8000, `${Math.round(performance.now() - t0)} ms`);
});

await test('a little file that unpacks to gigabytes is stopped', () => {
  const bomb = zlib.deflateSync(Buffer.alloc(120e6)).toString('hex'), t0 = performance.now();
  const s = `<BluebeamRevuToolSet><Title>B</Title><ToolChestItem><Name>A</Name><Type>AnnotationSquare</Type><Raw>${bomb}</Raw></ToolChestItem></BluebeamRevuToolSet>`;
  const got = become(T.read(s));
  assert.ok(got[0].why, 'left out');
  assert.ok(performance.now() - t0 < 8000);
});

await test('sizes that make no sense are left out', () => {
  assert.ok(only({ raw: '<</Subtype/Square/Rect[0 0 99999 99999]/C[1 0 0]/BS<</W 1>>>>' }).why);
  assert.ok(only({ raw: '<</Subtype/Square/Rect[0 0 (a) 1]/C[1 0 0]>>' }).why);
  assert.ok(only({ raw: 'not a dictionary' }).why);
  assert.ok(only({ raw: '<</Subtype/Polygon/Rect[0 0 9 9]/Vertices[1 (x) 2]/C[1 0 0]>>', type: 'Polygon' }).why);
});

await test('200 tools, and 20 MB of them', () => {
  const noise = Buffer.alloc(52000); let v = 1;
  for (let i = 0; i < noise.length; i++) { v = (v * 48271) % 2147483647; noise[i] = v >> 8; }
  const items = Array.from({ length: 200 }, (_, i) => { noise[i] ^= 255; return item({ id: `T${i}`, mode: i % 2 ? 'drawing' : 'properties', raw: box(`/Subj(Tool ${i})`), resources: [{ id: 'I', data: Buffer.concat([Buffer.from('<</Subtype/Image/Width 104/Height 500>>\nstream\n'), noise, Buffer.from('\nendstream')]) }] }); });
  const text = setOf('Many', items), t0 = performance.now(), got = become(T.read(text));
  assert.ok(text.length > 20e6);
  assert.deepEqual([got.length, got.filter(g => g.uses).length, got[7].name], [200, 200, 'Tool 7']);
  assert.ok(performance.now() - t0 < 15000);
});

await test('the reader of XML: words in codes, comments, CDATA, single quotes, and one nested without end', () => {
  const t = JSON.stringify(xmlTree('<a><!-- <b> --><b x=\'1>2\'>1 &lt; 2 &#65;&#x42;</b><c><![CDATA[<d>]]></c></a>'));
  assert.match(t, /1 < 2 AB/);
  assert.match(t, /<d>/);
  assert.throws(() => xmlTree('<!DOCTYPE a [<!ENTITY x "y">]>' + '<a>'.repeat(200)));
});

console.log(`${n} checks passed`);
