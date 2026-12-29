// Reads markups made in Revu (or any other PDF program) into Redline records.
// No DOM in here: it runs the same in the browser and in Node tests.
//
// What the keys mean was worked out from thousands of Revu's own markups. The rules that are easy to get wrong:
//   a missing /BS is a 1 pt solid line, and /W 0 is no line at all;
//   on a text box /C is the fill of the box and the colour in /DA is its line, while the text colour is in /RC and /DS;
//   the fill's strength is /FillOpacity if it is there, otherwise /CA, and never the two multiplied;
//   /Rotation is a turn made by the user, clockwise, and /Vertices are the points before it;
//   a Cloud+ is a text box with a cloud that points back at it.
import { SUBJECT, DASHES } from './shapes.js';
import { readNative, REVU_NAMES } from './native-measure.js';

const HIDDEN = 2, NO_VIEW = 32, LOCKED = 128;          // bits of /F
const NOT_MARKUPS = new Set(['Link', 'Widget', 'Popup', 'PrinterMark', 'TrapNet', 'Watermark', 'Screen', 'Movie', 'Sound', '3D', 'RichMedia', 'Redact']);
const HEADS = { None: 'none', OpenArrow: 'open', ClosedArrow: 'closed', Circle: 'dot' };
const MAX_MARKUPS = 6000, MAX_POINTS = 20000, MAX_WORDS = 20000;          // of one reply: what is longer can be read as far as that, not changed
const PART_KEY = 'RedlinePart';

const r2 = v => Math.round(v * 100) / 100;
const mod360 = v => ((v % 360) + 360) % 360;
const clamp01 = v => Math.max(0, Math.min(1, v));

// ---- looking things up without ever trusting what is there ---------------------

/** Small readers for one dictionary: d.num('CA', 1), d.name('IT'), d.text('T') … Wrong types count as missing. */
export function reader(PDFLib, ctx, dict) {
  const { PDFName, PDFArray, PDFDict, PDFNumber, PDFString, PDFHexString, PDFRef, PDFBool } = PDFLib;
  const get = key => { try { return ctx.lookup(dict.get(PDFName.of(key))); } catch { return undefined; } };
  const numbers = v => {
    if (!(v instanceof PDFArray) || v.size() > MAX_POINTS * 2) return null;
    const out = [];
    for (let i = 0; i < v.size(); i++) { const n = ctx.lookup(v.get(i)); if (!(n instanceof PDFNumber) || !Number.isFinite(n.asNumber())) return null; out.push(n.asNumber()); }
    return out;
  };
  const me = {
    dict, get,
    raw: key => dict.get(PDFName.of(key)),
    has: key => { const v = get(key); return v !== undefined && v !== null && v !== PDFLib.PDFNull; },
    num: (key, other) => { const v = get(key); return v instanceof PDFNumber && Number.isFinite(v.asNumber()) ? v.asNumber() : other; },
    name: key => { const v = get(key); return v instanceof PDFName ? v.decodeText() : ''; },
    text: key => { const v = get(key); try { return v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : ''; } catch { return ''; } },
    bool: key => { const v = get(key); return v instanceof PDFBool ? v.asBoolean() : undefined; },
    ref: key => { const v = me.raw(key); return v instanceof PDFRef ? v : null; },
    nums: key => numbers(get(key)),
    sub: key => { const v = get(key); return v instanceof PDFDict ? reader(PDFLib, ctx, v) : null; },
    /** A list of lists of numbers, such as /InkList. */
    lists: key => {
      const v = get(key);
      if (!(v instanceof PDFArray)) return null;
      const out = [];
      for (let i = 0; i < v.size(); i++) { const l = numbers(ctx.lookup(v.get(i))); if (l) out.push(l); }
      return out;
    },
    /** A list of texts, such as /BSIColumnData; blanks stay blank. */
    texts: key => {
      const v = get(key);
      if (!(v instanceof PDFArray)) return null;
      const out = [];
      for (let i = 0; i < Math.min(v.size(), 200); i++) { const t = ctx.lookup(v.get(i)); try { out.push(t instanceof PDFString || t instanceof PDFHexString ? t.decodeText() : ''); } catch { out.push(''); } }
      return out;
    },
    /** One name, or a list of names: /LE is either. */
    names: key => {
      const v = get(key);
      if (v instanceof PDFName) return [v.decodeText()];
      if (!(v instanceof PDFArray)) return null;
      const out = [];
      for (let i = 0; i < Math.min(v.size(), 10); i++) { const n = ctx.lookup(v.get(i)); out.push(n instanceof PDFName ? n.decodeText() : 'None'); }
      return out;
    },
  };
  return me;
}

/** A PDF colour (grey, RGB or CMYK numbers) as "#rrggbb", or null for none. */
export function hexOf(c) {
  if (!c) return null;
  let rgb = null;
  if (c.length === 1) rgb = [c[0], c[0], c[0]];
  else if (c.length === 3) rgb = c;
  else if (c.length === 4) rgb = [0, 1, 2].map(i => (1 - clamp01(c[i])) * (1 - clamp01(c[3])));
  return rgb && `#${rgb.map(v => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** "D:20261014150405+11'00'" as an ISO time, or '' if it is not a date. */
export function isoOf(s) {
  const t = /^D?:?(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?\s*([-+Zz])?(\d\d)?'?(\d\d)?/.exec(String(s || ''));
  if (!t) return '';
  const zone = t[7] && t[7] !== 'Z' && t[7] !== 'z' ? `${t[7]}${t[8] || '00'}:${t[9] || '00'}` : 'Z';
  const d = new Date(`${t[1]}-${t[2] || '01'}-${t[3] || '01'}T${t[4] || '00'}:${t[5] || '00'}:${t[6] || '00'}${zone}`);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** The part of a page that is shown: its crop box as far as it lies on the sheet, or the sheet (what PDF.js does). */
export function shownBox(page) {
  const c = page.getCropBox(), m = page.getMediaBox();
  const x = Math.max(c.x, m.x), y = Math.max(c.y, m.y), width = Math.min(c.x + c.width, m.x + m.width) - x, height = Math.min(c.y + c.height, m.y + m.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : m;
}

/** From PDF space to view units for a page: { V, rotation }. */
export function geoOf(rotation, box) {
  const { x, y, width: w, height: h } = box, turn = mod360(rotation);
  const V = {
    0: p => [p[0] - x, y + h - p[1]], 90: p => [p[1] - y, p[0] - x],
    180: p => [x + w - p[0], p[1] - y], 270: p => [y + h - p[1], x + w - p[0]],
  }[turn] || (p => [p[0] - x, y + h - p[1]]);
  return { V, rotation: turn };
}

const viewRect = (geo, b) => {
  const p = geo.V([b[0], b[1]]), q = geo.V([b[2], b[3]]);
  return { x: r2(Math.min(p[0], q[0])), y: r2(Math.min(p[1], q[1])), w: r2(Math.abs(p[0] - q[0])), h: r2(Math.abs(p[1] - q[1])) };
};
const pairs = list => { const out = []; for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]); return out; };
/** /Rect with its corners in order, or null. */
const rectOf = a => { const r = a.nums('Rect'); return r && r.length === 4 ? [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])] : null; };

/** Points before the user's turn → as seen on the page (still in PDF space). */
function turned(pts, deg, R) {
  if (!deg) return pts;
  const t = (-deg * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t), cx = (R[0] + R[2]) / 2, cy = (R[1] + R[3]) / 2;
  return pts.map(([x, y]) => [cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs]);
}

function lineOf(a) {
  const bs = a.sub('BS'), border = a.nums('Border');
  const width = bs ? bs.num('W', 1) : border && border.length >= 3 ? border[2] : 1;
  const d = bs && bs.name('S') === 'D' ? bs.nums('D') || [3] : null;
  let dash = null;
  if (d) {
    const found = Object.entries(DASHES).find(([, v]) => v.pattern && v.pattern.length === d.length && v.pattern.every((n, i) => Math.abs(n - d[i]) < 0.01));
    dash = found ? found[0] : 'dash';
  }
  return { width: Math.max(0, r2(width)), dash };
}

// ---- text ------------------------------------------------------------------------

const css = s => {
  const out = {};
  for (const part of String(s || '').split(';')) { const i = part.indexOf(':'); if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim(); }
  return out;
};
/** The look one style asks for; undefined where it says nothing. */
function look(s) {
  const c = css(s), f = /^((?:bold|italic|oblique|normal|\d00)\s+)*(.*?)\s*([\d.]+)pt/i.exec(c.font || ''), lead = f ? c.font.slice(0, c.font.length - (f[2] + f[3]).length) : '';
  const size = parseFloat(c['font-size']) || (f ? parseFloat(f[3]) : undefined);
  const weight = c['font-weight'] || (c.font ? (/\bbold\b/i.test(c.font.split(/['"]/)[0]) ? 'bold' : 'normal') : undefined);
  return {
    size: size > 0 ? size : undefined,
    color: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color.toLowerCase() : undefined,
    bold: weight === undefined ? undefined : /bold|[6-9]00/i.test(weight),
    line: c['text-decoration'] === undefined ? undefined : c['text-decoration'].replace(/none/i, '').trim(),
    family: c['font-family'] || (f ? f[2] : undefined) || undefined, lead,
  };
}
/** The looks of the pieces of text in a rich-text string, in order. Only body, p and span occur in Revu's. */
function runsOf(rc) {
  const runs = [], stack = [];
  for (const t of String(rc || '').slice(0, 400000).matchAll(/<(\/?)([a-z][\w:]*)\b([^>]*?)(\/?)>|([^<]+)/gi)) {
    if (t[5]) { if (t[5].trim() && stack.length) runs.push(stack[stack.length - 1]); } else if (t[1]) stack.pop();
    else if (!t[4]) {
      const mine = look((/style\s*=\s*"([^"]*)"/i.exec(t[3]) || /style\s*=\s*'([^']*)'/i.exec(t[3]) || [])[1] || ''), over = stack[stack.length - 1] || {};
      const it = {};
      for (const k of ['size', 'color', 'bold', 'line', 'family']) it[k] = mine[k] !== undefined ? mine[k] : over[k];
      if (/^(b|strong)$/i.test(t[2])) it.bold = true;
      stack.push(it);
    }
  }
  return runs;
}

const encoders = new WeakMap();
/** Can Redline's own lettering show all of this? */
function canShow(PDFLib, text) {
  let enc = encoders.get(PDFLib);
  if (!enc) { enc = new Set(PDFLib.StandardFontEmbedder.for(PDFLib.StandardFonts.Helvetica).encoding.supportedCodePoints); encoders.set(PDFLib, enc); }
  for (const ch of text) if (!'\n\r\t'.includes(ch) && !enc.has(ch.codePointAt(0))) return false;
  return true;
}

/** The text part of a text box, callout or Cloud+; or { why } when it has to stay a picture. */
function textOf(PDFLib, a, geo, R) {
  const text = a.text('Contents').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!text.trim()) return { why: 'no words' };
  if (!canShow(PDFLib, text)) return { why: 'letters Redline cannot draw' };
  const runs = runsOf(a.text('RC')), styles = new Set(runs.map(r => [r.size, r.color, !!r.bold, r.line || '', r.family || ''].join('|')));
  if (styles.size > 1) return { why: 'more than one text style' };
  const ds = css(a.text('DS')), base = look(a.text('DS')), top = runs[0] || {};
  const da = a.text('DA'), daSize = /([\d.]+)\s+Tf/.exec(da), daCol = /((?:[\d.]+\s+){1,4})(?:rg|g|k)\b/i.exec(da);
  const size = top.size || base.size || (daSize && parseFloat(daSize[1])) || 12;
  if (!(size > 0.5 && size < 2000)) return { why: 'text size' };
  const line = hexOf(daCol ? daCol[1].trim().split(/\s+/).map(Number) : null) || '#000000';
  const { width: W } = lineOf(a), margin = ds.margin !== undefined ? parseFloat(ds.margin) || 0 : 4;
  // Without a leader /Rect is the box itself, whatever /RD says.
  const rd = a.has('CL') ? a.nums('RD') : null, e = rd && rd.length === 4 ? rd.map(v => Math.max(0, v)) : [0, 0, 0, 0];
  const outer = viewRect(geo, [R[0] + e[0], R[1] + e[1], R[2] - e[2], R[3] - e[3]]);
  // Redline's box is the middle of its border; Revu's is the outside.
  const box = { x: outer.x + W / 2, y: outer.y + W / 2, w: outer.w - W, h: outer.h - W };
  if (!(box.w > 1 && box.h > 1)) return { why: 'no room for its words' };
  const pad = r2(W / 2 + margin + 1), align = (ds['text-align'] || '').toLowerCase();
  const m = {
    text, fontSize: r2(size), textColor: top.color || base.color || line, color: line,
    border: W > 0, width: W || 1, pad, drop: /middle/i.test(ds['text-valign'] || '') ? 0.09 : ds.margin === undefined ? 0.17 : -0.054,      // seen on every one: no margin given, first line lower
    box: { align: 'l', ax: r2(box.x), ay: r2(box.y + pad + (size * 1.15) / 2), w: r2(box.w), h: r2(box.h) },
  };
  if (top.bold ?? base.bold) m.bold = true;
  if (align === 'center' || align === 'right') m.talign = align;
  if (/middle/i.test(ds['text-valign'] || '')) m.valign = 'middle';
  const fill = hexOf(a.nums('C'));
  m.fill = fill;
  return { m };
}

// ---- one annotation ----------------------------------------------------------------

/**
 * One annotation as a record without id and page: { m, also }, or null if it is not a markup.
 * m.type is 'ext' for what Redline has no tool for (m.why says why); `also` lists the annotations that belong to it.
 */
export function readAnnot(PDFLib, ctx, d, geo, kids = () => []) {
  const a = reader(PDFLib, ctx, d), sub = a.name('Subtype'), it = a.name('IT'), R = rectOf(a);
  if (!R || NOT_MARKUPS.has(sub) || !sub) return null;
  if (sub === 'Text' && a.has('IRT') && a.name('RT') !== 'Group') return null;                                    // a reply or a status
  if (sub === 'Square' && a.text('T') === 'AutoCAD SHX Text') return null;             // CAD lettering, see search.js

  const extra = { k: 1 }, by = a.text('T'), subj = a.text('Subj').trim(), made = a.text('CreationDate');
  if (by) extra.by = by.slice(0, 200);
  if (made) extra.made = made.slice(0, 40);
  const cols = a.texts('BSIColumnData'), oc = a.ref('OC');
  if (cols && cols.some(Boolean)) extra.cols = cols;
  if (oc) extra.oc = `${oc.objectNumber}R${oc.generationNumber || ''}`;
  if (a.name('BM') === 'Multiply' || sub === 'Highlight') extra.mult = true;       // drawn like a highlighter: what is under it shows through
  const done = (m, also = []) => {
    const out = { ...m, ...extra };
    const usual = m.type === 'arrow' && m.head === 'none' ? 'Line' : SUBJECT[m.type];
    // Revu's name for the tool, or the name a count goes by, is no subject of its own: it has to follow when that is changed.
    const plain = [usual, REVU_NAMES[m.perim ? 'perim' : m.type === 'sketch' ? m.shape : m.type], m.type === 'count' ? m.label : ''];
    if (subj && !plain.some(t => t && t.toLowerCase() === subj.toLowerCase())) out.subj = subj.slice(0, 200);
    for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
    return { m: out, also };
  };
  const says = () => a.text('Contents').replace(/\r\n?/g, '\n').trim().slice(0, 4000) || undefined;
  // What belongs to it (the cloud of a text box, the later ticks of a count) is in its picture, so the picture is as large as all of it.
  const around = also => [R, ...also.map(k => rectOf(reader(PDFLib, ctx, k))).filter(Boolean)]
    .reduce((u, r) => [Math.min(u[0], r[0]), Math.min(u[1], r[1]), Math.max(u[2], r[2]), Math.max(u[3], r[3])]);
  const picture = (why, also = []) => done({ type: 'ext', rect: viewRect(geo, around(also)), rot: 0, opacity: 1, why, says: says() }, also);

  const measured = /Dimension|SketchToScale|PolygonCount|PolygonVolume|PolygonRadius|PolyLineAngle|Polylength/i.test(it);
  if (measured) {
    let got = null;
    try { got = readNative(PDFLib, ctx, d, geo, kids); } catch (e) { console.warn('measurement not read', e && e.message); }
    if (got) return done(got.m, got.also || []);
    return picture('a measurement Redline cannot change', it === 'PolygonCount' ? kids(d).filter(k => reader(PDFLib, ctx, k).name('IT') === 'PolygonCount') : []);
  }
  if (a.has('LineStyle') || a.has('Pattern') || a.has('Curves') || a.has('Cutouts')) return picture('a special line or fill');

  const { width, dash } = lineOf(a), stroke = hexOf(a.nums('C')), turn = mod360(a.num('Rotation', 0));
  const opacity = r2(clamp01(a.num('CA', 1))) || 0.01, fo = a.num('FillOpacity', undefined), ic = hexOf(a.nums('IC'));
  const line = { color: stroke || '#000000', width: stroke ? width : 0, opacity, dash: dash || undefined, says: says() };
  const filled = ic ? { fill: ic, fillOpacity: fo === undefined ? 1 : r2(Math.min(1, clamp01(fo) / opacity)) } : { fill: null, fillOpacity: 0.25 };
  const bump = () => { const be = a.sub('BE'); return be && be.name('S') === 'C' ? Math.max(0.1, Math.min(50, be.num('I', 1) || 1)) : null; };
  const ends = () => { const le = a.names('LE') || []; return [HEADS[le[0] || 'None'], HEADS[le[1] || 'None']]; };
  /** A closed shape as a rectangle if it is an upright one, else as its points. */
  const boxOrPoints = pts => {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const square = pts.length === 4 && pts.every(([x, y], i) => (Math.abs(x - x0) < 0.05 || Math.abs(x - x1) < 0.05) && (Math.abs(y - y0) < 0.05 || Math.abs(y - y1) < 0.05) && Math.hypot(x - pts[(i + 1) % 4][0], y - pts[(i + 1) % 4][1]) > 0.1);
    return square ? { rect: { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) } } : { pts: pts.map(p => p.map(r2)) };
  };
  const seen = key => { const v = a.nums(key); return v && v.length >= 4 ? turned(pairs(v), turn, R).map(geo.V) : null; };

  if (sub === 'Square' || sub === 'Circle') {
    if (it) return picture(it === 'SquareImage' ? 'a picture' : it === 'CircleArc' ? 'an arc' : 'a special shape');
    if (turn % 90) return picture('a turned shape');
    const rd = a.nums('RD'), e = rd && rd.length === 4 ? (turn ? [rd[0], rd[0], rd[0], rd[0]] : rd) : [0, 0, 0, 0], c = bump();
    const rect = viewRect(geo, [R[0] + e[0] + width / 2, R[1] + e[1] + width / 2, R[2] - e[2] - width / 2, R[3] - e[3] - width / 2]);
    if (!(rect.w > 0 && rect.h > 0) || R[2] - e[2] - R[0] - e[0] <= width || R[3] - e[3] - R[1] - e[1] <= width) return picture('too small a shape');
    if (!ic && !line.width) return picture('nothing to see');
    if (c && sub === 'Square') return done({ type: 'cloud', rect, ...line, dash: undefined, ...filled, bump: c });
    return done({ type: sub === 'Square' ? 'rect' : 'ellipse', rect, ...line, ...filled });
  }

  if (sub === 'Line') {
    const L = a.nums('L'), [h1, h2] = ends();
    if (!L || L.length !== 4 || (it && it !== 'LineArrow') || !h1 || !h2 || (h1 !== 'none' && h2 !== 'none') || a.num('LL', 0) || !line.width) return picture('a special line');
    const p = pairs(L).map(geo.V).map(q => ({ x: r2(q[0]), y: r2(q[1]) })), back = h1 !== 'none';
    return done({ type: 'arrow', p1: p[back ? 1 : 0], p2: p[back ? 0 : 1], head: back ? h1 : h2, ...line });
  }

  if (sub === 'PolyLine' || sub === 'Polygon') {
    let pts = seen('Vertices');
    if (!pts || (it && it !== 'PolygonCloud')) return picture('a special shape');
    if (sub === 'Polygon') {
      if (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.02) pts = pts.slice(0, -1);
      if (pts.length < 3) return picture('a special shape');
      if (!ic && !line.width) return picture('nothing to see');
      const c = bump();                       // /IT says cloud, but it is /BE that draws one
      if (c) return done({ type: 'cloud', ...boxOrPoints(pts), ...line, dash: undefined, ...filled, bump: c });
      return done({ type: 'polygon', pts: pts.map(p => p.map(r2)), ...line, ...filled });
    }
    const [h1, h2] = ends();
    if (!h1 || !h2 || (h1 !== 'none' && h2 !== 'none') || !line.width) return picture('a special line');
    if (h1 !== 'none') pts.reverse();
    return done({ type: 'polyline', pts: pts.map(p => p.map(r2)), head: h1 !== 'none' ? h1 : h2, ...line });
  }

  if (sub === 'Ink') {
    const strokes = (a.lists('InkList') || []).filter(l => l.length >= 2).map(l => pairs(l).map(geo.V).map(p => p.map(r2)));
    if (!strokes.length || turn || !line.width) return picture('a special pen mark');
    const { dash: _, ...pen } = line, hl = extra.mult;
    delete extra.mult;
    return done({ type: hl ? 'hl' : 'pen', pts: strokes[0], more: strokes.length > 1 ? strokes.slice(1) : undefined, ...pen });
  }

  if (sub === 'FreeText') {
    const clouds = kids(d).filter(k => { const c = reader(PDFLib, ctx, k); return c.name('Subtype') === 'Polygon' && (c.name('ITEx') === 'PolyText' || (c.sub('BE') && c.has(PART_KEY))); });
    if (turn || mod360(a.num('Rotate', 0)) !== geo.rotation) return picture('turned text', clouds);
    if (a.has('Shape') || a.has('BE') || a.has('CLEx') || a.has('BsiCLAux')) return picture('a special text box', clouds);
    const t = textOf(PDFLib, a, geo, R);
    if (t.why) return picture(t.why, clouds);
    const cl = a.nums('CL'), lead = cl && cl.length >= 4 ? pairs(cl).map(geo.V).map(p => p.map(r2)) : null;
    const head = HEADS[(a.names('LE') || ['None'])[0]] || 'closed';       // an ending Redline does not have becomes a closed arrow
    const m = { ...t.m, opacity, fillOpacity: fo === undefined ? 1 : r2(Math.min(1, clamp01(fo) / opacity)) };
    if (clouds.length === 1) {
      const c = readAnnot(PDFLib, ctx, clouds[0], geo);
      if (c && c.m.type === 'cloud') {
        const { fill, fillOpacity, color, width: w, border, ...words } = m, own = border ? w : 0;
        if (c.m.mult) extra.mult = true;
        return done({
          ...words, type: 'cloudplus', ...(c.m.rect ? { rect: c.m.rect } : { pts: c.m.pts }), bump: c.m.bump, says: c.m.says,
          color: c.m.color, width: c.m.width, opacity: c.m.opacity, fill: c.m.fill, fillOpacity: c.m.fillOpacity,
          border, boxWidth: own !== c.m.width ? own : undefined, boxColor: color !== c.m.color ? color : undefined, boxFill: fill || undefined,
          head: a.has('LE') ? head : 'none', lead: lead && lead.length >= 2 ? lead : undefined,
        }, clouds);
      }
      return picture('a special cloud', clouds);
    }
    if (lead) return done({ ...m, type: 'callout', tip: { x: lead[0][0], y: lead[0][1] }, lead: lead.length === 3 ? lead.slice(1) : undefined, head });
    return done({ ...m, type: 'text' });
  }

  return picture({ Stamp: it === 'StampSnapshot' ? 'a snapshot' : 'a stamp', Text: 'a note', Highlight: 'highlighted text', StrikeOut: 'struck out text', Underline: 'underlined text', FileAttachment: 'an attached file' }[sub] || 'something Redline has no tool for');
}

/** The status that counts: the last one given, whichever list of statuses it is from. */
function latest(notes) {
  if (!notes) return null;
  notes.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  return notes.filter(n => n.state && n.model !== 'Marked').pop() || null;
}

// ---- a whole drawing -----------------------------------------------------------------

/** The PDF's name for an object the way pdf.js writes it: "123R", or "123R2" for a later generation. */
export const refId = ref => `${ref.objectNumber}R${ref.generationNumber || ''}`;
/** And back again. */
export function refOf(PDFLib, id) { const t = /^(\d+)R(\d*)$/.exec(String(id || '')); return t ? PDFLib.PDFRef.of(Number(t[1]), Number(t[2] || 0)) : null; }

/**
 * Every markup in the drawing that Redline did not make: { markups, registry }.
 * `pages` = the PDF pages in the order they will have, `only(i)` = false for pages to pass over, `skip(ref, dict)` = true for
 * what is dealt with already, `taken` = ids in use, `ours` = Redline's own annotations (dict → id), which are about to be
 * taken out: replies made to those are noted as registry[id] = { own: true, page, notes, replies: ['12R'], review }.
 * A note is { ref, by, at, made, text, state, model, to, cut }: `made` only if it was changed later, `to` is the reply it answers, if it answers
 * one, `cut` if it is so long that not all of it was read.
 * Locked and hidden markups are left alone: they stay part of the page. What was said about a locked one can be read all the same:
 * lockedTalk = [{ ref, page, rect, kind, by, made, text, notes }], and only for those with something said about them.
 */
export function readForeign(PDFLib, doc, pages, { only = () => true, skip = () => false, taken = new Set(), ours = new Map() } = {}) {
  const { PDFName, PDFDict, PDFRef } = PDFLib, ctx = doc.context, markups = [], registry = {}, joined = new Map(), lockedTalk = [], ids = new Set(taken);
  pages.forEach((page, index) => {
    let annots;
    if (!only(index)) return;
    try { annots = page.node.Annots(); } catch { return; }
    if (!annots || !annots.size()) return;
    // A page measured in units of its own (very large sheets): its markups stay part of the page.
    try { const uu = page.node.lookup(PDFName.of('UserUnit')); if (uu && uu.asNumber && uu.asNumber() !== 1) return; } catch { /* no such thing on this page */ }
    const geo = geoOf(page.getRotation().angle, shownBox(page));
    const list = [], byRef = new Map(), children = new Map(), threads = [];
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i);
      let d;
      try { d = ctx.lookup(ref); } catch { continue; }
      if (!(ref instanceof PDFRef) || !(d instanceof PDFDict) || byRef.has(String(ref))) continue;
      const e = { ref, d, r: reader(PDFLib, ctx, d), at: i };
      byRef.set(String(ref), e);
      list.push(e);
    }
    const refsOf = new Map(list.map(e => [e.d, e.ref]));
    for (const e of list) {
      e.to = e.r.ref('IRT');
      e.grouped = !!e.to && e.r.name('RT') === 'Group';
      if (e.to && !e.grouped && e.r.name('Subtype') === 'Text') threads.push(e);
      if (e.grouped) { const k = String(e.to); if (!children.has(k)) children.set(k, []); children.get(k).push(e.d); }
    }
    const kids = d => children.get(String(refsOf.get(d))) || [];
    const owner = new Map(ours);             // annotation → id of the markup it is part of
    const read = new Map(), part = new Set(), locked = new Map();          // locked: annotation → what is told of it
    for (const e of list) {
      if (markups.length + read.size >= MAX_MARKUPS) break;
      const f = e.r.num('F', 0);
      if (ours.has(e.d) || skip(refId(e.ref), e.d) || (f & (HIDDEN | NO_VIEW))) continue;
      if ((f & LOCKED) || e.r.bool('Locked')) { if (!NOT_MARKUPS.has(e.r.name('Subtype')) && !(e.to && !e.grouped && e.r.name('Subtype') === 'Text')) locked.set(e.d, e); continue; }
      try {
        const got = readAnnot(PDFLib, ctx, e.d, geo, kids);
        if (!got) continue;
        read.set(e, got);
        for (const k of got.also) part.add(k);
      } catch (err) { console.warn('a markup could not be read', err && err.message); }
    }
    const mine = new Map();
    for (const [e, got] of read) {
      if (part.has(e.d)) continue;
      let nm = e.r.text('NM').replace(/[^\w.-]/g, '').slice(0, 60);
      if (nm in {}) nm = '';                       // a name JavaScript objects already use
      const id = nm && !ids.has(nm) ? nm : `${nm || 'a'}.${e.ref.objectNumber}`;
      if (ids.has(id)) continue;
      ids.add(id);
      const m = { id, page: index, ...got.m };
      mine.set(e, m);
      owner.set(e.d, id);
      for (const k of got.also) owner.set(k, id);
      registry[id] = { ref: refId(e.ref), page: index, at: e.at, was: null };
      const also = got.also.map(k => refsOf.get(k)).filter(Boolean).map(refId);
      if (also.length) registry[id].also = also;
      markups.push(m);
    }
    // Groups: every member points at the first one, or at a member that does.
    const root = e => { const seen = new Set(); while (e && e.grouped && !seen.has(e)) { seen.add(e); const up = byRef.get(String(e.to)); if (!up) break; e = up; } return e; };
    const groups = new Map();
    const own = new Map(list.filter(e => ours.has(e.d) && !e.r.has(PART_KEY)).map(e => [e, { id: ours.get(e.d), own: true }]));     // Redline's own can be in a group with them
    for (const [e, m] of [...mine, ...own]) {
      const top = root(e);
      if (top === e && !(children.get(String(e.ref)) || []).length) continue;
      if (!groups.has(top)) groups.set(top, []);
      groups.get(top).push(m);
    }
    for (const [top, members] of groups) if (members.length > 1 && members.some(m => !m.own)) for (const m of members) { m.group = `g-${top.ref.objectNumber}`; if (m.own) joined.set(m.id, m.group); }
    // Replies and statuses belong to what they were made on, however long the chain.
    const states = new Map(), tops = new Map();                  // on Redline's own markups: every status, those set here too; and where each chain ends, or one of thousands is walked from end to end for every answer in it
    for (const e of threads) {
      let up = byRef.get(String(e.to));
      const seen = new Set([e]);
      while (up && !seen.has(up) && !tops.has(up) && up.to && !up.grouped && up.r.name('Subtype') === 'Text') { seen.add(up); up = byRef.get(String(up.to)); }
      if (tops.has(up)) up = tops.get(up);
      for (const x of seen) tops.set(x, up);
      const id = up && owner.get(up.d), shut = up && !id && locked.get(up.d);
      if (!id && !shut) continue;
      const note = { ref: refId(e.ref), by: e.r.text('T').slice(0, 200), at: isoOf(e.r.text('M') || e.r.text('CreationDate')) };
      const made = isoOf(e.r.text('CreationDate')), first = byRef.get(String(e.to));
      if (made && made !== note.at) note.made = made;                    // changed later: it keeps its place in the conversation
      if (first !== up && !owner.has(first.d)) note.to = refId(e.to);     // an answer to a reply, not to the markup itself
      const state = e.r.text('State') || e.r.name('State'), model = e.r.text('StateModel') || e.r.name('StateModel'), text = e.r.text('Contents').replace(/\r\n?/g, '\n').trim();
      if (state) Object.assign(note, { state: state.slice(0, 80), model: model.slice(0, 80) });
      if (text) note.text = text.slice(0, MAX_WORDS);
      if (text.length > MAX_WORDS) note.cut = true;
      if (note.model === 'Marked') delete note.text;                 // Revu's tick box, not something somebody wrote
      if (shut) { if (note.model !== 'Marked' && (note.state || note.text)) (shut.notes = shut.notes || []).push(note); continue; }
      const mark = ours.has(up.d);
      if (mark && !registry[id]) registry[id] = { own: true, page: index, replies: [] };
      if (mark && ours.has((byRef.get(String(e.to)) || {}).d) && !ours.has(e.d)) registry[id].replies.push(refId(e.ref));
      if (mark && note.state) (states.get(id) || states.set(id, []).get(id)).push(note);
      if ((note.state || note.text) && !ours.has(e.d)) (registry[id].notes = registry[id].notes || []).push(note);
    }
    for (const [id, e] of Object.entries(registry)) if (e.own && e.page === index) {
      const last = latest(states.get(id));
      if (last) e.review = { state: last.state, by: last.by, at: last.at };
      if (!e.replies.length) delete registry[id];
    }
    for (const m of mine.values()) {
      const e = registry[m.id];
      if (e.notes) {
        const last = latest(e.notes);
        if (last && last.state !== 'None') m.review = { state: last.state, by: last.by, at: last.at };
      }
      e.was = JSON.parse(JSON.stringify(m));
    }
    for (const e of locked.values()) {
      const R = e.notes && rectOf(e.r);
      if (!R) continue;
      const words = e.r.text('Contents').replace(/\r\n?/g, '\n').trim().slice(0, 4000);
      lockedTalk.push({ ref: refId(e.ref), page: index, rect: viewRect(geo, R), kind: (e.r.text('Subj') || e.r.name('Subtype')).slice(0, 80), by: e.r.text('T').slice(0, 200), made: isoOf(e.r.text('CreationDate') || e.r.text('M')), text: words, notes: e.notes });
    }
  });
  return { markups, registry, joined, lockedTalk };
}
