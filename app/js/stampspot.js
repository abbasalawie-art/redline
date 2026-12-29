// Where a stamp can go so that it covers nothing: on one sheet, and on a whole set in the same place.
// No DOM in here: it works on the pixels of a small picture of each sheet, in the browser and in Node tests alike.
//
// A place is kept as a corner of the sheet and the way from there, in units of the sheet's own size (k), so that it is the
// same place to the eye on an A3 and on an A1.

import { pathBounds } from './geometry.js';

const COLS = 200;             // cells across the longer side: 4 mm on an A1
const PALE = 24;              // how far from the colour of the paper still counts as paper
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const STEP = 7;               // points between the places that are tried, at k = 1

/**
 * What is drawn where, from the pixels of a picture of the sheet (`data` as canvas gives them, `W` x `H`): a table of sums,
 * so that any box can be asked about at once. `boxes` are places that count as drawn on, in parts of the sheet.
 */
export function inkMap(data, W, H, boxes = []) {
  const cell = Math.max(W, H) / COLS, cols = Math.max(1, Math.round(W / cell)), rows = Math.max(1, Math.round(H / cell)), on = new Uint8Array(cols * rows);
  // The paper is what there is most of: a scan is not white.
  const seen = new Uint32Array(64), grey = i => data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  for (let i = 0; i < data.length; i += 4 * 7) seen[grey(i) >> 2]++;
  const paper = seen.indexOf(Math.max(...seen)) * 4 + 2;
  for (let y = 0, i = 0; y < H; y++) {
    const r = Math.min(rows - 1, Math.floor((y * rows) / H)) * cols;
    for (let x = 0; x < W; x++, i += 4) if (Math.abs(grey(i) - paper) > PALE) on[r + Math.min(cols - 1, Math.floor((x * cols) / W))] = 1;
  }
  const from = v => Math.max(0, Math.floor(v)), to = (v, most) => Math.min(most, Math.ceil(v));
  for (const b of boxes) for (let y = from(b.y * rows); y < to((b.y + b.h) * rows, rows); y++) for (let x = from(b.x * cols); x < to((b.x + b.w) * cols, cols); x++) on[y * cols + x] = 1;
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (let y = 0; y < rows; y++) for (let x = 0, line = 0; x < cols; x++) { line += on[y * cols + x]; sum[(y + 1) * (cols + 1) + x + 1] = sum[y * (cols + 1) + x + 1] + line; }
  return { cols, rows, sum };
}

const THIN = new Set(['count', 'path', 'dim', 'arrow', 'polyline', 'pen']);
/**
 * What a markup takes up, as boxes in points. A count is its ticks and its number, a line the way it goes: the box round all of it may be the whole
 * sheet, and a stamp has room in there. The inside of any other markup counts as taken, as that of a cloud. `d` = { bbox, parts } of buildShapes.
 */
export function takenBy(type, d, step) {
  if (!THIN.has(type)) return [d.bbox];
  const out = [], put = (x0, y0, x1, y1, r) => out.push({ x: Math.min(x0, x1) - r, y: Math.min(y0, y1) - r, w: Math.abs(x1 - x0) + 2 * r, h: Math.abs(y1 - y0) + 2 * r });
  for (const it of d.parts.flatMap(p => p.items)) if (it.t === 'path') {
    const r = it.stroke ? it.w / 2 : 0, subs = [];
    for (const c of it.d) { if (c[0] === 'M' || !subs.length) subs.push([]); subs.at(-1).push(c); }
    for (const sub of subs) {
      const b = pathBounds(sub);
      if (it.fill || sub.some(c => c[0] === 'Z')) { put(b.x0, b.y0, b.x1, b.y1, r); continue; }          // an arrow head, the box of a length
      let at = null;
      for (const c of sub) {
        const to = c.slice(-2), n = at ? Math.max(1, Math.ceil(Math.hypot(to[0] - at[0], to[1] - at[1]) / step)) : 0;
        for (let i = 0; i < n; i++) put(at[0] + (to[0] - at[0]) * i / n, at[1] + (to[1] - at[1]) * i / n, at[0] + (to[0] - at[0]) * (i + 1) / n, at[1] + (to[1] - at[1]) * (i + 1) / n, r);
        at = to;
      }
    }
  }
  return out.length ? out : [d.bbox];
}

/** How much of a box is drawn on, 0 to 1. The box is in points of a sheet `w` x `h`. */
export function inkIn(map, w, h, b) {
  const { cols, rows, sum } = map, at = (x, y) => sum[y * (cols + 1) + x], c = (v, most) => Math.max(0, Math.min(most, v));
  const x0 = c(Math.floor((b.x / w) * cols + 0.05), cols), x1 = c(Math.ceil(((b.x + b.w) / w) * cols - 0.05), cols), y0 = c(Math.floor((b.y / h) * rows + 0.05), rows), y1 = c(Math.ceil(((b.y + b.h) / h) * rows - 0.05), rows);
  const n = (x1 - x0) * (y1 - y0);
  return n > 0 ? (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / n : 1;
}

/** A place as a box on this sheet, and a box as a place. `s` = { w, h, k } of the sheet and { sw, sh } of the stamp on it. */
const boxAt = (s, p) => ({ x: p.c[1] === 'l' ? p.dx * s.k : s.w - p.dx * s.k - s.sw, y: p.c[0] === 't' ? p.dy * s.k : s.h - p.dy * s.k - s.sh, w: s.sw, h: s.sh });
export function placeOf(s, b) {
  const l = b.x + b.w / 2 < s.w / 2, t = b.y + b.h / 2 < s.h / 2;
  return { c: `${t ? 't' : 'b'}${l ? 'l' : 'r'}`, dx: (l ? b.x : s.w - b.x - b.w) / s.k, dy: (t ? b.y : s.h - b.y - b.h) / s.k };
}
const fits = (s, b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= s.w && b.y + b.h <= s.h;

/**
 * Where the title block begins, if the sheet number stands at `at`: the nearest line towards the middle that goes on nearly from one end of the
 * sheet to the other. { x, y } in parts of the sheet, null where there is no such line.
 */
function blockLine({ cols, rows, sum }, at) {
  const up = (x, y) => sum[y * (cols + 1) + x], col = c => (up(c + 1, rows) - up(c, rows)) / rows, row = r => (up(cols, r + 1) - up(cols, r)) / cols;
  const line = (part, n, drawn) => {
    if (part > 0.6) { for (let i = Math.floor(part * n) - 2; i >= n * 0.55; i--) if (drawn(i) > 0.7) return i / n; }
    else if (part < 0.4) for (let i = Math.ceil(part * n) + 2; i <= n * 0.45; i++) if (drawn(i) > 0.7) return (i + 1) / n;
    return null;
  };
  return { x: line(at.u, cols, col), y: line(at.v, rows, row) };
}
/**
 * Is this box on the title block, if the sheet number stands at { u, v } (parts of the sheet)? 2: yes. Where no line says how far it goes, 2 in
 * the corner of the number and 1 on the strips along its two edges, which may be the title block as well. 0: elsewhere. A title block has
 * empty fields, and a stamp in one of them would cover no line and still be in the wrong place.
 */
export function onBlock(s, b, at, line = null) {
  if (!at) return 0;
  if (line && (line.x ?? line.y) !== null) return (line.x !== null && (at.u > 0.5 ? b.x + b.w > line.x * s.w : b.x < line.x * s.w)) || (line.y !== null && (at.v > 0.5 ? b.y + b.h > line.y * s.h : b.y < line.y * s.h)) ? 2 : 0;
  const x = at.u > 0.6 ? b.x + b.w > (at.u - 0.1) * s.w : at.u < 0.4 ? b.x < (at.u + 0.1) * s.w : null, y = at.v > 0.6 ? b.y + b.h > (at.v - 0.08) * s.h : at.v < 0.4 ? b.y < (at.v + 0.08) * s.h : null;
  return (x ?? true) && (y ?? true) && (x || y) ? 2 : x || y ? 1 : 0;
}

/**
 * Where the stamp goes on every sheet. `sheets` = [{ map, w, h, k, sw, sh }] in points of the sheet, `want` = a place to keep
 * to (the one stamped by hand) or null, `avoid` = where the sheet number stands, { u, v }, or null.
 * Gives [{ x, y, clear, moved }] by sheet: `clear` = it covers nothing, `moved` = not in the place it has on the others.
 */
export function spots(sheets, { want = null, avoid = null, gap = 4 } = {}) {
  if (!sheets.length) return [];
  const line = new Map(avoid ? sheets.map(s => [s, blockLine(s.map, avoid)]) : []);
  const free = (s, b, g = gap) => fits(s, b) && inkIn(s.map, s.w, s.h, { x: b.x - g * s.k, y: b.y - g * s.k, w: b.w + 2 * g * s.k, h: b.h + 2 * g * s.k }) === 0;
  let home = want;
  if (!home) {
    // One place for all of them: near a corner, on as many sheets as possible clear. A little further in is a small price for one
    // more sheet; the corner of the title block is worse than being moved aside on every sheet.
    let best = -Infinity;
    const first = sheets[0];
    for (const c of CORNERS) for (let dx = STEP; dx < (first.w / first.k) * 0.4; dx += STEP) for (let dy = STEP; dy < (first.h / first.k) * 0.4; dy += STEP) {
      const p = { c, dx, dy }, away = (dx / first.w + dy / first.h) * first.k, cost = away * 0.35 + [0, 0.25, 2][onBlock(first, boxAt(first, p), avoid, line.get(first))] + (c[0] === 'b' ? 0.03 : 0);
      if (1 - cost <= best) continue;                                 // not even if it were clear everywhere
      const n = sheets.filter(s => free(s, boxAt(s, p))).length / sheets.length;
      if (n - cost > best) { best = n - cost; home = p; }
    }
  }
  return sheets.map(s => {
    const at = home ? boxAt(s, home) : { x: 0, y: 0 }, b = { x: Math.max(0, Math.min(s.w - s.sw, at.x)), y: Math.max(0, Math.min(s.h - s.sh, at.y)), w: s.sw, h: s.sh };
    // Where somebody put it by hand it may well touch a line: that is how they want it. Only what it would hide counts.
    if (free(s, b) || (want && inkIn(s.map, s.w, s.h, b) < 0.02)) return { x: b.x, y: b.y, clear: true, moved: false };
    // The nearest place that is clear, however far: a stamp out of line is a smaller thing than one that covers the drawing. If there is none
    // with some room round it, one it only just fits in. On the title block only if there is no other.
    const near = [null, null], far = [Infinity, Infinity];
    for (const [g, step] of [[gap, STEP], [0, STEP / 3]]) {
      const d = step * s.k;
      for (let y = b.y % d; y <= s.h - s.sh; y += d) for (let x = b.x % d; x <= s.w - s.sw; x += d) {
        const off = Math.hypot(x - b.x, y - b.y), box = { x, y, w: s.sw, h: s.sh }, on = onBlock(s, box, avoid, line.get(s)) === 2 ? 1 : 0;
        if (off < far[on] && free(s, box, g)) { far[on] = off; near[on] = { x, y }; }
      }
      if (near[0]) break;
    }
    const got = near[0] || near[1];
    return got ? { ...got, clear: true, moved: true } : { x: b.x, y: b.y, clear: false, moved: false };
  });
}
