// The scale of a drawing: read from the PDF's own views where it has them, or set by hand, and checked against the
// title block, which is wrong often enough to matter (a wrong scale means wrong quantities).
import { MEASURE_TYPES, fitSketch, scalePoints } from './shapes.js';
import { loadDoc } from './pdf-export.js';
import { onceAFrame } from './panel-parts.js';

const MPP_PER_RATIO = 0.0254 / 72;       // metres per page point at 1:1

/** "1:100", or the plain figure when the scale is not a round ratio. */
export function scaleLabel(mpp) {
  if (!mpp) return 'not set';
  const n = mpp / MPP_PER_RATIO;
  return Math.abs(n - Math.round(n)) < 0.02 * Math.max(1, n / 50) ? `1:${Math.round(n)}` : `1:${n.toFixed(1)}`;
}

// ---- the views in the PDF ---------------------------------------------------
const USUAL = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000];
const MAX_VIEWS = 500;            // more than this on one page is not a drawing's own list
const near = (a, b, tol) => Math.abs(a / b - 1) <= tol;

/** A usual ratio when it is within 1 percent of one, the figure itself when it is not, null for nonsense. */
export function snapRatio(r) {
  if (!Number.isFinite(r) || r <= 0) return null;
  const n = USUAL.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a));
  return near(r, n, 0.01) ? n : r;
}

/** Outside 1:1 to 1:5000, with a little room, nothing is drawn: a length was typed in the wrong unit. */
const ODD = r => !(r >= 0.95 && r <= 5500);
/** A ratio as it is said: "1:100", and "10:1" for what is drawn larger than it is. */
const ratioSaid = r => (r >= 0.95 ? scaleLabel(r * MPP_PER_RATIO) : `${Math.round(1 / r)}:1`);
const LENGTHS = { mm: 0.001, cm: 0.01, m: 1 };
/**
 * A length as people type it: "1200", "1.2 m", "1,2", "3 600 mm". Without a unit it is in `unit`. Of two marks the last is
 * the decimal one. A single mark before three digits is one too, but not in millimetres: "3,600 mm" is 3600. With more than one mark the
 * groups between them have three digits, or it is a slip ("8.4.2") and no length. `text` has what was understood behind it where the figure can be read in two ways: "12,000 m (12 m)".
 * Gives { metres, unit, figure, text }, or null.
 */
export function lengthIn(typed, unit) {
  const t = /^\s*(\d[\d\s.,]*|[.,]\d+)\s*(mm|cm|m)?\s*$/i.exec(typed);
  if (!t) return null;
  const u = (t[2] || unit).toLowerCase(), figure = t[1].trim(), s = figure.replace(/\s+(?=\d{3}(\D|$))/g, '');
  let plain = null;          // the figure with a point for the decimals and no other mark
  if (/^[1-9]\d{0,2}(?:(?:,\d{3}){2,}|(?:\.\d{3}){2,})$/.test(s) || (u === 'mm' && /^[1-9]\d{0,2}[.,]\d{3}$/.test(s))) plain = s.replace(/[.,]/g, '');
  else if (/^[1-9]\d{0,2}(?:(?:,\d{3})+\.\d+|(?:\.\d{3})+,\d+)$/.test(s)) plain = s.replace(/[.,](?=.*[.,])/g, '').replace(',', '.');
  else if (/^\d*[.,]?\d*$/.test(s)) plain = s.replace(',', '.');
  const n = plain === null ? 0 : Number(plain), twice = /[.,]\d{3}$/.test(s) || /[.,].*[.,]/.test(s);
  return n > 0 ? { metres: n * LENGTHS[u], unit: u, figure, text: `${figure} ${u}${twice && String(n) !== s ? ` (${n} ${u})` : ''}` } : null;
}

/** Metres in a unit as Revu and Acrobat name it, 0 for a blank (AutoCAD: drawing units), null if it is not one we know. */
export function unitMetres(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (!t) return 0;
  if (/^('|ft|feet|foot)/.test(t)) return 0.3048;
  if (/^("|in$|inch)/.test(t)) return 0.0254;
  return { m: 1, mm: 0.001, cm: 0.01, dm: 0.1, km: 1000, yd: 0.9144, yds: 0.9144, mi: 1609.344, pt: 0.0254 / 72, metre: 1, metres: 1, meter: 1, meters: 1, millimetres: 0.001, millimeters: 0.001 }[t] ?? null;
}

/** How much of the page a box covers, 0 to 1. */
function covers(box, page) {
  if (!page) return 1;
  const w = Math.min(box[2], page[2]) - Math.max(box[0], page[0]), h = Math.min(box[3], page[3]) - Math.max(box[1], page[1]);
  return w > 0 && h > 0 ? (w * h) / ((page[2] - page[0]) * (page[3] - page[1])) : 0;
}

function viewsOf(PDFLib, page) {
  const { PDFName, PDFArray, PDFDict, PDFNumber } = PDFLib;
  const get = (o, key) => o.lookup(PDFName.of(key));
  const num = o => (o instanceof PDFNumber ? o.asNumber() : NaN);
  const vp = get(page.node, 'VP');
  if (!(vp instanceof PDFArray)) return null;
  const uu = num(get(page.node, 'UserUnit')), perPoint = uu > 0 && uu < 1e5 ? uu : 1;       // points in one PDF unit
  let sheet = null;
  try { const b = page.getCropBox(); if (b.width > 0 && b.height > 0) sheet = [b.x, b.y, b.x + b.width, b.y + b.height]; } catch { /* no page size: go by the ratio alone */ }

  let list = [];
  for (let n = 0; n < Math.min(vp.size(), MAX_VIEWS); n++) {
    try {
      const v = vp.lookup(n), bb = v instanceof PDFDict && get(v, 'BBox'), me = v instanceof PDFDict && get(v, 'Measure');
      if (!(bb instanceof PDFArray) || bb.size() < 4 || !(me instanceof PDFDict)) continue;
      const p = [0, 1, 2, 3].map(k => Math.round(num(bb.lookup(k)) * 100) / 100);
      const box = [Math.min(p[0], p[2]), Math.min(p[1], p[3]), Math.max(p[0], p[2]), Math.max(p[1], p[3])];
      if (!p.every(Number.isFinite) || box[2] - box[0] < 1 || box[3] - box[1] < 1) continue;
      const x = get(me, 'X'), f = x instanceof PDFArray && x.lookup(0);
      if (!(f instanceof PDFDict)) continue;
      const u = get(f, 'U'), unit = unitMetres(u && u.decodeText ? u.decodeText() : '');
      const ratio = (num(get(f, 'C')) * (unit || 0.001)) / perPoint / MPP_PER_RATIO;
      if (unit == null || !(ratio > 0) || !Number.isFinite(ratio)) continue;
      list.push({ box, ratio, plain: !unit });
    } catch { /* this one is damaged: the others may be fine */ }
  }
  // The first is usually the sheet itself, drawn at 1:1 (or a little more, when a big sheet was printed on smaller paper).
  list = list.filter((v, i) => covers(v.box, sheet) < 0.85 || !(near(v.ratio, 1, 0.03) || (i === 0 && v.plain && v.ratio > 0.9 && v.ratio < 4.9)));
  // Drawing units are normally millimetres. A ratio well under 1 gives a drawing made in metres away, and then its 1:1000 view reads 1.
  const plain = list.filter(v => v.plain), metres = plain.some(v => v.ratio < 0.9) && !plain.some(v => v.ratio >= 5);
  for (const v of plain) if (v.ratio < 0.9 || metres) v.ratio *= 1000;
  const out = list.filter(v => v.ratio >= (v.plain ? 0.9 : 0.1) && v.ratio <= 1e5)
    .map(v => { const ratio = snapRatio(v.ratio); return { box: v.box, mpp: ratio * MPP_PER_RATIO, ratio }; });
  return out.length ? out : null;
}

/** The scaled views on each page: [{ box: [x0, y0, x1, y1] in PDF space, mpp, ratio }], or null for a page without any. Never throws. */
export function readScales(PDFLib, pdfDoc) {
  let pages = [];
  try { pages = pdfDoc.getPages(); } catch { return []; }
  return pages.map(p => { try { return viewsOf(PDFLib, p); } catch { return null; } });
}

/** The view a point (in PDF space) is in: the last one listed, because AutoCAD lists nested details after the views round them. */
export function viewAt(views, x, y) {
  for (let i = views.length - 1; i >= 0; i--) { const b = views[i].box; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return views[i]; }
  return null;
}
/** Each scale once, the one that takes up the most room first: [{ mpp, ratio, area }]. */
export function distinct(views) {
  const out = [];
  for (const v of views) {
    const area = (v.box[2] - v.box[0]) * (v.box[3] - v.box[1]), d = out.find(o => near(o.mpp, v.mpp, 0.002));
    if (!d) out.push({ mpp: v.mpp, ratio: v.ratio, area }); else d.area = Math.max(d.area, area);
  }
  return out.sort((a, b) => b.area - a.area);
}

/**
 * Scales for a file marked up in Redline before, from the measurements in it: only what its own views do not already say.
 * Where on the sheet a measurement sits cannot be told at that moment, so the scale of any view on its page will do.
 */
export function scalesFrom(measures, vps) {
  const got = (measures || []).filter(m => m && Number.isInteger(m.page) && Number.isFinite(m.mpp) && m.mpp > 0);
  const viewsOn = i => (Array.isArray(vps) && Array.isArray(vps[i]) ? vps[i] : []);
  const pages = {};
  for (const m of got) if (!viewsOn(m.page).some(v => near(v.mpp, m.mpp, 1e-4))) pages[m.page] = m.mpp;
  return { def: null, pages };
}

// ---- what the sheet says ----------------------------------------------------
const PAPER = { A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297] };
const MM = 25.4 / 72;

/** The paper a page of w × h points is: 'A0' to 'A4', either way up, or null. */
export function paperOf(w, h) {
  const a = Math.min(w, h) * MM, b = Math.max(w, h) * MM;
  return Object.keys(PAPER).find(k => Math.abs(PAPER[k][0] - a) <= 6 && Math.abs(PAPER[k][1] - b) <= 6) || null;
}

const NOT_LABEL = /(DO\s*N[O']?T|NOT\s+TO|DON'?T|NEVER)\s+(BE\s+)?SCALED?/g;
const VIEW_WORDS = /\b(DETAILS?|SECTIONS?|ELEVATIONS?|PLAN|VIEW|INSET|KEY|LOCALITY|LOCATION)\b/;
const SLOPES = /\b(RAMP|FALLS?|GRADES?|GRADIENT|SLOPES?|PITCH|CROSS\s?FALL|BATTER|MIX|RATIO|CT|VT)\b/;
const SHOWN = /\b(AS\s+(SHOWN|NOTED|INDICATED|STATED)|VARIES|VARIOUS)\b/;
const NTS = /(^|[^A-Z])N\.?\s?T\.?\s?S\.?(?![A-Z])|\bNOT\s+TO\s+SCALE\b/;
const isLabel = t => /\bSCALES?\b/.test(t.replace(NOT_LABEL, ' '));

/** The words of "SCALE @ A1 (HALF SIZE @ A3)": they say what a sheet on the second paper is, so a second scale there is for another view. */
const REDUCED = /\b(HALF|HALVED|REDUC\w*)\b|\b50\s?%/;
/** Two scales and two paper sizes that come to the same drawing, as in "1:100/1:200 @ A1/A3": one scale for each size, in that order. `t`: the words around them. */
function pairUp(a, b, p, q, t) { if (!REDUCED.test(t) && !NTS.test(t) && near(b.ratio / a.ratio, 2 ** ((q[1] - p[1]) / 2), 0.02)) { a.paper = p; b.paper = q; } }
/** Every "1:100" in a line, each with the paper it is for if that is said: "1:100 @ A1", "A3 @ 1:200", "1:50, 1:20 (A1)". */
export function ratiosIn(text) {
  const t = String(text).toUpperCase(), marks = [];
  const re = /(^|[^\d.:])1\s?:\s?(\d{1,2},\d{3}|\d{1,5}(?:\.\d+)?)(?![\d:]|\.\d|\s?[AP]\.?M\b)/g, pr = /(^|[^A-Z0-9])A\s?([0-4])(?![0-9A-Z])/g;
  let m;
  while ((m = re.exec(t))) {
    const ratio = Number(m[2].replace(',', ''));
    if (ratio >= 1 && ratio <= 50000) marks.push({ ratio, paper: null, from: m.index + m[1].length, to: m.index + m[0].length });
  }
  if (!marks.length) return [];
  while ((m = pr.exec(t))) marks.push({ is: `A${m[2]}`, from: m.index + m[1].length, to: m.index + m[0].length });
  marks.sort((a, b) => a.from - b.from);
  const between = (a, b) => t.slice(a.to, b.from), joins = s => /^[\s@(),;:=/–-]*(AT|ON|FOR|ISO|SHEET|SIZE)?[\s@(:]*$/.test(s), lists = s => /^[\s,;&/+)–-]*(AND)?\s*$/.test(s);
  // Paper named first ("A1 @ 1:100") only counts when the line says it is about scale: "DETAIL A1 1:20" is a name.
  const first = marks[0].is && (t.includes('@') || isLabel(t));
  // The sizes may also stand together, after the scales or before them ("SCALE @ A1/A3 1:100/1:200"). A third scale beside them: no telling.
  for (let i = 0; i + 4 <= marks.length; i++) {
    const four = marks.slice(i, i + 4), [a, b] = four.filter(x => x.ratio), [p, q] = four.filter(x => x.is), beside = [marks[i - 1], marks[i + 4]].some(x => x && x.ratio);
    if (b && q && !beside && (a === four[0] || first || !VIEW_WORDS.test(t)) && four.every((x, k) => !k || joins(between(four[k - 1], x)) || lists(between(four[k - 1], x)))) pairUp(a, b, p.is, q.is, t);
  }
  marks.forEach((x, i) => { const p = marks[first ? i - 1 : i + 1]; if (x.ratio && !x.paper && p && p.is && joins(first ? between(p, x) : between(x, p))) x.paper = p.is; });
  // One paper size for a list of scales belongs to all of them.
  for (let i = marks.length - 2; i >= 0; i--) { const a = marks[i], b = marks[i + 1]; if (a.ratio && b.ratio && !a.paper && b.paper && lists(between(a, b))) a.paper = b.paper; }
  return marks.filter(x => x.ratio).map(({ ratio, paper }) => ({ ratio, paper }));
}
const paperIn = t => { const m = /(^|[^A-Z0-9])A\s?([0-4])(?![0-9A-Z])/.exec(t); return m ? `A${m[2]}` : null; };

/**
 * The words on a page as short lines, each in the direction it reads. `items`: [{ str, x, y, w, size, ang }] in view units,
 * (x, y) the start of the baseline. Gives [{ t, q, u0, u1, v, size, zone }]: u along the line, v down, zone = how much
 * the place looks like a title block, seen either as the page lies or as the text reads (sheets are often turned).
 */
function linesOf(items, W, H) {
  const turned = [[], [], [], []];
  for (const it of items) {
    const quarter = (it.ang || 0) / (Math.PI / 2), q = Math.round(quarter);
    if (!it.str || !Number.isFinite(it.x + it.y + it.w + it.size) || Math.abs(quarter - q) > 0.05) continue;
    const c = [1, 0, -1, 0][((q % 4) + 4) % 4], s = [0, 1, 0, -1][((q % 4) + 4) % 4];
    const u = it.x * c + it.y * s, size = Math.max(1, it.size);
    turned[((q % 4) + 4) % 4].push({ str: String(it.str).slice(0, 400), u0: u, u1: u + Math.max(0, it.w), v: it.y * c - it.x * s, size, x: it.x, y: it.y });
  }
  const zoneAt = (a, b) => (a > 0.68 && b > 0.68 ? 4 : a > 0.8 || b > 0.85 ? 2 : 0);
  const out = [];
  turned.forEach((list, q) => {
    const c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q], us = [0, W * c, H * s, W * c + H * s], vs = [0, H * c, -W * s, H * c - W * s];
    const u0 = Math.min(...us), v0 = Math.min(...vs), uw = Math.max(...us) - u0, vh = Math.max(...vs) - v0;
    list.sort((a, b) => a.v - b.v);
    let row = [];
    const flush = () => {
      row.sort((a, b) => a.u0 - b.u0);
      let ln = null;
      for (const it of row) {
        const gap = ln ? it.u0 - ln.u1 : 0, S = ln ? Math.max(ln.size, it.size) : 0;
        if (ln && gap < 2.5 * S && gap > -S) { ln.t += (gap > 0.12 * S ? ' ' : '') + it.str; ln.u1 = Math.max(ln.u1, it.u1); ln.size = S; }
        else { ln = { t: it.str, q, u0: it.u0, u1: it.u1, v: it.v, size: it.size, zone: Math.max(zoneAt(it.x / W, it.y / H), zoneAt((it.u0 - u0) / uw, (it.v - v0) / vh)) }; out.push(ln); }
      }
      row = [];
    };
    for (const it of list) { if (row.length && it.v - row[0].v > 0.45 * Math.max(row[0].size, it.size)) flush(); row.push(it); }
    flush();
  });
  for (const ln of out) ln.t = ln.t.normalize('NFKC').replace(/[\u2236\uFE55]/g, ':').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 600);
  return out.filter(ln => ln.t);
}

/** Is `label` the heading of `val`: to its left on the same line, or just above it in the same cell? Gives the distance, or Infinity. */
function heads(label, val) {
  if (label.q !== val.q || label === val) return Infinity;
  const S = Math.max(label.size, val.size), dv = val.v - label.v, du = val.u0 - label.u1;
  if (Math.abs(dv) <= 0.9 * S && du >= -S && du <= 14 * S) return Math.abs(du);
  if (dv > 0.3 * S && dv <= 4 * S && val.u0 <= label.u1 + 3 * S && val.u1 >= label.u0 - 2 * S) return dv;
  return Infinity;
}

/**
 * The scale printed on a sheet, from the words on it. Gives
 *   { kind: 'scale', list: [{ ratio, paper }], text: '1:100 @ A1', title } or { kind: 'shown' | 'nts', text, title } or null.
 * `title` is false when it was found out on the drawing (a view's label, a note) and not in a title block.
 */
export function findPrinted(items, W, H) {
  const lines = linesOf(Array.isArray(items) ? items : [], W, H);
  const labels = lines.filter(l => l.t.length <= 32 && isLabel(l.t) && !ratiosIn(l.t).length);
  const sizes = lines.filter(l => l.zone && l.t.length <= 60 && /\bSIZE\b/.test(l.t));
  const sheetSize = (() => {
    for (const l of sizes) {
      const own = /\bSIZE\b[\s:=@-]*(ISO\s*)?A\s?([0-4])(?![0-9A-Z])/.exec(l.t);
      if (own) return `A${own[2]}`;
      const val = lines.find(x => x.t.length <= 8 && paperIn(x.t) && heads(l, x) < Infinity);
      if (val) return paperIn(val.t);
    }
    return null;
  })();
  const found = [];
  for (const l of lines) {
    const list = ratiosIn(l.t), shown = SHOWN.test(l.t), nts = NTS.test(l.t);
    if (!list.length && !shown && !nts) continue;
    let label = isLabel(l.t);
    if (!label || !list.some(r => r.paper)) {
      // SCALE is usually an item of its own, and may carry the paper size ("SCALE @ A1"); so may the item after the figure.
      const head = labels.reduce((best, x) => { const d = heads(x, l); return d < (best ? best.d : Infinity) ? { x, d } : best; }, null);
      if (head) { label = true; const p = paperIn(head.x.t), two = head.x.t.match(/\bA\s?[0-4]\b/g) || []; if (list.length === 2 && two.length === 2) pairUp(...list, ...two.map(paperIn), `${head.x.t} ${l.t}`); if (p) for (const r of list) r.paper ??= p; }
      const after = list.length && !list.some(r => r.paper) && lines.find(x => x.q === l.q && x !== l && Math.abs(x.v - l.v) < 0.6 * l.size && x.u0 >= l.u1 - l.size && x.u0 - l.u1 < 8 * l.size && /^[@(\s]*(AT\s+)?(ISO\s*)?A\s?[0-4]\)?$/.test(x.t));
      if (after) for (const r of list) r.paper = paperIn(after.t);
    }
    const paper = list.some(r => r.paper), bare = l.t.replace(/[^A-Z0-9:.]/g, '').length <= 12, naming = VIEW_WORDS.test(l.t);
    // The title block counts for more than a view's own label ("DETAIL A 1:20"), and that for more than anything else out on the drawing.
    const score = (l.zone || -4) + (label ? 3 : 0) + (paper ? 4 : 0) + (bare ? 1 : 0) - (naming ? 3 : 0);
    if (list.length && !shown) {
      if (!label && !paper && (SLOPES.test(l.t) || naming || !bare || l.zone < 4 || !USUAL.includes(list[0].ratio))) continue;       // "RAMP 1:14", a bare figure in a note
      if (!paper && sheetSize && l.zone) for (const r of list) r.paper = sheetSize;
      found.push({ kind: 'scale', list, score, title: naming ? l.zone === 4 && paper : l.zone > 0 || paper });
    } else if (label || (l.zone && l.t.length <= 16)) found.push({ kind: shown ? 'shown' : 'nts', score, title: l.zone > 0 });
  }
  if (!found.length) return null;
  const top = Math.max(...found.map(f => f.score)), best = found.filter(f => f.score === top), one = best.find(f => f.kind === 'scale') || best[0];
  if (one.kind !== 'scale') return one.title ? { kind: one.kind, text: one.kind === 'nts' ? 'Not to scale' : 'As shown', title: true } : null;
  const list = [];
  for (const f of best) for (const r of f.list || []) if (!list.some(x => x.ratio === r.ratio && x.paper === r.paper)) list.push(r);
  return { kind: 'scale', list: list.slice(0, 6), text: andList(list.slice(0, 6).map(r => `1:${r.ratio}${r.paper ? ` @ ${r.paper}` : ''}`)), title: one.title };
}
const andList = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** The printed scales as they work out on this paper: "1:100 @ A1" on an A3 sheet is 1:200. */
export function ratiosHere(printed, paper) {
  const out = [];
  if (!printed || printed.kind !== 'scale') return out;
  for (const s of printed.list) {
    const r = snapRatio(s.ratio * (s.paper && paper ? 2 ** ((Number(paper[1]) - Number(s.paper[1])) / 2) : 1));
    if (r && !out.some(x => near(x, r, 0.005))) out.push(r);
  }
  return out;
}
/**
 * The printed scales as they stand, on a sheet larger than any paper named beside them: "1:100 @ A1" on an A0 sheet. That is seldom an A1 sheet
 * enlarged (1:70.7): mostly it was drawn on A0 and the words were left in from another title block. The words do not tell which, so both are
 * offered. None on any other sheet: a smaller one is a reduced print, and there ratiosHere is right.
 */
export function asDrawn(printed, paper) {
  const no = s => Number(String(s.paper || '')[1]), list = printed && printed.kind === 'scale' && paper ? printed.list : [];
  if (!list.length || !list.every(s => no(s) > Number(paper[1]))) return [];
  const large = Math.min(...list.map(no)), out = [];
  for (const s of list) { const r = no(s) === large && snapRatio(s.ratio); if (r && !out.some(x => near(x, r, 0.005))) out.push(r); }
  return out;
}
/** Does the printed scale match one of the views on the page? null when there is nothing to compare. */
export function agrees(printed, paper, views) {
  const said = [...ratiosHere(printed, paper), ...asDrawn(printed, paper)];
  if (!said.length || !views.length) return null;
  return said.some(r => views.some(v => near(r, v.ratio, 0.02)));
}

const invert = ([a, b, c, d, e, f]) => { const det = a * d - b * c; return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]; };
const put = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** AutoCAD's SHX lettering, which the PDF carries as notes with the words in them, as text items. `m`: PDF space to view. */
export function shxItems(annots, m) {
  const out = [];
  for (const a of annots || []) {
    try {
      if (a.subtype !== 'Square' || !a.titleObj || a.titleObj.str !== 'AutoCAD SHX Text') continue;
      const str = String((a.contentsObj && a.contentsObj.str) || '').trim(), r = a.rect;
      if (!str || !Array.isArray(r) || r.length < 4 || !r.every(Number.isFinite)) continue;
      const x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]), y0 = Math.min(r[1], r[3]), y1 = Math.max(r[1], r[3]);
      const up = str.length > 2 && y1 - y0 > (x1 - x0) * 1.2;                  // taller than wide: it reads up the page
      const s = up ? put(m, x1, y0) : put(m, x0, y0), e = up ? put(m, x1, y1) : put(m, x1, y0);
      out.push({ str, x: s[0], y: s[1], w: Math.hypot(e[0] - s[0], e[1] - s[1]), size: Math.min(x1 - x0, y1 - y0), ang: Math.atan2(e[1] - s[1], e[0] - s[0]) });
    } catch { /* a damaged note */ }
  }
  return out;
}

// ---- in the app -------------------------------------------------------------
const RATIOS = [10, 20, 25, 50, 100, 200, 250, 500, 1000];

export function initScales(app) {
  const { h } = app.ui, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));

  let toPdf = new Map();          // page → its view-to-PDF matrix, needed to tell which view a point is in
  let printed = new Map();        // page → promise of { said, paper, info }
  let known = new Map();          // page → the same, once it is there
  let reading = null;             // { bytes, done } while the scales of an older drawing are being read
  const asked = new Set(), told = new Set();       // what has been said this session, by drawing, page and scale
  let turn = 0, quiet = false, down = false, calibrating = null;

  const measuring = () => MEASURE_TYPES.has(app.tool);
  const views = i => (app.doc && Array.isArray(app.doc.vps) && Array.isArray(app.doc.vps[i]) ? app.doc.vps[i] : []);
  /** A scale set by hand for the page or for every page. 0 on a page means it follows the drawing whatever the others do. */
  const byHand = i => (app.doc.scale.pages[i] ?? app.doc.scale.def) || null;
  const common = i => { const d = distinct(views(i)); return d.length === 1 ? d[0].mpp : null; };
  const ofPage = i => { const d = byHand(i) ? null : distinct(views(i))[0]; return byHand(i) || (d ? d.mpp : null); };
  const ratioText = r => scaleLabel(r * MPP_PER_RATIO);

  function at(i, pts) {
    if (byHand(i)) return byHand(i);
    const vs = views(i), all = common(i);
    if (!vs.length) return null;
    if (all || !pts || !pts.length) return all;
    const m = toPdf.get(i);
    if (!m) { learn(i); return null; }              // not looked at yet: better no answer than a wrong one
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const votes = new Map();
    for (const p of pts) { const w = viewAt(vs, ...put(m, p[0], p[1])); if (w) votes.set(w.mpp, (votes.get(w.mpp) || 0) + 1); }
    const v = viewAt(vs, ...put(m, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2));
    if (!votes.size) return v ? v.mpp : null;
    const most = Math.max(...votes.values()), top = [...votes.keys()].filter(k => votes.get(k) === most);
    return v && top.includes(v.mpp) ? v.mpp : top[0];
  }
  /**
   * Where a point is on a sheet: { x, y, mpp }, in points of the page from the bottom left corner of the sheet as it is seen, `high`
   * being its height. In a view with another scale than the sheet it is from the corner of that view, and in its scale.
   */
  function placeOf(i, p, high) {
    const m = toPdf.get(i), mpp = ofPage(i), v = m && !byHand(i) && !common(i) ? viewAt(views(i), ...put(m, p.x, p.y)) : null;
    if (!v || near(v.mpp, mpp, 0.002)) return { x: p.x, y: high - p.y, mpp };
    const back = invert(m), a = put(back, v.box[0], v.box[1]), b = put(back, v.box[2], v.box[3]);
    return { x: p.x - Math.min(a[0], b[0]), y: Math.max(a[1], b[1]) - p.y, mpp: v.mpp };
  }
  /** The different scales of the views a measurement runs through, or none when one scale does for the whole sheet. */
  function across(i, pts) {
    const m = toPdf.get(i), vs = views(i);
    if (!m || byHand(i) || common(i)) return [];
    return distinct(pts.map(p => viewAt(vs, ...put(m, p[0], p[1]))).filter(Boolean));
  }
  const remarks = new Map();       // measurement → what was last said about it, so that it is said once
  /** Say so when it cannot be told which scale is right for a measurement: it runs through several views, or is in none. */
  function remark(m, mpp) {
    if (m.type === 'sketch' || !(mpp || m.mpp) || !toPdf.has(m.page)) return;
    const c = mpp ? across(m.page, scalePoints(m)) : [], used = scaleLabel(mpp || m.mpp);
    const say = c.length > 1 ? `This crosses views at ${andList(c.map(v => scaleLabel(v.mpp)))}. Measured at ${used}.` : !mpp && ofPage(m.page) ? `Outside the views on this sheet: measured at ${used}` : '';
    if (say && remarks.get(m.id) !== say) app.ui.toast(say);
    remarks.set(m.id, say);
  }
  function label(i) {
    if (byHand(i)) return scaleLabel(byHand(i));
    const d = distinct(views(i));
    return !d.length ? 'not set' : d.length <= 2 ? andList(d.map(v => scaleLabel(v.mpp))) : `${d.length} scales`;
  }

  /** The scale in use on a page and where it is from, in a few words. */
  function inWords(i) {
    if (byHand(i)) return `Scale ${label(i)}, set ${app.doc.scale.pages[i] ? 'by hand' : 'for every page'}`;
    const n = distinct(views(i)).length;
    return n > 2 ? `${n} scales on this sheet, from the drawing` : `${n > 1 ? 'Scales' : 'Scale'} ${label(i)}, from the drawing`;
  }

  // ---- reading --------------------------------------------------------------
  async function learn(i) {
    const doc = app.doc, pdf = doc.pdf;
    try { const info = await app.viewer.pageInfo(i); if (app.doc === doc && doc.pdf === pdf) toPdf.set(i, info.matrix); } catch { /* that page cannot be read */ }
  }
  /** Which way up the pages are that have both measurements and views at different scales. */
  function learnMeasured() { for (const i of new Set(app.markups.filter(m => MEASURE_TYPES.has(m.type)).map(m => m.page))) if (views(i).length && !common(i)) learn(i); }

  /** Read the scales of a drawing that was stored before they were kept with it. Only when they are first needed: the file can be large. */
  function ensure() {
    const doc = app.doc;
    if (!doc || doc.vps) return Promise.resolve();
    if (reading && reading.bytes === doc.bytes) return reading.done;
    const bytes = doc.bytes, slow = setTimeout(() => { if (app.doc === doc && !down) { app.ui.busy('Reading the scale…'); mine.busy = true; } }, 700);
    const mine = { bytes, busy: false };
    mine.done = loadDoc(app.PDFLib, bytes, doc.password).then(pdf => readScales(app.PDFLib, pdf)).catch(e => { console.warn('scales not read', e && e.message); return []; }).then(list => {
      clearTimeout(slow);
      if (mine.busy) app.ui.busy(null);
      if (reading === mine) reading = null;
      if (app.doc !== doc || doc.bytes !== bytes || doc.vps) return;
      doc.vps = list.map(v => v || []);
      learnMeasured();
      app.saveNow();
      repaint();
    });
    reading = mine;
    return mine.done;
  }

  /** What the words on a page say its scale is: { said, paper, info }. Read once per page. */
  function printedOf(i) {
    if (!printed.has(i)) {
      const doc = app.doc, pdf = doc.pdf, store = known;
      printed.set(i, (async () => {
        const res = { said: null, paper: null, info: null };
        try {
          res.info = await app.viewer.pageInfo(i);
          res.paper = paperOf(res.info.w, res.info.h);
          const [typed, notes] = await Promise.all([app.search.itemsOf(i), app.annotsOf(i, pdf)]);
          const items = typed.map(t => ({ str: t.str, x: t.x, y: t.base, w: t.w, size: t.size, ang: t.ang }));
          res.said = findPrinted([...items, ...shxItems(notes, invert(res.info.matrix))], res.info.w, res.info.h);
          if (app.doc === doc && doc.pdf === pdf) toPdf.set(i, res.info.matrix);
        } catch (e) { console.warn('title block not read', e && e.message); }
        store.set(i, res);
        return res;
      })());
    }
    return printed.get(i);
  }

  /** Redraw the options bar, unless a choice is open on it. */
  const repaint = () => { if (app.doc && $('pop').hidden) app.ui.refresh(); };

  // ---- does it add up? ------------------------------------------------------
  const plottedAt = d => (d.length > 4 ? 'other scales' : andList(d.map(v => scaleLabel(v.mpp))));
  const who = p => (p.said.title ? 'The title block' : 'A label on this sheet');
  /** What the sheet says, and what that comes to when it was drawn for other paper: "1:100 @ A1, which is 1:200 on this A3 sheet,". */
  function saidHere(p) {
    return asPrinted(p) ? p.said.text : `${p.said.text}, which is ${andList(ratiosHere(p.said, p.paper).map(ratioText))} on this ${p.paper} sheet${asDrawn(p.said, p.paper).length ? ' if it was enlarged' : ''},`;
  }
  /** Is what is printed also the scale on this paper? */
  function asPrinted(p) { const here = ratiosHere(p.said, p.paper); return p.said.list.every(s => here.some(r => near(r, s.ratio, 0.005))); }
  /** The printed scales on this paper, or none when that cannot be told: a paper size is named, and this sheet is no size we know. */
  const sureHere = p => (p && p.said && p.said.title && (p.paper || !(p.said.list || []).some(s => s.paper)) ? ratiosHere(p.said, p.paper) : []);
  /** The scales to choose from: on a sheet larger than its title block names, the printed ones as they stand come first. */
  const toUse = p => [...asDrawn(p.said, p.paper).slice(0, 2), ...ratiosHere(p.said, p.paper).slice(0, 2)];
  /** What is plotted against what is printed: 'ok', 'differs', or 'none' when there is nothing to compare. */
  function verdict(i, p) {
    // Nothing plotted, but a scale set by hand that is also the one printed: those two were compared as well.
    const plain = !views(i).length && byHand(i) && !conflict(i) && sureHere(p).some(r => near(r * MPP_PER_RATIO, byHand(i), 0.02));
    const same = plain || (p.said && p.said.title ? agrees(p.said, p.paper, views(i)) : null);
    return conflict(i) || same === false ? 'differs' : same ? 'ok' : 'none';
  }

  /**
   * Two sources that differ on a page: what is plotted against what is printed, or against a scale set by hand.
   * Gives { key, say, keep, use: [{ label, go }] } or null. What is printed only counts once the page has been read.
   */
  function conflict(i) {
    const d = distinct(views(i)), hand = byHand(i), many = d.length > 1, p = known.get(i);
    if (!d.length) {
      // Nothing plotted to go by: a scale set by hand against what is printed on the sheet. As with views, it has to fit all of it.
      const here = hand ? sureHere(p) : [], drawn = here.length ? asDrawn(p.said, p.paper) : [], others = list => list.filter(r => !near(r * MPP_PER_RATIO, hand, 0.02));
      if (!others(here).length || (drawn.length && !others(drawn).length)) return null;
      return {
        key: `hand ${scaleLabel(hand)} / says ${p.said.text}`, keep: `Keep ${scaleLabel(hand)}`,
        say: `${app.doc.scale.pages[i] ? 'This page is' : 'Every page is'} set to ${scaleLabel(hand)} but the title block says ${saidHere(p).replace(/,$/, '')}. Measurements use ${scaleLabel(hand)}.`,
        use: [...others(drawn).slice(0, 2), ...others(here).slice(0, 2)].map(r => ({ label: `Use ${ratioText(r)}`, go: () => setHand(r * MPP_PER_RATIO, false) })),
      };
    }
    const plotted = plottedAt(d);
    if (hand) {
      // It has to fit all the views. Chosen here for a sheet with several, it has been asked about already (setHand settles that).
      if (d.every(v => near(v.mpp, hand, 0.02))) return null;
      return {
        key: `hand ${scaleLabel(hand)} / ${plotted}`, keep: `Keep ${scaleLabel(hand)}`,
        say: `${app.doc.scale.pages[i] ? 'This page is' : 'Every page is'} set to ${scaleLabel(hand)} but this sheet is plotted at ${plotted}. Measurements use ${scaleLabel(hand)}.`,
        use: [{ label: many ? 'Use the drawing\'s scales' : `Use ${plotted}`, go: () => backToDrawing(i) }],
      };
    }
    if (!p || !p.said || !p.said.title || agrees(p.said, p.paper, views(i)) !== false) return null;
    return {
      key: `${p.said.text} / ${plotted}`, keep: d.length > 2 ? 'Keep the drawing\'s scales' : `Keep ${plotted}`,
      say: `${who(p)} says ${saidHere(p)} but ${many ? 'the views on this sheet are' : 'this sheet is'} plotted at ${plotted}. ${many ? 'Measurements use the scale of the view they are in.' : `Measurements use ${plotted}.`}`,
      use: toUse(p).map(r => ({ label: `Use ${ratioText(r)}`, go: () => setHand(r * MPP_PER_RATIO, false) })),
    };
  }
  const settled = (i, c) => { const a = (app.doc.scale.settled || {})[i]; return !!a && (a.key || a) === c.key; };
  const warn = i => { const c = app.doc ? conflict(i) : null; return !!c && !settled(i, c); };
  /** The user has seen what differs on this page and chosen: do not ask again. */
  function settle(i) {
    const c = conflict(i);
    if (c) { app.doc.scale.settled = { ...(app.doc.scale.settled || {}), [i]: { key: c.key, page: app.doc.pageInfo.ref } }; app.saveNow(); }       // page: its own number in the PDF, by which the sheet is known again when it has been moved (main.js)
    repaint();
  }

  // ---- changing it ----------------------------------------------------------
  async function setHand(mpp, all) {
    const doc = app.doc, i = doc.pageIndex, d = distinct(views(i)), hand = byHand(i), to = scaleLabel(mpp);
    // Other sheets with several views, a scale of their own set by hand, or measurements at another scale: a scale for every page changes those as well.
    const drawn = new Set(app.markups.filter(m => MEASURE_TYPES.has(m.type) && m.mpp && !near(m.mpp, mpp, 0.02) && !app.theirScale(m)).map(m => m.page));
    // It is asked when there is one of those. What it names is how many sheets are at another scale in all.
    const away = all ? Array.from({ length: doc.pageCount }, (_, k) => k).filter(k => k !== i && scaleLabel(byHand(k)) !== to && (byHand(k) || drawn.has(k) || views(k).some(v => !near(v.mpp, mpp, 0.02)))) : [];
    const others = away.some(k => distinct(views(k)).length > 1 || doc.scale.pages[k] || drawn.has(k)) ? away.length : 0;
    const several = d.length > 1 && scaleLabel(hand) !== to;         // this sheet has views that change; it is not at that scale already
    calibrating = null;
    if (several || others) {
      const say = several ? `This sheet has views at ${d.length > 4 ? `${d.length} scales` : plottedAt(d)}. With ${to} set for ${all ? 'every page' : 'this page'}, measurements in all of them use ${to}, the ones already drawn too.${others ? ` The same goes for ${others} other ${others === 1 ? 'sheet' : 'sheets'} at another scale.` : ''}`
        : `${others} other ${others === 1 ? 'sheet is' : 'sheets are'} at another scale now. With ${to} set for every page, measurements there use ${to} as well, the ones already drawn too.`;
      const pick = await app.ui.choose(others ? 'Use one scale for every sheet?' : 'Use one scale for the whole sheet?', say, [others ? 'Change nothing' : hand ? `Keep ${scaleLabel(hand)}` : 'Keep the drawing\'s scales', `Use ${to}`]);
      if (app.doc !== doc || doc.pageIndex !== i || pick < 0) return;       // closed without an answer: nothing has been decided
      if (pick === 0) return others ? undefined : settle(i);                 // "Keep ..." is an answer about this sheet, "Change nothing" is not
    }
    app.setScale(mpp, all);
    settle(i);
    const off = all ? (app.doc.vps || []).filter((v, k) => views(k).length && !views(k).every(x => near(x.mpp, mpp, 0.02))).length : 0;
    app.ui.toast(`Scale ${scaleLabel(mpp)} on ${all ? 'every page' : 'this page'}${off ? `. ${off} ${off === 1 ? 'sheet is' : 'sheets are'} plotted at another scale.` : ''}`);
  }
  /** Drop what was set by hand for this page, and measure what is on it again at the scales the drawing gives. */
  function backToDrawing(i) {
    const sc = app.doc.scale;
    calibrating = null;
    app.pushUndo();
    if (sc.def != null) sc.pages[i] = 0; else delete sc.pages[i];
    const now = m => app.scaleFor(m) || ofPage(i);
    const list = app.markups.filter(m => m.page === i && MEASURE_TYPES.has(m.type) && !app.theirScale(m) && now(m) !== m.mpp);
    for (const m of list) { m.mpp = now(m); if (m.type === 'sketch') fitSketch(m); }
    app.changed();
    app.ui.toast(inWords(i));
  }

  // ---- measuring something known ----------------------------------------------
  function measureKnown() {
    app.ui.closeSheet({ soft: true });
    const page = app.doc.pageIndex;
    if (app.tool !== 'dim') { quiet = true; try { app.setTool('dim'); } finally { quiet = false; } }
    calibrating = { doc: app.doc, page, had: new Set(app.markups.map(m => m.id)) };
    app.ui.hint('Draw a line over a dimension you know');
  }
  app.on('change', () => {
    if (!calibrating) return;
    const { doc, page, had } = calibrating;
    if (app.doc !== doc || doc.pageIndex !== page) { calibrating = null; return; }
    const m = app.markups.find(x => x.type === 'dim' && x.page === page && !had.has(x.id));
    if (!m) return;
    calibrating = null;
    app.ui.hint(null);
    setTimeout(() => { if (app.doc === doc && app.getMarkup(m.id)) calibrate(m); }, 0);       // once the tool has finished with it
  });

  /** Set the scale from a line whose real length is known. */
  /**
   * Ask for the true length of a line and set the scale from it. The unit stands beside the figure, the one last used is
   * chosen, and one that is typed counts before it. `was`: what had been typed, when it is asked again.
   */
  function calibrate(m, was = '') {
    const pts = Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y);
    let unit = app.prefs.calUnit === 'mm' ? 'mm' : 'm';
    const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', id: 'cal-len', value: was }), says = h('p', { class: 'muted cal-says', role: 'status' });
    const read = () => lengthIn(input.value, unit), ratioOf = l => l.metres / pts / MPP_PER_RATIO;
    /** The same figure in the other of the two units, if only that gives a scale drawings are made at. */
    const other = l => { const o = lengthIn(l.figure, l.unit === 'mm' ? 'm' : 'mm'); return !o || ODD(ratioOf(o)) ? null : o; };
    const units = h('div', { class: 'seg', role: 'group', 'aria-label': 'Unit' }, ['mm', 'm'].map(u => h('button', { type: 'button', 'data-unit': u, onclick: () => { const l = read(); unit = u; if (l) input.value = l.figure; paint(); } }, u)));
    function paint() {
      const l = read(), now = l ? l.unit : unit, r = l && pts > 0 ? ratioOf(l) : 0;
      for (const b of units.children) b.setAttribute('aria-pressed', String(b.dataset.unit === now));
      input.placeholder = now === 'mm' ? 'e.g. 3600' : 'e.g. 3.6';
      const o = r && ODD(r) && other(l);
      says.textContent = !r ? '' : ODD(r) ? `${l.text} makes the scale ${ratioSaid(r)}. Drawings are not made at that scale.${o ? ` ${o.text} makes it ${ratioSaid(ratioOf(o))}.` : ''}`
        : `${l.text} makes the scale ${ratioSaid(r)}.${USUAL.includes(snapRatio(r)) ? '' : ' That is no usual scale. It can be right on a reduced or enlarged print.'}`;
    }
    const apply = async all => {
      const l = read();
      if (!l || !(pts > 0)) return app.ui.toast('Type the real length, such as 1200 mm or 1.2 m');
      const use = x => { if (x.unit !== 'cm') { app.prefs.calUnit = x.unit; app.savePrefs(); } setHand(x.metres / pts, all); };
      const r = ratioOf(l);
      if (!ODD(r)) { app.ui.closeSheet(); return use(l); }
      const doc = app.doc, o = other(l), ways = [...(o ? [o] : []), null, l];
      const pick = await app.ui.choose('Is that the length?', `${l.text} makes the scale ${ratioSaid(r)}. Drawings are made at scales from 1:1 to 1:5000.`,
        ways.map(x => (x ? `Use ${x.text}, ${ratioSaid(ratioOf(x))}` : 'Type it again')));
      if (pick < 0 || app.doc !== doc || !app.getMarkup(m.id)) return;
      if (ways[pick]) use(ways[pick]); else calibrate(m, input.value);
    };
    input.addEventListener('input', paint);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(false); } });
    paint();
    app.ui.openSheet('Calibrate', [
      h('p', {}, 'How long is this line in real life?'),
      h('div', { class: 'field' }, h('label', { for: 'cal-len' }, 'Its real length'), h('div', { class: 'cal-row' }, input, units)),
      says,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => apply(false) }, 'Set for this page'),
        h('button', { class: 'btn', onclick: () => apply(true) }, 'Set for every page')),
    ]);
    setTimeout(() => input.focus(), 50);
  }

  // ---- when a measuring tool is picked ----------------------------------------
  const stage = app.el.stage;
  stage.addEventListener('pointerdown', () => { down = true; }, true);
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { down = false; }, true);
  const inHand = () => down || app.editing || app.tools.tapping || app.tools.pending || app.ui.boxOpen() || !$('busy').hidden || !$('home').hidden;
  /** Wait until nothing is being drawn and no sheet is open. False if `still` stops being so first. */
  async function lull(still) { while (still()) { if (!inHand()) return true; await wait(200); } return false; }

  /** A measuring tool has been picked, or (`turned`) a new page has come up with one still in hand. */
  async function onMeasure(turned = false) {
    if (quiet || !app.doc) return;
    calibrating = null;
    const doc = app.doc, i = doc.pageIndex, my = ++turn, here = () => my === turn && app.doc === doc && doc.pageIndex === i;
    await ensure();
    if (!here()) return;
    const p = await printedOf(i);
    if (!here()) return;
    if (!ofPage(i)) {
      // Something may already have been drawn without a scale while the sheet was being read: ask all the same.
      const wanted = () => here() && !ofPage(i) && (measuring() || app.markups.some(m => m.page === i && MEASURE_TYPES.has(m.type) && !m.mpp));
      if ((turned && asked.has(`${doc.id} ${i}`)) || !await lull(wanted)) return;          // leafing through: once per page is enough
      asked.add(`${doc.id} ${i}`);
      return offer(i, p);
    }
    const c = conflict(i), once = c && `${doc.id} ${i} ${c.key}`;
    if (c && warn(i) && !asked.has(once)) {
      repaint();
      if (!await lull(() => here() && warn(i)) || asked.has(once)) return;
      asked.add(once);
      return ask(i);
    }
    const said = `${doc.id} ${i} ${label(i)}`;
    if (told.has(said) || !measuring()) return;
    told.add(said);
    app.ui.toast(inWords(i));
  }

  /** No scale in the drawing: offer what is printed on the sheet, if anything is. */
  async function offer(i, p) {
    const doc = app.doc, here = toUse(p), drawn = asDrawn(p.said, p.paper).slice(0, 2);
    if (!here.length) return open({ box: true });
    const odd = !p.paper && p.said.list.some(s => s.paper);
    const say = odd ? `${who(p)} says ${p.said.text}, but this page is ${sizeText(p.info)}, so that may be wrong here. Measuring something you know is safer.`
      : drawn.length ? `${who(p)} says ${p.said.text}, but this sheet is ${p.paper}. If it was drawn on ${p.paper}, that is ${andList(drawn.map(ratioText))}. If it was enlarged, it is ${andList(here.slice(drawn.length).map(ratioText))}. Measuring something you know is safer.`
      : !asPrinted(p) ? `${who(p)} says ${p.said.text}. This sheet is ${p.paper}, so that is ${andList(here.map(ratioText))} here. Use it?`
        : `${who(p)} says ${p.said.text}. Use ${here.length > 1 ? 'one of them' : 'it'}?`;
    const pick = await app.ui.choose('Set the scale', say, [...here.map(r => `Use ${ratioText(r)}`), 'Choose another', 'Measure something known']);
    if (app.doc !== doc || doc.pageIndex !== i || pick < 0) return;
    if (here[pick]) setHand(here[pick] * MPP_PER_RATIO, false);
    else if (pick === here.length) open({ box: true });
    else measureKnown();
  }

  /** Two sources differ: say so and let the user choose. */
  async function ask(i) {
    const doc = app.doc, c = conflict(i);
    if (!c) return;
    const pick = await app.ui.choose('Check the scale', c.say, [c.keep, ...c.use.map(u => u.label), ...(doc.pageCount > 1 ? ['Check every sheet'] : [])]);
    if (app.doc !== doc || doc.pageIndex !== i || pick < 0) return;
    if (pick === 0) settle(i);
    else if (c.use[pick - 1]) c.use[pick - 1].go();
    else check();
  }

  // ---- the scale sheet ------------------------------------------------------
  const sizeText = info => (info ? `${Math.round(Math.min(info.w, info.h) * MM)} × ${Math.round(Math.max(info.w, info.h) * MM)} mm` : '');
  const saidText = p => (p.said ? p.said.text : 'None');

  /** The sheet in small, with each view where it is and its scale in it. */
  function plan(i, info) {
    const back = invert(info.matrix), w = Math.min(260, (130 * info.w) / info.h);
    return h('div', { class: 'sc-plan', style: `width:${Math.round(w)}px;aspect-ratio:${info.w}/${info.h}`, 'aria-hidden': 'true' }, views(i).slice(0, 60).map(v => {
      const a = put(back, v.box[0], v.box[1]), b = put(back, v.box[2], v.box[3]);
      const pc = (n, of) => Math.max(0, Math.min(100, (n / of) * 100)), l = pc(Math.min(a[0], b[0]), info.w), t = pc(Math.min(a[1], b[1]), info.h);
      return h('span', { style: `left:${l}%;top:${t}%;width:${pc(Math.max(a[0], b[0]), info.w) - l}%;height:${pc(Math.max(a[1], b[1]), info.h) - t}%` }, scaleLabel(v.mpp));
    }));
  }

  /** What is in use on this page and why, what the drawing says and what the title block says. */
  function facts(i, p) {
    const hand = byHand(i), d = distinct(views(i)), c = conflict(i), open = c && !settled(i, c), read = !!app.doc.vps;
    const why = hand ? (app.doc.scale.pages[i] ? 'Set by hand for this page.' : 'Set by hand for every page.')
      : d.length > 1 ? 'Read from the drawing. A measurement takes the scale of the view it is in.' : d.length ? 'Read from the drawing.'
        : read ? 'The drawing does not carry its scale.' : 'Reading the drawing…';
    const row = (name, ...what) => h('div', { class: 'sc-row' }, h('span', { class: 'muted' }, name), h('div', {}, what));
    const use = (text, go) => h('button', { class: 'btn slim', onclick: () => { app.ui.closeSheet({ soft: true }); go(); } }, text);
    const now = hand || d.length ? (label(i)) : 'Not set';
    const here = p ? ratiosHere(p.said, p.paper) : [], drawn = p ? asDrawn(p.said, p.paper) : [], same = p && p.said && p.said.title ? agrees(p.said, p.paper, views(i)) : null;
    const printedNote = !p || !p.said || p.said.kind !== 'scale' ? '' : [
      drawn.length ? `This sheet is ${p.paper}: ${andList(drawn.map(ratioText))} if it was drawn on ${p.paper}, ${andList(here.map(ratioText))} if it was enlarged.` : !asPrinted(p) ? `This sheet is ${p.paper}, so that is ${andList(here.map(ratioText))} here.` : !p.paper && p.said.list.some(s => s.paper) ? `This page is ${sizeText(p.info)}, so that may be wrong here.` : '',
      same ? 'Matches the drawing.' : same === false ? 'Differs from the drawing.' : '',
    ].filter(Boolean).join(' ');
    return [
      h('div', { class: 'sc-now' }, h('span', { class: 'muted' }, 'This page'), h('b', {}, now), h('span', { class: 'muted' }, why)),
      open ? h('div', { class: 'sc-warn' }, h('span', { html: app.ui.icon('warn', 22) }), h('div', {}, h('p', {}, c.say), h('div', { class: 'row tight' },
        h('button', { class: 'btn slim', onclick: () => { settle(i); app.ui.closeSheet({ soft: true }); } }, c.keep), c.use.map(u => use(u.label, u.go))))) : null,
      h('div', { class: 'sc-facts' },
        row('Drawing', h('b', {}, !read ? 'Reading…' : d.length ? (d.length > 4 ? `${d.length} scales` : plottedAt(d)) : 'None'), views(i).length > 1 && p && p.info ? plan(i, p.info) : null),
        row('Title block', h('b', {}, !p ? 'Reading…' : p.said && !p.said.title ? 'None' : saidText(p)), p && p.said && !p.said.title ? h('span', { class: 'muted' }, `A label on the sheet says ${p.said.text}.`) : null, printedNote ? h('span', { class: 'muted' }, printedNote) : null),
        row('Paper', h('b', {}, p && p.info ? p.paper || sizeText(p.info) : '…'))),
      !hand && !d.length && here.length ? h('div', { class: 'row tight' }, here.slice(0, 2).map(r => use(`Use ${ratioText(r)}`, () => setHand(r * MPP_PER_RATIO, false)))) : null,
      hand && d.length ? h('div', { class: 'row tight' }, use('Go back to the drawing\'s own scale', () => backToDrawing(i))) : null,
    ].filter(Boolean);
  }

  /**
   * The Measurements panel. `box`: as a question in the middle, for when it is the app that asks: beside the drawing it would
   * easily be missed, and would then stay there.
   */
  let front = null;            // paints the top of the panel anew
  let allCounts = false;       // every line of the counts, not only the first few

  /** What has been measured and counted on a sheet, added up by kind. Pressing a line picks what is in it. */
  function totals(i) {
    const g = app.report.gather(m => m.page === i), of = type => g.measures.filter(m => m.type === type);
    const row = (name, n, value, list) => h('button', { class: 'ms-row', title: 'Pick them on the drawing', onclick: () => { app.ui.closeSheet({ soft: true }); app.selectMany(list.map(m => m.id)); } },
      h('span', { class: 'ms-name' }, name, n ? h('small', {}, n) : null), h('span', { class: 'num' }, value));
    const rows = [['path', 'Runs'], ['dim', 'Lengths'], ['area', 'Areas'], ['sketch', 'Drawn to scale']].flatMap(([type, name]) => {
      const list = of(type);
      if (!list.length) return [];
      const { figure, note } = app.report.sumOf(list);
      return [row(name, [list.length, note].filter(Boolean).join(', '), figure, list)];
    });
    const counts = g.counts.map(c => row(c.name, '', String(c.total), c.of)), few = 8, cut = !allCounts && counts.length > few + 1;
    rows.push(...(cut ? counts.slice(0, few) : counts));
    return [
      h('h3', { class: 'sheet-group' }, 'On this sheet'),
      rows.length ? h('div', { class: 'ms-rows' }, rows) : h('p', { class: 'muted ms-none' }, 'Nothing measured or counted yet.'),
      cut ? h('button', { class: 'btn slim ms-all', onclick: () => { allCounts = true; if (front) front(true); } }, `Show all ${counts.length} counts`) : null,
    ].filter(Boolean);
  }
  function open({ box = false } = {}) {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    const doc = app.doc, i = doc.pageIndex, top = h('div', {}), sums = h('div', { class: 'ms-sums' });
    let says = '';
    const state = () => `${label(i)} ${JSON.stringify(app.doc.scale || null)}`;
    const paint = () => { says = state(); app.ui.redraw(top, () => top.replaceChildren(...facts(i, known.get(i))), [doc, i]); };
    let had = '';                                        // the markups the totals were last worked out from
    const add = again => {
      const now = app.markups.filter(m => m.page === i && (MEASURE_TYPES.has(m.type) || m.type === 'count' || m.type === 'stamp' || m.type === 'ext')), key = JSON.stringify(now.map(m => [m.id, m.type, m.name, m.label, m.subj, m.mpp, m.pts, m.p1, m.p2, m.mm]));
      if (!again && key === had) return;
      had = key;
      app.ui.redraw(sums, () => sums.replaceChildren(...totals(i)), [doc, i]);
    };
    let chosen = byHand(i);
    const custom = h('input', { type: 'text', inputmode: 'decimal', id: 'scale-custom', placeholder: 'e.g. 75', value: '' });
    const chips = h('div', { class: 'pop-row wide' });
    const mark = () => { for (const b of chips.children) b.setAttribute('aria-pressed', String(!!chosen && near(Number(b.dataset.n) * MPP_PER_RATIO, chosen, 1e-6))); };
    for (const n of RATIOS) chips.append(h('button', { class: 'chip', 'data-n': n, onclick: () => { chosen = n * MPP_PER_RATIO; custom.value = ''; mark(); } }, `1:${n}`));
    mark();
    // "75" or "1:75", with a point or a comma.
    custom.addEventListener('input', () => { const v = parseFloat(custom.value.replace(/^\s*1\s*:/, '').replace(',', '.')); chosen = v > 0 && v <= 1e5 ? v * MPP_PER_RATIO : null; mark(); });
    const apply = all => {
      if (!chosen) return app.ui.toast('Pick a scale first');
      app.ui.closeSheet({ soft: true });
      setHand(chosen, all);
    };
    paint();
    if (!box) add(true);
    app.ui.openSheet('Drawing scale', [
      box ? null : sums,
      box ? null : h('h3', { class: 'sheet-group' }, 'Drawing scale'),
      top,
      h('h3', { class: 'sheet-group' }, 'Set it by hand'),
      chips,
      h('div', { class: 'field' }, h('label', { for: 'scale-custom' }, 'Another scale, 1 to'), custom),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => apply(false) }, 'Use on this page'),
        h('button', { class: 'btn', onclick: () => apply(true) }, 'Use on every page')),
      h('p', { class: 'muted small sc-hint' }, 'No scale on the sheet, or a reduced print? Draw a line over a dimension you know and type its real length.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn slim', html: `${app.ui.icon('dim', 20)}<span>Measure something known</span>`, onclick: measureKnown }),
        doc.pageCount > 1 ? h('button', { class: 'btn slim', html: `${app.ui.icon('pages', 20)}<span>Check every sheet</span>`, onclick: check }) : null),
    ].filter(Boolean), box ? {} : { panel: 'measure' });
    if (!box) front = again => { if (app.doc !== doc || doc.pageIndex !== i || !top.isConnected) return; if (state() !== says) paint(); add(again === true); };
    (async () => {
      const there = () => app.doc === doc && top.isConnected;
      await ensure();
      if (there()) paint();
      if (!there() || known.has(i)) return;
      await printedOf(i);
      if (there()) { paint(); repaint(); }
    })();
  }

  // ---- every sheet ----------------------------------------------------------
  /** Page by page: the scale it is plotted at against the one printed on it. Stops when the sheet is closed. */
  function check() {
    if (!app.doc) return;
    const doc = app.doc, n = doc.pageCount;
    let live = true;
    const status = h('p', { class: 'muted', role: 'status' }, 'Reading the drawing…');
    const cell = text => h('span', { class: 'sc-cell' }, text);
    const rows = Array.from({ length: n }, (_, i) => {
      const plotted = cell('…'), says = cell('…'), result = h('span', { class: 'sc-res' }), note = h('small', { class: 'muted', hidden: true });
      const b = h('button', { class: 'sc-line', 'aria-current': i === doc.pageIndex ? 'page' : null, onclick: () => { app.ui.closeSheet({ soft: true }); if (i !== doc.pageIndex) app.goPage(i); } }, h('span', { class: 'sc-name' }, app.sheets.nameOf(i), note), plotted, says, result);
      return { b, plotted, says, result, note };
    });
    app.ui.openSheet('Check every sheet', [
      status,
      h('div', { class: 'sc-table' }, h('div', { class: 'sc-line sc-head' }, h('span', { class: 'sc-name' }, 'Sheet'), cell('Plotted'), cell('Printed'), h('span', { class: 'sc-res' }, 'Result')), rows.map(r => r.b)),
      h('p', { class: 'muted small sc-hint' }, 'Plotted is the scale stored in the PDF. Printed is what the title block says. Tap a sheet to go to it.'),
    ], { wide: true, onClose: () => { live = false; repaint(); } });
    const cur = rows[doc.pageIndex];
    if (doc.pageIndex > 6) cur.b.scrollIntoView({ block: 'center' });
    (async () => {
      const going = () => live && app.doc === doc;
      await ensure();
      if (!going()) return;
      rows.forEach((r, i) => { const d = distinct(views(i)); r.plotted.textContent = !d.length ? 'None' : d.length > 2 ? `${d.length} scales` : andList(d.map(v => scaleLabel(v.mpp))); });
      let differ = 0, none = 0;
      for (let i = 0; i < n; i++) {
        status.textContent = `Reading sheet ${i + 1} of ${n}…${differ ? ` ${differ} ${differ === 1 ? 'differs' : 'differ'} so far.` : ''}`;
        const p = await printedOf(i);
        if (!going()) return;
        const r = rows[i], c = conflict(i), v = verdict(i, p), converted = p.said && p.said.kind === 'scale' && !asPrinted(p);
        r.says.textContent = !p.said || !p.said.title ? 'None' : converted && asDrawn(p.said, p.paper).length ? `${p.said.text}, on ${p.paper}` : converted ? `${p.said.text}, ${andList(ratiosHere(p.said, p.paper).map(ratioText))} on ${p.paper}` : p.said.text;
        const about = byHand(i) ? `Set by hand: ${label(i)}` : c && settled(i, c) ? 'Kept as plotted' : '';
        r.note.textContent = about; r.note.hidden = !about;
        r.result.className = `sc-res ${v}`;
        r.result.innerHTML = v === 'none' ? '' : app.ui.icon(v === 'ok' ? 'check' : 'warn', 18);
        r.result.append({ ok: 'OK', differs: 'Differs', none: 'None' }[v]);
        if (v === 'differs') differ++; else if (v === 'none') none++;
      }
      status.textContent = [
        differ ? `${differ} of ${n} sheets ${differ === 1 ? 'has' : 'have'} scales that differ: plotted, printed or set by hand.` : none < n ? 'No differences found.' : 'Nothing to compare on any sheet.',
        none && none < n ? `${none} could not be checked: the drawing or the title block gives no scale there.` : '',
      ].filter(Boolean).join(' ');
    })();
  }

  // ---- wiring ---------------------------------------------------------------
  const opened = new WeakSet();
  let last = null;
  app.on('doc', doc => {
    // A drawing has been opened, or its pages were edited: nothing known about the old pages holds, nor what was asked about them.
    // One that only comes back to the front (tabs.js) has been asked about.
    const back = doc !== last && opened.has(doc);
    opened.add(last = doc);
    if (!back) for (const set of [asked, told]) for (const k of [...set]) if (k.startsWith(`${doc.id} `)) set.delete(k);
    toPdf = new Map(); printed = new Map(); known = new Map();
    calibrating = null; turn++;
    learnMeasured();
  });
  app.on('page', i => {
    toPdf.set(i, app.doc.pageInfo.matrix);
    if (calibrating && calibrating.page !== i) { calibrating = null; app.ui.hint(null); }
    if (measuring()) onMeasure(true);
  });
  app.on('props', ({ type, actions, act }) => { if (MEASURE_TYPES.has(type) && warn(app.doc.pageIndex)) actions.unshift(act('warn', 'Check scale', () => ask(app.doc.pageIndex), 'danger')); });
  // Set by hand, taken back with Undo, read from the drawing: a panel that is open says so at once.
  const follow = onceAFrame(() => { if (front) front(); });
  app.on('state', follow);
  app.ui.scaleSheet = () => open();              // the name the tools and the properties bar know it by
  app.ui.registerPanel('measure', { title: 'Measurements', short: 'Measure', icon: 'scale', open: () => open() });

  app.scales = { name: scaleLabel, ofPage, at, placeOf, remark, label, views, onMeasure: () => onMeasure(), open: how => open(how), ensure, warn, check, calibrate, known: measureKnown, printed: i => printedOf(i).then(p => p.said) };
}
