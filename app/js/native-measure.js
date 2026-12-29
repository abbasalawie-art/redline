// Measurements, sketches to scale and counts written the way Revu writes its own, and read back from Revu's.
// No DOM in here: it runs the same in the browser and in Node tests.
//
// What makes a line, a run or an area a measurement in Revu is /Measure, the scale: Revu works its Length, Area and Count
// columns out again from the points and that scale, and takes /Contents only for the comment. So both have to be right.
// The drawing people see stays Redline's own. Revu puts its own in its place once somebody changes the markup there.
import * as G from './geometry.js';
import { DASHES, dashPattern, fitSketch, measureOf } from './shapes.js';
import { reader, hexOf } from './foreign.js';
import { countWords } from './counted.js';

const PT = 0.0254 / 72;                                               // metres in one PDF point
const r2 = v => Math.round(v * 100) / 100 || 0;
const r4 = v => Math.round(v * 1e4) / 1e4 || 0;
const f7 = v => Number(Number(v).toPrecision(7)) || 0;                // Revu writes seven figures
const mod360 = v => ((v % 360) + 360) % 360;
/** Metres per point that a drawing could have: 1:0.001 to 1:1000000. */
const sane = mpp => Number.isFinite(mpp) && mpp > PT * 0.001 && mpp < PT * 1e6;

/** What Revu calls its own tools. A markup keeps its own name (`subj`) if it has one. */
export const REVU_NAMES = {
  dim: 'Length Measurement', path: 'Polylength Measurement', perim: 'Perimeter Measurement', area: 'Area Measurement',
  count: 'Count Measurement', rect: 'Rectangle Sketch to Scale', ellipse: 'Ellipse Sketch to Scale',
};

// Revu's count symbols at its size 1, about the clicked point, y up. Redline's own tick goes by the name of 'check'.
const TICKS = {
  check: ['Checkmark', [-9, -0.18368, -6.961925, 1.85439, -2.44389, -2.668154, 6.95741, 6.73766, 9, 4.70409, -2.43845, -6.73761]],
  circle: ['Circle', Array.from({ length: 24 }, (_, i) => [9 * Math.cos((i * Math.PI) / 12), 9 * Math.sin((i * Math.PI) / 12)]).flat()],
  diamond: ['Diamond', [9, 0, 0, -9, -9, 0, 0, 9]],
  square: ['Square', [-9, -9, 9, -9, 9, 9, -9, 9]],
  triangle: ['Triangle', [0, 6.75, -7.794, -6.75, 7.794, -6.75]],
};
/** Revu's size of a tick as wide as Redline's (5 points to either side at size 1, and the line's own thickness). */
const TICK = (2.42 * 5) / 18;

/** Which values Revu puts in a caption: /MeasurementTypes is the sum of these. */
const SHOWS = { area: 1, length: 2, width: 32, height: 64, label: 128, count: 8192 };

// ---- writing ------------------------------------------------------------------

const commas = s => s.replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+$)/g, ','));
/** Lengths keep their noughts, areas drop them, units are words: "8,997.95 mm", "12 sq m". */
const lengthText = (metres, unit) => `${commas((unit === 'mm' ? metres * 1000 : metres).toFixed(2))} ${unit}`;
const areaText = m2 => `${commas(m2.toFixed(2).replace(/\.?0+$/, ''))} sq m`;
const oneLine = s => String(s ?? '').replace(/[\u0000-\u001f\s]+/g, ' ').trim().slice(0, 500);

/** The scale, as Revu writes a metric one. `unit` is what lengths are shown in; the sums themselves are always done in metres. */
function measureDict(PDFLib, mpp, unit) {
  const str = s => PDFLib.PDFString.of(s), none = str('');
  const nf = (u, c, more) => ({ Type: 'NumberFormat', U: str(u), C: f7(c), D: 100, ...more, SS: none });
  return {
    Type: 'Measure', Subtype: 'RL', R: str(`1 cm = ${f7(mpp / PT / 100)} m`),
    X: [nf('m', mpp)], D: [nf(unit, unit === 'mm' ? 1000 : 1)],
    A: [nf('sq m', 1, { FD: true })],                                 // FD true = drop the noughts, in Revu's reading of it
    T: [{ Type: 'NumberFormat', U: PDFLib.PDFHexString.of('B0'), C: 1, D: 100, FD: true, PS: none, SS: none }],
    V: [nf('cu m', 1, { FD: true })],
    TargetUnitConversion: f7(PT),
  };
}

/** The keys every kind has: scale, value, words and their look. `lines` = the caption, the label (if there is one) first; `words` stand there instead of both. */
function common(m, w, { name, unit, types, lines, look, words = '' }) {
  const { PDFString, PDFHexString } = w.PDFLib, label = oneLine(m.label), all = words ? [words] : label ? [label, ...lines] : lines, D = dashPattern(m);
  const style = `Helvetica ${f7(look.size)}pt; text-align:center; line-height:${f7(look.size * 1.15)}pt; color:${look.color.toUpperCase()}`;
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const keys = {
    Subj: PDFHexString.fromText(oneLine(m.subj) || name), C: w.rgb(m.color),
    BS: { Type: 'Border', W: r2(m.width || 0), S: D ? 'D' : 'S', ...(D ? { D } : {}) },
    MeasurementTypes: types, Label: PDFHexString.fromText(label), Contents: PDFHexString.fromText(all.join('\r')),
    DS: PDFString.of(`font: ${style}`),
    RC: PDFHexString.fromText(`<?xml version="1.0"?><body xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/" xfa:contentType="text/html" xfa:APIVersion="BluebeamPDFRevu:2018" xfa:spec="2.2.0" style="font:${style}" xmlns="http://www.w3.org/1999/xhtml">${all.map(t => `<p>${esc(t)}</p>`).join('')}</body>`),
    DepthUnit: [{ Type: 'NumberFormat', U: PDFString.of('m'), C: f7(PT), D: 100, FD: true, SS: PDFString.of('') }],
  };
  if (m.opacity < 1) keys.CA = m.opacity;
  if (m.mult) keys.BM = 'Multiply';
  // One scale serves every markup that has it, as in Revu's own files.
  if (sane(m.mpp)) keys[m.type === 'count' ? 'BBMeasure' : 'Measure'] = w.share(`measure ${f7(m.mpp)} ${unit}`, () => w.ctx.obj(measureDict(w.PDFLib, m.mpp, unit)));
  return keys;
}

/**
 * From view units to PDF space, to a ten-thousandth of a point. w.P may round to a hundredth, and that is 3 mm on site at
 * 1:1000: a 600 mm sketch would read 597 in Revu. So take only the place of the page's corner from it, and the directions.
 */
function placer(w) {
  const far = 1e5, o = w.P(0, 0), along = (x, y) => w.P(x, y).map((v, i) => Math.round(((v - o[i]) / far) * 1e6) / 1e6);
  const a = along(far, 0), b = along(0, far);
  return (x, y) => [r4(o[0] + x * a[0] + y * b[0]), r4(o[1] + x * a[1] + y * b[1])];
}
/** The box of an upright rectangle, in PDF space: [x0, y0, x1, y1]. */
function boxIn(at, r) {
  const p = at(r.x, r.y), q = at(r.x + r.w, r.y + r.h);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
}

/** Colour and size of the lettering Redline draws on this markup. */
function lookOf(m, shapes) {
  const t = shapes.parts[0].items.find(it => it.t === 'text');
  return t && m.type !== 'count' ? { size: t.size, color: t.color } : { size: (m.type !== 'count' && m.fontSize) || 12, color: m.textColor || m.color };
}

/**
 * A sketch keeps its points as they are before it is turned. Revu does the turning, by /Rotation.
 * Revu takes the size from the points alone, so they come from the true size: once a drawing was saved and opened again the
 * rectangle is rounded to a hundredth of a point, and an 850 mm board would read 849.84 in Revu.
 */
function sketchKeys(m, at) {
  const r = m.rect, w = m.mm.w / 1000 / m.mpp, h = m.mm.h / 1000 / m.mpp;
  const [x0, y0, x1, y1] = boxIn(at, { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }), rot = r2(mod360(m.rot || 0)), turn = rot ? { Rotation: rot } : {};
  if (m.shape !== 'ellipse') return { IT: 'RectangleSketchToScale', Vertices: [x0, y0, x1, y0, x1, y1, x0, y1], ...turn };
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = ((x1 - x0) / 2) * 0.5522848, b = ((y1 - y0) / 2) * 0.5522848;
  return {
    IT: 'EllipseSketchToScale', Vertices: [cx, y0, x1, cy, cx, y1, x0, cy].map(r4),
    // For each point: which one, the handle before it, the handle after it.
    Curves: [0, cx - a, y0, cx + a, y0, 1, x1, cy - b, x1, cy + b, 2, cx + a, y1, cx - a, y1, 3, x0, cy + b, x0, cy - b].map(r4), ...turn,
  };
}

/** The box round some items, for a tick on its own. Lettering lies on its patch, so the paths are enough. */
function boxOf(items) {
  let b = null;
  const more = items.map(it => (it.t === 'path' && it.stroke ? it.w * 0.8 : 0));
  for (const it of items) if (it.t === 'path') b = G.pathBounds(it.d, b);
  const e = Math.max(...more) + 1;
  return { x: b.x0 - e, y: b.y0 - e, w: b.x1 - b.x0 + 2 * e, h: b.y1 - b.y0 + 2 * e };
}

/** Redline draws all the ticks of a count as one path. Cut that up, a piece to a tick; the total goes with the last one. */
function perTick(items, n) {
  const out = Array.from({ length: n }, () => []);
  for (const it of items) {
    const starts = it.t === 'path' ? it.d.map((c, i) => (c[0] === 'M' ? i : -1)).filter(i => i >= 0) : [], each = starts.length / n;
    if (n === 1 || !starts.length || !Number.isInteger(each)) { out[n - 1].push(it); continue; }
    for (let i = 0; i < n; i++) out[i].push({ ...it, d: it.d.slice(starts[i * each], starts[(i + 1) * each]) });
  }
  return out;
}

/** A count is one markup per tick in Revu. The first one leads: the rest point at it, and it names them all. */
function countParts(m, shapes) {
  const n = m.pts.length, [style, outline] = TICKS[Object.hasOwn(TICKS, m.tick) ? m.tick : 'check'], scale = r4(TICK * (m.size || 1) * (m.k || 1));
  const look = lookOf(m, shapes), name = oneLine(m.label) || REVU_NAMES.count;
  return perTick(shapes.parts[0].items, n).map((items, i) => ({
    kind: 'native', main: i === 0, items, bbox: boxOf(items),
    keys(w) {
      const at = placer(w), [x, y] = m.pts[i], V = [];
      // Stood up for the reader, whichever way the page is turned.
      for (let j = 0; j < outline.length; j += 2) V.push(...at(x + outline[j] * scale, y - outline[j + 1] * scale));
      const d = {
        Subtype: 'Polygon', IT: 'PolygonCount', Version: 1, CountStyle: style, CountScale: scale, NumCounts: n, Vertices: V,
        ...common(m, w, { name, unit: 'm', types: SHOWS.label, lines: [String(n)], look, words: i === 0 ? countWords(m) : '' }), IC: w.rgb(m.color), BS: { Type: 'Border', W: 0, S: 'S' },
      };
      if (i === 0 && n > 1) d.GroupNesting = [d.Subj, ...m.pts.map((_, j) => w.PDFLib.PDFName.of(w.nm(j)))];
      return d;
    },
  }));
}

/** Only numbers that can be written: one bad point would spoil the whole annotation. */
const drawable = m => {
  const list = m.type === 'dim' ? [m.p1.x, m.p1.y, m.p2.x, m.p2.y] : m.type === 'sketch' ? [m.rect.x, m.rect.y, m.rect.w, m.rect.h, m.mm.w, m.mm.h, m.rot || 0] : m.pts.flat();
  return list.length >= { dim: 4, path: 4, area: 6, sketch: 7, count: 2 }[m.type] && list.every(Number.isFinite);
};

/**
 * The parts of a measuring markup as Revu's own annotations, or null to write it as an ordinary markup.
 * Each part: { kind: 'native', main, items, bbox, keys(w) }; see pdf-export.js for what it adds to them.
 * A count has no scale of its own: `env.mpp` = the scale where it sits, if that is known.
 */
export function nativeParts(m, shapes, env = {}) {
  if (!['dim', 'path', 'area', 'sketch', 'count'].includes(m.type) || !shapes.parts.length || !drawable(m)) return null;
  m = { ...m, color: m.color || '#000000' };
  if (m.type === 'count') return countParts({ ...m, mpp: m.mpp || env.mpp }, shapes);
  if (!sane(m.mpp)) return null;
  const [{ items, bbox }] = shapes.parts, q = measureOf(m), look = lookOf(m, shapes);
  const base = (w, name, unit, types, lines) => common(m, w, { name, unit, types, lines, look });
  const small = q.length < 1 ? 'mm' : 'm', opacity = m.opacity ?? 1;
  const verts = (w, pts) => { const at = placer(w); return pts.flatMap(p => at(p[0], p[1])); };
  const keys = {
    dim: w => ({
      Subtype: 'Line', IT: 'LineDimension', L: verts(w, [[m.p1.x, m.p1.y], [m.p2.x, m.p2.y]]),
      // Redline's line runs from point to point with a stroke across each end. Revu's own stands /LL to the side, with arrows.
      LE: ['Butt', 'Butt'], LL: r2(m.off || 0), LLE: 2, SlopeType: 1, PitchRun: 12, IC: w.rgb(m.color), Cap: true,
      ...base(w, REVU_NAMES.dim, small, SHOWS.length + SHOWS.label, [lengthText(q.length, small)]),
    }),
    path: w => ({
      Subtype: 'PolyLine', IT: 'PolyLineDimension', Vertices: verts(w, m.pts), IC: w.rgb(m.color), AlignOnSegment: true, Cap: true,
      // /RiseDrop is what tells a polylength from a perimeter; without /Segments false Revu writes the length on every piece.
      ...(m.perim ? {} : { RiseDrop: 0, Segments: false }),
      ...base(w, m.perim ? REVU_NAMES.perim : REVU_NAMES.path, small, SHOWS.length + SHOWS.label, [lengthText(q.length, small)]),
    }),
    area: w => {
      const strength = m.fillOpacity ?? 0.15;
      return {
        Subtype: 'Polygon', IT: 'PolygonDimension', Vertices: verts(w, m.pts), AlignOnSegment: true, SlopeType: 1, PitchRun: 12, Cap: true,
        // No fill = no /IC at all. An empty list looks like the same thing, but Revu fills the shape with black.
        FillOpacity: strength ? r4(strength * opacity) : 1, ...(strength ? { IC: w.rgb(m.fill || m.color) } : {}),
        ...base(w, REVU_NAMES.area, small, SHOWS.area + SHOWS.label, [areaText(q.area)]),
      };
    },
    sketch: w => {
      const unit = Math.max(m.mm.w, m.mm.h) < 10000 ? 'mm' : 'm', tag = m.tag !== false;
      // With its size shown it says so in Revu too. Without, the comment is the area, as Revu does it for its own.
      const sizes = [`A = ${areaText(q.area)}`, `W = ${lengthText(m.mm.w / 1000, unit)}`, `H = ${lengthText(m.mm.h / 1000, unit)}`];
      return {
        Subtype: 'Polygon', ...sketchKeys(m, placer(w)), AlignOnSegment: true, SlopeType: 1, PitchRun: 12, ...(tag ? { Cap: true } : {}),
        FillOpacity: m.fill ? r4((m.fillOpacity ?? 1) * opacity) : 1, ...(m.fill ? { IC: w.rgb(m.fill) } : {}),
        ...base(w, REVU_NAMES[m.shape === 'ellipse' ? 'ellipse' : 'rect'], unit, SHOWS.area + SHOWS.label + (tag ? SHOWS.width + SHOWS.height : 0), tag ? sizes : [areaText(q.area)]),
      };
    },
  }[m.type];
  return [{ kind: 'native', main: true, items, bbox, keys }];
}

// ---- reading ------------------------------------------------------------------

/** Metres in a unit as Revu and Acrobat name it, or 0 for one we do not know (Revu writes some in its own language). */
const unitMetres = t => {
  const u = String(t || '').trim().toLowerCase();
  return /^('|ft|feet|foot)/.test(u) ? 0.3048 : /^("|in$|in\.|inch)/.test(u) ? 0.0254 : { m: 1, mm: 0.001, cm: 0.01, km: 1000, yd: 0.9144, mi: 1609.344, pt: PT }[u] || 0;
};

/** Metres on site for one point on paper from /Measure, or null if it says nothing, nonsense, or two different things. */
function scaleOf(PDFLib, ctx, measure) {
  if (!measure) return null;
  const first = key => {
    const v = measure.get(key), d = v instanceof PDFLib.PDFArray && v.size() ? ctx.lookup(v.get(0)) : null;
    return d instanceof PDFLib.PDFDict ? reader(PDFLib, ctx, d) : null;
  };
  const x = first('X'), y = first('Y');
  if (!x) return null;
  const c = x.num('C', 0), unit = unitMetres(x.text('U')), one = measure.num('TargetUnitConversion', 0);
  if (y && (Math.abs(y.num('C', 0) / c - 1) > 1e-4 || unitMetres(y.text('U')) !== unit)) return null;      // another scale up than across
  const byUnit = c * unit, byPoint = one > 0 ? (c / one) * PT : 0;
  if (byUnit && byPoint && Math.abs(byUnit / byPoint - 1) > 0.01) return null;
  const mpp = byPoint || byUnit;
  if (!sane(mpp)) return null;
  // Seven figures (six in older files) of 1:100 are not quite 1:100. Put back what was meant, so it is the same scale as the sheet's.
  const ratio = mpp / PT, whole = Number(ratio.toPrecision(4));
  return Math.abs(ratio / whole - 1) < 2e-5 ? whole * PT : mpp;
}

const pairs = v => { const out = []; for (let i = 0; i + 1 < v.length; i += 2) out.push([v[i], v[i + 1]]); return out; };
const point = p => ({ x: r2(p[0]), y: r2(p[1]) });
const middle = pts => { const b = G.ptsBounds(pts); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };

/** Line, fill and strength, or null for a dash that is not one of Revu's own six. */
function styleOf(a) {
  const bs = a.sub('BS'), color = hexOf(a.nums('C')), ic = hexOf(a.nums('IC')), D = bs && bs.name('S') === 'D' ? bs.nums('D') || [3] : null;
  const opacity = r2(Math.max(0, Math.min(1, a.num('CA', 1)))) || 0.01, fo = Math.max(0, Math.min(1, a.num('FillOpacity', opacity)));
  const dash = D && Object.keys(DASHES).find(k => { const p = DASHES[k].pattern; return p && p.length === D.length && p.every((v, i) => Math.abs(v - D[i]) < 0.01); });
  if (D && !dash) return null;
  const width = bs ? Math.max(0, r2(bs.num('W', 1))) : 1;             // no /BS is a line of 1 point, not no line
  return { line: { color: color || ic || '#000000', width: color ? width : 0, opacity, ...(dash ? { dash } : {}) }, ic, fillOpacity: r2(Math.min(1, fo / opacity)) };
}

/** Size and colour of a caption. They are only in /DS (and again in /RC), and need not match the line. */
function captionOf(a, line) {
  const ds = a.text('DS').slice(0, 1000), size = parseFloat((/font[^;]*?([\d.]+)\s*pt/i.exec(ds) || [])[1]), color = ((/(?:^|[;\s])color\s*:\s*(#[0-9a-f]{6})\b/i.exec(ds) || [])[1] || '').toLowerCase();
  return { fontSize: size >= 1 && size <= 500 ? r2(size) : 12, ...(color && color !== line.color ? { textColor: color } : {}) };
}

const kindOf = a => {
  const it = a.name('IT'), sub = a.name('Subtype');
  if (it === 'LineDimension' || (!it && sub === 'Line' && a.has('Measure'))) return sub === 'Line' ? 'dim' : null;
  if (it === 'PolyLineDimension' || it === 'Polylength') return sub === 'PolyLine' ? 'path' : null;
  return sub === 'Polygon' ? { PolygonDimension: 'area', RectangleSketchToScale: 'sketch', EllipseSketchToScale: 'sketch', PolygonCount: 'count' }[it] || null : null;
};

/** A box or ellipse to scale from its four points, or null if a point has been pulled out of place. */
function readSketch(a, pts, mpp) {
  const ellipse = a.name('IT') === 'EllipseSketchToScale', b = G.ptsBounds(pts), c = middle(pts), near = (p, q) => Math.abs(p - q) < 0.05;
  if (pts.length !== 4 || !(b.w > 0.01 && b.h > 0.01) || (ellipse ? (a.nums('Curves') || []).length !== 20 : a.has('Curves'))) return null;
  const spots = ellipse ? [[c.x, b.y], [b.x + b.w, c.y], [c.x, b.y + b.h], [b.x, c.y]] : G.rectCorners(b).map(p => [p.x, p.y]);
  if (!spots.every(s => pts.some(p => near(p[0], s[0]) && near(p[1], s[1])))) return null;
  // The size is only in the points, which are rounded: 600.001 is 600.
  const slack = Math.max(0.06, mpp * 1.5), mm = v => { const n = v * mpp * 1000; return Math.abs(n - Math.round(n)) <= slack && n > 0.5 ? Math.round(n) : Math.round(n * 10) / 10; };
  const m = { type: 'sketch', shape: ellipse ? 'ellipse' : 'rect', mm: { w: mm(b.w), h: mm(b.h) }, rot: mod360(r2(a.num('Rotation', 0))), rect: b, mpp, tag: a.bool('Cap') === true };
  if (!(m.mm.w > 0 && m.mm.h > 0)) return null;
  fitSketch(m);
  return m;
}

/** One count from its first tick and the ticks that hang on it, straight or by way of another one. */
function readCount(PDFLib, ctx, a, d, geo, kids) {
  const style = a.name('CountStyle') || 'Square', tick = Object.keys(TICKS).find(k => TICKS[k][0] === style);
  const mine = r => `${r.name('CountStyle')}|${hexOf(r.nums('IC') || r.nums('C'))}|${oneLine(r.text('Subj'))}`;
  const spot = r => { const v = r.nums('Vertices'); if (!v || v.length < 4) return null; const c = middle(pairs(v)), p = geo.V([c.x, c.y]); return [r2(p[0]), r2(p[1])]; };
  const here = spot(a);
  if (!tick || !here || !here.every(Number.isFinite)) return null;     // a picture of its own as the symbol
  const pts = [here], also = [], look = mine(a), seen = new Set([d]), up = a.name('RT') === 'Group' ? a.sub('IRT') : null;
  // The number of ticks is what counts, not the figure in the file. Counts merged into one group stay apart by their look and
  // name, and one that names ticks of its own (/GroupNesting) leads a count of its own, however alike the two are.
  const later = r => r.name('IT') === 'PolygonCount' && !r.has('GroupNesting') && mine(r) === look;
  // A later tick is gathered by the first one. It gathers none itself: ticks that point at each other would each take the other away.
  const list = later(a) && up && up.name('IT') === 'PolygonCount' && mine(up) === look ? [] : [d];
  for (let i = 0; i < list.length; i++) {
    for (const k of kids(list[i])) {
      if (seen.has(k)) continue;
      seen.add(k);
      const r = reader(PDFLib, ctx, k), p = later(r) ? spot(r) : null;
      if (p) { pts.push(p); also.push(k); list.push(k); }
    }
  }
  const box = G.ptsBounds(pairs(a.nums('Vertices'))), scale = a.num('CountScale', 0) || Math.max(box.w, box.h) / 18;
  const subj = oneLine(a.text('Subj')), usual = !subj || subj === REVU_NAMES.count || subj === 'Count';
  const { line } = styleOf(a) || { line: { color: '#000000', opacity: 1 } };
  const m = {
    type: 'count', pts, color: hexOf(a.nums('IC')) || line.color, opacity: line.opacity,
    size: Math.round(Math.max(0.05, Math.min(50, scale / TICK)) * 1000) / 1000,
    label: oneLine(a.text('Label')) || (usual ? '' : subj),          // tools from a tool set say what they count in their subject
  };
  if (tick !== 'check') m.tick = tick;
  return { m, also };
}

/**
 * One of Revu's own measurements as a Redline record: { m, also }, or null if Redline has no tool that says the same.
 * `kids(d)` gives the annotations grouped under d; those that are ticks of the same count come back in `also`.
 */
export function readNative(PDFLib, ctx, d, geo, kids = () => []) {
  const a = reader(PDFLib, ctx, d), type = kindOf(a);
  if (!type) return null;
  if (type === 'count') return readCount(PDFLib, ctx, a, d, geo, kids);

  const mpp = scaleOf(PDFLib, ctx, a.sub('Measure'));
  if (!mpp) return null;
  // Holes, curved sides, hatches, slopes, rises, volumes and wall areas: Redline's figure would not be the same one.
  if (['Cutouts', 'CutoutsCurves', 'Pattern', 'LineStyle'].some(k => { const v = a.get(k); return a.has(k) && !(v instanceof PDFLib.PDFArray && !v.size()); })) return null;
  if (type !== 'sketch' && a.has('Curves') && (a.nums('Curves') || [0]).length) return null;
  if (a.num('RiseDrop', 0) || a.num('Slope', 0)) return null;
  if (a.num('MeasurementTypes', 0) & ~Object.values(SHOWS).reduce((s, v) => s | v, 0)) return null;

  const style = styleOf(a), v = a.nums(type === 'dim' ? 'L' : 'Vertices');
  if (!style || !v || v.length < (type === 'area' ? 6 : 4)) return null;
  const { line, ic, fillOpacity } = style, words = { ...captionOf(a, line), mpp }, label = oneLine(a.text('Label'));
  if (label) words.label = label;
  if (!line.width && (type === 'dim' || type === 'path' || !ic)) return null;        // nothing left to see

  let pts = pairs(v).map(p => geo.V(p)), turn = mod360(a.num('Rotation', 0));
  if (!pts.flat().every(Number.isFinite)) return null;
  if (type === 'dim') {
    const off = r2(a.num('LL', 0));
    return { m: { type, p1: point(pts[0]), p2: point(pts[1]), ...line, ...words, ...(off && Math.abs(off) < 5000 ? { off } : {}) }, also: [] };
  }
  if (type === 'sketch') {
    const m = readSketch(a, pts, mpp);
    return m && { m: { ...m, ...line, ...words, fill: ic, fillOpacity: ic ? fillOpacity : 0.25 }, also: [] };
  }
  if (turn) { const c = middle(pts); pts = pts.map(p => { const q = G.rotate({ x: p[0], y: p[1] }, c, turn); return [q.x, q.y]; }); }
  pts = pts.map(p => p.map(r2));
  if (type === 'path') return { m: { type, pts, ...line, ...words, ...(a.has('RiseDrop') || a.name('IT') === 'Polylength' ? {} : { perim: true }) }, also: [] };
  // An area in Redline takes its fill from its line unless it has one of its own; none at all is a strength of 0.
  return { m: { type, pts, ...line, ...words, fill: ic && ic !== line.color ? ic : null, fillOpacity: ic ? fillOpacity : 0 }, also: [] };
}
