// The overlay in the PDF: pages of other PDFs laid over a page as line work, in one colour each, every one on a layer
// of its own that Revu and Acrobat can switch. Nothing is turned into a picture.
//
// Tinter goes through what a page draws and changes the colours only: dark becomes the overlay's colour, white stays
// white. The whole of it is then laid down with the blend mode Multiply, in which white is clear.
//
// Each sheet with its overlays is a page more, behind that sheet, and marked: when the file comes back to Redline these pages
// are taken off again (takeOff), because the overlay itself is kept with the drawing.
import { times, invert } from './overlay-fit.js';
import { shownBox } from './foreign.js';
import { dropHidden, hiddenOnes } from './off-layers.js';
import { reached } from './pdf-export.js';

export const OVER_KEY = 'RedlineOver';
const LABELS_KEY = 'RedlineLabels';        // on a page and a layer added here; the page labels as they were

/** The darkest channel decides, as on screen: a yellow or pale blue line is a line too. r, g, b from 0 to 1. */
const tinted = (r, g, b, c) => { const d = 1 - Math.min(r, g, b); return [1 - d * (1 - c[0]), 1 - d * (1 - c[1]), 1 - d * (1 - c[2])]; };
const clip = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const fromCmyk = (c, m, y, k) => [(1 - clip(c)) * (1 - clip(k)), (1 - clip(m)) * (1 - clip(k)), (1 - clip(y)) * (1 - clip(k))];
const num = v => { const s = v.toFixed(3); return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s; };
export const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

const SPACE = new Uint8Array(256), DELIM = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) SPACE[c] = 1;
for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;

/**
 * Go through the operators of a content stream. `on(op, args, from, to)` is called for each of them; `args` are numbers,
 * names as '/Name', and null for anything else. What it returns (a string) takes the place of bytes from..to; null leaves them.
 */
export function rewrite(src, on) {
  const out = [], n = src.length;
  let i = 0, done = 0, args = [], start = -1;
  const mark = at => { if (start < 0) start = at; };
  while (i < n) {
    const c = src[i];
    if (SPACE[c]) { i++; continue; }
    if (c === 37) { while (i < n && src[i] !== 10 && src[i] !== 13) i++; continue; }                         // % to the end of the line
    if (c === 40) {                                                                                          // ( string )
      mark(i);
      let deep = 1; i++;
      while (i < n && deep) { const d = src[i++]; if (d === 92) i++; else if (d === 40) deep++; else if (d === 41) deep--; }
      args.push(null); continue;
    }
    if (c === 60 && src[i + 1] !== 60) { mark(i); while (i < n && src[i] !== 62) i++; i++; args.push(null); continue; }        // <hex>
    if (c === 60 || c === 62) { mark(i); i += 2; args.push(null); continue; }                                // << and >>
    if (c === 91 || c === 93 || c === 123 || c === 125 || c === 41) { mark(i); i++; args.push(null); continue; }
    if (c === 47) { mark(i); let j = i + 1; while (j < n && !SPACE[src[j]] && !DELIM[src[j]]) j++; args.push(text(src, i, j)); i = j; continue; }
    let j = i;
    while (j < n && !SPACE[src[j]] && !DELIM[src[j]]) j++;
    if (j === i) { i++; continue; }
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) { mark(i); args.push(number(src, i, j)); i = j; continue; }
    const op = j - i <= 4 ? text(src, i, j) : '';
    if (op === 'true' || op === 'null' || j - i === 5) { mark(i); args.push(null); i = j; continue; }
    const from = start < 0 ? i : start;
    if (op === 'BI') {                                                                                       // a picture in the stream: skip to its end
      let k = j;
      while (k < n && !(src[k] === 73 && src[k + 1] === 68 && SPACE[src[k - 1]] && SPACE[src[k + 2]])) k++;
      const head = text(src, j, k);
      k += 3;
      while (k < n && !(src[k] === 69 && src[k + 1] === 73 && SPACE[src[k - 1]] && (k + 2 >= n || SPACE[src[k + 2]]))) k++;
      const put = on('BI', [head], from, k + 2);
      if (put != null) { out.push(src.subarray(done, from), latin(put)); done = k + 2; }
      i = k + 2; args = []; start = -1; continue;
    }
    const put = on(op, args, from, j);
    if (put != null) { out.push(src.subarray(done, from), latin(put)); done = j; }
    i = j; args = []; start = -1;
  }
  out.push(src.subarray(done));
  const all = new Uint8Array(out.reduce((t, b) => t + b.length, 0));
  let at = 0;
  for (const b of out) { all.set(b, at); at += b.length; }
  return all;
}
const text = (b, i, j) => { let s = ''; for (; i < j; i++) s += String.fromCharCode(b[i]); return s; };
const latin = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
function number(b, i, j) {
  let neg = false, v = 0, frac = 0;
  if (b[i] === 45) { neg = true; i++; } else if (b[i] === 43) i++;
  for (; i < j; i++) { const c = b[i]; if (c === 46) frac = 1; else if (c >= 48 && c <= 57) { v = v * 10 + c - 48; if (frac) frac *= 10; } }
  return (neg ? -v : v) / (frac || 1);
}

/** Changes the colours of forms, pictures and patterns of one PDF (pdf-lib), already copied into it, to shades of one colour. */
export class Tinter {
  constructor(L, pdf, colour) {
    this.L = L; this.ctx = pdf.context; this.c = rgbOf(colour); this.N = L.PDFName.of; this.done = new Map(); this.old = []; this.left = { shadings: 0, pictures: 0, spaces: 0 };
  }
  get(d, k) { return d ? d.lookup(this.N(k)) : undefined; }
  /** What a colour space is, for our purposes: { n, rgb(values) } or { pattern }. */
  space(o, res) {
    const { L, ctx, N } = this, gray = { n: 1, rgb: v => [clip(v[0]), clip(v[0]), clip(v[0])] }, rgb = { n: 3, rgb: v => v.map(clip) }, cmyk = { n: 4, rgb: v => fromCmyk(...v) };
    if (typeof o === 'string') o = N(o.slice(1));
    o = ctx.lookup(o);
    if (o instanceof L.PDFName) {
      const s = o.decodeText();
      if (s === 'DeviceGray' || s === 'G' || s === 'CalGray') return gray;
      if (s === 'DeviceRGB' || s === 'RGB' || s === 'CalRGB') return rgb;
      if (s === 'DeviceCMYK' || s === 'CMYK') return cmyk;
      if (s === 'Pattern') return { pattern: true, n: 0 };
      const named = this.get(this.get(res, 'ColorSpace'), s);
      return named ? this.space(named, null) : null;
    }
    if (!(o instanceof L.PDFArray) || !o.size()) return null;
    const kind = o.lookup(0) instanceof L.PDFName ? o.lookup(0).decodeText() : '';
    if (kind === 'CalGray') return gray;
    if (kind === 'CalRGB') return rgb;
    if (kind === 'Lab') return { n: 3, rgb: v => { const t = clip(v[0] / 100); return [t, t, t]; } };
    if (kind === 'ICCBased') { const s = o.lookup(1), k = s && s.dict ? this.get(s.dict, 'N') : null; return [gray, rgb, cmyk][[1, 3, 4].indexOf(k ? k.asNumber() : 3)] || rgb; }
    if (kind === 'Pattern') return { pattern: true, n: 0, under: o.size() > 1 ? this.space(o.get(1), res) : null };
    if (kind === 'Indexed' || kind === 'I') {
      const base = this.space(o.get(1), res), t = o.lookup(3), bytes = t && t.contents ? L.decodePDFRawStream(t).decode() : t && t.asBytes ? t.asBytes() : null;
      return base && bytes ? { n: 1, table: { base, bytes, hi: o.lookup(2).asNumber() }, rgb: v => base.rgb(Array.from({ length: base.n }, (_, i) => (bytes[Math.round(v[0]) * base.n + i] || 0) / 255)) } : null;
    }
    if (kind === 'Separation' || kind === 'DeviceN') {
      // The full tint is what its function gives at 1; anything between is taken as a straight blend from white.
      const alt = this.space(o.get(2), res), f = o.lookup(3), d = f && (f.dict || f), c1 = d instanceof L.PDFDict ? this.get(d, 'C1') : null;
      const full = alt && c1 instanceof L.PDFArray ? alt.rgb(c1.asArray().map(x => ctx.lookup(x).asNumber())) : [0, 0, 0];
      const many = o.lookup(1) instanceof L.PDFArray ? o.lookup(1).size() : 1;
      return { n: many, rgb: v => { const t = clip(Math.max(...v)); return full.map(x => 1 - t * (1 - x)); } };
    }
    return null;
  }
  put(rgb, stroke) { return `${tinted(...rgb, this.c).map(num).join(' ')} ${stroke ? 'RG' : 'rg'}`; }
  /** The content of a page or form in shades of the colour. `res` is changed along with it: what it leads to becomes the coloured copy. */
  content(bytes, res, first = false) {
    const gray = { n: 1, rgb: v => [clip(v[0]), clip(v[0]), clip(v[0])] };
    let now = { fill: gray, stroke: gray };
    const stack = [];
    const out = rewrite(bytes, (op, a) => {
      switch (op) {
        case 'q': stack.push({ ...now }); return null;
        case 'Q': if (stack.length) now = stack.pop(); return null;
        case 'g': case 'G': now[op === 'g' ? 'fill' : 'stroke'] = gray; return this.put(gray.rgb(a.slice(-1)), op === 'G');
        case 'rg': case 'RG': return this.put(a.slice(-3).map(clip), op === 'RG');
        case 'k': case 'K': return this.put(fromCmyk(...a.slice(-4)), op === 'K');
        case 'cs': case 'CS': {
          const sp = this.space(a[a.length - 1], res), key = op === 'cs' ? 'fill' : 'stroke';
          if (!sp) { this.left.spaces++; now[key] = null; return null; }
          now[key] = sp;
          return sp.pattern ? null : this.put(sp.rgb(sp.table ? [0] : Array(sp.n).fill(sp.n === 4 ? 0 : 0).map((v, i) => (sp.n === 4 && i === 3 ? 1 : 0))), op === 'CS');
        }
        case 'sc': case 'SC': case 'scn': case 'SCN': {
          const sp = now[op[0] === 's' ? 'fill' : 'stroke'];
          if (!sp || sp.pattern || a.some(v => typeof v !== 'number')) return null;
          return this.put(sp.rgb(a.slice(-sp.n)), op[0] === 'S');
        }
        case 'sh': this.left.shadings++; return null;
        case 'BI': return this.inline(a[0]);
        default: return null;
      }
    });
    this.resources(res);
    if (!first) return out;
    const black = tinted(0, 0, 0, this.c).map(num).join(' '), lead = latin(`${black} rg ${black} RG\n`), all = new Uint8Array(lead.length + out.length);
    all.set(lead); all.set(out, lead.length);
    return all;
  }
  inline() { this.left.pictures++; return null; }
  /** Forms, pictures and patterns that a stream may use: the coloured copies take their place. */
  resources(res) {
    const { L, N, ctx } = this;
    if (!(res instanceof L.PDFDict)) return;
    for (const kind of ['XObject', 'Pattern']) {
      const list = this.get(res, kind);
      if (!(list instanceof L.PDFDict)) continue;
      for (const [k, v] of list.entries()) {
        const key = v instanceof L.PDFRef ? v.toString() : null;
        if (key && this.done.has(key)) { list.set(k, this.done.get(key)); continue; }          // coloured already, or a coloured copy
        const o = ctx.lookup(v), d = o && o.dict;
        if (!d) { if (kind === 'Pattern') this.left.shadings++; continue; }
        const sub = this.get(d, 'Subtype'), form = kind === 'Pattern' || sub === N('Form');
        if (key) this.done.set(key, v);                       // in case it leads back to itself
        const made = form ? this.form(o) : sub === N('Image') ? this.picture(o) : null;
        if (made) { const ref = made instanceof L.PDFRef ? made : ctx.register(made); list.set(k, ref); this.done.set(ref.toString(), ref); if (key) { this.done.set(key, ref); this.old.push(v); } }
      }
    }
  }
  form(o) {
    const { L, ctx, N } = this, res = this.get(o.dict, 'Resources');
    let bytes;
    try { bytes = L.decodePDFRawStream(o).decode(); } catch { this.left.pictures++; return null; }
    const out = this.content(bytes, res), dict = {};
    for (const [k, v] of o.dict.entries()) if (!['Filter', 'DecodeParms', 'Length'].includes(k.decodeText())) dict[k.decodeText()] = v;
    return ctx.flateStream(out, dict);
  }
  /** Pictures with one channel or a table of colours get another table. The others go through a small function that does what tinted() does. */
  picture(o) {
    const { L, ctx, N } = this, d = o.dict, mask = this.get(d, 'ImageMask');
    if (mask && String(mask) === 'true') return null;                                   // drawn in the colour in force
    const cs = d.get(N('ColorSpace')), sp = cs ? this.space(cs, null) : null, bits = this.get(d, 'BitsPerComponent'), dec = this.get(d, 'Decode');
    if (!sp || sp.pattern) { this.left.pictures++; return null; }                       // JPEG 2000 without a colour space, for one
    const copy = new Map(d.entries()), set = (k, v) => copy.set(N(k), v), hex = list => L.PDFHexString.of(list.map(v => Math.round(clip(v) * 255).toString(16).padStart(2, '0')).join(''));
    if (sp.n === 1 && (!bits || bits.asNumber() <= 8)) {
      const hi = sp.table ? sp.table.hi : 2 ** (bits ? bits.asNumber() : 8) - 1, table = [];
      for (let i = 0; i <= hi; i++) table.push(...tinted(...sp.rgb([sp.table ? i : i / hi]), this.c));
      if (dec instanceof L.PDFArray && !sp.table) { const [p, q] = dec.asArray().map(x => ctx.lookup(x).asNumber()); if (p > q) { const t = []; for (let i = hi; i >= 0; i--) t.push(...table.slice(i * 3, i * 3 + 3)); table.splice(0, table.length, ...t); } copy.delete(N('Decode')); }
      const arr = ctx.obj([]); arr.push(N('Indexed')); arr.push(N('DeviceRGB')); arr.push(ctx.obj(hi)); arr.push(hex(table));
      set('ColorSpace', arr);
    } else if (sp.n === 3 || sp.n === 4) {
      const [r, g, b] = this.c.map(v => num(1 - v));
      // The values are on the stack. First how dark it is (the least of red, green and blue, turned round), then the shade.
      const dark = sp.n === 3 ? '2 copy gt {exch} if pop 2 copy gt {exch} if pop 1 exch sub' : '4 1 roll 2 copy lt {exch} if pop 2 copy lt {exch} if pop 1 exch sub exch 1 exch sub mul 1 exch sub';
      const code = `{ ${dark} dup ${r} mul 1 exch sub exch dup ${g} mul 1 exch sub exch ${b} mul 1 exch sub }`;
      const f = ctx.register(ctx.flateStream(latin(code), { FunctionType: 4, Domain: Array(sp.n * 2).fill(0).map((_, i) => i % 2), Range: [0, 1, 0, 1, 0, 1] }));
      const arr = ctx.obj([]), names = ctx.obj([]);
      for (const nm of sp.n === 3 ? ['R', 'G', 'B'] : ['C1', 'M1', 'Y1', 'K1']) names.push(N(nm));
      arr.push(N('DeviceN')); arr.push(names); arr.push(N('DeviceRGB')); arr.push(f);
      set('ColorSpace', arr);
    } else { this.left.pictures++; return null; }
    const dict = L.PDFDict.fromMapWithContext(copy, ctx);
    return L.PDFRawStream.of(dict, o.contents);
  }
}

const fix = m => m.map(v => Math.round(v * 1e6) / 1e6);
const cm = m => { const t = fix(m).join(' '); return t === '1 0 0 1 0 0' ? '' : `${t} cm `; };          // one that does nothing is left out, as programs that save space do
/** So many points on the screen is one of the page: a very large sheet can have a unit of its own. */
export function unitOf(page) { for (const [k, v] of page.node.entries()) if (String(k) === '/UserUnit') { const u = page.doc.context.lookup(v); return (u && u.asNumber && u.asNumber() > 0 && u.asNumber()) || 1; } return 1; }
/** What pdf.js calls the viewport's transform at scale 1: PDF space → the page as displayed (top left, y down), its crop box as far as that lies on the paper. */
export function viewOf(page) {
  const b = shownBox(page), t = ((page.getRotation().angle % 360) + 360) % 360, x1 = b.x + b.width, y1 = b.y + b.height, k = unitOf(page);
  return (t === 90 ? [0, 1, 1, 0, -b.y, -b.x] : t === 180 ? [-1, 0, 0, 1, x1, -b.y] : t === 270 ? [0, -1, -1, 0, y1, x1] : [1, 0, 0, -1, -b.x, y1]).map(v => v * k);
}

/** All of a page's drawing as one form in `pdf`, with the pictures of its markups. Keeps to its own coordinates. */
function pageForm(L, page, pdf, { copier, tint = null, off = null }) {
  const N = L.PDFName.of, src = page.doc, node = page.node, ctx = pdf.context, box = page.getCropBox();
  const streams = [], list = node.Contents();
  for (const s of list instanceof L.PDFArray ? list.asArray().map(r => src.context.lookup(r)) : list ? [list] : []) {
    if (s instanceof L.PDFRawStream) streams.push(L.decodePDFRawStream(s).decode());
    else if (s && s.getUnencodedContents) streams.push(s.getUnencodedContents());
  }
  let bytes = new Uint8Array(streams.reduce((t, b) => t + b.length + 1, 0)), at = 0;
  for (const b of streams) { bytes.set(b, at); at += b.length; bytes[at++] = 10; }
  // The page's resources without what copying would drag along (the page itself, its neighbours). Another page of the same PDF may
  // share them, so this one has a list of its own.
  const own = node.Resources(), res = own ? ownList(L, copier.copy(own), ctx) : ctx.obj({}), extra = drawMarkups(L, page, r => copier.copy(r), res, ctx, `RedlineA${src.getPages().indexOf(page)}x`, off);
  if (extra) { const b = latin(`\nQ\n${extra}`), all = new Uint8Array(2 + bytes.length + b.length); all.set(latin('q\n')); all.set(bytes, 2); all.set(b, 2 + bytes.length); bytes = all; }
  if (tint) bytes = tint.content(bytes, res, true);
  return ctx.register(ctx.flateStream(bytes, {
    Type: 'XObject', Subtype: 'Form', BBox: [box.x, box.y, box.x + box.width, box.y + box.height], Resources: res,
    Group: { S: 'Transparency', CS: 'DeviceRGB', I: true, K: false },
  }));
}
/** A resource dictionary that can be added to: its lists are copies, what they lead to is not. */
function ownList(L, res, ctx) {
  const out = ctx.obj({});
  for (const [k, v] of res.entries()) { const o = ctx.lookup(v); out.set(k, o instanceof L.PDFDict ? L.PDFDict.fromMapWithContext(new Map(o.entries()), ctx) : v); }
  return out;
}
/**
 * The markups on the page as they look, for the form: annotations are not part of a page's drawing. `copy` brings a picture into the file. One on a layer is
 * drawn on that layer; those on a layer that is `off` in a PDF of its own are left out.
 */
function drawMarkups(L, page, copy, res, ctx, prefix, off = null) {
  const N = L.PDFName.of, from = page.doc.context, list = page.node.Annots(), out = [];
  if (!list) return '';
  let xo = res.lookup(N('XObject'));
  if (!(xo instanceof L.PDFDict)) { xo = ctx.obj({}); res.set(N('XObject'), xo); }
  list.asArray().forEach((r, i) => {
    try {
      const a = from.lookup(r), f = a.lookup(N('F')), flags = f ? f.asNumber() : 0;
      if (flags & 2 || flags & 32 || ['Popup', 'Link'].includes(String(a.get(N('Subtype'))).slice(1))) return;
      const oc = a.get(N('OC'));
      if (oc && off && off(oc)) return;
      let ap = a.lookup(N('AP')), raw = ap && ap.get(N('N')), n = ap && ap.lookup(N('N'));
      if (n instanceof L.PDFDict) { const s = a.lookup(N('AS')); raw = s && n.get(s); n = s && n.lookup(s); }
      if (!n || !n.dict) return;
      const nums = (d, k, or) => { const v = d.lookup(N(k)); return v instanceof L.PDFArray ? v.asArray().map(x => from.lookup(x).asNumber()) : or; };
      const R = nums(a, 'Rect'), B = nums(n.dict, 'BBox'), m = nums(n.dict, 'Matrix', [1, 0, 0, 1, 0, 0]);
      const pts = [[B[0], B[1]], [B[2], B[1]], [B[0], B[3]], [B[2], B[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
      const rx = Math.min(R[0], R[2]), ry = Math.min(R[1], R[3]), sx = x1 - x0 ? Math.abs(R[2] - R[0]) / (x1 - x0) : 1, sy = y1 - y0 ? Math.abs(R[3] - R[1]) / (y1 - y0) : 1, name = `${prefix}${i}`;
      xo.set(N(name), copy(raw));
      const draw = `q ${cm([sx, 0, 0, sy, rx - x0 * sx, ry - y0 * sy])}/${name} Do Q`;
      if (!oc || page.doc.context !== ctx) { out.push(draw); return; }
      let layers = res.lookup(N('Properties'));
      if (!(layers instanceof L.PDFDict)) { layers = ctx.obj({}); res.set(N('Properties'), layers); }
      layers.set(N(name), oc);
      out.push(`/OC /${name} BDC ${draw} EMC`);
    } catch { /* a damaged markup is left out */ }
  });
  return out.join('\n');
}

/** A switchable layer in the PDF's own list. */
function addLayer(L, pdf, name, on = true) {
  const { PDFName, PDFDict, PDFArray, PDFHexString } = L, N = PDFName.of, ctx = pdf.context, sub = (o, k, make) => { let v = o.lookup(N(k)); if (!v || !(v instanceof make)) { v = make === PDFArray ? ctx.obj([]) : ctx.obj({}); o.set(N(k), v); } return v; };
  const ref = ctx.register(ctx.obj({ Type: 'OCG', Name: PDFHexString.fromText(name), [OVER_KEY]: true }));
  const props = sub(pdf.catalog, 'OCProperties', PDFDict), d = sub(props, 'D', PDFDict);
  sub(props, 'OCGs', PDFArray).push(ref); sub(d, 'Order', PDFArray).push(ref); sub(d, on ? 'ON' : 'OFF', PDFArray).push(ref);
  return ref;
}

/**
 * Behind each of these sheets a page more: the sheet, its markups as they look, and what is laid over it. The drawing itself is not
 * copied: the new page uses the same streams. sheets: [{ index, pale, layers: [{ id, page (pdf-lib, of any document), m (that page as
 * displayed → this one as displayed), colour, fade, under, name }] }], the lowest layer first; one with
 * `hidden` is switched off. `note`: what brings it all back (overlay-keep.js), kept on the page with the number of strokes that were `added`. A layer that is on several sheets
 * (the same `id`) is one layer in the file. Gives what was `left` in its own colours, by kind, and `to(page)`, where each page is now:
 * the numbers of the sheets go by position and are for the caller to put right. They are kept as they were for the way back.
 */
export function addOverlayPages(L, pdf, sheets) {
  const N = L.PDFName.of, ctx = pdf.context, all = pdf.getPages(), count = all.length, had = new Map(), left = { shadings: 0, pictures: 0, spaces: 0 }, was = pdf.catalog.get(N('PageLabels'));
  // What the PDF of an overlay has on a layer that is switched off is not on the screen, and nobody has looked whether it may go out: it does not come along.
  // In this file it would even be seen, since its layers are not on the list here. A sheet of the drawing itself has the layers it has there.
  const offs = new Map();
  for (const doc of new Set(sheets.flatMap(s => s.layers.map(l => l.page.doc)))) if (doc !== pdf) {
    const off = hiddenOnes(L, doc), pages = [...new Set(sheets.flatMap(s => s.layers.map(l => l.page)))].filter(p => p.doc === doc);
    if (off) { offs.set(doc, off); dropHidden(L, doc, { pages, there: reached(L, doc, pages.map(p => p.node.Resources()).filter(Boolean)) }); }
  }
  const copierOf = from => { const c = L.PDFObjectCopier.for(from, ctx), props = from === ctx ? pdf.catalog.lookup(N('OCProperties')) : null, own = props instanceof L.PDFDict ? props.lookup(N('OCGs')) : null; if (own instanceof L.PDFArray) for (const r of own.asArray()) c.traversedObjects.set(r, r); return c; };
  for (const sheet of sheets) {
    const base = all[sheet.index], node = base.node, own = node.Resources(), res = own ? ownList(L, own, ctx) : ctx.obj({}), box = base.getCropBox(), back = invert(viewOf(base)), lines = [];
    const part = k => { let d = res.lookup(N(k)); if (!(d instanceof L.PDFDict)) { d = ctx.obj({}); res.set(N(k), d); } return d; };
    if (sheet.pale < 1) { part('ExtGState').set(N('RedlinePale'), ctx.obj({ Type: 'ExtGState', ca: 1 - sheet.pale })); lines.push(`q /RedlinePale gs 1 1 1 rg ${box.x} ${box.y} ${box.width} ${box.height} re f Q`); }
    sheet.layers.forEach((l, i) => {
      if (!had.has(l.id)) had.set(l.id, { ref: addLayer(L, pdf, l.name, !l.hidden), copier: copierOf(l.page.doc.context), off: offs.get(l.page.doc), tint: l.colour ? new Tinter(L, pdf, l.colour) : null });
      const layer = had.get(l.id), key = `RedlineOver${i}`, m = times(back, times(l.m, viewOf(l.page)));
      part('Properties').set(N(key), layer.ref);
      part('ExtGState').set(N(key), ctx.obj({ Type: 'ExtGState', BM: 'Multiply', ca: l.fade ?? 1, CA: l.fade ?? 1 }));
      part('XObject').set(N(key), pageForm(L, l.page, pdf, layer));
      lines.push(`/OC /${key} BDC q /${key} gs ${cm(m)}/${key} Do Q EMC`);
    });
    const marks = drawMarkups(L, base, r => r, res, ctx, 'RedlineM');
    const raw = node.get(N('Contents')), list = ctx.lookup(raw), refs = list instanceof L.PDFArray ? list.asArray() : raw ? [raw] : [];
    const pre = ctx.register(ctx.flateStream(latin('q\n'), {})), ends = `\nQ\n${lines.join('\n')}\n${marks}\n`, post = ctx.register(ctx.flateStream(latin(ends), {}));
    const page = pdf.insertPage(pdf.getPages().indexOf(base) + 1, [box.width, box.height]);
    for (const k of ['MediaBox', 'CropBox', 'Rotate', 'UserUnit', 'VP']) { const v = node.get(N(k)) || (node.getInheritableAttribute && node.getInheritableAttribute(N(k))); if (v) page.node.set(N(k), v); }
    page.node.set(N('Contents'), ctx.obj([pre, ...refs, post]));
    page.node.set(N('Resources'), res);
    page.node.set(N('Group'), ctx.obj({ S: 'Transparency', CS: 'DeviceRGB' }));
    page.node.set(N(OVER_KEY), sheet.note ? L.PDFHexString.fromText(JSON.stringify({ ...sheet.note, added: ends.split(/\s+/).filter(t => /^(BDC|EMC|gs|cm|Do|rg|re|f)$/.test(t)).length })) : ctx.obj(true));
  }
  for (const { tint } of had.values()) if (tint) { for (const k in left) left[k] += tint.left[k]; for (const r of tint.old) ctx.delete(r); }          // the coloured ones took their place
  if (was) pdf.catalog.set(N(LABELS_KEY), ctx.obj({ Was: was, Count: count }));
  const now = pdf.getPages();
  return { left, to: i => now.indexOf(all[i]) };
}

/** Take the pages off that were added above, with their layers and all that only they used. A page somebody has put markups on stays, and so do those in `stay`. True if there were any. */
export function takeOff(L, pdf, stay = new Set()) {
  const { PDFName, PDFDict, PDFArray, PDFRef } = L, N = PDFName.of, ctx = pdf.context, all = pdf.getPages(), mine = all.filter(p => p.node.get(N(OVER_KEY)));
  if (!mine.length) return false;
  const going = mine.filter(p => { const a = p.node.Annots(); return !(a && a.size()) && !stay.has(p); });
  if (!going.length) return false;
  /** Everything that can be reached from some objects. */
  const reach = (from, skip = new Set()) => {
    const seen = new Set();
    for (const todo = [...from]; todo.length;) {
      let v = todo.pop();
      if (v instanceof PDFRef) { if (seen.has(v) || skip.has(v)) continue; seen.add(v); v = ctx.lookup(v); }
      if (v && v.dict instanceof PDFDict) v = v.dict;
      if (v instanceof PDFArray) for (const x of v.asArray()) { if (x instanceof PDFRef || x instanceof PDFDict || x instanceof PDFArray) todo.push(x); }
      else if (v instanceof PDFDict) for (const x of v.values()) if (x instanceof PDFRef || x instanceof PDFDict || x instanceof PDFArray) todo.push(x);
    }
    return seen;
  };
  const theirs = reach(going.flatMap(p => ['Contents', 'Resources'].map(k => p.node.get(N(k)))).filter(Boolean)), refs = going.map(p => p.ref);
  for (const p of going) pdf.removePage(pdf.getPages().indexOf(p));
  if (going.length === mine.length) {
    // The layers, wherever the list of them names them.
    const props = pdf.catalog.lookup(N('OCProperties')), ours = r => { const o = ctx.lookup(r); return o instanceof PDFDict && !!o.get(N(OVER_KEY)); };
    const clean = a => { if (a instanceof PDFArray) for (let i = a.size() - 1; i >= 0; i--) if (a.get(i) instanceof PDFRef && ours(a.get(i))) { theirs.add(a.get(i)); a.remove(i); } };
    if (props instanceof PDFDict) {
      clean(props.lookup(N('OCGs')));
      const d = props.lookup(N('D'));
      if (d instanceof PDFDict) for (const k of ['Order', 'ON', 'OFF']) clean(d.lookup(N(k)));
      const list = props.lookup(N('OCGs'));
      if (!(list instanceof PDFArray) || !list.size()) pdf.catalog.delete(N('OCProperties'));          // it had no layers before
    }
    const kept = pdf.catalog.lookup(N(LABELS_KEY));
    if (kept instanceof PDFDict) { if (kept.get(N('Was')) && kept.lookup(N('Count')).asNumber() === pdf.getPageCount()) { theirs.add(pdf.catalog.get(N('PageLabels'))); pdf.catalog.set(N('PageLabels'), kept.get(N('Was'))); } }
    pdf.catalog.delete(N(LABELS_KEY));
  }
  const { Root, Info, ID } = ctx.trailerInfo, needed = reach([Root, Info, ID].filter(Boolean));
  for (const r of [...theirs, ...refs]) if (r instanceof PDFRef && !needed.has(r)) ctx.delete(r);
  return true;
}
/** Files that were given on: a page that was added here and has stayed in is a page like any other. */
export const unmark = (L, page) => page.node.delete(L.PDFName.of(OVER_KEY));
