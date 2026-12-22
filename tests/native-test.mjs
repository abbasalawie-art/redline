// Measurements, sketches and counts as Revu's own: written, checked key by key, and read back.
// Usage: node tests/native-test.mjs [out.pdf]      (out.pdf: keep the test drawing, to look at in Revu)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as PDFLib from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { makeFont } from '../app/js/text.js';
import { buildShapes, measureOf, fitSketch } from '../app/js/shapes.js';
import { viewToPdfMatrix } from '../app/js/pdf-export.js';
import { geoOf } from '../app/js/foreign.js';
import { nativeParts, readNative, REVU_NAMES } from '../app/js/native-measure.js';

const { PDFDocument, PDFName, PDFString, PDFHexString, PDFDict, PDFArray, PDFRef } = PDFLib;
const font = makeFont(PDFLib), PT = 0.0254 / 72, at = ratio => ratio * PT, W = 1191, H = 842;
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not ${b}`);

// ---- a small exporter: what pdf-export.js adds round the keys of a part --------------------------------
const r2 = v => Math.round(v * 100) / 100, num = v => String(Math.round(v * 1e4) / 1e4 || 0);
const rgb = h => [1, 3, 5].map(i => Math.min(1, Math.ceil((parseInt(h.slice(i, i + 2), 16) / 255) * 1e5) / 1e5));
function drawing(items) {
  let s = '';
  for (const it of items) {
    s += it.t === 'path' && it.fill && it.opacity < 1 ? 'q\n/G gs\n' : 'q\n';
    if (it.t === 'path') {
      if (it.stroke) s += `${rgb(it.stroke).join(' ')} RG ${num(it.w)} w ${it.cap === 'round' ? 1 : 0} J 1 j\n`;
      if (it.stroke && it.dash) s += `[${it.dash.map(num).join(' ')}] 0 d\n`;
      if (it.fill) s += `${rgb(it.fill).join(' ')} rg\n`;
      for (const c of it.d) s += c[0] === 'Z' ? 'h\n' : `${c.slice(1).map(num).join(' ')} ${{ M: 'm', L: 'l', C: 'c' }[c[0]]}\n`;
      s += it.fill && it.stroke ? 'B\n' : it.fill ? 'f\n' : 'S\n';
    } else {
      s += `BT\n/Helv ${num(it.size)} Tf\n${rgb(it.color).join(' ')} rg\n`;
      for (const ln of it.lines) s += `1 0 0 -1 ${num(ln.x)} ${num(ln.y)} Tm\n${font.hex(ln.s)} Tj\n`;
      s += 'ET\n';
    }
    s += 'Q\n';
  }
  return s;
}
/** Puts the markups on a page. Returns { id: [refs] }, the main one first. `bare` leaves out the drawing, so Revu makes its own. */
function put(doc, page, markups, { bare = false, mpp } = {}) {
  const ctx = doc.context, rotation = page.getRotation().angle, M = viewToPdfMatrix(rotation, page.getCropBox()), out = {}, shared = doc.__shared = doc.__shared || new Map();
  const helv = doc.__helv = doc.__helv || ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' }));
  const P = (x, y) => [r2(M[0] * x + M[2] * y + M[4]), r2(M[1] * x + M[3] * y + M[5])];        // rounded, as BUILD2 allows
  const share = (key, make) => { if (!shared.has(key)) shared.set(key, ctx.register(ctx.obj(make()))); return shared.get(key); };
  for (const m of markups) {
    const parts = nativeParts(m, buildShapes(m, font), { font, mpp });
    assert.ok(parts, `${m.id} is written the native way`);
    assert.equal(parts.filter(p => p.main).length, 1);
    const refs = parts.map(() => ctx.nextRef()), main = refs[parts.findIndex(p => p.main)], nm = i => (parts[i].main ? m.id : `${m.id}-${i}`);
    parts.forEach((part, i) => {
      const a = P(part.bbox.x, part.bbox.y), b = P(part.bbox.x + part.bbox.w, part.bbox.y + part.bbox.h);
      const rect = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
      const ap = ctx.register(ctx.flateStream(`q\n${M.map(num).join(' ')} cm\n${drawing(part.items)}Q\n`, {
        Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: rect, Resources: { Font: { Helv: helv }, ExtGState: { G: { Type: 'ExtGState', ca: 0.25 } } },
      }));
      const d = {
        Type: 'Annot', Rect: rect, P: page.ref, F: 4, NM: PDFString.of(nm(i)), T: PDFHexString.fromText('Redline test'),
        M: PDFString.of("D:20261222170000+11'00'"), CreationDate: PDFString.of("D:20261222170000+11'00'"), ...(bare ? {} : { AP: { N: ap } }),
        ...part.keys({ PDFLib, ctx, P, rotation, rgb, index: i, count: parts.length, nm, share }),
        ...(part.main ? {} : { IRT: main, RT: 'Group' }),
      };
      ctx.assign(refs[i], ctx.obj(d));
      page.node.addAnnot(refs[i]);
    });
    out[m.id] = [main, ...refs.filter(r => r !== main)];
  }
  return out;
}

// ---- the way back ---------------------------------------------------------------------------------------
const lookup = (d, key) => d.context ? d.context.lookup(d.get(PDFName.of(key))) : d.lookup(PDFName.of(key));
const plain = (ctx, v) => {
  v = ctx.lookup(v);
  if (v instanceof PDFDict) return Object.fromEntries(v.entries().filter(([k]) => !['P', 'AP', 'IRT'].includes(k.decodeText())).map(([k, x]) => [k.decodeText(), plain(ctx, x)]));
  if (v instanceof PDFArray) return v.asArray().map(x => plain(ctx, x));
  if (v instanceof PDFName) return `/${v.decodeText()}`;
  return v && (v.asNumber ? v.asNumber() : v.asBoolean ? v.asBoolean() : v.decodeText ? v.decodeText() : null);
};
/** Everything on every page of a saved file: [{ page, id, d (a dictionary), keys (plain values), got (what readNative says) }]. */
async function readBack(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false }), ctx = doc.context, out = [];
  doc.getPages().forEach((page, i) => {
    const geo = geoOf(page.getRotation().angle, page.getCropBox()), list = page.node.Annots() ? page.node.Annots().asArray() : [];
    const dicts = list.map(r => ctx.lookup(r)), refs = new Map(list.map((r, k) => [dicts[k], String(r)]));
    const kids = d => dicts.filter(k => String(k.get(PDFName.of('IRT'))) === refs.get(d) && lookup(k, 'RT') === PDFName.of('Group'));
    for (const d of dicts) if (!d.has(PDFName.of('IRT'))) out.push({ page: i, id: lookup(d, 'NM').decodeText(), d, ctx, geo, kids, keys: plain(ctx, d), got: readNative(PDFLib, ctx, d, geo, kids) });
  });
  return { doc, out, find: id => out.find(o => o.id === id) };
}

const base = { k: 1, opacity: 1, width: 1.5, color: '#1d4ed8', fontSize: 10 };
const sketch = o => { const m = { ...base, type: 'sketch', shape: 'rect', mm: { w: 1200, h: 300 }, rot: 0, fill: null, fillOpacity: 0.25, tag: true, rect: { x: 0, y: 0, w: 0, h: 0 }, ...o }; if (o.at) { m.rect = { x: o.at[0], y: o.at[1], w: 0, h: 0 }; delete m.at; } fitSketch(m); return m; };
/** One of each, near the middle of any page. `s` = metres to points at the scale. */
const each = (mpp, p) => {
  const s = 1 / mpp;
  return [
    { ...base, id: `${p}DIM`, type: 'dim', mpp, p1: { x: 100, y: 120 }, p2: { x: 100 + 5 * s * 0.8, y: 120 + 5 * s * 0.6 } },
    { ...base, id: `${p}RUN`, type: 'path', mpp, dash: 'centre', color: '#0891b2', pts: [[430, 100], [430 + 4 * s, 100], [430 + 4 * s, 100 + 1.5 * s], [430 + 2 * s, 100 + 1.5 * s]] },
    { ...base, id: `${p}AREA`, type: 'area', mpp, color: '#15803d', fill: null, fillOpacity: 0.15, pts: [[100, 330], [100 + 4 * s, 330], [100 + 4 * s, 330 + 3 * s], [100 + 2 * s, 330 + 3 * s], [100 + 2 * s, 330 + 1 * s], [100, 330 + 1 * s]] },
    sketch({ id: `${p}BOX`, mpp, at: [420, 380], fill: '#fde047', fillOpacity: 0.4, mm: { w: 600, h: 600 } }),
    sketch({ id: `${p}TURN`, mpp, at: [520, 420], rot: 30 }),
    sketch({ id: `${p}OVAL`, mpp, at: [620, 470], shape: 'ellipse', tag: false, dash: 'dot' }),
    sketch({ id: `${p}OVAL2`, mpp, at: [720, 420], shape: 'ellipse', rot: 105, fill: '#a5f3fc', opacity: 0.5, fillOpacity: 0.5 }),
    { id: `${p}COUNT`, type: 'count', k: 1, color: '#16a34a', size: 1, opacity: 1, label: 'Döner & Café <2>', pts: [[450, 560], [480, 575], [520, 560]] },
  ];
};

/** What must come back the same. Points to a hundredth, as Redline keeps them. */
function same(m, r, what) {
  assert.ok(r, `${what} is read`);
  assert.equal(r.type, m.type, what);
  assert.equal(r.color, m.color, `${what} colour`); assert.equal(r.opacity, m.opacity, `${what} strength`);
  if (m.type === 'count') {
    assert.equal(r.pts.length, m.pts.length, `${what} ticks`); assert.equal(r.label, m.label, `${what} label`); close(r.size * (r.k || 1), m.size * m.k, 0.001, `${what} size`);
  } else {
    assert.equal(r.width, m.width, `${what} width`); assert.equal(r.dash, m.dash, `${what} dash`); close(r.fontSize, m.fontSize, 0.01, `${what} text size`);
    assert.equal(r.textColor, undefined, `${what}: its text has the colour of its line`);
    close(r.mpp / m.mpp, 1, 1e-6, `${what} scale`);
    if (m.type !== 'dim' && m.type !== 'path') { assert.equal(r.fill, m.fill, `${what} fill`); if (m.fill || m.type === 'area') close(r.fillOpacity, m.fillOpacity, 0.005, `${what} fill strength`); }
  }
  const q = p => [p.x, p.y], pts = x => (x.p1 ? [q(x.p1), q(x.p2)] : x.pts || [[x.rect.x, x.rect.y], [x.rect.w, x.rect.h]]);
  pts(m).forEach((p, i) => p.forEach((v, j) => close(pts(r)[i][j], v, 0.011, `${what} place ${i}`)));
  if (m.type === 'sketch') { assert.deepEqual([r.mm, r.rot, r.shape, r.tag], [m.mm, m.rot, m.shape, m.tag], `${what} size, turn, shape, tag`); }
}

const lengthOf = (V, closed) => V.reduce((s, _, i) => (i % 2 || (i + 2 >= V.length && !closed) ? s : s + Math.hypot(V[(i + 2) % V.length] - V[i], V[(i + 3) % V.length] - V[i + 1])), 0);
const areaOf = V => Math.abs(V.reduce((s, _, i) => (i % 2 ? s : s + V[i] * V[(i + 3) % V.length] - V[(i + 2) % V.length] * V[i + 1]), 0)) / 2;

// ---- the checks ------------------------------------------------------------------------------------------
const doc = await PDFDocument.create(), sheets = [], PLAN = [[0, 100], [90, 50], [180, 100], [270, 200], [0, 20], [90, 200]];
for (const [turn, ratio] of PLAN) {
  const side = turn % 180 !== 0, page = doc.addPage(side ? [H, W] : [W, H]);           // every page is W across and H down as it is read
  page.setRotation(PDFLib.degrees(turn));
  if (turn === 180) { page.setMediaBox(-300.5, -41.86, W, H); page.setCropBox(-300.5, -41.86, W, H); }
  const p = `P${sheets.length}`, ms = each(at(ratio), p);
  if (sheets.length === 0) {
    ms.push({ id: `${p}ONE`, type: 'count', k: 1, color: '#e11d2a', size: 1, opacity: 1, label: '', pts: [[900, 120]] });
    ms.push({ id: `${p}MANY`, type: 'count', k: 2, color: '#7c3aed', size: 1.5, opacity: 0.6, label: 'Downlights', pts: Array.from({ length: 30 }, (_, i) => [860 + (i % 6) * 50, 200 + Math.floor(i / 6) * 50]) });
    ms.push({ ...base, id: `${p}SHORT`, type: 'dim', mpp: at(ratio), p1: { x: 860, y: 500 }, p2: { x: 860 + 0.85 / at(ratio), y: 500 } });
    ms.push({ ...base, id: `${p}LONG`, type: 'path', mpp: at(ratio), label: 'Sub-main', pts: Array.from({ length: 12 }, (_, i) => [860 + (i % 2) * 300, 540 + i * 20]) });
  }
  put(doc, page, ms, { mpp: at(ratio) });
  sheets.push(ms);
}
const saved = await doc.save({ useObjectStreams: false });
if (process.argv[2]) fs.writeFileSync(process.argv[2], saved);
const back = await readBack(saved), text = Buffer.from(saved).toString('latin1');

await test('every page turn, 1:20 to 1:200: what is written reads back the same', () => {
  let c = 0;
  sheets.forEach((ms, i) => ms.forEach(m => { const o = back.find(m.id); assert.ok(o, `${m.id} is in the file`); assert.equal(o.page, i); same(m, o.got && o.got.m, `${m.id} (page turned ${PLAN[i][0]})`); c++; }));
  assert.equal(c, back.out.length, 'and nothing else is there');
});

await test('Revu works the same figures out from the points and the scale', () => {
  const real = v => Number(/([\d,]+(?:\.\d+)?) (?:mm|m|sq m)$/.exec(v)[1].replace(/,/g, ''));
  sheets.flat().filter(m => m.type !== 'count').forEach(m => {
    const { keys: k } = back.find(m.id), M = k.Measure, c = M.X[0].C, q = measureOf(m), lines = k.Contents.split('\r');
    assert.equal(c, Number(m.mpp.toPrecision(7)), `${m.id} scale to seven figures`);
    assert.equal(M.TargetUnitConversion, 0.0003527778);
    assert.deepEqual([M.Type, M.Subtype, M.X[0].U, M.X[0].D, M.A[0].U, M.A[0].FD, M.V[0].U, M.T[0].U], ['/Measure', '/RL', 'm', 100, 'sq m', true, 'cu m', '°'], m.id);
    if (m.type === 'dim' || m.type === 'path') {
      const shown = lengthOf(k.L || k.Vertices, false) * c * M.D[0].C;
      close(shown, real(k.Contents), 0.0051 + shown * 2e-6, `${m.id} length`);
      close(real(k.Contents) / M.D[0].C, q.length, 0.0051 / M.D[0].C, `${m.id} is what Redline says`);
      assert.equal(k.MeasurementTypes, 130); assert.equal(k.Cap, true);
      assert.equal(k.Contents.endsWith(` ${M.D[0].U}`), true);
    } else if (m.type === 'area') {
      close(areaOf(k.Vertices) * c * c, real(k.Contents), 0.0051 + q.area * 4e-6, `${m.id} area`);
      assert.equal(k.MeasurementTypes, 129); assert.equal(k.Cap, true);
    } else {
      const V = k.Vertices, xs = V.filter((_, i) => i % 2 === 0), ys = V.filter((_, i) => i % 2), side = PLAN[back.find(m.id).page][0] % 180 !== 0;
      const w = (Math.max(...xs) - Math.min(...xs)) * c * 1000, h = (Math.max(...ys) - Math.min(...ys)) * c * 1000;
      close(side ? h : w, m.mm.w, 0.1, `${m.id} width as it is read`); close(side ? w : h, m.mm.h, 0.1, `${m.id} height as it is read`);
      assert.equal(M.D[0].U, 'mm'); assert.equal(k.Cap, m.tag ? true : undefined); assert.equal(k.MeasurementTypes, m.tag ? 225 : 129);
      close(real(lines[0]), q.area, 0.0051, `${m.id} area`);
      assert.equal(k.Rotation, m.rot || undefined, `${m.id} turn, the same on a turned page`);
    }
    assert.equal(k.Label, m.label || '');
  });
  const c = id => back.find(id).keys.Contents;
  assert.equal(c('P0DIM'), '5.00 m'); assert.equal(c('P0SHORT'), '850.00 mm'); assert.equal(c('P0RUN'), '7.50 m'); assert.equal(c('P0AREA'), '8 sq m');
  assert.equal(c('P0TURN'), 'A = 0.36 sq m\rW = 1,200.00 mm\rH = 300.00 mm'); assert.equal(c('P0OVAL'), '0.28 sq m');
  assert.match(c('P0LONG'), /^Sub-main\r116\.\d\d m$/);
});

await test('the scale in words, and one object for all that share it', () => {
  const r = id => back.find(id).keys.Measure.R;
  assert.equal(r('P0DIM'), '1 cm = 1 m'); assert.equal(r('P1DIM'), '1 cm = 0.5 m'); assert.equal(r('P3DIM'), '1 cm = 2 m'); assert.equal(r('P4DIM'), '1 cm = 0.2 m');
  const ref = id => String(back.find(id).d.get(PDFName.of('Measure')));
  assert.ok(back.find('P0DIM').d.get(PDFName.of('Measure')) instanceof PDFRef); assert.equal(ref('P0DIM'), ref('P2DIM')); assert.notEqual(ref('P0DIM'), ref('P1DIM'));
});

await test('the keys Revu needs for each kind', () => {
  const k = id => back.find(id).keys, has = (o, want) => { for (const [key, v] of Object.entries(want)) assert.deepEqual(o[key], v, `${o.NM} ${key}`); };
  has(k('P0DIM'), { Subtype: '/Line', IT: '/LineDimension', LL: 0, LLE: 2, SlopeType: 1, PitchRun: 12, Subj: 'Length Measurement', BS: { Type: '/Border', W: 1.5, S: '/S' } });
  assert.equal(k('P0DIM').L.length, 4); assert.equal(k('P0DIM').LE.length, 2);
  has(k('P0RUN'), { Subtype: '/PolyLine', IT: '/PolyLineDimension', RiseDrop: 0, Segments: false, AlignOnSegment: true, Subj: 'Polylength Measurement', BS: { Type: '/Border', W: 1.5, S: '/D', D: [4, 3, 16, 3] } });
  has(k('P0AREA'), { Subtype: '/Polygon', IT: '/PolygonDimension', FillOpacity: 0.15, AlignOnSegment: true, Subj: 'Area Measurement' });
  assert.equal(k('P0AREA').Vertices.length, 12, 'the first corner is not repeated');
  has(k('P0TURN'), { Subtype: '/Polygon', IT: '/RectangleSketchToScale', Rotation: 30, Subj: 'Rectangle Sketch to Scale' });
  assert.equal(k('P0TURN').IC, undefined, 'no fill'); assert.equal(k('P0BOX').FillOpacity, 0.4);
  has(k('P0OVAL2'), { IT: '/EllipseSketchToScale', Rotation: 105, CA: 0.5, FillOpacity: 0.25 }); assert.equal(k('P0OVAL2').Curves.length, 20);
  assert.equal(k('P0OVAL').Subj, 'Ellipse Sketch to Scale');
  for (const o of back.out) {
    assert.equal(o.keys.DepthUnit[0].C, 0.0003527778);
    if (o.keys.IT === '/PolygonCount') continue;
    assert.match(o.keys.DS, /^font: Helvetica 10pt; text-align:center; line-height:11\.5pt; color:#[0-9A-F]{6}$/);
    assert.ok(o.keys.RC.includes(o.keys.Contents.split('\r').map(t => `<p>${t}</p>`).join('')));
  }
  // Rectangle: bottom left, bottom right, top right, top left, as they stand in the file and before the turn.
  const v = k('P1TURN').Vertices;
  assert.ok(v[0] === v[6] && v[1] === v[3] && v[2] === v[4] && v[5] === v[7] && v[0] < v[2] && v[1] < v[5]);
  const e = k('P0OVAL').Vertices, cx = (e[2] + e[6]) / 2; close(e[0], cx, 0.001, 'bottom first'); assert.ok(e[1] < e[5] && e[2] > e[6]);
});

await test('a count: one markup a tick, the first one leading', () => {
  const o = back.find('P0MANY'), kids = o.kids(o.d), all = [o.d, ...kids], keys = all.map(d => plain(o.ctx, d));
  assert.equal(all.length, 30); assert.equal(o.got.also.length, 29);
  for (const k of keys) {
    assert.deepEqual([k.IT, k.Version, k.CountStyle, k.NumCounts, k.MeasurementTypes, k.Label, k.Contents, k.Subj], ['/PolygonCount', 1, '/Checkmark', 30, 128, 'Downlights', 'Downlights\r30', 'Downlights']);
    assert.equal(k.BBMeasure.X[0].C, 0.03527778); assert.deepEqual(k.BS, { Type: '/Border', W: 0, S: '/S' }); assert.deepEqual(k.IC, k.C); assert.equal(k.Vertices.length, 12);
  }
  assert.deepEqual(keys[0].GroupNesting, ['Downlights', ...keys.map(k => `/${k.NM}`)]);
  assert.ok(keys.slice(1).every(k => !('GroupNesting' in k)));
  const one = back.find('P0ONE').keys;
  assert.deepEqual([one.NumCounts, one.Label, one.Contents, one.Subj, one.GroupNesting], [1, '', '1', 'Count Measurement', undefined]);
  // As big as Redline's own tick, about the point that was tapped, upright for the reader on every page.
  PLAN.forEach(([turn], i) => {
    const c = back.find(`P${i}COUNT`), v = c.keys.Vertices, p = []; for (let j = 0; j < 12; j += 2) p.push(c.geo.V([v[j], v[j + 1]]));
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), m = sheets[i].find(x => x.id === `P${i}COUNT`);
    close(Math.max(...xs) - Math.min(...xs), 12.1, 0.01, `tick width, page turned ${turn}`); close((Math.max(...xs) + Math.min(...xs)) / 2, m.pts[0][0], 0.01, 'about the point');
    assert.equal(ys.indexOf(Math.min(...ys)), 3, 'the long arm points up'); assert.equal(ys.indexOf(Math.max(...ys)), 5, 'its foot is down');
  });
});

await test("a count's drawing: every tick has its own, the total is with the last", () => {
  const m = sheets[0].find(x => x.id === 'P0MANY'), shapes = buildShapes(m, font), parts = nativeParts(m, shapes);
  assert.ok(parts.slice(0, -1).every(p => p.items.length === 2 && p.items.every(it => it.t === 'path' && it.d.length === 3)));
  assert.deepEqual(parts.at(-1).items.map(it => it.t), ['path', 'path', 'path', 'text']);
  for (let i = 0; i < 2; i++) assert.deepEqual(parts.flatMap(p => p.items[i].d), shapes.parts[0].items[i].d, 'together they are the whole drawing');
  parts.forEach((p, i) => { const [x, y] = m.pts[i], b = p.bbox; assert.ok(b.x < x - 15 && b.x + b.w > x + 15 && b.y < y - 12 && b.y + b.h > y + 12, `tick ${i} fits its box`); });
  assert.ok(parts.at(-1).bbox.x + parts.at(-1).bbox.w >= shapes.bbox.x + shapes.bbox.w - 1, 'and so does the total');
  // Whatever shape a tick has, one or more pieces of path to a tick are shared out.
  const two = { parts: [{ items: [{ t: 'path', stroke: '#000000', w: 1, d: [['M', 0, 0], ['L', 1, 1], ['M', 2, 2], ['L', 3, 3], ['M', 9, 9], ['L', 8, 8], ['M', 7, 7], ['L', 6, 6]] }] }] };
  assert.deepEqual(nativeParts({ ...m, pts: [[0, 0], [9, 9]] }, two).map(p => p.items[0].d.length), [4, 4]);
});

await test('numbers are written as plain figures, never like 1e-7', () => {
  const objects = text.replace(/stream[\s\S]*?endstream/g, '');
  assert.ok(!/[\s[]-?\d+(\.\d+)?[eE][-+]?\d+/.test(objects)); assert.ok(!/NaN|Infinity|undefined/.test(objects));
  assert.ok((objects.match(/\d\.\d{13,}/g) || []).length === 0, 'and not with a tail of noughts and nines');
});

await test('no scale, or a point that is no number: written the ordinary way', () => {
  const dim = sheets[0][0], shapes = buildShapes(dim, font);
  for (const mpp of [undefined, null, 0, NaN, -1, 1e9, Infinity]) assert.equal(nativeParts({ ...dim, mpp }, shapes), null);
  assert.equal(nativeParts({ ...dim, p2: { x: NaN, y: 0 } }, shapes), null);
  const count = sheets[0].find(m => m.type === 'count'), box = { ...base, type: 'rect', rect: { x: 0, y: 0, w: 5, h: 5 } };
  assert.equal(nativeParts({ ...count, pts: [] }, buildShapes(count, font)), null);
  assert.equal(nativeParts(box, buildShapes(box, font)), null);
  // A count without a known scale is still a count.
  const w = { PDFLib, ctx: doc.context, P: (x, y) => [x, -y], rgb, nm: String, share: (k, make) => make() };
  assert.equal(nativeParts(count, buildShapes(count, font))[0].keys(w).BBMeasure, undefined);
});

// ---- Revu's own way of writing them ----------------------------------------------------------------------
const nf = (U, C, more = {}) => ({ Type: 'NumberFormat', U: PDFString.of(U), C, D: 100, ...more, SS: PDFString.of('') });
const metric = (C, more = {}) => ({ Type: 'Measure', Subtype: 'RL', R: PDFString.of('1 cm = 1 m'), X: [nf('m', C)], D: [nf('mm', 1000)], A: [nf('sq m', 1)], TargetUnitConversion: 0.0003527778, ...more });
const feet = { Type: 'Measure', Subtype: 'RL', R: PDFString.of("1 in = 8 ft' in\""), X: [nf("'", 0.1111111)], D: [nf("'", 1), nf('"', 12)], A: [nf('sf', 1)], TargetUnitConversion: 0.001157407 };
const DS = 'font: bold Helvetica 14pt; text-align:center; line-height:16.1pt; color:#FF0000';
const revu = { Type: 'Annot', Rect: [0, 0, 500, 500], C: [0, 0, 1], BS: { Type: 'Border', W: 0.5, S: 'S' }, DS: PDFString.of(DS), Label: PDFString.of(''), Measure: metric(0.03527778) };
async function read(d, kids = [], turn = 0) {
  const pdf = await PDFDocument.create(), ctx = pdf.context, make = o => ctx.obj({ ...revu, ...o }), main = make(d), others = kids.map(make);
  const box = turn % 180 ? { x: 0, y: 0, width: H, height: W } : { x: 0, y: 0, width: W, height: H };
  const got = readNative(PDFLib, ctx, main, geoOf(turn, box), x => (x === main ? others : []));
  return got && { ...got, others };
}
const LINE = { Subtype: 'Line', IT: 'LineDimension', L: [100, 442, 200, 442], LL: 10, LLE: 2 };
const AREA = { Subtype: 'Polygon', IT: 'PolygonDimension', IC: [1, 1, 0], FillOpacity: 0.5, Vertices: [100, 100, 300, 100, 300, 200, 100, 200], MeasurementTypes: 129 };
const BOX = { ...AREA, IT: 'RectangleSketchToScale', Vertices: [1413.53, 581.6379, 1444.712, 581.6379, 1444.712, 591.5591, 1413.53, 591.5591] };

await test("Revu's length: points, scale, look, and where its line stands", async () => {
  const { m } = await read(LINE);
  assert.deepEqual(m, { type: 'dim', p1: { x: 100, y: 400 }, p2: { x: 200, y: 400 }, color: '#0000ff', width: 0.5, opacity: 1, fontSize: 14, textColor: '#ff0000', mpp: 100 * PT, off: 10 });
  assert.equal((await read({ ...LINE, BS: undefined })).m.width, 1, 'no line style is a line of 1 point');
  assert.equal((await read({ ...LINE, BS: { W: 2, S: 'D', D: [3, 3] } })).m.dash, 'short');
  assert.equal(await read({ ...LINE, BS: { W: 2, S: 'D', D: [7, 1] } }), null, 'a dash of its own');
  assert.equal((await read({ ...LINE, IT: undefined })).m.type, 'dim', 'the scale alone makes it a length');
  assert.equal(await read({ ...LINE, Measure: null }), null, 'a dimension with words of its own is not measured');
});
await test('scales: feet, older six-figure ones, calibrated, and nonsense', async () => {
  const mpp = async measure => { const g = await read({ ...LINE, Measure: measure }); return g && g.m.mpp; };
  assert.equal(await mpp(feet), 96 * PT);
  assert.equal(await mpp({ ...metric(0.0176389), TargetUnitConversion: 0.000352778 }), 50 * PT);
  close(await mpp(metric(0.07052795)), 0.07052795, 1e-8, 'calibrated');
  assert.equal(await mpp({ ...metric(0.007055556), TargetUnitConversion: undefined }), 20 * PT, 'from the unit alone');
  assert.equal(await mpp({ ...metric(35.27778), TargetUnitConversion: undefined, X: [nf('mm', 35.27778)] }), 100 * PT);
  assert.equal(await mpp({ ...metric(0.1111111), TargetUnitConversion: 0.001157407, X: [nf('fot', 0.1111111)] }), 96 * PT, 'a unit in another language');
  for (const bad of [0, -0.035, 1e12, 1e-12]) assert.equal(await mpp(metric(bad)), null, `C ${bad}`);
  assert.equal(await mpp({ ...metric(0.03527778), TargetUnitConversion: 1 }), null, 'unit and point disagree');
  assert.equal(await mpp({ ...metric(0.03527778), X: [] }), null); assert.equal(await mpp({ ...metric(0.03527778), X: PDFString.of('m') }), null);
  assert.equal(await mpp({ ...metric(0.03527778), Y: [nf('m', 0.003527778)] }), null, 'another scale up than across');
  assert.equal(await mpp({ ...metric(0.03527778), Y: [nf('m', 0.03527778)] }), 100 * PT);
});
await test('polylength and perimeter, area, turned area, no fill', async () => {
  const run = { Subtype: 'PolyLine', IT: 'PolyLineDimension', Vertices: [100, 442, 200, 442, 200, 342], IC: [1, 0, 0] };
  assert.equal((await read({ ...run, RiseDrop: 0, Segments: false })).m.perim, undefined); assert.equal((await read(run)).m.perim, true);
  assert.deepEqual((await read(run)).m.pts, [[100, 400], [200, 400], [200, 500]]);
  assert.equal(await read({ ...run, RiseDrop: 1.5 }), null); assert.equal(await read({ ...run, Curves: [1, 0, 0, 1, 1] }), null);
  const { m } = await read({ ...AREA, Label: PDFString.of('Plant room') });
  assert.deepEqual([m.fill, m.fillOpacity, m.label], ['#ffff00', 0.5, 'Plant room']);
  assert.deepEqual([(await read({ ...AREA, IC: undefined })).m.fill, (await read({ ...AREA, IC: undefined })).m.fillOpacity], [null, 0]);
  // Turned a quarter clockwise about its middle: the bottom left corner goes to the top left, and so on round.
  assert.deepEqual((await read({ ...AREA, Rotation: 90 })).m.pts, [[150, 592], [150, 792], [250, 792], [250, 592]]);
  for (const odd of [{ Cutouts: [[1, 1, 2, 2, 3, 3]] }, { Slope: 0.5 }, { MeasurementTypes: 132 }, { MeasurementTypes: 138 }, { IT: 'PolygonVolume' }, { IT: 'PolygonRadius' }, { PatternName: 'x', Pattern: { Type: 'Pattern' } }, { Vertices: [1, 1, 2, 2] }, { Vertices: PDFString.of('x') }]) assert.equal(await read({ ...AREA, ...odd }), null, JSON.stringify(odd));
  assert.ok(await read({ ...AREA, Cutouts: [], Slope: 0, RiseDrop: 0 }), 'empty ones say nothing');
  assert.equal(await read({ ...LINE, Subtype: 'Circle', IT: 'CircleDimension' }), null); assert.equal(await read({ ...run, IT: 'PolyLineAngle' }), null);
});
await test('sketches: the size from the points, turned ones, pulled ones', async () => {
  const { m } = await read(BOX);
  assert.deepEqual([m.mm, m.rot, m.shape, m.tag], [{ w: 1100, h: 350 }, 0, 'rect', false]); close(m.rect.w, 1.1 / (100 * PT), 1e-9, 'exactly to scale');
  assert.equal((await read({ ...BOX, Rotation: -30 })).m.rot, 330); assert.equal((await read({ ...BOX, Rotation: 30.5, Cap: true })).m.rot, 30.5); assert.equal((await read({ ...BOX, Rotation: 540 })).m.rot, 180);
  const side = (await read(BOX, [], 90)).m; assert.deepEqual(side.mm, { w: 350, h: 1100 }, 'as the reader of a turned page sees it');
  assert.equal(await read({ ...BOX, Vertices: [100, 100, 200, 100, 190, 150, 100, 150] }), null, 'no longer a rectangle');
  const V = [1084.047, 868.473, 1091.787, 876.213, 1084.047, 883.9531, 1076.306, 876.213], Curves = Array(20).fill(1);
  assert.equal((await read({ ...BOX, IT: 'EllipseSketchToScale', Vertices: V, Curves })).m.shape, 'ellipse');
  assert.equal(await read({ ...BOX, IT: 'EllipseSketchToScale', Vertices: V }), null, 'without its curves it is a diamond');
});
await test("Revu's counts: ticks gathered from the group, styles, names, merged groups", async () => {
  const tick = (x, y, more = {}) => ({ Subtype: 'Polygon', IT: 'PolygonCount', IC: [0, 0, 1], CountStyle: 'Checkmark', Subj: PDFString.of('Count Measurement'), Vertices: [-9, -0.18368, -6.961925, 1.85439, -2.44389, -2.668154, 6.95741, 6.73766, 9, 4.70409, -2.43845, -6.73761].map((v, i) => v + (i % 2 ? y : x)), ...more });
  const g = await read(tick(100, 442, { NumCounts: 9, Label: PDFString.of('W-1') }), [tick(130, 442), tick(160, 442, { NumCounts: 1 })]);
  assert.deepEqual(g.m.pts, [[100, 400], [130, 400], [160, 400]]); assert.equal(g.m.label, 'W-1'); assert.deepEqual(g.also, g.others); close(g.m.size, 1.488, 0.001, 'size');
  assert.equal((await read(tick(1, 1, { CountScale: 0.5 }))).m.size, 0.744);
  assert.equal((await read(tick(1, 1))).m.label, ''); assert.equal((await read(tick(1, 1, { Subj: PDFString.of('Double GPO') }))).m.label, 'Double GPO');
  for (const [style, name] of [['Circle', 'circle'], ['Diamond', 'diamond'], ['Square', 'square'], ['Triangle', 'triangle']]) assert.equal((await read(tick(1, 1, { CountStyle: style }))).m.tick, name);
  assert.equal(await read(tick(1, 1, { CountStyle: 'Custom' })), null, 'a picture of its own');
  const other = await read(tick(100, 442), [tick(130, 442), tick(160, 442, { IC: [1, 0, 0] }), tick(190, 442, { Subj: PDFString.of('Other') }), { ...AREA }, tick(0, 0, { Vertices: null })]);
  assert.equal(other.m.pts.length, 2, 'only the ticks that are the same'); assert.equal(other.also.length, 1);
  const lone = await read({ Subtype: 'Polygon', IT: 'PolygonCount', Vertices: [90, 432, 110, 432, 110, 452, 90, 452] });
  assert.deepEqual([lone.m.pts, lone.m.tick], [[[100, 400]], 'square'], 'one without a style is a count of one');
});
await test('the other tick shapes, line offset, names and strength survive a trip', async () => {
  const pdf = await PDFDocument.create(), page = pdf.addPage([W, H]);
  const ms = [...['circle', 'diamond', 'square', 'triangle'].map((tick, i) => ({ id: tick, type: 'count', k: 1, tick, color: '#16a34a', size: 1, opacity: 0.5, label: 'Data', pts: [[100 + i * 50, 100], [120 + i * 50, 150]] })),
    { ...base, id: 'off', type: 'dim', mpp: at(100), off: -10, subj: 'Clearance', p1: { x: 100, y: 300 }, p2: { x: 300, y: 300 } },
    { ...base, id: 'per', type: 'path', mpp: at(100), perim: true, mult: true, pts: [[100, 400], [300, 400], [300, 500]] },
    { ...base, id: 'none', type: 'area', mpp: at(100), fill: null, fillOpacity: 0, pts: [[100, 600], [200, 600], [200, 700]] }];
  put(pdf, page, ms);
  const b = await readBack(await pdf.save());
  for (const m of ms) same(m, b.find(m.id).got.m, m.id);
  for (const t of ['circle', 'diamond', 'square', 'triangle']) assert.equal(b.find(t).got.m.tick, t);
  assert.equal(b.find('off').got.m.off, -10); assert.equal(b.find('off').keys.Subj, 'Clearance'); assert.equal(b.find('per').got.m.perim, true); assert.equal(b.find('per').keys.Subj, REVU_NAMES.perim); assert.equal(b.find('per').keys.BM, '/Multiply');
  assert.equal(b.find('none').keys.IC, undefined);
});
await test('counts that hang together: grouped, in a chain, in a circle, and with untidy names', async () => {
  const tick = (id, pts, more = {}) => ({ id, type: 'count', k: 1, color: '#16a34a', size: 1, opacity: 1, label: 'GPO', pts, ...more });
  /** Two counts alike in every way, tied together by `tie(ctx, refs)`; what each annotation without another's claim on it says. */
  const tied = async (ms, tie) => {
    const pdf = await PDFDocument.create(), page = pdf.addPage([W, H]), ctx = pdf.context, refs = put(pdf, page, ms), hang = (a, b) => { ctx.lookup(a).set(PDFName.of('IRT'), b); ctx.lookup(a).set(PDFName.of('RT'), PDFName.of('Group')); };
    tie(hang, refs, ctx);
    const list = page.node.Annots().asArray(), dicts = list.map(r => ctx.lookup(r)), geo = geoOf(0, page.getCropBox()), kids = d => dicts.filter(k => String(k.get(PDFName.of('IRT'))) === String(list[dicts.indexOf(d)]));
    const got = dicts.map(d => readNative(PDFLib, ctx, d, geo, kids)), part = new Set(got.flatMap(g => g.also));
    return got.filter((_, i) => !part.has(dicts[i])).map(g => g.m.pts.length).sort();
  };
  const A = tick('A', [[100, 100], [150, 100], [200, 100]]), B = tick('B', [[100, 300], [150, 300], [200, 300], [250, 300]]);
  assert.deepEqual(await tied([A, B], (hang, r) => hang(r.B[0], r.A[0])), [3, 4], 'two counts of the same thing in one group stay two');
  assert.deepEqual(await tied([B], (hang, r) => { hang(r.B[2], r.B[1]); hang(r.B[3], r.B[2]); }), [4], 'each tick on the one before it');
  assert.deepEqual(await tied([tick('C', [[1, 1]]), tick('D', [[9, 9]])], (hang, r) => { hang(r.C[0], r.D[0]); hang(r.D[0], r.C[0]); }), [1, 1], 'neither takes the other away');
  assert.deepEqual(await tied([tick('E', [[1, 1], [9, 9]])], (hang, r, ctx) => ctx.lookup(r.E[0]).set(PDFName.of('Subj'), PDFString.of(' GPO  '))), [2], 'spaces do not make it another count');
});
await test('a drawing opened again: sketches still measure their true size, and odd records are written', async () => {
  for (const [turn, ratio] of PLAN) {
    const side = turn % 180 !== 0, pdf = await PDFDocument.create(), page = pdf.addPage(side ? [H, W] : [W, H]);
    page.setRotation(PDFLib.degrees(turn));
    const m = sketch({ id: 'S', mpp: at(ratio), at: [300.123, 300.456], rot: 15, mm: { w: 850, h: 250 } });
    m.rect = Object.fromEntries(Object.entries(m.rect).map(([k, v]) => [k, r2(v)]));                    // as pdf-export.js keeps it
    put(pdf, page, [m]);
    const v = (await readBack(await pdf.save())).find('S').keys.Vertices, w = Math.abs(v[2] - v[0]) * at(ratio) * 1000, h = Math.abs(v[5] - v[1]) * at(ratio) * 1000;
    close(side ? h : w, 850, 0.03, `width at 1:${ratio}`); close(side ? w : h, 250, 0.03, `height at 1:${ratio}`);
  }
  const w = { PDFLib, ctx: doc.context, P: (x, y) => [x, -y], rgb, nm: String, share: (k, make) => make() }, count = sheets[0].find(m => m.type === 'count'), shapes = buildShapes(count, font);
  for (const odd of [{ color: undefined }, { tick: 'constructor' }, { tick: 5 }, { label: 12 }]) assert.ok(nativeParts({ ...count, ...odd }, shapes)[0].keys(w).Vertices.length === 12, JSON.stringify(odd));
});
await test('damaged and hostile dictionaries give null or a record, never an error', async () => {
  const bad = [null, 5, -1, 1e300, PDFString.of('x'), PDFName.of('x'), [], [null], [[1]], {}, { X: 5 }, true, PDFHexString.of('FEFF')], keys = ['Subtype', 'IT', 'L', 'Vertices', 'Measure', 'BS', 'C', 'IC', 'CA', 'FillOpacity', 'DS', 'Label', 'Rotation', 'Curves', 'CountStyle', 'CountScale', 'LL', 'MeasurementTypes', 'Cap', 'Subj'];
  let c = 0;
  for (const d of [LINE, AREA, BOX, { ...AREA, IT: 'PolygonCount', CountStyle: 'Circle' }]) for (const k of keys) for (const v of bad) {
    const g = await read({ ...d, [k]: v }, [{ ...d, [k]: v }]); c++;
    if (g) { assert.ok(!/NaN|null,null|Infinity/.test(JSON.stringify(g.m, (_, x) => (typeof x === 'number' && !Number.isFinite(x) ? 'NaN' : x))), `${k} ${v}`); buildShapes({ k: 1, ...g.m }, font); }
  }
  assert.equal(c, 4 * keys.length * bad.length);
});
console.log(`${n} checks passed, ${back.out.length} markups on ${PLAN.length} pages`);
