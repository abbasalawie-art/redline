// Revu tool sets (.btx, and the sets inside a .bpx profile) brought into the Symbols tray.
//
// The first half reads the files and has no DOM in it, so it runs in Node tests too. What the files hold was worked out
// from more than 1,500 tools. The rules that are easy to get wrong:
//   a file is XML whose words and PDF objects are the hex of zlib streams;
//   /BBObjPtr_XXXX is not a name but a pointer to another object of the same tool, and may point at nothing;
//   the parts of a group hang together by their X and Y, and are drawn in the order of Index;
//   a turned part keeps its unturned self in /TempBBox, about the same centre as /Rect;
//   Mode "properties" means the look only, "drawing" means a copy of what was drawn.
// The second half puts what was read in the tray, and lends a tool its look for as long as it is in hand.
import { readAnnot } from './foreign.js';
import { buildShapes, fmtSize } from './shapes.js';
import { circlePath } from './geometry.js';
import { icon } from './icons.js';

const PREFIX = 'BBObjPtr_';
const PT_MM = 25.4 / 72;                                        // millimetres in a PDF point
// Nothing a person makes comes near these. They stop a damaged or hostile file from using up the device.
const MAX_FILE = 80e6, MAX_BLOB = 48e6, MAX_TOTAL = 400e6, MAX_NODES = 3e6, MAX_DEPTH = 60, MAX_TOOLS = 3000, MAX_PARTS = 2000;
const MAX_STEPS = 300000, MAX_PIECES = 4000, MAX_SIDE = 14400;

// ---- XML ------------------------------------------------------------------------
// The files are plain element trees. This reader copes with 20 MB of them, and with files that stop half-way.

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const plain = s => (s.includes('&') ? s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|\w{1,8});/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? m;
  const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
}) : s);

export function xmlTree(text) {
  const root = { tag: '', kids: [], text: '' }, stack = [root];
  let i = 0, nodes = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i), top = stack[stack.length - 1];
    if (lt !== i) { const s = text.slice(i, lt < 0 ? undefined : lt); if (s.trim()) top.text += plain(s); }
    if (lt < 0) break;
    if (text.startsWith('<!--', lt)) { const e = text.indexOf('-->', lt + 4); i = e < 0 ? text.length : e + 3; continue; }
    if (text.startsWith('<![CDATA[', lt)) { const e = text.indexOf(']]>', lt + 9); top.text += text.slice(lt + 9, e < 0 ? undefined : e); i = e < 0 ? text.length : e + 3; continue; }
    const gt = text.indexOf('>', lt);
    if (gt < 0) break;                                          // cut off in the middle of a tag
    i = gt + 1;
    const c = text[lt + 1];
    if (c === '?' || c === '!') continue;
    if (c === '/') {
      const tag = text.slice(lt + 2, gt).trim();
      let at = stack.length - 1;
      while (at > 0 && stack[at].tag !== tag) at--;
      if (at > 0) { stack[at].closed = true; stack.length = at; }
      continue;
    }
    const m = /^[\w:.-]{1,80}/.exec(text.slice(lt + 1, Math.min(gt, lt + 81)));
    if (!m) continue;
    if (++nodes > MAX_NODES || stack.length > MAX_DEPTH) throw new Error('not a tool set');
    const el = { tag: m[0], kids: [], text: '' };
    top.kids.push(el);
    if (text[gt - 1] !== '/') stack.push(el); else el.closed = true;
  }
  return root;
}
const kid = (el, tag) => el.kids.find(k => k.tag === tag) || null;
const all = (el, tag) => el.kids.filter(k => k.tag === tag);
const find = (el, tag, out = []) => { for (const k of el.kids) { if (k.tag === tag) out.push(k); else find(k, tag, out); } return out; };
const txt = (el, tag) => { const k = kid(el, tag); return k ? k.text.trim() : ''; };

// ---- matrices and boxes, y up as in a PDF -----------------------------------------
const mul = (A, B) => [                                          // B first, then A
  A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
const at = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
const boxOf = pts => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
const corners = b => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
const n5 = v => { const r = Math.round(v * 1e5) / 1e5; return r === 0 || !Number.isFinite(r) ? '0' : String(r); };
const r3 = v => Math.round(v * 1000) / 1000 || 0;
const pairs = v => { const o = []; for (let i = 0; i + 1 < (v || []).length; i += 2) o.push([v[i], v[i + 1]]); return o; };
const isNums = (v, n = 0) => Array.isArray(v) && v.length >= n && v.every(Number.isFinite);

/** Items moved by f; lengths grow by s. */
const mapItems = (items, f, s) => items.map(it => (it.t === 'text'
  ? { ...it, ...(([x, y]) => ({ x, y }))(f(it.x, it.y)), size: it.size * s }
  : { ...it, d: it.d.map(c => { const o = [c[0]]; for (let i = 1; i < c.length; i += 2) o.push(...f(c[i], c[i + 1])); return o; }), w: (it.w || 0) * s, dash: it.dash ? it.dash.map(v => v * s) : null }));

// ---- what Redline calls its tools ---------------------------------------------------
const TOOLS = {
  cloud: 'cloud', cloudplus: 'Cloud+', callout: 'callout', text: 'text', arrow: 'arrow', line: 'line', polyline: 'polyline', polygon: 'polygon', pen: 'pen', hl: 'highlighter',
  rect: 'box', ellipse: 'ellipse', dim: 'length', path: 'run', area: 'area', sketch: 'box to scale', count: 'count',
};
/** What each tool is set by. Anything else a style carries goes straight onto the markup. */
const SETS = {
  cloud: ['color', 'fill', 'fillOpacity', 'width', 'opacity'],
  cloudplus: ['color', 'fill', 'fillOpacity', 'textColor', 'fontSize', 'bold', 'talign', 'width', 'head', 'border', 'opacity'],
  callout: ['color', 'fill', 'textColor', 'fontSize', 'bold', 'talign', 'width', 'head', 'border', 'opacity'],
  text: ['color', 'textColor', 'fontSize', 'bold', 'talign', 'fill', 'width', 'border', 'opacity'],
  arrow: ['color', 'width', 'head', 'dash', 'opacity'], line: ['color', 'width', 'dash', 'opacity'], polyline: ['color', 'width', 'head', 'dash', 'opacity'],
  pen: ['color', 'width', 'opacity'], hl: ['color', 'width', 'opacity'],
  rect: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'], ellipse: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'], polygon: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'],
  dim: ['color', 'width', 'fontSize', 'opacity'], path: ['color', 'width', 'dash', 'fontSize', 'opacity'], area: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'fontSize', 'opacity'],
  sketch: ['shape', 'mm', 'color', 'fill', 'fillOpacity', 'width', 'dash', 'fontSize', 'tag', 'opacity'], count: ['color', 'size', 'label', 'opacity'],
};
/** What a style may put on a markup besides. */
const ALSO = {
  cloud: ['bump', 'mult', 'subj'], cloudplus: ['bump', 'mult', 'subj', 'pad', 'drop', 'valign', 'boxFill', 'boxWidth', 'boxColor'],
  callout: ['fillOpacity', 'mult', 'subj', 'pad', 'drop', 'valign'], text: ['fillOpacity', 'mult', 'subj', 'pad', 'drop', 'valign'],
  dim: ['subj', 'textColor'], path: ['subj', 'textColor', 'perim'], area: ['subj', 'textColor', 'mult'], sketch: ['subj', 'textColor', 'mult'], count: ['subj', 'tick'],
};
const USUAL = ['subj', 'mult'];
const NO_TOOL = {
  MeasureDiameter: 'Redline has no tool that measures a diameter', MeasureRadius: 'Redline has no tool that measures a radius', MeasureAngle: 'Redline has no tool that measures an angle',
  MeasureCircle: 'Redline has no tool that measures a circle', MeasureVolume: 'Redline has no tool that measures a volume', MeasureDynamicFill: 'Redline has no dynamic fill',
  Arc: 'Redline has no arc tool', Text: 'Redline has no tool for Revu notes', Note: 'Redline has no tool for Revu notes', Flag: 'Redline has no flag tool', FileAttachment: 'Redline has no tool for attached files',
  Highlight: 'Redline has no tool that marks lines of text', Underline: 'Redline has no tool that marks lines of text', StrikeOut: 'Redline has no tool that marks lines of text', Squiggly: 'Redline has no tool that marks lines of text',
  Link: 'Redline has no tool for links', Redact: 'Redline has no tool that blacks out',
};
/** Names Revu gives by itself: they say what kind of markup it is, not what it is for. */
const DULL = /^(group|text ?box|free ?text|typewriter|callout|cloud\+?|polygon|poly ?line|line|arrow|rectangle|square|ellipse|circle|arc|pen|ink|highlight(er)?|snapshot|stamp|image|note|count|.*\bmeasurement|.*sketch to scale)$/i;

/**
 * Everything that reads a tool set, on whichever copy of pdf-lib the app uses.
 * → { read, convert, page, textWidth }
 */
export function makeToolsets(PDFLib) {
  const { PDFContext, PDFObjectParser, PDFRawStream, PDFName, PDFRef, PDFDict, PDFArray, PDFNumber, PDFString, PDFHexString, PDFBool,
    PDFDocument, decodePDFRawStream, parseContentStream } = PDFLib;
  const N = s => PDFName.of(s);
  const scratch = PDFContext.create(), FLATE = scratch.obj({ Filter: 'FlateDecode' });
  const latin1 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
  let spent = 0;                                                  // bytes unpacked for the file being read

  /** A packed stream, unpacked, unless that comes to more than anybody would draw. */
  function decode(stream) {
    const s = decodePDFRawStream(stream), bits = [];
    let size = 0;
    for (;;) {
      const b = s.getBytes(65536);
      if (!b.length) break;
      bits.push(b);
      size += b.length; spent += b.length;
      if (size > MAX_BLOB || spent > MAX_TOTAL) throw new Error('too big');
    }
    if (bits.length === 1) return bits[0];
    const out = new Uint8Array(size);
    let n = 0;
    for (const b of bits) { out.set(b, n); n += b.length; }
    return out;
  }

  // ---- packing: hex text of a zlib stream ----------------------------------------
  const HEX = new Int8Array(128).fill(-1);
  for (let i = 0; i < 16; i++) { HEX['0123456789abcdef'.charCodeAt(i)] = i; HEX['0123456789ABCDEF'.charCodeAt(i)] = i; }
  /** Hex text → bytes, or null if it is anything else. */
  function hexBytes(h) {
    const out = new Uint8Array(h.length >> 1);
    let n = 0, half = -1;
    for (let i = 0; i < h.length; i++) {
      const c = h.charCodeAt(i), v = c < 128 ? HEX[c] : -1;
      if (v < 0) { if (c === 32 || (c >= 9 && c <= 13)) continue; return null; }
      if (half < 0) half = v; else { out[n++] = (half << 4) | v; half = -1; }
    }
    return out.subarray(0, n);
  }
  /** An element's text, unpacked if it is packed and as it stands if it is plain. */
  function unpack(s) {
    if (/^\s*78(01|5e|9c|da)/i.test(s.slice(0, 40))) {
      const b = hexBytes(s);
      if (b) { try { return decode(PDFRawStream.of(FLATE, b)); } catch (e) { if (/too big/.test(e.message)) throw e; } }
    }
    return new TextEncoder().encode(s);
  }
  function unpackText(s) {
    const b = unpack(s);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return latin1(b); }
  }

  // ---- the file ---------------------------------------------------------------------
  /** "9,999924 cm = 50 m" → real millimetres per point (176.39). Null if it is not of that form. */
  function scaleText(s) {
    const MM = { mm: 1, cm: 10, m: 1000, km: 1e6, in: 25.4, '"': 25.4, ft: 304.8, "'": 304.8, "ft' in\"": 304.8, yd: 914.4 };
    const side = q => { const m = /^\s*([\d.,]{1,20})(?:\s*\/\s*(\d{1,6}))?\s*(\D.{0,12}?)\s*$/.exec(q || ''); return m && MM[m[3]] ? (parseFloat(m[1].replace(',', '.')) / (Number(m[2]) || 1)) * MM[m[3]] : 0; };
    const [a, b] = String(s || '').slice(0, 80).split('=').map(side), v = a > 0 && b > 0 ? (b / a) * PT_MM : 0;
    return v > 0.001 && v < 1e7 ? v : null;
  }
  const num = s => { const v = parseFloat(s); return Number.isFinite(v) ? v : 0; };
  /** One part of a tool, unpacked. */
  const readPart = el => ({ type: txt(el, 'Type').split('.').pop().replace(/^Annotation/, ''), x: num(txt(el, 'X')), y: num(txt(el, 'Y')), index: num(txt(el, 'Index')), raw: unpack(txt(el, 'Raw')) });
  /** A number for what is in some bytes. */
  const mark = b => { let n = 0x811c9dc5; for (let i = 0; i < b.length; i++) n = Math.imul(n ^ b[i], 0x01000193); return `${(n >>> 0).toString(36)}-${b.length}`; };
  /**
   * → [{ title, mmPerPt, cut, items: [{ id, mode, parts, resources }] }]: one set for a .btx, any number for a .bpx profile.
   * An item that cannot be unpacked is { broken: true }. `cut` = the file ends before the set does.
   */
  function read(text) {
    if (text.length > MAX_FILE * 1.2) throw new Error('too big');
    spent = 0;
    const sets = find(xmlTree(text.replace(/^\uFEFF/, '')), 'BluebeamRevuToolSet');
    if (!sets.length) throw new Error('not a tool set');
    let count = 0;
    return sets.map(set => ({
      title: unpackText(txt(set, 'Title')), cut: !set.closed, mmPerPt: /^true$/i.test(txt(set, 'DoScale')) ? scaleText(txt(set, 'BaselineScale')) : null,
      items: all(set, 'ToolChestItem').map(el => {
        if (++count > MAX_TOOLS || !el.closed) return { broken: true };       // half a tool may have lost the word that says what it is
        try {
          const kids = all(el, 'Child'), parts = [readPart(el), ...kids.slice(0, MAX_PARTS).map(readPart)], id = txt(el, 'Name').slice(0, 80);
          return {
            // Revu calls every tool that was pasted into a set "CopyItem". Those are told apart by what is in them.
            id: id && id !== 'CopyItem' ? id : `copy-${mark(parts[0].raw)}-${parts.length}`, mode: /^properties$/i.test(txt(el, 'Mode')) ? 'properties' : 'drawing', parts, short: kids.length > MAX_PARTS,
            resources: all(el, 'Resources').map(r => ({ id: unpackText(txt(r, 'ID')), data: unpack(txt(r, 'Data')) })),
          };
        } catch { return { broken: true }; }
      }),
    }));
  }

  // ---- PDF objects ----------------------------------------------------------------------
  /** Swap every /BBObjPtr_XXXX name for the object it stands for. Names with nothing behind them are dropped. */
  function relink(o, refs, depth = 0) {
    if (depth > 60) throw new Error('too deep');
    const fix = v => {
      if (v instanceof PDFName) { const s = v.decodeText(); return s.startsWith(PREFIX) ? refs.get(s.slice(PREFIX.length)) || null : v; }
      relink(v, refs, depth + 1);
      return v;
    };
    if (o instanceof PDFRawStream) relink(o.dict, refs, depth + 1);
    else if (o instanceof PDFDict) for (const [k, v] of o.entries()) { const w = fix(v); if (w === null) o.delete(k); else if (w !== v) o.set(k, w); }
    else if (o instanceof PDFArray) for (let i = o.size() - 1; i >= 0; i--) { const v = o.get(i), w = fix(v); if (w === null) o.remove(i); else if (w !== v) o.set(i, w); }
    return o;
  }
  /** Put a tool's objects into `ctx`. → its parts, back to front, with `dict` filled in. What cannot be read is left out. */
  function realise(item, ctx) {
    const refs = new Map(item.resources.map(r => [r.id, ctx.nextRef()]));
    const parse = b => PDFObjectParser.forBytes(b, ctx).parseObject();
    for (const r of item.resources) { try { ctx.assign(refs.get(r.id), relink(parse(r.data), refs)); } catch { /* a pointer to nothing */ } }
    const parts = [];
    let lost = 0;
    for (const [n, p] of item.parts.entries()) {
      try {
        const dict = relink(parse(p.raw), refs);
        if (!(dict instanceof PDFDict)) throw new Error('not a markup');
        const v = js(dict, ctx), r = v.Rect;
        if (!isNums(r, 4) || r.some(c => Math.abs(c) > 1e6)) throw new Error('no place');
        v.Rect = [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
        parts.push({ ...p, n, dict, v });
      } catch { lost++; }
    }
    return { parts, lost };
  }
  /** The parts from the bottom of the pile up. */
  const pile = parts => parts.slice().sort((a, b) => a.index - b.index || a.n - b.n);

  /** A PDF object as plain JavaScript: names without the slash, strings decoded, refs followed. */
  function js(o, ctx, depth = 0, spare = { n: 1e6 }) {
    if (--spare.n < 0) throw new Error('too detailed');            // an object that holds itself, many times over
    if (o instanceof PDFRef) o = ctx.lookup(o);
    if (o == null || depth > 12) return null;
    if (o instanceof PDFNumber) return o.asNumber();
    if (o instanceof PDFName) return o.decodeText();
    if (o instanceof PDFString || o instanceof PDFHexString) { try { return o.decodeText(); } catch { return ''; } }
    if (o instanceof PDFBool) return o.asBoolean();
    if (o instanceof PDFArray) return o.asArray().map(v => js(v, ctx, depth + 1, spare));
    if (o instanceof PDFRawStream) return { ...js(o.dict, ctx, depth + 1, spare), stream: o };
    if (o instanceof PDFDict) return Object.fromEntries(o.entries().map(([k, v]) => [k.decodeText(), js(v, ctx, depth + 1, spare)]));
    return null;
  }

  // ---- drawing a markup from its properties ------------------------------------------------
  // Items are Redline's own: { d: [['M',x,y]…], stroke, fill, w, join, cap, dash } and { t:'text', s, x, y, size, color },
  // here with y up, in the markup's own coordinates, text by the left end of its baseline and `rot` clockwise.
  // `opacity` is a number below 1 where something is see-through, `blend` is 'multiply' for a highlighter.
  const hex2 = v => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  const colour = c => {
    if (!isNums(c, 1)) return null;
    if (c.length === 4) return `#${[0, 1, 2].map(i => hex2((1 - c[i]) * (1 - c[3]))).join('')}`;
    return c.length >= 3 ? `#${c.slice(0, 3).map(hex2).join('')}` : `#${hex2(c[0]).repeat(3)}`;
  };
  const clear = a => (Number.isFinite(a) && a < 0.999 ? Math.max(0.01, a) : undefined);
  const K = 0.5522847498;
  const ellipse = (x0, y0, x1, y1) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2;
    return [['M', cx + a, cy], ['C', cx + a, cy + b * K, cx + a * K, cy + b, cx, cy + b], ['C', cx - a * K, cy + b, cx - a, cy + b * K, cx - a, cy],
      ['C', cx - a, cy - b * K, cx - a * K, cy - b, cx, cy - b], ['C', cx + a * K, cy - b, cx + a, cy - b * K, cx + a, cy], ['Z']];
  };
  const poly = (pts, closed) => [...pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]), ...(closed ? [['Z']] : [])];
  /** /Curves is [i, inX, inY, outX, outY, …]: the two handles of corner i. */
  function curved(pts, curves, closed) {
    const h = new Map();
    for (let i = 0; i + 4 < curves.length; i += 5) h.set(curves[i], curves.slice(i + 1, i + 5));
    const d = [['M', ...pts[0]]], n = pts.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n, a = h.get(i), b = h.get(j);
      d.push(['C', ...(a ? a.slice(2) : pts[i]), ...(b ? b.slice(0, 2) : pts[j]), ...pts[j]]);
    }
    if (closed) d.push(['Z']);
    return d;
  }
  /** Revu's cloud: N bumps all the way round, their centres on the outline, each running 21.2 degrees past the next. */
  function cloudPath(V, I) {
    let P = V.slice(), area = 0;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; });
    if (area > 0) P = [P[0], ...P.slice(1).reverse()];
    const next = i => P[(i + 1) % P.length], len = P.map((a, i) => Math.hypot(next(i)[0] - a[0], next(i)[1] - a[1])), per = len.reduce((x, y) => x + y, 0);
    if (!(per > 0)) throw new Error('no size');
    const n = Math.max(3, Math.round(per / (7.2 * Math.max(0.1, Math.min(50, Number(I) || 1))))), sp = per / n, r = 0.6 * sp;
    if (n > 2000) throw new Error('too detailed');
    const on = s => { s = ((s % per) + per) % per; let i = 0; while (i < len.length - 1 && s > len[i]) s -= len[i++]; const a = P[i], b = next(i), k = len[i] ? s / len[i] : 0; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    const cross = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], q = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, r * r - (q * q) / 4)); return [(a[0] + b[0]) / 2 - (dy / q) * h, (a[1] + b[1]) / 2 + (dx / q) * h]; };
    const d = [], hook = (21.2 * Math.PI) / 180;
    const arc = (c, a0, a1) => {
      const dir = Math.sign(a1 - a0);
      for (let a = a0; Math.abs(a1 - a) > 1e-9;) {
        const b = Math.abs(a1 - a) > Math.PI / 2 ? a + (dir * Math.PI) / 2 : a1, k = (4 / 3) * Math.tan((b - a) / 4);
        d.push(['C', c[0] + r * (Math.cos(a) - k * Math.sin(a)), c[1] + r * (Math.sin(a) + k * Math.cos(a)), c[0] + r * (Math.cos(b) + k * Math.sin(b)), c[1] + r * (Math.sin(b) - k * Math.cos(b)), c[0] + r * Math.cos(b), c[1] + r * Math.sin(b)]);
        a = b;
      }
    };
    for (let k = 1; k <= n; k++) {
      const c = on(k * sp), a = cross(on((k - 1) * sp), c), b = cross(c, on((k + 1) * sp)), a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
      while (a1 > a0) a1 -= 2 * Math.PI;
      if (k === 1) d.push(['M', ...a]);
      arc(c, a0, a1 - hook); arc(c, a1 - hook, a1);
    }
    return d;
  }
  function head(style, tip, from, w, col, fill) {
    const L = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1, ux = (tip[0] - from[0]) / L, uy = (tip[1] - from[1]) / L, s = Math.min(5 + 4 * w, L * 0.6);
    const p = (a, b) => [tip[0] - ux * a - uy * b, tip[1] - uy * a + ux * b];
    const line = (...q) => poly(q, false);
    switch (style) {
      case 'ClosedArrow': return [{ d: poly([tip, p(7.794 * w, 4.5 * w), p(7.794 * w, -4.5 * w)], true), stroke: col, fill, w, join: 'miter' }];
      case 'OpenArrow': return [{ d: line(p(7.794 * w, 4.5 * w), tip, p(7.794 * w, -4.5 * w)), stroke: col, fill: null, w, join: 'miter' }];
      case 'Slash': return [{ d: line(p(-s * 0.35, s * 0.35), p(s * 0.35, -s * 0.35)), stroke: col, fill: null, w }];
      case 'Butt': return [{ d: line(p(0, s * 0.4), p(0, -s * 0.4)), stroke: col, fill: null, w }];
      case 'Circle': case 'Square': case 'Diamond': {
        const r = s * 0.3, b = [tip[0] - r, tip[1] - r, tip[0] + r, tip[1] + r];
        return [{ d: style === 'Circle' ? ellipse(...b) : style === 'Square' ? poly(corners(b), true) : poly([[tip[0] - r, tip[1]], [tip[0], tip[1] - r], [tip[0] + r, tip[1]], [tip[0], tip[1] + r]], true), stroke: col, fill, w }];
      }
      default: return [];
    }
  }
  const css = s => { const o = {}; for (const kv of String(s || '').slice(0, 4000).split(';')) { const i = kv.indexOf(':'); if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); } return o; };
  const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
  /** Font size, colours and alignment of a text box: DS first, then what the rich text overrides, then DA. */
  function textStyle(v) {
    const ds = css(v.DS), rc = String(v.RC || '').slice(0, 20000), p = /<p[^>]*?style="([^"]*)"/.exec(rc), sp = /<span[^>]*?style="([^"]*)"/.exec(rc), over = { ...ds, ...css(p && p[1]), ...css(sp && sp[1]) };
    const da = /([\d.]+) ([\d.]+) ([\d.]+) rg/.exec(String(v.DA || '').slice(0, 400)), font = String(ds.font || '').slice(0, 200);
    const size = Math.max(0.5, Math.min(2000, parseFloat(over['font-size']) || parseFloat((/([\d.]+)pt/.exec(font) || [])[1]) || 12));
    const face = (/^(.*?)\s+[\d.]+pt/.exec(font) || [0, 'Helvetica'])[1], bold = /\bbold\b/i.test(face) || over['font-weight'] === 'bold', arial = /arial/i.test(face), old = ds.margin == null;
    return {
      size, line: da ? colour(da.slice(1).map(Number)) : '#000000', text: isHex(over.color) ? over.color.toLowerCase() : '#000000', align: over['text-align'] || ['left', 'center', 'right'][v.Q || 0],
      valign: ds['text-valign'] || 'top', lh: parseFloat(over['line-height']) || size * 1.15, face: face.replace(/^((bold|italic) )+/i, ''), bold,
      margin: old ? 4 : parseFloat(ds.margin) || 0,                                // no margin in /DS means 4, not 0
      drop: old ? 1 : arial ? (bold ? 0.737 : 0.762) : 0.776,                      // first baseline = top - (border + 1 + margin + drop x size)
    };
  }
  const widths = {};
  function textWidth(s, size, bold = false) {
    const f = bold ? 'HelveticaBold' : 'Helvetica';
    if (!widths[f]) {
      const emb = PDFLib.StandardFontEmbedder.for(PDFLib.StandardFonts[f]), seen = new Map();
      widths[f] = c => { if (!seen.has(c)) { let w = 0.556; try { w = emb.widthOfTextAtSize(c, 1); } catch { /* not a letter it has */ } seen.set(c, w); } return seen.get(c); };
    }
    let w = 0;
    for (const c of s) w += widths[f](c);
    return w * size;
  }
  const measured = part => part.type.startsWith('Measure');
  const linesOf = s => String(s || '').slice(0, 4000).replace(/\r\n?/g, '\n').split('\n');

  function drawPart(part) {
    const v = part.v, items = [], notes = new Set();
    const st = v.Subtype, it = v.IT || '', rect = v.Rect, bs = v.BS || {};
    const w = Math.max(0, Math.min(500, Number.isFinite(bs.W) ? bs.W : 1)), col = colour(v.C), alpha = clear(v.CA), full = v.CA ?? 1;
    const fillA = clear(v.FillOpacity ?? full), blend = v.BM === 'Multiply' ? 'multiply' : undefined;
    const dash = bs.S === 'D' && isNums(bs.D, 1) && bs.D.some(x => x > 0) ? bs.D.map(Math.abs) : null;
    // A turned box keeps its unturned self in /TempBBox (same centre as /Rect); /Rect is the upright box round the turned shape.
    const turn = st === 'Line' || !Number.isFinite(v.Rotation) ? 0 : (((v.Rotation + 180) % 360) + 360) % 360 - 180;
    const ub = turn && isNums(v.TempBBox, 4) ? v.TempBBox : rect;
    // /RD is room for a leader or a line. A text box without a leader fills its box, whatever /RD says.
    const inner = isNums(v.RD, 4) && (st !== 'FreeText' || isNums(v.CL, 4)) ? [ub[0] + v.RD[0], ub[1] + v.RD[1], ub[2] - v.RD[2], ub[3] - v.RD[3]] : ub;
    // The line runs inside that box: its middle is half its width in from the edge.
    const in2 = Math.max(0, Math.min(w / 2, (inner[2] - inner[0]) * 0.45, (inner[3] - inner[1]) * 0.45)), edge = [inner[0] + in2, inner[1] + in2, inner[2] - in2, inner[3] - in2];
    const fill = colour(v.IC);
    const shape = (d, join = 'miter') => {
      if (v.Pattern) notes.add('hatch');
      else if (fill) items.push({ d, stroke: null, fill, opacity: fillA, blend });
      if (w > 0 && col) items.push({ d, stroke: col, fill: null, w, dash, opacity: alpha, blend, join, cap: dash ? 'butt' : 'round' });
    };
    const dimText = (x, y) => {
      const s = linesOf(v.Contents).filter(Boolean), t = textStyle(v);
      s.forEach((ln, i) => items.push({ t: 'text', s: ln, x: x - textWidth(ln, t.size, t.bold) / 2, y: y + (s.length - 1 - i) * t.lh, size: t.size, color: t.text, bold: t.bold }));
    };
    // It is /BE that makes a cloud, whatever /IT calls it.
    const be = v.BE || {}, bumps = be.S === 'C';
    if (v.LineStyle) notes.add('line style');
    if (bumps && v.Invert === true) notes.add('inwards');
    if (st === 'Square') shape(bumps ? cloudPath(corners(edge), be.I) : poly(corners(edge), true), bumps ? 'round' : 'miter');
    else if (st === 'Circle') { shape(ellipse(...edge)); if (measured(part)) dimText((inner[0] + inner[2]) / 2, (inner[1] + inner[3]) / 2 - 4); }
    else if (st === 'Line') {
      const [a, b] = pairs(isNums(v.L, 4) ? v.L : []), le = Array.isArray(v.LE) ? v.LE : ['None', 'None'];
      if (!b) throw new Error('no line');
      let p = a, q = b;
      if (Number.isFinite(v.LL) && v.LL) {                                          // a dimension stands off by LL, with lines out to it
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, e = v.LL + (v.LLE || 0);
        p = [a[0] + nx * v.LL, a[1] + ny * v.LL]; q = [b[0] + nx * v.LL, b[1] + ny * v.LL];
        items.push({ d: [...poly([a, [a[0] + nx * e, a[1] + ny * e]], false), ...poly([b, [b[0] + nx * e, b[1] + ny * e]], false)], stroke: col, fill: null, w, opacity: alpha });
      }
      items.push({ d: poly([p, q], false), stroke: col, fill: null, w, dash, opacity: alpha, blend, cap: 'butt' });
      items.push(...[...head(le[0], p, q, w, col, fill), ...head(le[1], q, p, w, col, fill)].map(x => ({ ...x, opacity: alpha, blend })));
      if (it === 'LineDimension' && v.Contents) dimText((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 3);
    } else if (st === 'Polygon' || st === 'PolyLine') {
      const pts = pairs(isNums(v.Vertices, 4) ? v.Vertices : []), closed = st === 'Polygon';
      if (pts.length < 2) throw new Error('no corners');
      if (it === 'PolygonRadius' && pts.length > 2) {                               // centre, a point on the rim, and a level point: a circle
        const c = pts[2], r = Math.hypot(pts[1][0] - c[0], pts[1][1] - c[1]);
        shape(ellipse(pts[1][0] - r, pts[1][1] - r, pts[1][0] + r, pts[1][1] + r));
        items.push({ d: poly([pts[1], pts[2]], false), stroke: col, fill: null, w, opacity: alpha });
      } else {
        const bumpy = closed && pts.length > 2 && bumps;
        const d = bumpy ? cloudPath(pts, be.I) : isNums(v.Curves, 5) ? curved(pts, v.Curves, closed) : poly(pts, closed);
        if (closed) shape(d, bumpy ? 'round' : 'miter');
        else items.push({ d, stroke: col, fill: null, w, dash, opacity: alpha, blend, join: 'round', cap: dash ? 'butt' : 'round' });
        if (Array.isArray(v.LE) && !closed) items.push(...[...head(v.LE[0], pts[0], pts[1], w, col, fill), ...head(v.LE[1], pts[pts.length - 1], pts[pts.length - 2], w, col, fill)].map(x => ({ ...x, opacity: alpha, blend })));
      }
      if (measured(part) && !/SketchToScale|PolygonCount/.test(it)) { const b = boxOf(pts); dimText((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); }
    } else if (st === 'Ink') {
      const d = [];
      for (const s of Array.isArray(v.InkList) ? v.InkList : []) if (isNums(s, 4)) d.push(...poly(pairs(s), false));
      if (d.length) items.push({ d, stroke: col, fill: null, w, opacity: alpha, blend, join: 'round', cap: 'round' });
    } else if (st === 'FreeText') {
      const t = textStyle(v), bg = colour(v.C), le = Array.isArray(v.LE) ? v.LE[0] : v.LE;
      let d = poly(corners(edge), true);
      if (v.Shape === 'Triangle') {                                                 // equal sides, its inner circle around the text box
        const cx = (inner[0] + inner[2]) / 2, cy = (inner[1] + inner[3]) / 2, r = Math.hypot(inner[2] - inner[0], inner[3] - inner[1]) / 2;
        d = poly([[cx - r * Math.sqrt(3), cy - r], [cx + r * Math.sqrt(3), cy - r], [cx, cy + 2 * r]], true);
      } else if (v.Shape === 'Circle') d = ellipse(...edge); else if (v.Shape) notes.add('outline');
      if (isNums(v.CL, 4)) {
        const cl = pairs(v.CL), lw = Math.max(w, 1);
        items.push({ d: poly(cl, false), stroke: t.line, fill: null, w: lw, dash, opacity: alpha });
        items.push(...head(le || 'None', cl[0], cl[1], lw, t.line, t.line).map(x => ({ ...x, opacity: alpha })));
      }
      if (bg) items.push({ d, stroke: null, fill: bg, opacity: fillA });
      if (w > 0) items.push({ d, stroke: t.line, fill: null, w, dash, opacity: alpha, join: 'miter' });
      const pad = w + t.margin + 1, room = inner[2] - inner[0] - 2 * pad, lines = [], wide = s => textWidth(s, t.size, t.bold);
      if (String(v.Contents || '').trim()) for (const para of linesOf(v.Contents)) {
        let cur = '';
        for (const wd of para.split(' ')) { const c = cur ? `${cur} ${wd}` : wd; if (cur && wide(c) > room + 0.02) { lines.push(cur); cur = wd; } else cur = c; }
        lines.push(cur);
      }
      const span = (lines.length - 1) * t.lh, first = t.valign === 'middle' ? (inner[1] + inner[3] + span) / 2 - 0.345 * t.size : t.valign === 'bottom' ? inner[1] + pad + span + (1.15 - t.drop) * t.size : inner[3] - pad - t.drop * t.size;
      lines.forEach((s, i) => {
        const tw = wide(s), x = t.align === 'center' ? (inner[0] + inner[2] - tw) / 2 : t.align === 'right' ? inner[2] - pad - tw : inner[0] + pad;
        if (s.trim()) items.push({ t: 'text', s, x, y: first - i * t.lh, size: t.size, color: t.text, opacity: alpha, bold: t.bold });
      });
    } else throw new Error('nothing to draw');
    // A turned markup keeps its unturned points, centred on /Rect; /Rotation is degrees clockwise (Line points come ready turned).
    if (!turn) return { items, notes: [...notes] };
    const a = (-turn * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), cx = (rect[0] + rect[2]) / 2, cy = (rect[1] + rect[3]) / 2;
    for (const q of items) if (q.t === 'text') q.rot = turn;
    return { items: mapItems(items, (x, y) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c], 1), notes: [...notes] };
  }

  // ---- reading an appearance stream as line work ------------------------------------------------
  const ends = d => d.filter(c => c.length > 1).map(c => [c[c.length - 2], c[c.length - 1]]);
  /** Is a point inside a polygon (even-odd), or no further than `tol` from its edge? */
  function within([x, y], shape, tol) {
    let inside = false;
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const [ax, ay] = shape[j], [bx, by] = shape[i], dx = bx - ax, dy = by - ay;
      if (by > y !== ay > y && x < ax + (dx * (y - ay)) / dy) inside = !inside;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= tol) return true;
    }
    return inside;
  }
  const cp1252 = new TextDecoder('windows-1252');
  const DIGITS = 'zero one two three four five six seven eight nine'.split(' ');
  /** Do these bytes stand for other letters in this font than they usually do? Fonts cut down to the letters in use are often numbered afresh. */
  function renumbered(font, name, bytes) {
    const enc = font.Encoding, odd = c => c > 126 || c < 32;
    if (!enc) return /^[A-Z]{6}\+/.test(name) || bytes.some(odd);
    if (typeof enc === 'string') return enc !== 'WinAnsiEncoding' && bytes.some(odd);
    if (enc.BaseEncoding !== 'WinAnsiEncoding' && bytes.some(odd)) return true;
    const to = new Map();
    let code = 0;
    for (const x of Array.isArray(enc.Differences) ? enc.Differences : []) if (typeof x === 'number') code = x; else to.set(code++, String(x));
    return bytes.some(c => {
      const n = to.get(c), usual = cp1252.decode(new Uint8Array([c]));
      if (n === undefined) return false;
      return /^[A-Za-z]$/.test(n) ? n !== usual : DIGITS.includes(n) ? String(DIGITS.indexOf(n)) !== usual : /[A-Za-z0-9]/.test(usual);
    });
  }
  /** Colours that are plain numbers of grey, RGB or CMYK. Inks with a name, tables and Lab have to be worked out: that takes a picture. */
  const plainSpace = v => (typeof v === 'string' ? /^(Device(Gray|RGB|CMYK)|Cal(Gray|RGB)|G|RGB|CMYK|Pattern)$/.test(v) : Array.isArray(v) && /^(ICCBased|CalGray|CalRGB|DeviceGray|DeviceRGB|DeviceCMYK|Pattern)$/.test(v[0]));
  /** → { items, why }: `why` lists what line work cannot say. Empty = the line work is the whole picture. */
  function formItems(stream, ctx) {
    const items = [], why = new Set();
    let steps = 0, sums = 0;
    // Each object is turned over once, however often it is named: a little file can name a big one a hundred thousand times.
    const known = new Map(), spare = { n: 1e6 }, plainOf = o => { if (!known.has(o)) known.set(o, js(o, ctx, 0, spare)); return known.get(o); };
    const look = (d, k) => { const v = d instanceof PDFDict ? d.get(N(k)) : null; return v instanceof PDFRef ? ctx.lookup(v) : v || null; };
    function run(s, M, res0, g0, depth) {
      const mtx = plainOf(look(s.dict, 'Matrix'));
      M = mul(M, isNums(mtx, 6) ? mtx : [1, 0, 0, 1, 0, 0]);
      const res = look(s.dict, 'Resources') || res0, bytes = decode(s);
      let g = { ...g0, M }, d = [], cur = [0, 0], clip = false, tm = [1, 0, 0, 1, 0, 0], tl = tm;
      const stack = [], spaces = new Map(), pt = (x, y) => at(g.M, x, y);
      const oddSpace = v => {
        const k = String(v && v.value);
        if (!spaces.has(k)) spaces.set(k, !plainSpace(k) && !plainSpace(plainOf(look(look(res, 'ColorSpace'), k))));
        return spaces.get(k);
      };
      const paint = (fill, stroke, eo) => {
        const sc = Math.sqrt(Math.abs(g.M[0] * g.M[3] - g.M[1] * g.M[2])) || 1;
        if (clip) { if (d.length) g.clips = [...g.clips, ends(d)]; clip = false; }
        if (d.length && (fill || stroke)) {
          // A clip cannot travel with line work: what lies wholly outside is dropped, what is cut across needs a picture.
          const pts = ends(d);
          sums += g.clips.reduce((n, c) => n + c.length, 0) * pts.length;
          if (sums > 2e7) throw new Error('too detailed');
          const out = g.clips.map(c => pts.filter(p => !within(p, c, Math.max(0.5, (g.w * sc) / 2 + 0.1))).length);
          if (out.some(k => k === pts.length)) { d = []; return; }
          if (out.some(k => k > 0)) why.add('clip');
          if ((g.pattern && fill) || (g.linePattern && stroke)) why.add('hatch');
          if ((g.oddFill && fill) || (g.oddLine && stroke)) why.add('colour');
          const line = { w: Math.max(g.w * sc, 0.1), join: ['miter', 'round', 'bevel'][g.j] || 'miter', cap: ['butt', 'round', 'square'][g.J] || 'butt', dash: g.dash && g.dash.some(v => v > 0) ? g.dash.map(v => Math.abs(v) * sc) : null };
          const f = fill && { d, stroke: null, fill: g.fc, opacity: clear(g.ca), blend: g.blend, eo: eo ? 1 : 0 }, l = stroke && { d, stroke: g.sc, fill: null, opacity: clear(g.CA), blend: g.blend, ...line };
          if (f && l && !f.opacity && !l.opacity && !g.blend) items.push({ ...l, fill: g.fc, eo: f.eo });
          else items.push(...[f, l].filter(Boolean));
        }
        d = [];
      };
      if (/(^|\s)BI\s[\s\S]{0,4000}?\sID\s/.test(latin1(bytes.subarray(0, 4e6)))) why.add('image');       // parseContentStream skips these without a word
      for (const { name, args } of parseContentStream(bytes)) {
        if (++steps > MAX_STEPS) throw new Error('too detailed');
        const a = args.filter(x => typeof x === 'number'), of = k => look(look(res, k), args[0] && args[0].value);
        switch (name) {
          case 'q': if (stack.length < 200) stack.push({ ...g }); break;
          case 'Q': if (stack.length) g = stack.pop(); break;
          case 'cm': if (a.length === 6) g.M = mul(g.M, a); break;
          case 'w': g.w = Math.abs(a[0]) || 0; break;
          case 'J': g.J = a[0]; break;
          case 'j': g.j = a[0]; break;
          case 'd': g.dash = isNums(args[0], 1) ? args[0] : null; break;
          case 'RG': case 'G': case 'K': g.sc = colour(a) || g.sc; g.linePattern = g.oddLine = false; break;
          case 'rg': case 'g': case 'k': g.fc = colour(a) || g.fc; g.pattern = g.oddFill = false; break;
          case 'CS': g.oddLine = oddSpace(args[0]); g.sc = '#000000'; g.linePattern = false; break;
          case 'cs': g.oddFill = oddSpace(args[0]); g.fc = '#000000'; g.pattern = false; break;
          case 'SC': case 'SCN': if (a.length) g.sc = colour(a); g.linePattern = a.length < args.length; break;
          case 'sc': case 'scn': if (a.length) g.fc = colour(a); g.pattern = a.length < args.length; break;       // a name among the numbers is a pattern's
          case 'gs': {
            const gs = plainOf(of('ExtGState')) || {};
            if (Number.isFinite(gs.ca)) g.ca = gs.ca;
            if (Number.isFinite(gs.CA)) g.CA = gs.CA;
            if (Number.isFinite(gs.LW)) g.w = gs.LW;
            if (Number.isFinite(gs.LC)) g.J = gs.LC;
            if (Number.isFinite(gs.LJ)) g.j = gs.LJ;
            if (Array.isArray(gs.D)) g.dash = isNums(gs.D[0], 1) ? gs.D[0] : null;
            if (gs.BM) { const bm = [].concat(gs.BM)[0]; g.blend = bm === 'Multiply' ? 'multiply' : undefined; if (!/^(Multiply|Normal|Compatible)$/.test(bm)) why.add('mask'); }
            if (gs.SMask && gs.SMask !== 'None') why.add('mask');
            break;
          }
          case 'm': cur = a; d.push(['M', ...pt(a[0], a[1])]); break;
          case 'l': cur = a; d.push(['L', ...pt(a[0], a[1])]); break;
          case 'c': d.push(['C', ...pt(a[0], a[1]), ...pt(a[2], a[3]), ...pt(a[4], a[5])]); cur = a.slice(4); break;
          case 'v': d.push(['C', ...pt(cur[0], cur[1]), ...pt(a[0], a[1]), ...pt(a[2], a[3])]); cur = a.slice(2); break;
          case 'y': d.push(['C', ...pt(a[0], a[1]), ...pt(a[2], a[3]), ...pt(a[2], a[3])]); cur = a.slice(2); break;
          case 'h': if (d.length) d.push(['Z']); break;
          case 're': { const [x, y, w, h] = a; d.push(['M', ...pt(x, y)], ['L', ...pt(x + w, y)], ['L', ...pt(x + w, y + h)], ['L', ...pt(x, y + h)], ['Z']); cur = [x, y]; break; }
          case 'S': paint(0, 1); break;
          case 's': d.push(['Z']); paint(0, 1); break;
          case 'f': case 'F': paint(1, 0); break;
          case 'f*': paint(1, 0, 1); break;
          case 'B': paint(1, 1); break;
          case 'B*': paint(1, 1, 1); break;
          case 'b': d.push(['Z']); paint(1, 1); break;
          case 'b*': d.push(['Z']); paint(1, 1, 1); break;
          case 'W': case 'W*': clip = true; break;
          case 'n': paint(0, 0); break;
          case 'BT': tm = tl = [1, 0, 0, 1, 0, 0]; break;
          case 'Tf': g.font = of('Font'); g.fs = a[a.length - 1] || 0; break;
          case 'TL': g.tl = a[0]; break;
          case 'Tm': if (a.length === 6) tm = tl = a; break;
          case 'Td': tm = tl = mul(tl, [1, 0, 0, 1, a[0], a[1]]); break;
          case 'TD': g.tl = -a[1]; tm = tl = mul(tl, [1, 0, 0, 1, a[0], a[1]]); break;
          case 'T*': tm = tl = mul(tl, [1, 0, 0, 1, 0, -(g.tl || 0)]); break;
          case 'Tr': g.tr = a[0]; break;
          case 'Tc': g.tc = a[0] || 0; break;
          case 'Tw': g.tw = a[0] || 0; break;
          case 'Tz': g.tz = Number.isFinite(a[0]) ? a[0] / 100 : 1; break;
          case 'Ts': g.ts = a[0] || 0; break;
          case 'Tj': case 'TJ': case "'": case '"': {
            const font = plainOf(g.font || null) || {}, base = String(font.BaseFont || '');
            if (name === '"') { g.tw = a[0] || 0; g.tc = a[1] || 0; }
            if (name === "'" || name === '"') tm = tl = mul(tl, [1, 0, 0, 1, 0, -(g.tl || 0)]);
            if (g.tr >= 4) why.add('clip');                                         // letters that cut out what is drawn after them
            if (g.tr === 3 || g.tr === 7) break;
            if (g.tr) why.add('font');                                              // drawn as an outline
            // Narrow, black and light cuts are not as wide as the letters Redline has.
            if (!g.font || /^Type[03]$/.test(font.Subtype) || !/helv|arial/i.test(base) || /narrow|cond|black|round|exten|light|thin|-(bd)?cn/i.test(base)) { why.add('font'); break; }
            if (g.pattern) why.add('hatch');
            if (g.oddFill) why.add('colour');
            const bold = /bold/i.test(base), fs = g.fs, stretch = g.tz ?? 1;
            // The words, and how far along each starts: a gap in a TJ is often all there is to show a space.
            const runs = [];
            let x = 0;
            for (const q of name === '"' ? args.slice(2) : args.flat()) {
              if (typeof q === 'number') { x -= (q * fs) / 1000; continue; }
              if (!q || !q.bytes) continue;
              const s = cp1252.decode(q.bytes), last = runs[runs.length - 1], w = textWidth(s, fs, bold), room = (g.tc || 0) * s.length + (g.tw || 0) * (s.split(' ').length - 1);
              if (renumbered(font, base, [...q.bytes]) || Math.abs(room) > 0.3 * Math.abs(fs)) why.add('font');       // other letters, or letters set apart
              if (last && Math.abs(last.x + textWidth(last.s, fs, bold) - x) < 0.1 * Math.abs(fs)) last.s += s; else runs.push({ s, x });
              x += w + room;
            }
            for (const r of runs) {
              const T = mul(mul(g.M, tm), [stretch, 0, 0, 1, r.x * stretch, g.ts || 0]), size = fs * Math.hypot(T[2], T[3]), rot = r3((-Math.atan2(T[1], T[0]) * 180) / Math.PI);
              if (T[0] * T[3] - T[1] * T[2] <= 0 || Math.abs(Math.hypot(T[0], T[1]) / Math.hypot(T[2], T[3]) - 1) > 0.02) why.add('font');       // mirrored or stretched
              if (!r.s.trim() || !(size > 0)) continue;
              // Words that run out of the box they were typed in are cut off there.
              const long = textWidth(r.s, fs, bold), marks = [0, 0.5, 1].map(f => at(T, long * f, fs * 0.35)), out = g.clips.map(c => marks.filter(p => !within(p, c, size * 0.4)).length);
              if (out.some(n => n === marks.length)) continue;
              if (out.some(n => n > 0)) why.add('clip');
              items.push({ t: 'text', s: r.s, x: T[4], y: T[5], size, color: g.fc, opacity: clear(g.ca), bold, rot: Math.abs(rot) > 0.05 ? rot : 0 });
            }
            tm = mul(tm, [1, 0, 0, 1, x * stretch, 0]);
            break;
          }
          case 'Do': {
            const o = of('XObject');
            if (!(o instanceof PDFRawStream)) break;
            if (plainOf(look(o.dict, 'Subtype')) === 'Image') why.add('image'); else if (depth < 12) run(o, g.M, res, { ...g }, depth + 1);
            break;
          }
          case 'sh': why.add('mask'); break;
          default: break;                                                            // marked content and the like: nothing to draw
        }
      }
    }
    run(stream, [1, 0, 0, 1, 0, 0], null, { w: 1, J: 0, j: 0, sc: '#000000', fc: '#000000', ca: 1, CA: 1, dash: null, clips: [] }, 0);
    return { items, why: [...why] };
  }

  /** The markup's own picture, if it carries one: { stream, map } with map taking the stream's space onto /Rect. */
  function appearance(dict, rect, ctx) {
    let ap = dict.get(N('AP'));
    if (ap instanceof PDFRef) ap = ctx.lookup(ap);
    let n = ap instanceof PDFDict ? ap.get(N('N')) : null;
    if (n instanceof PDFRef) n = ctx.lookup(n);
    if (!(n instanceof PDFRawStream)) return null;
    const v = js(n.dict, ctx), M = isNums(v.Matrix, 6) ? v.Matrix : [1, 0, 0, 1, 0, 0];
    if (!isNums(v.BBox, 4)) return null;
    const b = boxOf(corners(v.BBox).map(p => at(M, ...p)));
    const sx = b[2] > b[0] ? (rect[2] - rect[0]) / (b[2] - b[0]) : 1, sy = b[3] > b[1] ? (rect[3] - rect[1]) / (b[3] - b[1]) : 1;
    return { stream: n, map: [sx, 0, 0, sy, rect[0] - b[0] * sx, rect[1] - b[1] * sy] };
  }
  const stampFile = (part, ctx) => { let f = part.dict.get(N('TmpBRXStream')); if (f instanceof PDFRef) f = ctx.lookup(f); return f instanceof PDFRawStream ? f : null; };
  const hasPicture = (part, ctx) => !!(appearance(part.dict, part.v.Rect, ctx) || stampFile(part, ctx));

  /** The box round all the parts when the tool is put down with its anchor at 0,0. */
  function boxRound(parts) {
    const b = boxOf(parts.flatMap(({ v: { Rect: r }, x, y }) => [[r[0] - x, r[1] - y], [r[2] - x, r[3] - y]]));
    if (!b.every(Number.isFinite) || b[2] - b[0] > MAX_SIDE || b[3] - b[1] > MAX_SIDE) throw new Error('size');
    return b;
  }

  /** A tool as line work: { w, h, items } with y down and text by its middle, and `why` it needs a picture instead (empty = it does not). */
  function lineWork(parts, ctx) {
    const box = boxRound(parts), w = box[2] - box[0], h = box[3] - box[1], out = [], why = new Set(), notes = new Set();
    for (const p of pile(parts)) {
      const ap = appearance(p.dict, p.v.Rect, ctx);
      let items;
      if (ap) {
        let f;
        try { f = formItems(ap.stream, ctx); } catch (e) { why.add(/detailed/.test(e.message) ? 'detail' : 'damaged'); continue; }
        items = mapItems(f.items, (x, y) => at(ap.map, x, y), Math.sqrt(Math.abs(ap.map[0] * ap.map[3])));
        for (const x of f.why) why.add(x);
      } else if (stampFile(p, ctx)) { why.add('stamp'); continue; } else {
        let dr;
        try { dr = drawPart(p); } catch (e) { if (/detailed/.test(e.message)) why.add('detail'); else notes.add('piece'); continue; }
        items = dr.items;
        for (const x of dr.notes) if (x === 'hatch') why.add(x); else notes.add(x);
      }
      for (const it of mapItems(items, (x, y) => [x - p.x - box[0], h - (y - p.y - box[1])], 1)) {
        if (it.t === 'text') {
          // From the left end of its baseline to its middle.
          const a = ((it.rot || 0) * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), dx = textWidth(it.s, it.size, it.bold) / 2, dy = -it.size * 0.36;
          out.push({ t: 'text', s: it.s, x: r3(it.x + dx * c - dy * n), y: r3(it.y + dx * n + dy * c), size: r3(it.size), color: it.color || '#000000', ...(it.bold ? { bold: true } : {}), ...(it.rot ? { rot: it.rot } : {}), ...(it.opacity ? { opacity: it.opacity } : {}) });
        } else if (it.d.length && (it.stroke || it.fill)) {
          out.push({
            d: it.d.map(c => c.map((v, i) => (i ? r3(v) : v))), stroke: it.stroke || null, fill: it.fill || null, w: r3(it.w || 0.5) || 0.1, join: it.join || 'round', cap: it.cap || 'round', eo: it.eo || 0,
            dash: it.dash ? it.dash.map(r3) : null, ...(it.opacity ? { opacity: it.opacity } : {}), ...(it.blend ? { blend: it.blend } : {}),
          });
        }
      }
      if (out.length > MAX_PIECES) { why.add('detail'); break; }
    }
    if (out.some(it => (it.t === 'text' ? ![it.x, it.y, it.size].every(Number.isFinite) : it.d.some(c => c.slice(1).some(v => !Number.isFinite(v)))))) throw new Error('size');
    return { w, h, items: out, why: [...why], notes: [...notes] };
  }
  /** The same without the blank margin Revu leaves round a markup's box. */
  function trim(vec) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    const grow = (x, y, m = 0) => { b = [Math.min(b[0], x - m), Math.min(b[1], y - m), Math.max(b[2], x + m), Math.max(b[3], y + m)]; };
    for (const it of vec.items) {
      if (it.t === 'text') {
        const w = textWidth(it.s, it.size, it.bold) / 2, hh = it.size / 2, a = ((it.rot || 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
        grow(it.x - w * c - hh * n, it.y - w * n - hh * c); grow(it.x + w * c + hh * n, it.y + w * n + hh * c);
      } else for (const c of it.d) for (let i = 1; i < c.length; i += 2) grow(c[i], c[i + 1], it.stroke ? it.w / 2 : 0);
    }
    if (!(b[2] > b[0]) || !(b[3] > b[1])) return vec;
    return { ...vec, w: r3(b[2] - b[0]), h: r3(b[3] - b[1]), items: mapItems(vec.items, (x, y) => [r3(x - b[0]), r3(y - b[1])], 1) };
  }

  // ---- a tool as a one-page PDF, for the few that need a picture ------------------------------------
  /** A stamp that only has its source inside, a whole one-page PDF: the stamp is the page's art box. */
  async function stampForm(part, file, doc) {
    const src = await PDFDocument.load(decode(file)), page = src.getPage(0), c = src.context, a = page.getArtBox();
    const res = page.node.normalizedEntries().Resources, forms = res.lookupMaybe(N('XObject'), PDFDict) || c.obj({});
    res.set(N('XObject'), forms);
    let s = '';
    const annots = page.node.Annots();
    for (const [i, an] of (annots ? annots.asArray() : []).map(x => c.lookup(x)).entries()) {
      const r = an instanceof PDFDict ? js(an.get(N('Rect')), c) : null, ap = isNums(r, 4) ? appearance(an, r, c) : null;
      if (!ap) continue;
      forms.set(N(`BtxA${i}`), c.register(ap.stream));
      s += `q ${ap.map.map(n5).join(' ')} cm /BtxA${i} Do Q\n`;
    }
    page.node.delete(N('Annots'));
    page.node.addContentStream(c.register(c.flateStream(s || ' ')));
    const em = await doc.embedPage(page, { left: a.x, bottom: a.y, right: a.x + a.width, top: a.y + a.height });
    await em.embed();
    const r = part.v.Rect;
    return { ref: em.ref, map: [(r[2] - r[0]) / a.width, 0, 0, (r[3] - r[1]) / a.height, r[0], r[1]] };
  }
  const turnOps = deg => { const a = (-(deg || 0) * Math.PI) / 180; return [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)].map(n5).join(' '); };
  /** Items (y up) as the operators of a content stream. */
  function ops(items, doc, resources, hatch) {
    const ctx = doc.context, rg = c => [1, 3, 5].map(i => n5(parseInt(c.slice(i, i + 2), 16) / 255)).join(' '), emb = PDFLib.StandardFontEmbedder.for(PDFLib.StandardFonts.Helvetica);
    const letters = new Set(emb.encoding.supportedCodePoints), hexOf = s => String(emb.encodeText([...s].map(c => (letters.has(c.codePointAt(0)) ? c : '?')).join('')));
    let s = '';
    for (const it of items) {
      s += 'q\n';
      if (it.opacity || it.blend) { const a = it.opacity || 1, k = `GS${Math.round(a * 1000)}${it.blend ? 'M' : ''}`; resources.ExtGState[k] = ctx.obj({ Type: 'ExtGState', CA: a, ca: a, ...(it.blend ? { BM: 'Multiply' } : {}) }); s += `/${k} gs\n`; }
      if (it.t === 'text') { s += `BT /${it.bold ? 'HelvB' : 'Helv'} ${n5(it.size)} Tf ${rg(it.color || '#000000')} rg ${turnOps(it.rot)} ${n5(it.x)} ${n5(it.y)} Tm ${hexOf(it.s)} Tj ET\nQ\n`; continue; }
      const pattern = it.fill === 'hatch' && hatch;
      if (pattern) { const k = `P${Object.keys(resources.Pattern).length}`; resources.Pattern[k] = ctx.register(hatch); s += `/Pattern cs /${k} scn\n`; }
      if (it.stroke) s += `${rg(it.stroke)} RG ${n5(it.w)} w ${{ butt: 0, round: 1, square: 2 }[it.cap || 'round']} J ${{ miter: 0, round: 1, bevel: 2 }[it.join || 'round']} j\n`;
      if (it.stroke && it.dash) s += `[${it.dash.map(n5).join(' ')}] 0 d\n`;
      if (it.fill && !pattern) s += `${rg(it.fill)} rg\n`;
      for (const c of it.d) s += c[0] === 'Z' ? 'h\n' : `${c.slice(1).map(n5).join(' ')} ${{ M: 'm', L: 'l', C: 'c' }[c[0]]}\n`;
      s += `${it.fill && it.stroke ? 'B' : it.fill ? 'f' : 'S'}${it.eo && it.fill ? '*' : ''}\nQ\n`;
    }
    return s;
  }
  /** One tool as a PDF of one page, exactly as big as the tool: { bytes, w, h }. */
  async function page(item) {
    const doc = await PDFDocument.create(), ctx = doc.context, { parts } = realise(item, ctx), box = boxRound(parts);
    const w = Math.max(box[2] - box[0], 0.1), h = Math.max(box[3] - box[1], 0.1), sheet = doc.addPage([w, h]);
    const helv = f => ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: f, Encoding: 'WinAnsiEncoding' });
    const resources = { ExtGState: {}, XObject: {}, Pattern: {}, Font: { Helv: helv('Helvetica'), HelvB: helv('Helvetica-Bold') } };
    let s = '';
    const put = (map, ref) => { const k = `Fm${Object.keys(resources.XObject).length}`; resources.XObject[k] = ref; s += `q\n${map.map(n5).join(' ')} cm\n/${k} Do\nQ\n`; };
    for (const p of pile(parts)) {
      const to = [1, 0, 0, 1, -p.x - box[0], -p.y - box[1]], ap = appearance(p.dict, p.v.Rect, ctx), file = ap ? null : stampFile(p, ctx);
      if (ap) { ap.stream.dict.set(N('Type'), N('XObject')); put(mul(to, ap.map), ctx.register(ap.stream)); } else if (file) { const f = await stampForm(p, file, doc); put(mul(to, f.map), f.ref); } else {
        const hatch = p.v.Pattern && p.v.Pattern.stream;
        let items;
        try { items = drawPart(hatch ? { ...p, v: { ...p.v, Pattern: null, IC: [1, 1, 1] } } : p).items; } catch { continue; }
        if (hatch) items = items.map(it => (it.t !== 'text' && it.fill ? { ...it, fill: 'hatch' } : it));
        s += ops(mapItems(items, (x, y) => at(to, x, y), 1), doc, resources, hatch);
      }
    }
    for (const k of Object.keys(resources)) if (!Object.keys(resources[k]).length) delete resources[k];
    sheet.node.set(N('Contents'), ctx.register(ctx.flateStream(s)));
    sheet.node.set(N('Resources'), ctx.obj(resources));
    return { bytes: await doc.save(), w, h };
  }

  // ---- the look of a tool ------------------------------------------------------------------------------
  const UNIT_MM = { mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, ft: 304.8, "'": 304.8, "ft' in\"": 304.8, yd: 914.4 };
  /** Real millimetres to a drawn point, for a part that was drawn to scale. */
  const scaleOfPart = v => { const x = /SketchToScale$/.test(v.IT || '') && v.Measure && Array.isArray(v.Measure.X) && v.Measure.X[0]; const s = x && x.C > 0 && UNIT_MM[x.U] ? x.C * UNIT_MM[x.U] : 0; return s > 0.001 && s < 1e7 ? s : null; };
  const COUNT_STYLES = ['Checkmark', 'Circle', 'Diamond', 'Square', 'Triangle'];
  const DASHED = ['2 2', '3 3', '4 4', '4 3 2 3', '4 3 16 3', '8 4 4 4'];
  /** What the tool draws, by Revu's own name for the part and by the markup itself. */
  function kindOf(p) {
    const v = p.v, it = v.IT || '';
    if (it === 'PolygonCount' || p.type === 'MeasureCount') return 'count';
    if (/^(Rectangle|Ellipse)SketchToScale$/.test(it)) return 'sketch';
    if (NO_TOOL[p.type] || /PolygonRadius|PolyLineAngle|CircleDimension|CircleArc|SquareImage/.test(it)) return null;
    const plainKind = { Square: 'rect', Circle: 'ellipse', Ink: 'pen', FreeText: 'text' }[v.Subtype];
    if (plainKind) return plainKind;
    if (v.Subtype === 'Line') return it === 'LineDimension' ? 'dim' : 'arrow';
    if (v.Subtype === 'PolyLine') return /PolyLineDimension|Polylength|PolyLineSketchToScale/.test(it) || p.type.startsWith('Measure') ? 'path' : 'polyline';
    if (v.Subtype === 'Polygon') return (!it || it === 'PolygonCloud') && v.BE && v.BE.S === 'C' ? 'cloud' : it === 'PolygonDimension' || it === 'PolygonVolume' || it === 'PolygonSketchToScale' || p.type.startsWith('Measure') ? 'area' : 'polygon';
    return null;
  }
  /**
   * A markup of the plainest geometry with the look of this one, so that readAnnot() has nothing to refuse:
   * what was drawn when the tool was made is only an example. `lost` collects what the look had that Redline cannot draw.
   */
  function example(p, kind, ctx, lost) {
    const d = p.dict.clone(ctx), v = p.v, set = (k, val) => d.set(N(k), ctx.obj(val)), str = s => PDFHexString.fromText(s);
    for (const k of ['Curves', 'Cutouts', 'CutoutsCurves', 'Rotation', 'Shape', 'CLEx', 'BsiCLAux', 'LL', 'LLE', 'LLO', 'RiseDrop', 'Slope', 'Depth', 'IRT', 'AP', 'MeasurementTypes']) d.delete(N(k));
    if (d.has(N('Pattern'))) { d.delete(N('Pattern')); lost.add('its hatch'); }
    if (d.has(N('LineStyle'))) { d.delete(N('LineStyle')); lost.add('its line type'); }
    if (kind === 'text' && v.Shape) lost.add('the outline round its words');
    if (kind === 'cloud' && v.Invert === true) lost.add(PLAINER.inwards);
    const bs = v.BS || {}, open = ['dim', 'path', 'arrow', 'polyline', 'pen'].includes(kind);
    const known = bs.S !== 'D' || DASHED.includes((isNums(bs.D, 1) ? bs.D : []).join(' '));
    if (!known || (kind === 'cloud' && bs.S === 'D')) lost.add('its dashes');
    set('BS', { W: Number.isFinite(bs.W) && (bs.W > 0 || !open) ? Math.max(0, Math.min(200, bs.W)) : 1, ...(bs.S === 'D' ? { S: 'D', D: known ? bs.D : [4, 4] } : { S: 'S' }) });
    if (['dim', 'path', 'area'].includes(kind)) set('Measure', { Type: 'Measure', X: [{ U: str('m'), C: 0.0254 / 72 }] });
    if (kind === 'dim' || kind === 'arrow') {
      set('L', [0, 0, 60, 0]);
      const le = Array.isArray(v.LE) ? v.LE : [], first = le[0] && le[0] !== 'None', last = le[1] && le[1] !== 'None';
      if (first && last && kind === 'arrow') lost.add('one of its two arrowheads');
      set('LE', first && last ? ['None', le[1]].map(N) : [first ? le[0] : 'None', last ? le[1] : 'None'].map(s => N(['None', 'OpenArrow', 'ClosedArrow', 'Circle'].includes(s) ? s : 'ClosedArrow')));
      if (kind === 'arrow') d.delete(N('IT'));
    } else if (kind === 'path' || kind === 'polyline') {
      set('Vertices', [0, 0, 60, 0, 60, 40]);
      if (kind === 'path') { if (v.IT !== 'Polylength') d.set(N('IT'), N('PolyLineDimension')); d.delete(N('LE')); } else {
        const le = Array.isArray(v.LE) ? v.LE : [], tip = [le[1], le[0]].find(x => x && x !== 'None') || 'None';
        if (le[0] && le[0] !== 'None' && le[1] && le[1] !== 'None') lost.add('one of its two arrowheads');
        set('LE', ['None', tip === 'None' || ['OpenArrow', 'ClosedArrow', 'Circle'].includes(tip) ? tip : 'ClosedArrow'].map(N));
        d.delete(N('IT'));
      }
    } else if (kind === 'area' || kind === 'polygon' || kind === 'cloud') {
      set('Vertices', [0, 0, 60, 0, 60, 40, 0, 40]);
      if (kind === 'area') d.set(N('IT'), N('PolygonDimension')); else if (kind === 'polygon') d.delete(N('IT'));
      if (kind === 'cloud' && !(v.BE && v.BE.S === 'C')) set('BE', { S: 'C', I: 1 });
      if (kind === 'polygon') d.delete(N('BE'));
    } else if (kind === 'rect' || kind === 'ellipse') { set('Rect', [0, 0, 900, 600]); d.delete(N('RD')); } else if (kind === 'pen') set('InkList', [[0, 0, 20, 10, 40, 0]]);
    else if (kind === 'text') {
      set('Rect', [0, 0, 5000, 5000]);
      const callout = v.IT === 'FreeTextCallout' || isNums(v.CL, 4);
      if (callout) { set('RD', [100, 0, 0, 0]); set('CL', [0, 0, 50, 2500, 100, 2500]); } else { d.delete(N('RD')); d.delete(N('CL')); }
      d.set(N('Contents'), str('Aa'));
      const seen = new Set([...String(v.RC || '').slice(0, 50000).matchAll(/<span[^>]*?style="([^"]*)"/g)].map(m => m[1]));
      if (seen.size > 1 || !v.RC) d.delete(N('RC'));
    } else if (kind === 'count') {
      if (isNums(v.C, 1)) d.delete(N('IC'));                                         // on counts with a symbol of their own /IC is left over from before
      if (!isNums(v.Vertices, 6)) set('Vertices', [0, 0, 18, 0, 18, 18, 0, 18]);
      if (!COUNT_STYLES.includes(v.CountStyle)) d.set(N('CountStyle'), N('Checkmark'));
      if (!v.CountScale) set('CountScale', 1);
      const label = v.Label || v.TempLabel;
      if (label) d.set(N('Label'), str(String(label).slice(0, 200)));
    }
    return d;
  }
  const FLAT = { V: ([x, y]) => [x, -y], rotation: 0 };
  /** A record's look as { tool, style }: style in the form of app.prefs.tools, sizes in points, the rest under `also`. */
  function styleOfRecord(m) {
    const tool = m.type === 'arrow' && m.head === 'none' ? 'line' : m.type;
    if (!SETS[tool]) return null;
    const style = { k: 1 }, also = {};
    for (const k of SETS[tool]) if (m[k] !== undefined) style[k] = m[k];
    for (const k of ALSO[tool] || USUAL) if (m[k] !== undefined && m[k] !== null) also[k] = m[k];
    if (DULL.test(also.subj || '')) delete also.subj;                           // Revu's own name for the kind of markup says nothing
    if (also.fillOpacity >= 1) delete also.fillOpacity;
    // Whatever the style says nothing about must not come from the user's own settings.
    for (const [k, other] of Object.entries({ fill: null, bold: false, talign: 'left', dash: 'solid', head: 'none', fillOpacity: 1 })) if (SETS[tool].includes(k) && style[k] === undefined) style[k] = other;
    if (tool === 'count' && !style.label) style.label = '';
    if (Object.keys(also).length) style.also = also;
    return { tool, style };
  }

  // ---- names --------------------------------------------------------------------------------------------
  const tidy = (s, n = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\s]+/g, ' ').trim().slice(0, n).trim();
  /** What to call a tool: { name, tag }. The file has no name that a person gave it; this is the order of what comes closest. '' = nothing useful. */
  function nameOf(parts, kind) {
    const words = v => tidy(v.Contents, 30), group = parts.map(p => Array.isArray(p.v.TempGroupNesting) ? tidy(p.v.TempGroupNesting[0]) : '').find(s => s && !DULL.test(s));
    const v = parts[0].v, label = tidy(v.Label || v.TempLabel, 40), subj = tidy(v.Subj);
    if (kind === 'count') return subj && !DULL.test(subj) ? { name: subj, tag: label && label !== subj ? label.slice(0, 16) : '' } : { name: label || 'Count', tag: '' };
    if (group) return { name: group, tag: '' };
    const good = parts.map(p => tidy(p.v.Subj)).find(s => s && !DULL.test(s));
    if (good) return { name: good, tag: '' };
    if (parts.length > 1 || kind === 'symbol') { const t = parts.map(p => (p.v.Subtype === 'FreeText' ? words(p.v) : '')).find(Boolean); if (t) return { name: t, tag: '' }; }
    return { name: '', tag: '' };
  }

  // ---- one tool ---------------------------------------------------------------------------------------------
  const PLAINER = { 'line style': 'its line type', piece: 'a piece that could not be read', hatch: 'its hatch', inwards: 'its bumps turned inwards', outline: 'the outline round its words' };
  /** Is there a colour in it that a person would miss? Greys and black are lines; more than one of them is shading. */
  function coloured(items) {
    const seen = new Set();
    for (const it of items) for (const c of it.t === 'text' ? [it.color] : [it.stroke, it.fill]) if (c && !/^#f{6}$/i.test(c)) seen.add(c.toLowerCase());
    return seen.size > 1 || [...seen].some(c => { const q = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.max(...q) - Math.min(...q) > 40 || Math.min(...q) > 120; });
  }
  /**
   * What a tool becomes: { name, tag, uses: [...], lost: [...] } or { name, why } when it has no place in Redline.
   * uses: { tool, style, vec } picks up a tool with that look (vec = its own symbol, for a count);
   *       { vec, mm, asDrawn } or { picture: true, … } goes down as a symbol, at mm real millimetres to a point if it was drawn to scale.
   */
  function convert(item, set = {}) {
    if (item.broken) return { name: '', why: 'could not be read' };
    const ctx = PDFContext.create(), { parts, lost: missing } = realise(item, ctx);
    if (!parts.length) return { name: '', why: 'could not be read' };
    const one = parts[0], single = item.parts.length === 1, lost = new Set([...(missing ? ['a piece that could not be read'] : []), ...(item.short ? ['some of its pieces, as there are too many'] : [])]);
    const kind = single ? kindOf(one) : null, name = nameOf(parts, kind === 'count' ? 'count' : kind || 'symbol');
    const no = why => ({ ...name, name: name.name || tidy(one.v.Subj), why });
    if (parts.some(p => p.v.BSILegend)) return no('Revu builds its legends from the drawing');
    const stampy = p => p.v.Subtype === 'Stamp' || p.v.IT === 'SquareImage' || (!p.v.Subtype && p.dict.has(N('AP')));
    if (parts.some(p => p.v.Subtype === 'Stamp' && !hasPicture(p, ctx))) return no('its picture is not in the file');

    // A Cloud+ is a cloud and a text box that say they belong together. Its look is all there is to it unless it is a copy with words in it.
    const pair = parts.length === 2 && parts.every(p => p.v.ITEx === 'PolyText') ? [parts.find(p => p.v.Subtype === 'FreeText'), parts.find(p => p.v.Subtype === 'Polygon')] : [];
    const cloudPlus = pair[0] && pair[1] && (item.mode === 'properties' || !tidy(pair[0].v.Contents));
    const lookOnly = single && kind && (item.mode === 'properties' || kind === 'cloud' || one.type === 'MeasureCount');
    if (cloudPlus || lookOnly || (single && kind === 'sketch')) {
      let got = null;
      try {
        if (cloudPlus) {
          const box = example(pair[0], 'text', ctx, lost), cloud = example(pair[1], 'cloud', ctx, lost);
          cloud.set(N('ITEx'), N('PolyText'));
          got = readAnnot(PDFLib, ctx, box, FLAT, () => [cloud]);
        } else if (kind === 'sketch') got = readAnnot(PDFLib, ctx, one.dict, FLAT);
        else got = readAnnot(PDFLib, ctx, example(one, kind, ctx, lost), FLAT);
      } catch (e) { console.warn('the look of a tool could not be read', e && e.message); }
      const m = got && got.m, use = m && m.type !== 'ext' && (kind !== 'sketch' || !m.rot) ? styleOfRecord(m) : null;
      if (use) {
        const uses = [use];
        if (use.tool === 'cloudplus' && pair[0].v.LE === undefined) use.style.head = 'none';
        if (kind === 'count' && !COUNT_STYLES.includes(one.v.CountStyle) && hasPicture(one, ctx)) {
          // Revu puts this picture down for every one counted. Redline counts with a tick, so the picture comes in as a symbol of its own too.
          try { uses.push(symbol([one], ctx, set, lost)); } catch { /* the count is what matters */ }
          if (uses[1] && uses[1].vec) use.vec = uses[1].vec;
        }
        if (kind === 'count' && !COUNT_STYLES.includes(one.v.CountStyle)) lost.add('its own mark, as Redline counts with a tick');
        return { ...name, uses, lost: [...lost] };
      }
      if (kind !== 'sketch') return no('its look could not be read');
    }
    if (single && !kind && !stampy(one)) return no(NO_TOOL[one.type] || (/Radius/.test(one.v.IT) ? NO_TOOL.MeasureRadius : /Angle/.test(one.v.IT) ? NO_TOOL.MeasureAngle : /CircleDimension/.test(one.v.IT) ? NO_TOOL.MeasureDiameter : /Arc/.test(one.v.IT) ? NO_TOOL.Arc : 'Redline has no tool like it'));
    try {
      const s = symbol(parts, ctx, set, lost);
      return s.vec && !s.vec.items.length ? no('there is nothing to see in it') : { ...name, uses: [s], lost: [...lost] };
    } catch (e) { return no(/size/.test(e.message) ? 'its size makes no sense' : 'could not be read'); }
  }
  function symbol(parts, ctx, set, lost) {
    const raw = lineWork(parts, ctx), scales = parts.map(p => ({ mm: scaleOfPart(p.v), r: p.v.Rect })).filter(s => s.mm).sort((a, b) => (b.r[2] - b.r[0]) * (b.r[3] - b.r[1]) - (a.r[2] - a.r[0]) * (a.r[3] - a.r[1]));
    const mm = scales.length ? scales[0].mm : set.mmPerPt || undefined;
    for (const n of raw.notes) lost.add(PLAINER[n] || n);
    if (raw.why.length) return { picture: true, w: raw.w, h: raw.h, mm, asDrawn: true, why: raw.why };
    const { w, h, items } = trim(raw);
    return { vec: { w, h, items }, w, h, mm, asDrawn: coloured(items) };
  }

  return { read, convert, page, textWidth, tidy };
}

/** A small picture of what a tool will draw, as line work on a 60 x 46 tile. */
export function sample(use, font) {
  const { tool, style: s } = use, W = 60, H = 46, k = 0.75;
  if (use.vec) return use.vec;
  const width = s.width === 0 ? 0 : Math.max(1, Math.min(2.6, s.width || 1)), size = 13;
  const m = {
    ...s, ...(s.also || {}), id: 'x', page: 0, type: tool, k, width, bump: undefined, subj: undefined, fontSize: size, pad: undefined, drop: undefined, valign: undefined, lead: undefined, boxWidth: undefined, head: s.head,
    dash: s.dash && s.dash !== 'solid' ? s.dash : undefined, tag: false, mpp: 0.0254 / 72,
  };
  const box = { x: 5, y: 7, w: 50, h: 32 };
  if (tool === 'cloud' || tool === 'rect' || tool === 'ellipse') m.rect = box;
  else if (tool === 'cloudplus') Object.assign(m, { type: 'cloud', rect: { x: 4, y: 4, w: 40, h: 26 } });
  else if (tool === 'arrow' || tool === 'line' || tool === 'dim') Object.assign(m, { type: 'arrow', head: tool === 'arrow' ? s.head : 'none', p1: { x: 8, y: tool === 'dim' ? 23 : 38 }, p2: { x: 52, y: tool === 'dim' ? 23 : 8 } });
  else if (tool === 'polyline' || tool === 'path') Object.assign(m, { type: 'polyline', head: s.head || 'none', pts: [[6, 36], [22, 12], [38, 30], [54, 10]] });
  else if (tool === 'polygon' || tool === 'area') Object.assign(m, { type: 'polygon', pts: [[8, 12], [36, 7], [54, 22], [44, 40], [12, 38]], ...(tool === 'area' ? { fill: s.fill || s.color } : {}) });
  else if (tool === 'pen') m.pts = Array.from({ length: 25 }, (_, i) => [6 + i * 2, 23 - 12 * Math.sin(i / 3.6)]);
  else if (tool === 'hl') Object.assign(m, { pts: [[6, 23], [54, 23]], width: 12 });
  else if (tool === 'text' || tool === 'callout') Object.assign(m, { text: 'Text', tip: { x: 5, y: 41 }, box: { align: 'l', ax: tool === 'text' ? 11 : 20, ay: tool === 'text' ? 23 : 15, w: null } });
  else if (tool === 'sketch') {
    const r = Math.min(46 / s.mm.w, 34 / s.mm.h), w = Math.max(4, s.mm.w * r), h = Math.max(4, s.mm.h * r);
    Object.assign(m, { type: s.shape === 'ellipse' ? 'ellipse' : 'rect', rect: { x: (W - w) / 2, y: (H - h) / 2, w, h } });
  } else if (tool === 'count') {
    const symbol = { circle: circlePath(30, 23, 14), diamond: [['M', 46, 23], ['L', 30, 39], ['L', 14, 23], ['L', 30, 7], ['Z']], square: [['M', 17, 10], ['L', 43, 10], ['L', 43, 36], ['L', 17, 36], ['Z']], triangle: [['M', 30, 8], ['L', 46, 37], ['L', 14, 37], ['Z']] }[s.also && s.also.tick];
    if (symbol) return { w: W, h: H, items: [{ d: symbol, stroke: null, fill: s.color, w: 1, join: 'round', cap: 'round', eo: 0, dash: null }] };
    const t = [['M', 14, 23], ['L', 26, 35], ['L', 47, 9]];
    return { w: W, h: H, items: [{ d: t, stroke: s.color, fill: null, w: 7, join: 'round', cap: 'round', eo: 0, dash: null }] };
  }
  const items = [];
  const take = q => { for (const p of buildShapes(q, font, null).parts) for (const it of p.items) {
    if (it.t === 'path') items.push({ d: it.d, stroke: it.stroke, fill: it.fill, w: it.w, join: it.join, cap: it.cap, eo: it.eo ? 1 : 0, dash: it.dash || null, ...(it.opacity < 1 ? { opacity: it.opacity } : {}), ...(it.blend ? { blend: it.blend } : {}) });
    else if (it.t === 'text') for (const ln of it.lines) if (ln.s) items.push({ t: 'text', s: ln.s, x: ln.x + font.width(ln.s, it.size, it.bold) / 2, y: ln.y - it.size * 0.36, size: it.size, color: it.color, ...(it.bold ? { bold: true } : {}) });
  } };
  take(m);
  if (tool === 'cloudplus') take({ id: 'y', type: 'text', k, text: 'Aa', textColor: s.textColor || s.color, color: (s.also && s.also.boxColor) || s.color, fontSize: size, bold: s.bold, border: s.border, width: 1, fill: (s.also && s.also.boxFill) || '#ffffff', opacity: 1, pad: 2.5, box: { align: 'l', ax: 32, ay: 35, w: null } });
  if (tool === 'dim') items.push({ d: [['M', 8, 15], ['L', 8, 31], ['M', 52, 15], ['L', 52, 31]], stroke: s.color, fill: null, w: Math.max(1, width), join: 'round', cap: 'butt', eo: 0, dash: null });
  return { w: W, h: H, items };
}

// ==== in the app ===============================================================================================

export function initToolsets(app) {
  const { h } = app.ui, assets = app.assets;
  if (!document.querySelector('link[data-toolsets]')) document.head.append(h('link', { rel: 'stylesheet', href: new URL('../css/toolsets.css', import.meta.url).href, 'data-toolsets': '' }));
  let reader = null, held = null, busy = false;
  const read = () => (reader ||= makeToolsets(app.PDFLib));
  const shown = e => (e.tag ? `${e.tag} ${e.name}` : e.name);
  const copy = o => JSON.parse(JSON.stringify(o));
  const pause = () => new Promise(r => setTimeout(r, 0));

  // ---- a tool in hand -------------------------------------------------------------------
  // Picking a tool out of a set lends its look to the matching Redline tool. The user's own settings are never touched:
  // the look goes away as soon as another tool is chosen.

  /** The options `tool` draws with while something out of a Revu set is in hand: all of them, with `k` and `also`. Null = the user's own. */
  const styleFor = tool => (held && held.tool === tool ? { ...app.prefs.tools[tool], ...held.style } : null);
  const release = () => {
    if (held && held.shape) { app.prefs.tools.cloud.shape = held.shape; app.savePrefs(); }
    held = null;
  };
  /** An option was changed with the tool in hand: it counts for what is drawn next, and is not remembered. True if it was dealt with. */
  function change(key, value) {
    if (!held || app.tool !== held.tool) return false;
    if (held.tool === 'cloud' && key === 'shape') { held.shape ||= app.prefs.tools.cloud.shape; return false; }        // how a cloud is drawn is read from the settings: put back when the tool goes
    if (key === 'fontSize' && value === 'auto') value = (/^(dim|path|area|sketch)$/.test(held.tool) ? 10 : 12) * app.doc.pageInfo.k;       // a size that suits the sheet
    held.style[key] = value;
    if (held.tool === 'text' && key === 'textColor') held.style.color = value;
    if (held.style.also && (key === 'color' || key === 'width')) delete held.style.also[key === 'color' ? 'boxColor' : 'boxWidth'];       // chosen here, it is for the whole of a Cloud+
    return true;
  }
  function pick(entry) {
    app.ui.closeSheet();
    if (!holding(entry)) app.tools.resetCount();    // the next tap counts something else
    app.setTool(entry.use.tool);                    // lets go of whatever was in hand
    held = { id: entry.id, name: shown(entry), set: entry.group, tool: entry.use.tool, style: copy(entry.use.style) };
    app.ui.refresh();
    app.ui.toast(`${held.name}: ${{ count: 'tap each one to count it', sketch: 'tap to place it at its true size', text: 'tap where the text goes', callout: 'drag from what it points at', path: 'tap each corner', area: 'tap each corner', polyline: 'tap each corner', polygon: 'tap each corner' }[held.tool] || 'draw with it now'}`);
  }
  const holding = entry => !!held && held.id === entry.id && app.tool === held.tool;
  app.on('props', ({ m, type, props, actions, act }) => {
    if (m || !held || type !== held.tool) return;
    const first = props.firstElementChild, tip = h('div', { class: 'tip strong ts-held', title: `${held.name}, from ${held.set}` }, held.name, held.name.length + held.set.length < 34 ? h('span', { class: 'ts-from' }, ` from ${held.set}`) : null);
    if (first) first.after(tip); else props.append(tip);
    // Saving it as a tool of their own would save half of it. Going back to their own settings is what is of use here.
    const save = actions.findIndex(b => b.textContent.trim() === 'Save');
    actions.splice(save < 0 ? actions.length : save, save < 0 ? 0 : 1, act('settings', 'My settings', () => { release(); app.tools.resetCount(); app.ui.refresh(); }));
  });

  // ---- in the tray ------------------------------------------------------------------------
  /** The mark in the corner of a tile that switches tool rather than placing a symbol. */
  const badge = e => (e.use ? h('span', { class: 'ts-tool', html: icon(e.use.tool === 'count' ? 'check' : e.use.tool, 14) }) : null);
  let told = 0;
  /** How much to enlarge a symbol that was drawn to scale, at p on the page in view; null for one that was not. */
  function factor(e, p) {
    if (!e || !(e.mm > 0)) return null;
    const mpp = app.scaleAt(app.doc.pageIndex, [[p.x, p.y]]);
    if (mpp > 0) return Math.max(0.01, Math.min(1000, e.mm / 1000 / mpp));
    if (Date.now() - told > 20000) { told = Date.now(); app.ui.toast('This symbol has a true size. Set the drawing scale to place it at that size.'); }
    return 1;
  }

  // ---- bringing a file in --------------------------------------------------------------------
  /** The file's text. Revu writes UTF-8; UTF-16 turns up when a file was saved again by something else. */
  async function textOf(file) {
    const b = new Uint8Array(await file.arrayBuffer()), kind = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
    return new TextDecoder(kind).decode(b);
  }
  /** What needs a picture, drawn by pdf.js and cut to what is in it. */
  async function picture(item) {
    const { bytes, w, h: hh } = await read().page(item), pdf = await app.loadPdfjs(bytes);
    try {
      const px = Math.max(0.2, Math.min(10, 1600 / Math.max(w, hh)));
      const canvas = await app.viewer.renderRegion(0, { x: 0, y: 0, w, h: hh }, px, { source: pdf });
      const { width: cw, height: ch } = canvas, data = canvas.getContext('2d').getImageData(0, 0, cw, ch).data;
      let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (data[(y * cw + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      if (x1 < 0) return null;
      const cut = document.createElement('canvas');
      cut.width = x1 - x0 + 1; cut.height = y1 - y0 + 1;
      cut.getContext('2d').drawImage(canvas, -x0, -y0);
      // Known by what is in it, as line work is: brought in again it is the same symbol, in the drawing and in a legend.
      const png = await assets.canvasBytes(cut, 'image/png'), id = assets.hashId(`p${png.length.toString(36)}-`, Array.from(png, c => String.fromCharCode(c)).join(''));
      return { asset: await assets.put({ id, kind: 'img', mime: 'image/png', w: cut.width, h: cut.height, bytes: png, alpha: true }), w: cut.width / px, h: cut.height / px };
    } finally { app.closePdf(pdf); }
  }
  const keep = vec => { const items = vec.items; return assets.put({ id: assets.hashId('v', JSON.stringify([vec.w, vec.h, items])), kind: 'vec', w: vec.w, h: vec.h, items }); };

  /** The names on the tiles: no two alike, so that they can be told apart in the tray and in the list of markups. */
  function nameAll(list) {
    const same = () => { const n = new Map(); for (const e of list) { const k = shown(e).toLowerCase(); n.set(k, [...(n.get(k) || []), e]); } return [...n.values()].filter(g => g.length > 1); };
    for (const g of same()) if (new Set(g.map(e => e.kind)).size > 1) for (const e of g) if (e.kind && !e.name.toLowerCase().endsWith(e.kind.toLowerCase())) e.name = `${e.name} ${e.kind}`.slice(0, 70);
    const used = new Set(list.map(e => shown(e).toLowerCase()));
    for (const g of same()) { let n = 0; for (const e of g) { const name = e.name; do e.name = `${name} ${++n}`; while (used.has(shown(e).toLowerCase())); } }
  }

  /** One set → what goes in the tray, and what does not: { entries, left, plainer }. */
  async function convertSet(set, title, kit, progress) {
    const R = read(), entries = [], left = [], plainer = [];
    let clock = performance.now();
    for (const [n, item] of set.items.entries()) {
      if (performance.now() - clock > 60) { progress(n); await pause(); clock = performance.now(); }
      let got;
      try { got = R.convert(item, set); } catch (e) { console.warn('a tool could not be read', e && e.message); got = { name: '', why: 'could not be read' }; }
      const u0 = (got.uses || [])[0] || {}, kind = u0.tool ? TOOLS[u0.tool] : '';
      const label = app.font.clean(got.name || '') || (u0.tool === 'sketch' ? fmtSize(u0.style.mm) : kind ? kind[0].toUpperCase() + kind.slice(1) : `${title} ${n + 1}`), tag = app.font.clean(got.tag || '');
      if (got.why) { left.push({ name: tag ? `${tag} ${label}` : label, why: got.why }); continue; }
      let made = 0;
      for (const [i, u] of got.uses.entries()) {
        const e = { id: `${kit}:${n}${i ? `.${i}` : ''}`, name: i ? `${label} symbol` : label, tag, revu: 1, src: item.id };
        try {
          if (u.tool) {
            const a = await keep(sample(u, app.font));
            entries.push({ ...e, kind: TOOLS[u.tool], asset: a.id, w: a.w, h: a.h, asDrawn: true, use: { tool: u.tool, style: u.style } });
          } else {
            const p = u.picture ? await picture(item) : { asset: await keep(u.vec), w: u.w, h: u.h };
            if (!p) { if (!i) left.push({ name: label, why: 'there is nothing to see in it' }); continue; }
            entries.push({ ...e, kind: 'symbol', asset: p.asset.id, w: p.w, h: p.h, ...(u.mm ? { mm: u.mm } : {}), ...(u.asDrawn ? { asDrawn: true } : {}) });
          }
          made++;
        } catch (err) { console.warn('a tool could not be drawn', err && err.message); if (!i) left.push({ name: label, why: 'its picture could not be drawn' }); }
      }
      if (made) for (const what of got.lost) plainer.push({ name: label, why: `without ${what}` });
    }
    nameAll(entries);
    for (const e of entries) delete e.kind;
    return { entries, left, plainer };
  }

  /**
   * The tray's name for a set: { title, same }. `same` = this set came in before, whatever name it was kept under, and is replaced.
   * Another set of the same name is only replaced if the user says so.
   */
  async function placeFor(title, set, taken) {
    const lib = app.kit.entries(), ids = new Set(set.items.map(i => i.id).filter(Boolean)), before = new Map();
    for (const e of lib) if (e.revu && (e.from || e.group) === title && !taken.has(e.group)) before.set(e.group, before.get(e.group) || ids.has(e.src));
    for (const [name, same] of before) if (same) return { title: name, same };
    const next = base => { for (let i = 1; ; i++) { const t = i > 1 ? `${base} ${i}` : base; if (!taken.has(t) && !lib.some(e => (e.group || 'My stickers') === t)) return t; } };
    if (before.size && ids.size) {
      const [name] = before.keys(), a = await app.ui.choose(`There is already a set called “${name}”`, 'The one in this file has none of the same tools in it.', ['Keep both', 'Replace it']);
      if (a < 0) return null;
      if (a === 1) return { title: name };
    }
    return { title: next(lib.some(e => !e.revu && (e.group || 'My stickers') === title) ? `${title} (Revu)` : title) };
  }

  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  /** Reasons with how many there are of each, and which: untrusted words, so all of it goes in as text. */
  function reasons(list) {
    const by = new Map();
    for (const x of list) by.set(x.why, [...(by.get(x.why) || []), x.name]);
    return h('ul', { class: 'ts-list' }, [...by].sort((a, b) => b[1].length - a[1].length).map(([why, names]) => {
      const few = [...new Set(names)], more = few.length - 5;
      return h('li', {}, h('b', {}, `${names.length} `), h('span', {}, why), h('div', { class: 'muted small' }, few.slice(0, 5).join(', ') + (more > 0 ? ` and ${more} more` : '')));
    }));
  }
  /** The tray, opened at a set: it may be a long way down. */
  async function show(title) {
    await app.kit.open();
    const at = [...document.querySelectorAll('.kit h3')].find(x => x.textContent.startsWith(`${title} · `));
    if (at) at.scrollIntoView({ block: 'start' });
  }
  function report(all) {
    const done = all.filter(d => !d.kept), notes = [];
    for (const d of all) {
      if (d.kept) notes.push(`The file stops part of the way through “${d.title}”, so the set in the tray was left as it was. Export it from Revu again.`);
      else if (d.cut) notes.push(`The file stops part of the way through “${d.title}”, so some of its tools may be missing. Export it from Revu again.`);
      else if (d.had && !d.came) notes.push(`The “${d.title}” that was in the tray before is still there.`);
    }
    if (!done.length) { app.ui.openSheet('Nothing to add', [...notes.map(t => h('p', {}, t)), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => app.ui.closeSheet() }, 'OK'))]); return; }
    const total = done.reduce((n, d) => n + d.total, 0), came = done.reduce((n, d) => n + d.came, 0);
    const left = done.flatMap(d => d.left), plainer = done.flatMap(d => d.plainer), what = done.length === 1 ? `“${done[0].title}”` : plural(done.length, 'tool set');
    if (!left.length && !plainer.length && !notes.length) {
      app.ui.toast(`${what} added: ${plural(came, 'tool')}`);
      if (app.doc) show(done[0].title);
      return;
    }
    const body = [h('p', {}, came === 0 ? `${total === 1 ? 'The one tool' : `None of the ${total} tools`} in ${what} can${total === 1 ? 'not' : ''} be used in Redline.` : left.length ? `${came} of the ${total} tools in ${what} are in the Symbols tray.` : `${what} is in the Symbols tray: ${plural(came, 'tool')}.`), ...notes.map(t => h('p', {}, t))];
    if (left.length) body.push(h('h3', {}, `Left out: ${left.length}`), reasons(left));
    if (plainer.length) body.push(h('h3', {}, `Drawn a little plainer: ${plainer.length}`), reasons(plainer));
    body.push(h('div', { class: 'row' }, came && app.doc ? h('button', { class: 'btn primary', onclick: () => { app.ui.closeSheet(); show(done.find(d => d.came).title); } }, 'Open symbols') : h('button', { class: 'btn primary', onclick: () => app.ui.closeSheet() }, 'OK')));
    app.ui.openSheet(came ? 'Tool set added' : 'Nothing to add', body);
  }

  const looksRight = file => /\.(btx|bpx)$/i.test(file.name || '');
  /** Bring in a .btx, or every set in a .bpx profile. */
  async function importFile(file) {
    if (busy) return app.ui.toast('Still adding the last one');
    busy = true;
    const profile = /\.bpx$/i.test(file.name || '');
    try {
      if (file.size > MAX_FILE) { app.ui.alert('That tool set is too big', `It is ${Math.round(file.size / 1e6)} MB. Redline reads tool sets up to ${MAX_FILE / 1e6} MB.`); return; }
      app.ui.busy('Reading the tool set…');
      await pause();
      let sets;
      try { sets = read().read(await textOf(file)); } catch (err) {
        app.ui.busy(null);
        if (/too big/.test(err && err.message)) app.ui.alert('That tool set is too big', 'It unpacks to more than Redline can read.');
        else if (profile) app.ui.alert('There are no tool sets in that profile', 'Export the tool set from Revu as a .btx file and bring that in.');
        else app.ui.alert('That is not a Revu tool set', 'It may be damaged or cut short. Export it from Revu again as a .btx file.');
        return;
      }
      sets = sets.filter(s => s.items.length);
      if (!sets.length) { app.ui.busy(null); app.ui.alert('That tool set is empty', 'There are no tools in it.'); return; }
      await app.kit.ready;
      const all = sets.reduce((n, s) => n + s.items.length, 0), taken = new Set(), done = [];
      let before = 0;
      for (const set of sets) {
        const given = app.font.clean(read().tidy(set.title)) || app.font.clean(read().tidy((file.name || '').replace(/\.[^.]+$/, ''))) || 'Tool set';
        app.ui.busy(null);
        const place = await placeFor(given, set, taken);
        if (!place) continue;
        const { title } = place, had = app.kit.entries().some(e => e.revu && e.group === title);
        taken.add(title);
        if (set.cut && place.same) { before += set.items.length; done.push({ title, kept: true }); continue; }        // half a file does not take the place of a whole one
        const tell = n => app.ui.busy(all > 20 ? `Adding ${before + n} of ${all}…` : 'Adding the tools…');
        tell(0);
        await pause();
        const kit = `revu:${title}`, out = await convertSet(set, title, kit, tell);
        before += set.items.length;
        let order = Date.now() + done.length * 1e4;
        for (const e of out.entries) Object.assign(e, { kit, group: title, order: order++, ...(title === given ? {} : { from: given }) });
        if (out.entries.length) await app.kit.putSet(kit, out.entries);        // nothing came of it: what is in the tray stays
        done.push({ title, had, cut: set.cut, total: set.items.length, came: new Set(out.entries.map(e => e.id.replace(/^(.*:\d+)(\.\d+)?$/, '$1'))).size, left: out.left, plainer: out.plainer });
      }
      app.ui.busy(null);
      if (done.length) { app.ui.refresh(); report(done); }
      await assets.sweep();                         // before another file may start: its pictures are not in the tray yet
    } catch (err) {
      console.error(err);
      app.ui.busy(null);
      app.ui.alert('The tool set could not be added', 'Something went wrong while it was being read. The tools that were there before are still in the tray.');
    } finally { busy = false; app.ui.busy(null); }
  }

  app.toolsets = { styleFor, change, release, pick, holding, badge, factor, importFile, looksRight, get held() { return held; } };
}
