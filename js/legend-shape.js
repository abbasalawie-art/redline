// How a legend is drawn: a table of what has been placed and counted. Shared by the screen and the PDF export.
// Everything in the table is in the record itself (m.rows, kept up to date by legend.js), so the screen, the PDF, undo
// and any other copy of the drawing show the same thing without looking anything up.
import { clamp, rectPath } from './geometry.js';

// All of these are times the text height.
const PAD = 0.6;              // clear space at the sides of a cell
const ROW = 2.3;              // a row with a one-line name
const LINE = 1.15;            // from one line of a name to the next
const PIC_H = 1.75, PIC_W = 4; // the most room a symbol gets
const NAME = 16;              // the widest a name may be before it breaks
const TITLE = 1.2;            // the title's letters
const FOOT = 0.8;             // those of what is still open, under the table

const MAX_ROWS = 500;         // a record can come out of any PDF: never draw without end
const FULL = 0.9;             // how much of the page's height a table may take before it starts another column

// What tables were last drawn with. A corner can only be dragged once its table has been on screen.
let seen = null;

const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const num = (v, or) => (Number.isFinite(v) && v > 0 ? v : or);
const inkOf = m => (isHex(m.color) ? m.color : '#111111');
/** A colour most of the way to white, for the thin rules. */
const pale = c => `#${[1, 3, 5].map(i => Math.round(255 - (255 - parseInt(c.slice(i, i + 2), 16)) * 0.3).toString(16).padStart(2, '0')).join('')}`;
const plain = (font, s) => font.clean(String(s ?? '').slice(0, 300)).replace(/\s+/g, ' ').trim();
const listed = m => (Array.isArray(m.rows) ? m.rows : []).filter(r => r && typeof r === 'object').slice(0, MAX_ROWS);
const shows = (m, what) => !m.show || m.show[what] !== false;

/** The start of a line that is too long, ending in dots. */
function cut(font, s, size, w) {
  if (font.width(s, size) <= w) return s;
  while (s && font.width(`${s}...`, size) > w) s = s.slice(0, -1);
  return `${s.trimEnd()}...`;
}
/** A name on one line, or two at the most. */
function nameLines(font, s, size) {
  const all = font.wrap(s, size, NAME * size);
  if (all.length < 3) return all;
  let last = all[1];
  while (last && font.width(`${last}...`, size) > NAME * size) last = last.slice(0, -1);
  return [all[0], `${last.trimEnd()}...`];
}
/** How big a symbol is drawn: as large as its cell allows, in its own proportions. */
function picSize(a, size) {
  if (!a || !(a.w > 0) || !(a.h > 0)) return { w: PIC_H * size, h: PIC_H * size };
  const s = Math.min((PIC_W * size) / a.w, (PIC_H * size) / a.h);
  return { w: a.w * s, h: a.h * s };
}

/** Share the rows out over as few columns as fit in the height there is, as evenly as they will go. */
function columnsOf(rows, room) {
  const tallest = Math.max(...rows.map(r => r.h)), total = rows.reduce((t, r) => t + r.h, 0);
  const fill = cap => {
    const cols = [[]];
    let used = 0;
    for (const r of rows) {
      if (used && used + r.h > cap + 1e-6) { cols.push([]); used = 0; }
      cols[cols.length - 1].push(r);
      used += r.h;
    }
    return cols;
  };
  const n = fill(Math.max(room, tallest)).length;
  if (n === 1) return [rows];
  let cap = Math.max(tallest, total / n);
  while (fill(cap).length > n) cap += tallest * 0.2;
  return fill(cap);
}

/** Where everything goes: sizes only, with the table's top left corner at 0, 0. */
function layout(m, font, assets) {
  const size = num(m.size, 10), counts = shows(m, 'counts');
  const w = s => font.width(s, size), high = v => v.reduce((t, r) => t + r.h, 0);
  const rows = listed(m).map(r => {
    const label = plain(font, r.label) || (r.kind === 'count' ? 'Count' : 'Symbol'), lines = nameLines(font, label, size);
    const n = Number.isFinite(r.n) ? Math.round(r.n * 100) / 100 : 0, unit = plain(font, r.unit);
    const asset = r.kind === 'stamp' && assets ? assets.get(r.sym) : null;
    return { r, label, lines, n, count: counts ? `${n}${unit ? ` ${unit}` : ''}` : '', asset, pic: picSize(asset, size), h: (ROW + (lines.length - 1) * LINE) * size };
  });
  const none = rows.length ? '' : 'Nothing to list yet';
  // A total says nothing when there is one row, or no numbers.
  const sum = counts && rows.length > 1 && shows(m, 'total') ? String(Math.round(rows.reduce((t, r) => t + r.n, 0) * 100) / 100) : '';
  const picW = Math.max(PIC_H * size, ...rows.map(r => r.pic.w));
  const nameW = Math.max(3 * size, ...rows.flatMap(r => r.lines.map(w)));
  const countW = Math.max(0, ...rows.map(r => w(r.count)));
  const pad = PAD * size, tSize = TITLE * size;
  let colW = none ? w(none) + 2 * pad : pad + picW + pad + nameW + (counts ? 1.4 * size + countW : 0) + pad;

  let title = plain(font, m.title);
  const titleH = title ? 2.1 * tSize : 0, sumH = sum ? ROW * size : 0;
  const paperH = m.paper && num(m.paper.h, 0);
  const cols = none ? [[]] : columnsOf(rows, paperH ? paperH * FULL - titleH - sumH : Infinity);
  // The title may widen the table, up to a point; so may the total.
  const least = Math.max(title ? Math.min(font.width(title, tSize), 24 * size) + 2 * pad : 0, sum ? w('Total') + w(sum) + 2 * pad + 1.4 * size : 0);
  colW = Math.max(colW, least / cols.length);
  const W = colW * cols.length;
  title = title && cut(font, title, tSize, W - 2 * pad + 0.01);
  const bodyH = none ? ROW * size : Math.max(...cols.map(high));
  // What is not sure about the numbers goes with them. It never makes the table wider: it takes as many lines as it needs.
  const fSize = FOOT * size, notes = counts && Array.isArray(m.foot) ? m.foot.slice(0, MAX_ROWS).map(s => plain(font, s)).filter(Boolean) : [];
  const foot = notes.flatMap(s => font.wrap(s, fSize, W - 2 * pad)), footH = foot.length ? foot.length * 1.3 * fSize + pad : 0;
  return { size, pad, tSize, fSize, counts, rows, cols, none, title, sum, foot, notes, titleH, sumH, bodyH, footH, colW, picW, w: W, h: titleH + bodyH + sumH + footH };
}

/** How much room a legend takes up on the page. */
export function legendSize(m, font, assets) {
  const { w, h } = layout(m, font, assets);
  return { w, h };
}

/** { items, box, text } for a legend markup. `tools`: { path, stampItems } from shapes.js. */
export function legendParts(m, font, assets, { path, stampItems }) {
  seen = { font, assets };
  const L = layout(m, font, assets), { size, pad } = L;
  const x0 = m.at && Number.isFinite(m.at.x) ? m.at.x : 0, y0 = m.at && Number.isFinite(m.at.y) ? m.at.y : 0;
  const box = { x: x0, y: y0, w: L.w, h: L.h };
  const opacity = m.opacity ?? 1, ink = inkOf(m), coloured = shows(m, 'colours');
  const lw = 0.08 * size, x1 = x0 + L.w, top = y0 + L.titleH, end = top + L.bodyH;

  const thin = [], thick = [], pics = [], lines = [];
  const say = (s, x, mid) => { if (s) lines.push({ s, x, y: mid + size * 0.36 }); };
  L.cols.forEach((col, ci) => {
    const left = x0 + ci * L.colW, right = left + L.colW;
    if (ci) thin.push(['M', left, top], ['L', left, end]);
    let y = top;
    col.forEach((row, i) => {
      const mid = y + row.h / 2, r = row.r;
      if (i) thin.push(['M', left, y], ['L', right, y]);
      if (r.kind === 'count') {
        // The same tick the count tool leaves on the drawing.
        const s = size * 0.62, cx = left + pad + L.picW / 2;
        pics.push(path([['M', cx - s, mid - s * 0.05], ['L', cx - s * 0.3, mid + s * 0.7], ['L', cx + s, mid - s * 0.8]],
          { stroke: coloured && isHex(r.color) ? r.color : ink, w: s * 0.42, opacity }));
      } else {
        const p = row.pic, rect = { x: left + pad + (L.picW - p.w) / 2, y: mid - p.h / 2, w: p.w, h: p.h };
        pics.push(...stampItems({ rect, rot: 0, k: num(m.k, 1), tint: coloured && isHex(r.tint) ? r.tint : null, opacity }, row.asset, font));
      }
      row.lines.forEach((s, j) => say(s, left + 2 * pad + L.picW, mid + (j - (row.lines.length - 1) / 2) * LINE * size));
      say(row.count, right - pad - font.width(row.count, size), mid);
      y += row.h;
    });
    // A column that stops short is closed off under its last row.
    if (y < end - 0.01) thin.push(['M', left, y], ['L', right, y]);
  });
  if (L.none) say(L.none, x0 + pad, top + L.bodyH / 2);
  if (L.title) thick.push(['M', x0, top], ['L', x1, top]);
  if (L.sum) {
    thick.push(['M', x0, end], ['L', x1, end]);
    say('Total', x0 + pad, end + L.sumH / 2);
    say(L.sum, x1 - pad - font.width(L.sum, size), end + L.sumH / 2);
  }
  const under = end + L.sumH;
  if (L.foot.length) thick.push(['M', x0, under], ['L', x1, under]);

  const items = [path(rectPath(box), { fill: '#ffffff', opacity })];
  if (thin.length) items.push(path(thin, { stroke: pale(ink), w: 0.05 * size, opacity, cap: 'butt' }));
  if (thick.length) items.push(path(thick, { stroke: ink, w: lw, opacity, cap: 'butt' }));
  items.push(...pics);
  if (L.title) items.push({ t: 'text', lines: [{ s: L.title, x: x0 + pad, y: y0 + L.titleH / 2 + L.tSize * 0.36 }], size: L.tSize, color: ink, opacity });
  if (lines.length) items.push({ t: 'text', lines, size, color: ink, opacity });
  if (L.foot.length) items.push({ t: 'text', lines: L.foot.map((s, i) => ({ s, x: x0 + pad, y: under + pad / 2 + (i + 0.95) * 1.3 * L.fSize })), size: L.fSize, color: ink, opacity });
  // The frame goes on last, just inside the edge, so nothing of the table sticks out past its box.
  items.push(path(rectPath({ x: x0 + lw / 2, y: y0 + lw / 2, w: L.w - lw, h: L.h - lw }), { stroke: ink, w: lw, opacity, join: 'miter' }));

  const text = [L.rows.map(r => (L.counts ? `${r.label} ${r.count}` : r.label)).join(', ') || L.title || 'Legend', ...L.notes].join('. ');
  return { items, box, text };
}

/** The nearest text height a legend may have: readable on paper, and not wider than the page. */
export function legendTextSize(m, size, font = seen && seen.font, assets = seen && seen.assets) {
  const k = num(m.k, 1), least = 4 * k, wide = m.paper && num(m.paper.w, 0);
  let s = clamp(num(size, 10 * k), least, 40 * k);
  if (wide && font) while (s > least && layout({ ...m, size: s }, font, assets).w > wide) s = Math.max(least, s * 0.95);
  return Math.round(s * 10) / 10;
}

/** Drag the corner handle: the whole table grows or shrinks, its top left corner stays put. */
export function dragLegend(m, id, p) {
  if (id !== 'se' || !seen || !m.at) return;
  const { w, h } = layout(m, seen.font, seen.assets);
  // How far along the table's diagonal the finger is: steady for a tall thin table as well as a wide one.
  const f = ((p.x - m.at.x) * w + (p.y - m.at.y) * h) / (w * w + h * h);
  m.size = legendTextSize(m, num(m.size, 10) * Math.max(f, 0.01));
}

/** Keep the table on its page, if the page's size is known. */
export function keepOnPage(m, { w, h }) {
  if (!m.paper || !m.at) return;
  m.at.x = clamp(m.at.x, 0, Math.max(0, num(m.paper.w, Infinity) - w));
  m.at.y = clamp(m.at.y, 0, Math.max(0, num(m.paper.h, Infinity) - h));
}
