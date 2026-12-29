// Finding a symbol again: given the strokes of one downlight, where else on the sheet are the same strokes, moved, turned
// or mirrored? Works on the pieces of strokes.js, knows nothing of the app.
//
// How: the rarest of the symbol's pieces is looked up on the sheet by its size. Each place it is found gives a guess where
// the whole symbol would be; the guess is then checked piece by piece, brought to its best fit and checked again. What is
// left over inside the symbol's outline is looked at as well: a batten with an emergency light in it has all the strokes
// of a plain batten, and one more circle. Which code belongs to which symbol is the matter of alike-pair.js.
//
// All that can take long is written as a generator (function*), which gives way every few hundred tries: the app goes
// through it a slice at a time, so that the screen stays alive, and a test runs it in one go.

import { SEG, ARC, RING, FILL, TEXT, PIC } from './strokes.js';
import { isGrey, gap, join, inside, within as within0, inLegend, codeInRow, pairUp, touching, says, typeOf, CODEY, AWAY } from './alike-pair.js';
export { pairUp, touching, tagsOf, linesOf, inLegend, says } from './alike-pair.js';

const N = 8;
const TOL = 0.45;                     // how far an end may be off, in points: a plot at 600 dots an inch rounds every end to 0.12

/** Weight of a piece in the count of what matches: about how much ink there is to see. */
const weigh = (kind, s, e) => kind === FILL ? Math.min(60, 4 * Math.sqrt(s)) : kind === TEXT ? Math.max(4, s * 1.2) : kind === PIC ? 0 : Math.max(0.05, s);
export const looksGrey = isGrey;

/** A generator from one end to the other in one go. */
export const through = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
/** The same in slices of so many milliseconds, with a breath in between: breath() may throw to stop it. */
export async function slowly(g, breath, slice = 24) {
  for (let t = performance.now(), r = g.next(); ; r = g.next()) { if (r.done) return r.value; if (performance.now() - t > slice) { await breath(); t = performance.now(); } }
}

/** Pieces of one sheet in a grid by their middle, so that "what is here" is quick to ask. */
export class Sheet {
  constructor(P, cell = 6) {
    const { n, at } = P, nx = Math.ceil(P.W / cell) + 2, ny = Math.ceil(P.H / cell) + 2, head = new Int32Array(nx * ny + 1);
    const of = i => { const x = Math.floor(at[i * N + 4] / cell) + 1, y = Math.floor(at[i * N + 5] / cell) + 1; return Math.max(0, Math.min(ny - 1, y)) * nx + Math.max(0, Math.min(nx - 1, x)); };
    for (let i = 0; i < n; i++) head[of(i) + 1]++;
    for (let i = 0; i < nx * ny; i++) head[i + 1] += head[i];
    const list = new Int32Array(n), put = head.slice();
    for (let i = 0; i < n; i++) list[put[of(i)]++] = i;
    Object.assign(this, { P, cell, nx, ny, head, list });
  }
  /** Calls f(i) for every piece whose middle lies in the box. f may return true to stop. */
  each(x0, y0, x1, y1, f) {
    const { cell, nx, ny, head, list, P: { at } } = this, c = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v / cell) + 1));
    for (let j = c(y0, ny), je = c(y1, ny); j <= je; j++) for (let i = c(x0, nx), ie = c(x1, nx); i <= ie; i++) {
      const k = j * nx + i;
      for (let q = head[k], e = head[k + 1]; q < e; q++) { const p = list[q], x = at[p * N + 4], y = at[p * N + 5]; if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && f(p)) return; }
    }
  }
}

/** What an area is more than its size: how far it spreads the longer way, how long its edge is, in how many goes it was painted. */
const areaOf = (P, i) => { const k = i * N, a = P.at, b = P.fills.get(i); return [Math.hypot(a[k + 2] - a[k], a[k + 3] - a[k + 1]), b[4], b[5], a[k + 6], a[k + 7]]; };
/** Piece i of a sheet as a part of a symbol, around (cx, cy). */
function part(P, i, cx, cy) {
  const k = i * N, a = P.at, st = P.styles[P.style[i]], p = { kind: P.kind[i], ax: a[k] - cx, ay: a[k + 1] - cy, bx: a[k + 2] - cx, by: a[k + 3] - cy, mx: a[k + 4] - cx, my: a[k + 5] - cy, s: a[k + 6], e: a[k + 7], color: st.color, width: st.width, layer: st.layer, dash: st.dash };
  if (P.word[i] >= 0) p.word = P.words[P.word[i]];
  if (p.kind === FILL) [p.long, p.edge, p.runs] = areaOf(P, i);
  p.id = i;
  p.w = weigh(p.kind, p.s, p.e);
  return p;
}
const span = parts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of parts) { const r = p.kind === RING ? p.e : p.kind === FILL ? Math.min(Math.hypot(p.bx - p.ax, p.by - p.ay) * 1.7, Math.sqrt(p.s)) : p.kind === TEXT ? p.e / 2 : 0; for (const [x, y] of [[p.ax, p.ay], [p.bx, p.by], [p.mx, p.my]]) { if (p.kind === FILL && x === p.bx && x !== p.ax) continue; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); } } return [x0, y0, x1, y1]; };

/** A symbol made of pieces `ids` of sheet P. */
export function symbolOf(P, ids, tag = null) {
  const parts = [];
  for (const i of ids) {
    if (P.kind[i] === PIC) continue;
    const p = part(P, i, 0, 0);
    const k = parts.findIndex(q => same(q, p, 0.12, 1));                                // the same stroke drawn twice: the upper one is the one to be seen
    if (k < 0) parts.push(p); else parts[k] = p;
  }
  const b = span(parts), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  for (const p of parts) { p.ax -= cx; p.bx -= cx; p.mx -= cx; p.ay -= cy; p.by -= cy; p.my -= cy; }
  return finish({ parts, cx, cy, box: [b[0] - cx, b[1] - cy, b[2] - cx, b[3] - cy], tag, ids: Int32Array.from(ids) });
}
function finish(sym) {
  sym.total = sym.parts.reduce((t, p) => t + p.w, 0);
  sym.size = Math.hypot(sym.box[2] - sym.box[0], sym.box[3] - sym.box[1]) / 2;
  sym.parts.sort((p, q) => q.w - p.w);
  return sym;
}
/** The same symbol at another scale: a view drawn at 1:50 beside one at 1:100. */
export function scaled(sym, f) {
  const parts = sym.parts.map(p => { const q = { ...p }; for (const k of p.kind === FILL ? ['ax', 'ay', 'bx', 'by', 'mx', 'my', 'e', 'long', 'edge'] : ['ax', 'ay', 'bx', 'by', 'mx', 'my', 'e']) q[k] = p[k] * f; q.s = p.s * (p.kind === FILL ? f * f : f); q.w = weigh(q.kind, q.s, q.e); return q; });
  return finish({ ...sym, parts, box: sym.box.map(v => v * f), scale: f });
}

/** Could piece (kind, s, e, word) be part p by its size alone? */
const alikeSize = (p, kind, s, e) => {
  if (kind !== p.kind) return false;
  if (kind === SEG) return Math.abs(s - p.s) < 0.4 + 0.012 * p.s;
  if (kind === ARC) return Math.abs(s - p.s) < 0.6 + 0.03 * p.s && Math.abs(e - p.e) < 0.4 + 0.03 * p.e;
  if (kind === RING) return Math.abs(e - p.e) < 0.13 + 0.015 * p.e;
  if (kind === FILL) return Math.abs(s - p.s) < 0.35 + 0.14 * p.s && Math.abs(e - p.e) < 0.25 + 0.12 * p.e;
  if (kind === TEXT) return Math.abs(s - p.s) < 0.6 + 0.06 * p.s && Math.abs(e - p.e) < 0.4 + 0.08 * p.e;
  return false;
};
/**
 * An S and an H of filled letters are about as large as one another and spread about as far, and they are the smoke detector and the heat
 * detector. The same letter comes back with its spread to a few hundredths of a point and the length of its edge to a few in a hundred.
 * A hatch is painted in many goes, never the same ones when it is turned, or in stripes as thin as the grid of the plotter, one a tenth
 * larger than the next: there only the rough measure counts.
 */
const alikeArea = (p, [long, edge, runs, area, low]) => (runs !== p.runs || runs > 4 || p.e < 0.25 ? Math.abs(long - p.long) < 0.25 + 0.12 * p.long
  : Math.abs(long - p.long) < 0.08 + 0.03 * p.long && Math.abs(low - p.e) < 0.08 + 0.03 * p.e && Math.abs(area - p.s) < 0.15 + 0.08 * p.s && Math.abs(edge - p.edge) < 0.2 + 0.06 * p.edge);
/** Are parts p and q (same coordinates) the same stroke? */
function same(p, q, tol, f = 1) {
  if (!alikeSize(p, q.kind, q.s, q.e)) return false;
  if (p.kind === TEXT) return p.word === q.word && Math.hypot(p.mx - q.mx, p.my - q.my) < tol * 2 * f;
  if (Math.hypot(p.mx - q.mx, p.my - q.my) > tol * f) return false;
  if (p.kind === FILL) return alikeArea(p, [q.long, q.edge, q.runs, q.s, q.e]);
  if (p.kind === RING) return true;
  const d1 = Math.max(Math.hypot(p.ax - q.ax, p.ay - q.ay), Math.hypot(p.bx - q.bx, p.by - q.by)), d2 = Math.max(Math.hypot(p.ax - q.bx, p.ay - q.by), Math.hypot(p.bx - q.ax, p.by - q.ay));
  return Math.min(d1, d2) < tol * 1.3 * f;
}

/** Does stroke q lie on stroke p, so that there is nothing more to see: half a line on the whole one, an arc on its circle? */
function covers(p, q) {
  if (q.kind !== SEG && q.kind !== ARC) return false;
  const ends = [[q.ax, q.ay], [q.mx, q.my], [q.bx, q.by]];
  if (p.kind === RING) return ends.every(([x, y]) => Math.abs(Math.hypot(x - p.mx, y - p.my) - p.e) < 0.35);
  if (p.kind !== SEG || q.kind !== SEG) return false;
  const dx = p.bx - p.ax, dy = p.by - p.ay, l = dx * dx + dy * dy;
  return l > 0 && ends.every(([x, y]) => { const t = Math.max(0, Math.min(1, ((x - p.ax) * dx + (y - p.ay) * dy) / l)); return Math.hypot(x - p.ax - t * dx, y - p.ay - t * dy) < 0.35; });
}

// A place: x' = c·x − f·s·y + tx, y' = s·x + f·c·y + ty, with f = −1 for a mirrored one.
const place = (rot, flip, tx, ty) => ({ c: Math.cos(rot), s: Math.sin(rot), f: flip ? -1 : 1, tx, ty });
const px = (T, x, y) => T.c * x - T.f * T.s * y + T.tx, py = (T, x, y) => T.s * x + T.f * T.c * y + T.ty;

/** Every part of the symbol looked for at this place; `ink`: only strokes in that colour. */
function check(sheet, sym, T, tol, need, ink = '') {
  const { P } = sheet, { at, kind, word, words } = P, got = new Int32Array(sym.parts.length).fill(-1);
  let lost = 0, w = 0, k = -1;
  const allow = sym.total * (1 - need) + 1e-6;
  for (const p of sym.parts) {
    k++;
    const mx = px(T, p.mx, p.my), my = py(T, p.mx, p.my), t = p.kind === TEXT ? tol * 2.2 : p.kind === FILL ? tol * 1.3 : tol;
    let best = Infinity, id = -1, ax = 0, ay = 0, bx = 0, by = 0;
    if (p.kind === SEG || p.kind === ARC) { ax = px(T, p.ax, p.ay); ay = py(T, p.ax, p.ay); bx = px(T, p.bx, p.by); by = py(T, p.bx, p.by); }
    sheet.each(mx - t, my - t, mx + t, my + t, i => {
      const q = i * N;
      if (kind[i] !== p.kind || !alikeSize(p, kind[i], at[q + 6], at[q + 7]) || (ink && P.styles[P.style[i]].color !== ink)) return false;
      let d = Math.hypot(at[q + 4] - mx, at[q + 5] - my);
      if (d > t) return false;
      if (p.kind === TEXT) { if (words[word[i]] !== p.word) return false; }
      else if (p.kind === FILL) { if (!alikeArea(p, areaOf(P, i))) return false; }
      else if (p.kind === SEG || p.kind === ARC) {
        const d1 = Math.max(Math.hypot(at[q] - ax, at[q + 1] - ay), Math.hypot(at[q + 2] - bx, at[q + 3] - by)), d2 = Math.max(Math.hypot(at[q] - bx, at[q + 1] - by), Math.hypot(at[q + 2] - ax, at[q + 3] - ay));
        d = Math.max(d, Math.min(d1, d2)); if (d > t * 1.3) return false;
      }
      if (P.styles[P.style[i]].color !== p.color) d += 0.2;                              // two on top of each other: the one in the right colour
      if (d < best) { best = d; id = i; }
      return false;
    });
    got[k] = id;
    if (id < 0) { lost += p.w; if (lost > allow) return null; } else w += p.w;
  }
  return { T, got, w, score: w / sym.total };
}

/** Is this part there after all, only in several pieces? One circle comes whole, the next one as four arcs and some dashes. */
function inPieces(sheet, p, T) {
  if (p.kind !== RING && (p.kind !== SEG || p.s < 4)) return false;
  const { P } = sheet, q = { ...p, mx: px(T, p.mx, p.my), my: py(T, p.mx, p.my), ax: px(T, p.ax, p.ay), ay: py(T, p.ax, p.ay), bx: px(T, p.bx, p.by), by: py(T, p.bx, p.by) }, r = (p.kind === RING ? p.e : p.s / 2) + 0.5; let there = 0;
  sheet.each(q.mx - r, q.my - r, q.mx + r, q.my + r, i => { const o = part(P, i, 0, 0); if (o.color === p.color && covers(q, o)) there += o.s; return false; });
  return there > 0.8 * p.s;
}
/** The best fit of the symbol on the pieces it was matched with. */
function settle(sheet, sym, m) {
  const { P: { at } } = sheet, S = [], D = [], W = [], T = m.T;
  sym.parts.forEach((p, k) => {
    const i = m.got[k]; if (i < 0) return;
    const q = i * N, w = Math.sqrt(p.w);
    if (p.kind === TEXT) { S.push([p.mx, p.my]); D.push([at[q + 4], at[q + 5]]); W.push(w * 0.1); return; }
    S.push([p.mx, p.my]); D.push([at[q + 4], at[q + 5]]); W.push(w);
    if (p.kind === SEG || p.kind === ARC) {
      const ax = px(T, p.ax, p.ay), ay = py(T, p.ax, p.ay), turn = Math.hypot(at[q] - ax, at[q + 1] - ay) > Math.hypot(at[q + 2] - ax, at[q + 3] - ay) ? 2 : 0;
      S.push([p.ax, p.ay], [p.bx, p.by]); D.push([at[q + turn], at[q + 1 + turn]], [at[q + 2 - turn], at[q + 3 - turn]]); W.push(w, w);
    }
  });
  let sw = 0, sx = 0, sy = 0, dx = 0, dy = 0;
  for (let i = 0; i < S.length; i++) { const w = W[i]; sw += w; sx += w * S[i][0]; sy += w * S[i][1] * T.f; dx += w * D[i][0]; dy += w * D[i][1]; }
  sx /= sw; sy /= sw; dx /= sw; dy /= sw;
  let a = 0, b = 0;
  for (let i = 0; i < S.length; i++) { const w = W[i], x = S[i][0] - sx, y = S[i][1] * T.f - sy, u = D[i][0] - dx, v = D[i][1] - dy; a += w * (x * u + y * v); b += w * (x * v - y * u); }
  const r = Math.hypot(a, b), c = r > 1e-6 ? a / r : T.c, s = r > 1e-6 ? b / r : T.s;
  return { c, s, f: T.f, tx: dx - (c * sx - s * sy), ty: dy - (s * sx + c * sy) };
}

/**
 * Every place on the sheet where the symbol, or most of it, is drawn.
 *   need   how much of it has to be there (0 to 1)
 *   enough stop as soon as it was found at so many places
 *   where  only from pieces for which this says yes: where(x, y)
 * Gives [{ x, y, T, got, score, off }], best first, no two on the same strokes.
 */
export const findAll = (sheet, sym, opts) => through(finding(sheet, sym, opts));
function* finding(sheet, sym, { need = 0.6, stop = null, enough = Infinity, where = null } = {}) {
  const { P } = sheet, { at, kind, n, word, words } = P, parts = sym.parts;
  if (!parts.length) return [];
  // Which pieces of the sheet could be which part, by size
  const flag = [0, 1, 2, 3, 4, 5, 6].map(() => null), Q = 5;
  for (const p of parts) {
    const f = flag[p.kind] || (flag[p.kind] = new Uint8Array(Q * 400)), s = p.kind === RING ? p.e : p.s, t = p.kind === FILL ? 0.35 + 0.14 * s : p.kind === ARC ? 0.6 + 0.03 * s : p.kind === TEXT ? 0.6 + 0.06 * s : 0.4 + 0.015 * s;
    f.fill(1, Math.max(0, Math.floor((s - t) * Q)), Math.min(f.length, Math.ceil((s + t) * Q) + 1));
  }
  const could = parts.map(() => []), cap = 60000;
  for (let i = 0; i < n; i++) {
    if ((i & 65535) === 65535) yield;
    const k = kind[i], f = flag[k]; if (!f) continue;
    const s = at[i * N + 6], e = at[i * N + 7]; if (!f[Math.floor((k === RING ? e : s) * Q)] || (where && !where(at[i * N + 4], at[i * N + 5]))) continue;
    for (let j = 0; j < parts.length; j++) if (could[j].length < cap && alikeSize(parts[j], k, s, e) && (k !== TEXT || words[word[i]] === parts[j].word)) could[j].push(i);
  }
  // Start from a part that is rare on this sheet and large in the symbol. If a sixth of the symbol may be missing, that
  // part may be the missing one: start from a second and third as well.
  // Hatches are made of lines of every length: what fits tens of thousands of them is no place to start from. A short line
  // tells nothing about the turn, so each of them has to be tried with every neighbour.
  const starts = [], dear = j => could[j].length * ((parts[j].kind === SEG || parts[j].kind === ARC) && Math.hypot(parts[j].bx - parts[j].ax, parts[j].by - parts[j].ay) > 2.5 ? 1 : parts.length > 1 ? 12 : 1);
  const order = parts.map((p, j) => j).filter(j => parts[j].w > sym.total * 0.03 && could[j].length).sort((i, j) => dear(i) / Math.sqrt(parts[i].w) - dear(j) / Math.sqrt(parts[j].w));
  let room = 1 - need, tries = 0;
  for (const j of order) { if (starts.length > 5 || (starts.length && tries + dear(j) > 40000)) break; starts.push(j); tries += dear(j); room -= parts[j].w / sym.total; if (room < 0) break; }
  const found = [], tried = new Set(); let places = 0, late = false, made = 0;
  const attempt = T => {
    if (late || (stop && (++made & 63) === 0 && stop())) { late = true; return; }
    const key = `${Math.round(T.tx * 2)},${Math.round(T.ty * 2)},${T.f},${Math.round(Math.atan2(T.s, T.c) * 40)}${T.ink || ''}`;
    if (tried.has(key)) return;
    tried.add(key);
    let m = check(sheet, sym, T, TOL * 2.2 + sym.size * 0.03, need, T.ink);
    if (!m) return;
    m = check(sheet, sym, settle(sheet, sym, m), TOL, need, T.ink);
    if (!m) return;
    m = check(sheet, sym, settle(sheet, sym, m), TOL, need, T.ink) || m;
    let off = 0, k = 0; parts.forEach((p, j) => { const i = m.got[j]; if (i >= 0) { off += Math.hypot(at[i * N + 4] - px(m.T, p.mx, p.my), at[i * N + 5] - py(m.T, p.mx, p.my)) + (P.styles[P.style[i]].color !== p.color ? 0.4 : 0); k++; } });   // a stroke of the background that happens to fit comes second
    if (enough < Infinity && !found.some(h => Math.hypot(h.x - m.T.tx, h.y - m.T.ty) < 1)) places++;
    found.push({ x: m.T.tx, y: m.T.ty, T: m.T, got: m.got, score: m.score, off: off / k });
  };
  // First what is in the symbol's own colour, so that this is found if the time runs out. A hatch in another colour can be so dense that a small symbol
  // seems to be everywhere in it, and trying all that takes long. So where strokes like its own stand round about by the dozen, they have to be of one pen,
  // and one that has about as many there as the symbol: a pen with many more is the hatch, and one with not half as many has drawn no symbol.
  const colour = i => P.styles[P.style[i]].color, inOwn = (i, p) => colour(i) === p.color, wide = Math.min(12, 2 * sym.size), few = Math.max(8, parts.length);
  const like = q => { const f = flag[kind[q]]; return f && f[Math.floor((kind[q] === RING ? at[q * N + 7] : at[q * N + 6]) * Q)]; };
  const around = (i, x, y, p, seen) => {
    const c = colour(i), k = `${x >> 1},${y >> 1},${c}`; let said = seen.get(k); if (said !== undefined) return said;
    let all = 0, pen = 0; sheet.each(x - wide, y - wide, x + wide, y + wide, q => { if (like(q) && !inOwn(q, p)) { all++; if (colour(q) === c) pen++; } return false; });
    seen.set(k, said = all <= 4 * few ? '' : pen > 2 * few || pen < parts.length / 2 ? 'hatch' : c); return said;
  };
  // When the time is up, what was found till then is sorted out all the same: a light found from three of its strokes is one light.
  search: for (const own of [true, false]) for (const j of starts) {
    const p = parts[j];
    // a second part to tell the angle by: far from the first, and rare
    const off = parts.map((q, i) => i).filter(i => i !== j && Math.hypot(parts[i].mx - p.mx, parts[i].my - p.my) > 1), heavy = off.filter(i => parts[i].w > sym.total * 0.02);
    const J = (heavy.length ? heavy : off).sort((a, b) => Math.hypot(parts[b].mx - p.mx, parts[b].my - p.my) * parts[b].w ** 0.3 / (3 + could[b].length) ** 0.3 - Math.hypot(parts[a].mx - p.mx, parts[a].my - p.my) * parts[a].w ** 0.3 / (3 + could[a].length) ** 0.3).slice(0, need < 0.95 ? 2 : 1);
    const dir = (p.kind === SEG || p.kind === ARC) && Math.hypot(p.bx - p.ax, p.by - p.ay) > 2.5, turns = parts.some(q => q.kind === SEG || q.kind === ARC);
    let count = 0;
    const next = [], seen = new Map();
    for (const i of could[j]) {
      if (inOwn(i, p) !== own) continue;
      count++; if (late || places >= enough || (stop && (count & 255) === 0 && stop())) break search;
      const q = i * N, x = at[q + 4], y = at[q + 5], ink = own ? '' : around(i, x, y, p, seen); if (ink === 'hatch') { if ((count & 255) === 0) yield; continue; }
      const from = (rot, flip) => { const c = Math.cos(rot), s = Math.sin(rot), f = flip ? -1 : 1; next.push({ c, s, f, tx: x - (c * p.mx - f * s * p.my), ty: y - (s * p.mx + f * c * p.my), ink }); };
      if (dir) {
        const a0 = Math.atan2(p.by - p.ay, p.bx - p.ax), a1 = Math.atan2(at[q + 3] - at[q + 1], at[q + 2] - at[q]);
        from(a1 - a0, false); from(a1 - a0 + Math.PI, false); from(a1 + a0, true); from(a1 + a0 + Math.PI, true);
      } else if (J.length) {
        for (const l of J) {
          const o = parts[l], d = Math.hypot(o.mx - p.mx, o.my - p.my), a0 = Math.atan2(o.my - p.my, o.mx - p.mx), t = TOL * 1.6;
          sheet.each(x - d - t, y - d - t, x + d + t, y + d + t, k => {
            const u = k * N;
            if (kind[k] !== o.kind || Math.abs(Math.hypot(at[u + 4] - x, at[u + 5] - y) - d) > t || !alikeSize(o, kind[k], at[u + 6], at[u + 7])) return false;
            const a1 = Math.atan2(at[u + 5] - y, at[u + 4] - x); from(a1 - a0, false); from(a1 + a0, true);
            return false;
          });
        }
      } else {
        // Everything sits on one point (a cross in a circle): turn it by its longest line, or not at all if there is none.
        const l = turns ? parts.find(q => q.kind === SEG || q.kind === ARC) : null;
        if (!l) { attempt({ c: 1, s: 0, f: 1, tx: x - p.mx, ty: y - p.my, ink }); if ((count & 255) === 0) yield; continue; }
        const a0 = Math.atan2(l.by - l.ay, l.bx - l.ax);
        sheet.each(x - 2, y - 2, x + 2, y + 2, k => { const u = k * N; if (kind[k] === l.kind && alikeSize(l, kind[k], at[u + 6], at[u + 7])) { const a1 = Math.atan2(at[u + 3] - at[u + 1], at[u + 2] - at[u]); from(a1 - a0, false); from(a1 - a0 + Math.PI, false); from(a1 + a0, true); } return false; });
      }
      // The guesses this one gives, or an armful of them
      if (next.length > 60 || (count & 31) === 0) { for (const T of next) attempt(T); next.length = 0; yield; }
    }
    for (const T of next) attempt(T);
  }
  // The same strokes belong to one symbol only: the better fit keeps them.
  found.sort((a, b) => Math.round((b.score - a.score) * 50) || a.T.f === b.T.f && a.off - b.off || b.T.f - a.T.f);
  const taken = new Map(), out = [], near = Math.max(1, sym.size * 0.3);
  // Two of them back to back share a line, but each has drawn it: take the other one of the two.
  const twin = i => { let t = -1; const q = i * N, x = at[q + 4], y = at[q + 5]; sheet.each(x - 0.5, y - 0.5, x + 0.5, y + 0.5, k => { if (k !== i && t < 0 && kind[k] === kind[i] && !taken.has(k) && same(part(P, i, 0, 0), part(P, k, 0, 0), TOL)) t = k; return false; }); return t; };
  for (const m of found) {
    const twins = m.got.map(i => i >= 0 && taken.has(i) ? twin(i) : -1), both = twins.reduce((t, i, k) => t + (i >= 0 ? parts[k].w : 0), 0);
    if (both > 0.5 * m.score * sym.total) { if (m.score > 0.95) { const o = taken.get(m.got.find(i => taken.has(i))); o.twice = (o.twice || 1) + 1; } continue; }   // all of it drawn twice
    twins.forEach((t, k) => { if (t >= 0 && !m.got.includes(t)) m.got[k] = t; });
    let shared = 0; m.got.forEach((i, k) => { if (i >= 0 && taken.has(i)) shared += parts[k].w; });
    if (shared > 0.3 * m.score * sym.total) continue;
    if (out.some(o => Math.abs(o.x - m.x) < near && Math.abs(o.y - m.y) < near)) { const o = out.find(o => Math.abs(o.x - m.x) < near && Math.abs(o.y - m.y) < near); if (m.score > 0.95) o.twice = (o.twice || 1) + 1; continue; }
    out.push(m); m.got.forEach(i => { if (i >= 0) taken.set(i, m); });
  }
  return out;
}

/** The pieces wholly inside a box on the sheet. */
export function inBox(sheet, [x0, y0, x1, y1], slack = 0.4) {
  const ids = [];
  sheet.each(x0, y0, x1, y1, i => { const b = sheet.P.box(i); if (b[0] >= x0 - slack && b[1] >= y0 - slack && b[2] <= x1 + slack && b[3] <= y1 + slack) ids.push(i); return false; });
  return ids.sort((a, b) => a - b);
}
export { px, py, part, same, span };

// ---- what the person picked ----

/** The symbol under a tap: the piece nearest to it, and what was drawn just before and after it and hangs together with it. */
export function atPoint(sheet, x, y, reach = 6, biggest = 70) {
  const { P } = sheet, { at } = P;
  const near = [];
  sheet.each(x - biggest, y - biggest, x + biggest, y + biggest, i => {
    if (P.kind[i] === PIC) return false;
    const b = P.box(i), w = Math.max(b[2] - b[0], b[3] - b[1]);
    if (w > biggest || w < 0.6 || gap([x, y, x, y], b) > reach) return false;
    const q = i * N, k = P.kind[i];
    let d;
    if (k === RING) { d = Math.abs(Math.hypot(x - at[q], y - at[q + 1]) - at[q + 7]); if (Math.hypot(x - at[q], y - at[q + 1]) < at[q + 7]) d = Math.min(d, 1 + at[q + 7] * 0.05); }
    else if (k === FILL || k === TEXT) d = gap([x, y, x, y], b) + (k === TEXT ? 1.5 : 0.5);
    else { const dx = at[q + 2] - at[q], dy = at[q + 3] - at[q + 1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - at[q]) * dx + (y - at[q + 1]) * dy) / l)) : 0; d = Math.min(Math.hypot(x - at[q] - t * dx, y - at[q + 1] - t * dy), Math.hypot(x - at[q + 4], y - at[q + 5])); }
    if (d > reach) return false;
    d += (isGrey(P.styles[P.style[i]].color) ? reach * 0.8 : 0) + (k === SEG ? 1.4 : 0) + w * 0.02;                    // the grey background only when nothing else is there
    near.push([d, i]);
    return false;
  });
  if (!near.length) return [];
  near.sort((a, b) => Math.round((a[0] - b[0]) * 10) || b[1] - a[1]);                                // drawn twice: the upper one, which is the one to be seen
  // A line all by itself is a cable, not a symbol: then what is next to it, if that is almost as near.
  const first = grow(sheet, near[0][1], biggest);
  first.line = loneLine(P, first) || cable(P, first); first.words = first.every(i => P.kind[i] === TEXT);
  if (first.line) for (const [d, i] of near.slice(1, 9)) {
    if (d > near[0][0] + reach * 0.5) break;
    const ids = grow(sheet, i, biggest); if (!loneLine(P, ids) && !cable(P, ids)) return ids;
  }
  return first;
}
/** One stroke that is no closed shape. */
export const loneLine = (P, ids) => ids.length === 1 && (P.kind[ids[0]] === SEG || P.kind[ids[0]] === ARC);
/** A cable with corners: strokes of one colour that run on from one another a good way and nowhere close up into a shape. */
function cable(P, all) {
  const { at } = P, look = i => P.styles[P.style[i]].color, tint = look(all.seed ?? all[0]), ids = all.filter(i => look(i) === tint), nodes = [], up = [], root = i => up[i] === i ? i : up[i] = root(up[i]);
  if (ids.length < 2 || ids.some(i => P.kind[i] !== SEG && P.kind[i] !== ARC)) return false;
  const node = (x, y) => { let k = nodes.findIndex(n => Math.hypot(n[0] - x, n[1] - y) < 0.35); if (k < 0) { k = nodes.push([x, y]) - 1; up.push(k); } return k; }, long = new Map();
  for (const i of ids) { const q = i * N, a = root(node(at[q], at[q + 1])), b = root(node(at[q + 2], at[q + 3])); if (a === b) return false; up[a] = b; }
  for (const i of ids) { const q = i * N, k = root(node(at[q], at[q + 1])), l = long.get(k) || [0, 0]; long.set(k, [l[0] + 1, l[1] + at[q + 6]]); }
  return [...long.values()].some(([n, l]) => n > 1 && l > 40);
}

/** The strokes that belong to this one: what was drawn just before and after, as long as it hangs together. */
function grow(sheet, seed, biggest) {
  const { P } = sheet, { at } = P;
  let box = P.box(seed);
  const ids = [seed], own = new Set(ids), grey = isGrey(P.styles[P.style[seed]].color), styles = new Set([P.style[seed]]);
  for (let on = true; on;) {
    on = false;
    for (let i = Math.max(0, seed - 80); i < Math.min(P.n, seed + 80); i++) {
      if (own.has(i) || P.kind[i] === PIC) continue;
      // Not past a word outside of it: that is the tag, and what follows is the next symbol.
      let near = false; for (const dir of [-1, 1]) for (let d = 1; d <= 4 && !near; d++) { if (own.has(i + dir * d)) near = true; else if (P.kind[i + dir * d] === TEXT) break; }
      if (!near) continue;
      const b = P.box(i);
      if (P.kind[i] === TEXT) { const k = i * N; if (inside([at[k + 4], at[k + 5], at[k + 4], at[k + 5]], box)) { ids.push(i); own.add(i); on = true; } continue; }
      if (isGrey(P.styles[P.style[i]].color) !== grey) continue;
      const u = join(box, b), reach = ((own.has(i - 1) || own.has(i + 1)) && styles.has(P.style[i]) ? 2.6 : 1.3) + 0.3 * Math.hypot(box[2] - box[0], box[3] - box[1]);
      if (gap(box, b) > reach || Math.max(u[2] - u[0], u[3] - u[1]) > biggest) continue;
      ids.push(i); own.add(i); styles.add(P.style[i]); box = u; on = true;
    }
  }
  ids.sort((a, b) => a - b); ids.seed = seed;
  return ids;
}

/** Is the word i in the picked symbol a part of it? If it is there in the others too, and is no code. Elsewhere it may stand beside it: then it is what it is called. */
function partOf(sheet, sym, i, others) {
  const { P } = sheet, text = P.words[P.word[i]]; if (CODEY.test(text)) return false;
  const p = part(P, i, sym.cx, sym.cy), r = sym.size + (text.length > 1 ? 16 : 1); let same = 0, near = 0;
  for (const h of others) { if (there(sheet, p, h.T) >= 0) same++; else sheet.each(h.x - r, h.y - r, h.x + r, h.y + r, j => { if (P.kind[j] === TEXT && P.words[P.word[j]] === text) { near++; return true; } return false; }); }
  return near ? same > 2 * near : same > 1 || Math.hypot(p.mx, p.my) < 0.45 * sym.size;
}
/**
 * Learn the symbol from what was picked. `ids`: pieces on the sheet. The strokes of the background that happen to lie in
 * the box are told from the symbol's own by whether they come back at the other places.
 */
function* learn(sheet, ids, budget = 1500) {
  const { P } = sheet, until = performance.now() + budget, late = () => performance.now() > until, dropped = [], word = i => P.kind[i] === TEXT;
  if (ids.seed !== undefined) { const run = yield* trim(sheet, ids, late); dropped.push(...ids.filter(i => !run.includes(i) && !word(i))); ids = Object.assign([...run, ...within(sheet, run)].sort((a, b) => a - b), { run }); }
  const strokes = ids.filter(i => P.kind[i] !== PIC && !word(i)), letters = ids.filter(word);
  if (!strokes.length) return { sym: symbolOf(P, letters), dropped: [], tagIds: [] };
  // Runs: strokes drawn one after the other. The heaviest one is the symbol, unless it was tapped.
  const ink = r => r.reduce((t, i) => t + weigh(P.kind[i], P.at[i * N + 6], P.at[i * N + 7]), 0), greyOf = i => isGrey(P.styles[P.style[i]].color), value = r => (ink(r) - ink(r.filter(greyOf)) * 0.8) * (1 + 0.3 * r[0] / P.n);
  let runs = [];
  for (const i of strokes) {
    const r = runs.at(-1); let near = r && i - r.at(-1) < 6;
    if (near) for (let k = r.at(-1) + 1; k < i; k++) if (P.kind[k] !== PIC && !word(k)) near = false;
    if (near) r.push(i); else runs.push([i]);
  }
  runs.sort((a, b) => value(b) - value(a));
  const tapped = ids.run && ids.run.filter(i => !word(i)), main = tapped && tapped.length ? tapped : runs[0], mainGrey = value(main) < 0.35 * ink(main), keep = main.slice();
  runs = runs.map(r => r.filter(i => !main.includes(i))).filter(r => r.length);
  const core = symbolOf(P, main), others = runs.length ? (yield* finding(sheet, core, { need: 0.8, stop: late })).slice(0, 400).filter(h => Math.hypot(h.x - core.cx, h.y - core.cy) > 1) : [];
  const comesBack = i => { let k = 0; const p = part(P, i, core.cx, core.cy); for (const h of others) if (there(sheet, p, h.T) >= 0) k++; return k; };
  for (const r of runs) {
    const grey = value(r) < 0.35 * ink(r), close = Math.min(...main.map(i => Math.min(Math.abs(i - r[0]), Math.abs(i - r.at(-1))))) < 8;
    for (const i of r) {
      const k = comesBack(i);
      const own = others.length ? (grey && !mainGrey ? k >= Math.max(2, others.length * 0.5) : k >= Math.max(2, others.length * 0.03) || (close && k >= 1) || (others.length < 3 && !grey)) : !grey || mainGrey;
      if (own) keep.push(i); else dropped.push(i);
    }
  }
  // Letters inside the strokes are part of it (MD, S) if they sit at the same place every time; a word that moves about is its tag, and so is a code (D1).
  const b = keep.map(i => P.box(i)).reduce(join), tagIds = [];
  if (letters.length) {
    const core2 = symbolOf(P, keep), all = yield* finding(sheet, core2, { need: 0.9, stop: late });
    for (const i of letters) {
      const x = P.at[i * N + 4], y = P.at[i * N + 5];
      if (inside([x, y, x, y], b, 0.3) && !(isGrey(P.styles[P.style[i]].color) && !mainGrey) && partOf(sheet, core2, i, all)) keep.push(i); else tagIds.push(i);
    }
  }
  return { sym: symbolOf(P, keep.sort((a, c) => a - c)), dropped, tagIds };
}
/** What else stands wholly inside a run of strokes though it was drawn at another time: a plot can be sorted by layer. */
function within(sheet, run) {
  const { P } = sheet, { at } = P, own = new Set(run), box = run.map(i => P.box(i)).reduce(join), w = box[2] - box[0], h = box[3] - box[1], out = [];
  const grey = i => isGrey(P.styles[P.style[i]].color), allGrey = run.every(grey);
  if (Math.max(w, h) > 4) sheet.each(box[0], box[1], box[2], box[3], i => {
    if (own.has(i) || P.kind[i] === PIC || grey(i) !== allGrey) return false;
    const k = i * N;
    if (P.kind[i] === TEXT ? inside([at[k + 4], at[k + 5], at[k + 4], at[k + 5]], [box[0] + w * 0.2, box[1] + h * 0.2, box[2] - w * 0.2, box[3] - h * 0.2]) : inside(P.box(i), box, 0.3)) out.push(i);
    return out.length > 300;
  });
  return out;
}
/** A run of strokes drawn one after the other, cut down to the one symbol that was tapped. */
function* trim(sheet, ids, late) {
  const { P } = sheet, { at } = P, seed = ids.seed, word = i => P.kind[i] === TEXT; let l = ids.slice();
  if (l.length < 2 || word(seed)) return l;
  const size = r => { const b = r.map(i => P.box(i)).reduce(join); return Math.max(b[2] - b[0], b[3] - b[1]); };
  const count = function* (r, enough = Infinity) { const f = yield* finding(sheet, symbolOf(P, r), { need: 0.97, stop: late, enough }); return f.filter((h, i) => !f.slice(0, i).some(g => Math.hypot(h.x - g.x, h.y - g.y) < 1)).length; };
  const shape = r => r.length >= 3 || r.some(i => P.kind[i] === RING || P.kind[i] === FILL);
  // A cable drawn right after the symbol hangs on to it, and at its other end the next symbol.
  const long = l.filter(i => P.kind[i] === SEG).sort((a, c) => at[c * N + 6] - at[a * N + 6])[0];
  if (long !== undefined) {
    const on = i => P.step[i] === P.step[long] && P.style[i] === P.style[long], line = l.filter(on), rest = l.filter(i => !on(i) && !word(i));
    const u = line[0] * N, v = line.at(-1) * N, closed = line.length > 2 && Math.hypot(at[u] - at[v + 2], at[u + 1] - at[v + 3]) < 0.3, own = clumps(P, rest).find(r => r.includes(seed)) || [];
    const tint = i => P.styles[P.style[i]].color, longer = own.some(i => tint(i) === tint(long)) ? 2.5 : 0.8;
    if (!closed && shape(own) && at[long * N + 6] > longer * size(own)) { const bare = yield* count(own); if (bare >= 3 && bare >= 2 * (yield* count(l.filter(i => !word(i))))) l = l.filter(i => own.includes(i) || (word(i) && i - Math.max(...own) < 3)); }
  }
  // A leader in several pieces, with an arrow head, or cables: all that is in their look and not in the symbol's goes, if the symbol is found without it.
  const look = i => P.styles[P.style[i]].color, bare = clumps(P, l.filter(i => !word(i) && look(i) === look(seed))).find(r => r.includes(seed));
  if (bare.length < l.filter(i => !word(i)).length && shape(bare)) {
    const rest = l.filter(i => !word(i) && look(i) !== look(seed)), b = bare.map(i => P.box(i)).reduce(join), away = i => !inside(P.box(i), b, 0.5), leaves = new Set(rest.filter(i => P.kind[i] === SEG && away(i)).map(look));
    const out = rest.length && rest.every(i => away(i) || (P.kind[i] === SEG && leaves.has(look(i)))) && gap(rest.map(i => P.box(i)).reduce(join), b) < 2;
    // In flats that are all the same the cable comes back as well: one in another colour, much longer than the symbol, is none of it all the same.
    const far = out && rest.some(i => P.kind[i] === SEG && at[i * N + 6] > 2 * size(bare));
    if (out) { const n = yield* count(bare); if (n >= 3 && (far || n >= 2 * (yield* count(l.filter(i => !word(i)))))) l = l.filter(i => bare.includes(i)); }
  }
  // Symbols side by side, drawn one after the other: apart, each of them is there more often than all of them together.
  const n = l.length, times = yield* repeats(P, l), all = times(0, n), at0 = l.indexOf(seed), apart = r => r.length < n && !touchAny(P, r, l);
  if (n < 2) return l;
  /** What pieces i to j cost: 1 for something that is there again, 2 for a stroke or two in between, Infinity for the rest. */
  const cost = (i, j) => {
    const r = l.slice(i, j);
    if (r.every(word)) return 0.5;
    if (!shape(r)) return r.includes(seed) ? Infinity : 2;
    return times(i, j) >= (all < 2 ? 2 : all < 3 ? 6 : Math.max(6, 2 * all)) && (all < 3 || apart(r)) ? 1 : Infinity;
  };
  const next = Array(n + 1).fill(0), sum = Array(n + 1).fill(Infinity); sum[n] = 0;
  for (let i = n - 1; i >= 0; i--) for (let j = n; j > i; j--) if (sum[j] < Infinity && !(i === 0 && j === n) && sum[j] + 0.5 < sum[i]) { const c = cost(i, j) + sum[j]; if (c < sum[i]) { sum[i] = c; next[i] = j; } }
  if (sum[0] === Infinity) return l;
  const cut = []; for (let i = 0; i < n; i = next[i]) cut.push(l.slice(i, next[i]));
  // Something drawn in or around another thing is one symbol with it (an emergency light in its box), however often both are there.
  const own = cut.find(r => r.includes(seed)), mine = own.map(i => P.box(i)).reduce(join), area = b => Math.max(0.1, b[2] - b[0]) * Math.max(0.1, b[3] - b[1]);
  const overlaps = r => { const b = r.map(i => P.box(i)).reduce(join), w = Math.min(b[2], mine[2]) - Math.max(b[0], mine[0]), h = Math.min(b[3], mine[3]) - Math.max(b[1], mine[1]); return w > 0 && h > 0 && w * h > 0.6 * Math.min(area(b), area(mine)); };
  return clumps(P, l.filter(i => !own.includes(i) && !word(i))).some(overlaps) ? l : own;
}
/**
 * How often is a stretch of the run l drawn on the sheet? Counts by the order of drawing alone: the same strokes one after
 * the other, the same distance from each to the next. Quick, and does not mind how the symbol is turned.
 */
function* repeats(P, l) {
  const { at, kind, word, words, n } = P, m = l.length, far = (i, j) => Math.hypot(at[i * N + 4] - at[j * N + 4], at[i * N + 5] - at[j * N + 5]);
  const like = (i, j) => alikeSize({ kind: kind[i], s: at[i * N + 6], e: at[i * N + 7] }, kind[j], at[j * N + 6], at[j * N + 7]) && (kind[i] !== TEXT || words[word[i]] === words[word[j]]);
  const step = l.map((i, k) => k + 1 < m ? [l[k + 1] - i, far(i, l[k + 1])] : null), long = l.map(() => []);
  for (let k = 0; k < m; k++) for (let q = 0; q < n; q++) {
    if ((q & 65535) === 65535) yield;
    if (kind[q] !== kind[l[k]] || !like(l[k], q)) continue;
    let e = k, p = q;
    while (e + 1 < m) { const [d, r] = step[e], t = p + d; if (t >= n || !like(l[e + 1], t) || Math.abs(far(p, t) - r) > 0.3) break; e++; p = t; }
    if (e > k || m === 1) long[k].push(e - k + 1);
  }
  return (i, j) => { let c = 0; for (const x of long[i]) if (x >= j - i) c++; return c; };
}
const touchAny = (P, r, l) => { const own = new Set(r), box = r.map(i => P.box(i)); return l.some(i => !own.has(i) && P.kind[i] !== TEXT && box.some(b => gap(b, P.box(i)) < 0.3)); };
/** Pieces that hang together, apart from those that do not. */
function clumps(P, ids) {
  const out = [];
  for (const i of ids) { const b = P.box(i), on = out.filter(l => l.some(j => gap(P.box(j), b) < 1.3)), one = [i, ...on.flat()]; for (const l of on) out.splice(out.indexOf(l), 1); out.push(one); }
  return out.map(l => l.sort((a, b) => a - b));
}
/** The piece that is part p at the place T, or −1. */
function there(sheet, p, T, home = null, tol = TOL) {
  const { P } = sheet, { at } = P;
  let id = -1;
  const mx = px(T, p.mx, p.my), my = py(T, p.mx, p.my), q = { ...p, mx, my, ax: px(T, p.ax, p.ay), ay: py(T, p.ax, p.ay), bx: px(T, p.bx, p.by), by: py(T, p.bx, p.by) };
  sheet.each(mx - 1, my - 1, mx + 1, my + 1, i => { const r = part(P, i, 0, 0); if (r.kind === p.kind && r.color === p.color && same(q, r, tol)) { id = i; return true; } return false; });
  return id;
}

// ---- the whole search on one sheet ----

const frames = new WeakMap();
/** Is stroke i one dash of a broken line that runs through here? The next one lies in line with it. */
const dashOf = (P, i) => P.kind[i] === SEG && [i - 2, i - 1, i + 1, i + 2].some(j => {
  if (j < 0 || j >= P.n || P.kind[j] !== SEG || P.style[j] !== P.style[i]) return false;
  const a = P.at, p = i * N, q = j * N, l = a[p + 6] || 1, ux = (a[p + 2] - a[p]) / l, uy = (a[p + 3] - a[p + 1]) / l, off = (x, y) => Math.abs((x - a[p]) * uy - (y - a[p + 1]) * ux);
  return off(a[q], a[q + 1]) < 0.3 && off(a[q + 2], a[q + 3]) < 0.3 && Math.hypot(a[q + 4] - a[p + 4], a[q + 5] - a[p + 5]) > 1.05 * (l + a[q + 6]) / 2 && Math.hypot(a[q + 4] - a[p + 4], a[q + 5] - a[p + 5]) < 1.5 * (l + a[q + 6]) + 2;
});
/**
 * Closed shapes of straight strokes drawn round this place in another pen: a ring in a square is another thing than a ring. In its middle, and not
 * larger than a tile of the ceiling: an outlet on a desk is an outlet, and a carpet round a sofa is no frame.
 */
function framed(sheet, sym, x, y, box, got, symGrey) {
  const { P } = sheet, { at } = P, r = Math.min(3.2 * sym.size, 36), cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, out = []; let kept = frames.get(P); if (!kept) frames.set(P, kept = new Map());
  const meets = (i, j) => P.kind[j] === SEG && P.style[i] === P.style[j] && P.step[i] === P.step[j] && Math.hypot(at[i * N + 2] - at[j * N], at[i * N + 3] - at[j * N + 1]) < 0.2;
  sheet.each(x - r, y - r, x + r, y + r, i => {
    if (P.kind[i] !== SEG || got.has(i) || at[i * N + 6] > 4.4 * sym.size || (i > 0 && meets(i - 1, i))) return false;      // from the first stroke of it on
    let f = kept.get(i);
    if (f === undefined) { let j = i; while (j - i < 8 && j + 1 < P.n && meets(j, j + 1)) j++; f = j - i > 1 && j - i < 8 && Math.hypot(at[j * N + 2] - at[i * N], at[j * N + 3] - at[i * N + 1]) < 0.2 ? { to: j, box: Array.from({ length: j - i + 1 }, (_, k) => P.box(i + k)).reduce(join) } : null; kept.set(i, f); }
    if (f && (symGrey || !isGrey(P.styles[P.style[i]].color)) && inside(box, f.box, 0.5) && Math.max(f.box[2] - f.box[0], f.box[3] - f.box[1]) < r && Math.hypot((f.box[0] + f.box[2]) / 2 - cx, (f.box[1] + f.box[3]) / 2 - cy) < 0.3 * sym.size + 0.5) for (let k = i; k <= f.to; k++) if (!got.has(k)) out.push(k);
    return false;
  });
  return out;
}
/**
 * Every place where the symbol is drawn, and what is odd about it. Each gets a `shape`:
 *   'same'    every stroke is there, in the same colours
 *   'more'    has something else drawn in it
 *   'less'    something is missing
 *   'colour'  the same strokes in another colour
 *   'line'    the same strokes dashed, or much thinner or thicker: on many plans that is what is there already
 *   'legend'  stands beside a line of words in a list of such lines
 *   'row'     perhaps it does
 */
function* locate(sheet, sym, { lines = [], need = 0.62, stop = null, odds = [], where = null, at: here = null } = {}) {
  const { P } = sheet, { at, words } = P, raw = here ? [check(sheet, sym, here, TOL, need)].filter(Boolean).map(m => ({ ...m, x: here.tx, y: here.ty, off: 0 })) : yield* finding(sheet, sym, { need, stop, where }), mine = new Set(), hits = [];
  for (const h of raw) if (h.score > 0.9) for (const i of h.got) if (i >= 0) mine.add(i);
  const symGrey = sym.parts.filter(p => isGrey(p.color)).reduce((t, p) => t + p.w, 0) > sym.total / 2;
  let inInk = null;
  // Crossed out: some of them are. If most have two lines across them, that is the ceiling they are in.
  const out = new Map(raw.map(h => [h, crossed(sheet, sym, h, mine, symGrey)]).filter(([, l]) => l.length)); if (raw.length > 3 && out.size > 0.4 * raw.length) out.clear();
  // A short stroke of another pen: meant for this one if it goes through its middle, if nothing of its look is round about, or if another one has it in the same place. Else a line of the plan.
  const meant = (i, h, box) => {
    const a = i * N, m = 2.5 * sym.size, like = j => j !== i && P.style[j] === P.style[i] && P.kind[j] === P.kind[i], on = (j, dx, dy, u, v) => [0, 1, 2, 3].every(q => Math.abs(at[j * N + (q < 2 ? u : v) + (q & 1)] - at[a + q] - (q & 1 ? dy : dx)) < 0.3); let found = Math.hypot(at[a + 4] - (box[0] + box[2]) / 2, at[a + 5] - (box[1] + box[3]) / 2) < 0.05 * sym.size;
    if (found) return true;
    sheet.each(box[0] - m, box[1] - m, box[2] + m, box[3] + m, j => (found = like(j) && !inside(P.box(j), box, 0.5))); if (!found) return true;
    return raw.slice(0, 600).some(g => { const dx = g.x - h.x, dy = g.y - h.y, x = at[a + 4] + dx, y = at[a + 5] + dy; let same = false; if (g !== h) sheet.each(x - 0.3, y - 0.3, x + 0.3, y + 0.3, j => (same = like(j) && (on(j, dx, dy, 0, 2) || on(j, dx, dy, 2, 0)))); return same; });
  };
  for (const h of raw) {
    if ((hits.length & 31) === 31) yield;
    const got = new Set(h.got), lost = sym.parts.filter((p, k) => h.got[k] < 0 && !inPieces(sheet, p, h.T)), looks = new Set(), low = Math.min(...[...got].filter(i => i >= 0)), high = Math.max(...got);
    let other = 0, lines0 = 0, ink = 0, how = '';
    h.got.forEach((i, k) => {
      if (i < 0) return; const s = P.styles[P.style[i]], p = sym.parts[k]; looks.add(`${s.color}|${s.width}|${s.layer}`); if (s.color !== p.color) other += p.w;
      if (p.kind > RING || sym.scale) return;
      const dash = !s.dash !== !p.dash, wide = Math.max(s.width, p.width) > 2 * Math.min(s.width, p.width) + 0.2; ink += p.w;
      if (dash || wide) { lines0 += p.w; how ||= dash ? (s.dash ? 'dashed' : 'solid') : s.width > p.width ? 'thicker' : 'thinner'; }
    });
    // What else is drawn inside its outline?
    const [x0, y0, x1, y1] = sym.box, corner = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [px(h.T, x, y), py(h.T, x, y)]), box = [Math.min(...corner.map(c => c[0])), Math.min(...corner.map(c => c[1])), Math.max(...corner.map(c => c[0])), Math.max(...corner.map(c => c[1]))];
    const r = sym.size + 4, known = sym.parts.map(p => ({ ...p, mx: px(h.T, p.mx, p.my), my: py(h.T, p.mx, p.my), ax: px(h.T, p.ax, p.ay), ay: py(h.T, p.ax, p.ay), bx: px(h.T, p.bx, p.by), by: py(h.T, p.bx, p.by) }));
    let more = [], inner = [];
    sheet.each(h.x - r, h.y - r, h.x + r, h.y + r, i => {
      if (got.has(i) || mine.has(i) || P.kind[i] === PIC) return false;
      const b = P.box(i), s = P.styles[P.style[i]], next = i >= low - 12 && i <= high + 12;
      if (P.kind[i] === TEXT) { const k = i * N; if (within0(sym, h.T, at[k + 4], at[k + 5], -0.3) && !(isGrey(s.color) && !symGrey && !(sym.pale && CODEY.test(words[P.word[i]].trim()))) && (next || at[k + 7] < sym.size * 1.6)) { if (CODEY.test(words[P.word[i]].trim())) inner.push(i); else { const q = part(P, i, 0, 0); if (!known.some(p => same(p, q, TOL * 1.2))) more.push(i); } } return false; }
      const k8 = i * N, within = inside(b, box, 0.5) && within0(sym, h.T, at[k8 + 4], at[k8 + 5], 0.6), big = weigh(P.kind[i], at[i * N + 6], at[i * N + 7]);
      if (big < 1.2) return false;
      const kin = looks.has(`${s.color}|${s.width}|${s.layer}`);
      if (!(within ? kin || next || (!isGrey(s.color) && big > (inside(b, box, -0.15 * sym.size) && big <= 0.2 * sym.total && !dashOf(P, i) && meant(i, h, box) ? 0.08 : 0.2) * sym.total) : P.kind[i] === RING && !(isGrey(s.color) && !symGrey) ? inside(box, b, 0.5) && at[k8 + 7] < sym.size * 2.2 : next && kin && gap(b, box) < 0.8 && Math.max(b[2] - b[0], b[3] - b[1]) < sym.size * 3.8)) return false;
      const q = part(P, i, 0, 0);
      if (known.some(p => same(p, q, TOL * 1.2) || covers(p, q))) return false;             // the same stroke drawn twice
      if (within && !next && reachesOut(P, i, box, got)) return false;                          // the corner of a neighbour that overlaps
      more.push(i);
      return false;
    });
    const frame = framed(sheet, sym, h.x, h.y, box, got, symGrey).filter(i => !more.includes(i) && !known.some(p => same(p, part(P, i, 0, 0), TOL * 1.2))); more.push(...frame);
    const bits = more.reduce((t, i) => t + weigh(P.kind[i], at[i * N + 6], at[i * N + 7]), 0), solid = more.every(i => P.kind[i] === FILL), gone = lost.reduce((t, p) => t + p.w, 0);
    if (bits < (solid ? Math.max(2.5, sym.total * 0.05) : Math.max(1.2, sym.total * 0.03))) more = [];
    more.push(...(out.get(h) || []).filter(i => !more.includes(i)));
    other /= sym.total;
    const c = P.styles[P.style[h.got.find(i => i >= 0)]].color; let listed = inLegend(box, sym.size, lines, sheet, false, raw); const legend = listed === 2;
    if (listed === 1 && !symGrey) listed = inLegend(box, sym.size, inInk ||= lines.filter(l => l.look < 0 || !isGrey(P.styles[l.look].color)), sheet, false, raw);      // words of the plan beneath say nothing of a light in ink
    const grey = !symGrey && other > 0.2 && isGrey(c), shape = legend ? 'legend' : grey ? 'colour' : gone > Math.max(1.2, sym.total * 0.03) ? 'less' : more.length ? 'more' : other > 0.2 ? 'colour' : lines0 > 0.4 * ink ? 'line' : listed ? 'row' : 'same';
    // Half a match in the wrong colour, or of two strokes, is chance.
    if (shape === 'less' && !(other < 0.2 && sym.parts.length - lost.length >= Math.max(3, sym.parts.length * 0.5))) continue;
    hits.push({ x: h.x, y: h.y, box, T: h.T, score: h.score, got: h.got, lost, more, frame, inner: inner.length ? inner : null, shape, kind: shape, legend, look: shape === 'line' ? how : other > 0.2 ? c : '', grey, twice: h.twice || 0, odd: '', tag: '', words: null, asked: null });
  }
  // What makes it different, in a word: which strokes are too many or missing
  const size = (kind, s, e, w) => kind === TEXT ? [kind, 0, w] : [kind, kind === RING ? e * 3 : s, ''];
  for (const h of hits) {
    const list = (h.shape === 'more' ? h.more.map(i => size(P.kind[i], at[i * N + 6], at[i * N + 7], words[P.word[i]])) : h.shape === 'less' ? h.lost.map(p => size(p.kind, p.s, p.e, p.word)) : []).sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
    if (!list.length) continue;
    let k = odds.findIndex(o => o.kind === h.shape && o.list.length === list.length && o.list.every((p, i) => p[0] === list[i][0] && p[2] === list[i][2] && Math.abs(p[1] - list[i][1]) < 0.5 + 0.03 * p[1]));
    if (k < 0) k = odds.push({ kind: h.shape, list }) - 1;
    h.odd = `#${k + 1}`;
  }
  return hits;
}
/** Two strokes across the symbol and over its edge, as long as one another: that light is not to be bought. */
function crossed(sheet, sym, h, mine, symGrey) {
  const { P } = sheet, { at } = P, r = 0.35 * sym.size + 0.6, l = [], own = new Set(h.got);
  sheet.each(h.x - r, h.y - r, h.x + r, h.y + r, i => { const s = at[i * N + 6]; if (P.kind[i] === SEG && !own.has(i) && !mine.has(i) && s > 2.1 * sym.size && s < 8 * sym.size && (symGrey || !isGrey(P.styles[P.style[i]].color))) l.push(i); return l.length > 40; });
  for (const i of l) for (const j of l) if (i < j && P.style[i] === P.style[j]) {
    const a = i * N, b = j * N, ux = at[a + 2] - at[a], uy = at[a + 3] - at[a + 1], vx = at[b + 2] - at[b], vy = at[b + 3] - at[b + 1], s = at[a + 6], t = at[b + 6];
    if (Math.max(s, t) < 1.25 * Math.min(s, t) && Math.abs(ux * vy - uy * vx) > 0.5 * s * t && Math.hypot(at[a + 4] - at[b + 4], at[a + 5] - at[b + 5]) < r) return [i, j];
  }
  return [];
}
/** Does the stroke belong to something that is not in the box: do the strokes drawn just before or after it run on from it to the outside? */
function reachesOut(P, i, box, got) {
  for (const dir of [-1, 1]) for (let j = i + dir, last = i, k = 0; k < 6 && j >= 0 && j < P.n; j += dir, k++) {
    if (got.has(j) || P.style[j] !== P.style[i] || P.kind[j] === TEXT || gap(P.box(j), P.box(last)) > 0.3) break;
    if (!inside(P.box(j), box, 0.8)) return true;
    last = j;
  }
  return false;
}

/**
 * A symbol whose code is known, on one sheet: places, pairs, questions. sym.tag has the code ('' if there is none).
 * Gives what found() below describes.
 */
export const search = (sheet, sym, opts) => through(searching(sheet, sym, opts));
export function* searching(sheet, sym, { tags = [], lines = [], need = 0.62, stop = null, odds = [] } = {}) {
  const hits = yield* locate(sheet, sym, { lines, need, stop, odds });
  return found(sheet, sym, hits, tags, lines);
}
/**
 * One sheet's worth of answers:
 *   hits       all places, from locate()
 *   pairs      [{ hit, tag, sure, why, rival }] places with our code. Not sure: why it is asked
 *   alone      hits without it. Those of a group of touching ones that the group speaks for are left out
 *   codes      our code with no symbol
 *   written    how often the code stands on the plan; `elsewhere`: in the legend, in tables and notes
 *   ask(answers)   sort it all again after an answer
 */
function found(sheet, sym, hits, tags, lines) {
  if (sym.tag) wordsIn(sheet.P, hits, t => says(t, sym.tag));
  const f = { hits, big: [], bigWords: new Set(), touch: touching(hits, sym, sheet.P), ...pairUp(sheet, sym, hits, tags, { lines }) }, { again } = f;
  f.ask = answers => { Object.assign(f, again(answers, f.bigWords)); sortOut(f, sym.tag || '', answers); return f; };
  sortOut(f, sym.tag || '', null);
  return f;
}
/** Where all that is too much is a word that is no part of the symbol but what it is called: it only stands in it. */
function wordsIn(P, hits, is) { for (const h of hits) if (h.shape === 'more' && h.more.every(i => P.kind[i] === TEXT && is(P.words[P.word[i]].trim()))) { h.inner = [...(h.inner || []), ...h.more]; h.more = []; h.odd = ''; h.shape = h.kind = 'same'; } }
/** What is odd about a place goes before how it was matched; and symbols that touch are one question. */
function sortOut(f, own, answers) {
  const said = h => !!answers && answers.get(h) !== undefined;
  for (const h of f.hits) { h.group = null; h.part = false; }
  for (const p of f.pairs) p.hit.kind = 'same';
  for (const h of f.alone) h.kind = h.shape !== 'same' && !(h.shape === 'row' && h.tag) ? h.shape : h.tag ? 'tag' : own ? 'untag' : 'same';
  for (const p of f.pairs) if (p.hit.shape !== 'same') { p.sure = false; p.why = p.hit.kind = p.hit.shape; }
  // Those that hang together: each with its own code is a fitting of its own. One without goes to the nearest that has one.
  const next = new Map(), ours = new Map(f.pairs.map(p => [p.hit, p]));
  for (const [a, b] of f.touch) for (const [x, y] of [[a, b], [b, a]]) { if (!next.has(x)) next.set(x, []); next.get(x).push(y); }
  const seen = new Set();
  for (const h0 of next.keys()) {
    if (seen.has(h0)) continue;
    const set = [h0]; seen.add(h0); for (const h of set) for (const o of next.get(h)) if (!seen.has(o)) { seen.add(o); set.push(o); }
    const plain = set.filter(h => !ours.has(h) && !h.tag && h.shape === 'same'), heads = set.filter(h => ours.has(h));
    if (!plain.length || (!heads.length && plain.length < 2)) continue;
    if (!heads.length) heads.push(plain.reduce((a, b) => (b.x + b.y < a.x + a.y ? b : a)));
    for (const h of heads) h.group = [h];
    for (const h of plain) if (!h.group) { const to = heads.reduce((a, b) => (Math.hypot(b.x - h.x, b.y - h.y) < Math.hypot(a.x - h.x, a.y - h.y) ? b : a)); to.group.push(h); h.part = true; }
    for (const h of heads) if (h.group.length > 1) { const p = ours.get(h); h.kind = 'touch'; if (p) { p.sure = false; p.why = 'touch'; } } else h.group = null;
  }
  f.alone = f.alone.filter(h => !h.part || said(h));
  for (const b of f.big) { b.hit.kind = 'size'; if (b.tag) f.pairs.push({ ...b, sure: false, why: 'size', rival: '' }); else f.alone.push(b.hit); }
}

/** From the pieces that were picked to the sorted places on the same sheet. */
export const findLike = (sheet, ids, opts) => through(finding1(sheet, ids, opts));
export function* finding1(sheet, ids, { tags = [], lines = [], budget = 6000, odds = [], own = null } = {}) {
  const { P } = sheet, until = performance.now() + budget; let cut = false; const stop = () => cut = performance.now() > until;
  let { sym, dropped, tagIds } = yield* learn(sheet, ids); const calls = new Set(tagIds.map(i => P.words[P.word[i]].trim()));
  if (!sym.parts.length) return null;
  // Two of them side by side, drawn as one: look for the one. Whether they are one fitting or two is a question.
  const half = halfOf(P, sym, tags); if (half) sym = half;
  let hits, home;
  const homeOf = () => hits.reduce((b, h) => { const d = Math.hypot(h.x - sym.cx, h.y - sym.cy); return d < 2 && (!b || d < b.d) ? { h, d } : b; }, null)?.h || null;
  const look = function* () {
    hits = yield* locate(sheet, sym, { lines, stop, odds }); home = homeOf();
    // What was picked is there, whatever else is: a shape so odd that no search finds it again is one of its kind.
    if (!home) { hits.push(...(yield* locate(sheet, sym, { lines, odds, at: { c: 1, s: 0, f: 1, tx: sym.cx, ty: sym.cy } }))); home = homeOf(); }
    if (calls.size) wordsIn(P, hits, t => calls.has(t));
  };
  yield* look();
  // The picked one has something in it that learn() left out: then that is part of what was picked, or the wrong ones are counted.
  for (let k = 0; k < 3 && home && home.shape === 'more'; k++) {
    // A frame only if others stand in the same one: the desk that this outlet happens to stand on is no part of it.
    const again = i => { const p = part(P, i, sym.cx, sym.cy); return hits.filter(h => h !== home && there(sheet, p, h.T) >= 0).length > 1; }, loose = home.frame.some(again) ? [] : home.frame;
    const add = home.more.filter(i => (P.kind[i] !== TEXT || partOf(sheet, sym, i, hits)) && !loose.includes(i)); for (const i of home.more) if (P.kind[i] === TEXT && !add.includes(i)) calls.add(P.words[P.word[i]].trim());
    if (add.length) sym = symbolOf(P, [...new Set([...sym.ids, ...add])].sort((a, b) => a - b)); else if (k) break;
    yield* look();
  }
  // A code in grey is one of the plan beneath, as the number of a door is. Unless nothing else is written here and they all have one.
  const pale = tags.filter(t => t.grey && CODEY.test(t.text) && (own === null || says(t.text, own)));
  if (pale.length && !sym.pale && !hits.every(h => h.grey) && !tags.some(t => !t.grey && (own === null ? CODEY.test(t.text) && hits.some(h => gap(h.box, t.box) < 10) : says(t.text, own)))) {
    const near = hits.filter(h => h.shape !== 'legend' && pale.some(t => gap(h.box, t.box) < Math.max(10, sym.size * 1.2)));
    if (own !== null || near.length >= Math.max(3, 0.7 * hits.length)) { sym.pale = true; yield* look(); }
  }
  // What is it called? First every word is anybody's. Then, with the name known, once more.
  let names = false;
  sym.tag = own; if (home) home.home = true;
  if (own === null) {
    const r = pairUp(sheet, sym, hits, tags, { lines }), touch = touching(hits, sym, P), mates = home ? [home, ...touch.filter(p => p.includes(home)).flat()] : [], p = mates.map(h => r.pairs.find(q => q.hit === h)).find(Boolean);
    // Its own stands so far off that it was left over: then the nearest that is left, if others of them have such a one
    const far = !p && home && !home.legend && r.codes.map(t => [gap(home.box, t.box), t.text]).filter(([d, t]) => d < AWAY && r.pairs.filter(q => q.tag.text === t).length >= 3).sort((a, b) => a[0] - b[0])[0];
    // "D1 C4" is a D1 on circuit 4: with the circuit as part of the name it would be another type on every circuit.
    const [type, circuits] = typeOf(p ? p.tag.text : far ? far[1] : '', r.pairs.map(q => q.tag), lines);
    sym.tag = p && called(p, type, r.pairs, hits, sym) ? type : far ? type : home && home.legend ? codeInRow(home.box, sym.size, lines, tags) : ''; sym.circuits = circuits;
    const said = r.pairs.map(q => (circuits && says(q.tag.text, type) ? type : q.tag.text)), kinds = new Set(said);
    // Words that are different at nearly every one are not types but names (L2S1, L2S2 … or OVEN, TV, HEATER).
    if (sym.tag && said.filter(t => t === sym.tag).length === 1 && kinds.size > 3 && kinds.size > 0.6 * said.length) { names = true; sym.tag = ''; }
  }
  for (const h of hits) h.asked = null;
  const f = found(sheet, sym, hits, tags, lines);
  return Object.assign(f, { sym, own: sym.tag, names, home, dropped, cut });                                                   // cut: not all of the sheet was searched
}
/** Is the word beside the picked one its code? From further off only if others of them have it as well: an outlet is not a D1 because a downlight is near. */
function called(p, type, pairs, hits, sym) {
  if (p.why === 'drawn' || p.why === 'leader' || p.why === 'place' || gap(p.hit.box, p.tag.box) <= Math.max(10, sym.size * 1.2)) return true;
  const same0 = pairs.filter(q => says(q.tag.text, type)).length;
  return same0 >= 3 && same0 >= 0.25 * hits.filter(h => h.shape === 'same').length;
}

/** Is the symbol the same thing twice or more, side by side, moved and not turned? Then the first of them, or null. With a gap between them only if the same code stands there for each. */
function halfOf(P, sym, tags) {
  const parts = sym.parts, p0 = parts[0], moved = (p, u, v) => ({ ...p, ax: p.ax + u, ay: p.ay + v, bx: p.bx + u, by: p.by + v, mx: p.mx + u, my: p.my + v });
  if (parts.length < 2 || !p0) return null;
  for (const q0 of parts) {
    const u = q0.mx - p0.mx, v = q0.my - p0.my;
    if (q0 === p0 || q0.kind !== p0.kind || Math.hypot(u, v) < 1 || !same(moved(p0, u, v), q0, TOL)) continue;
    const next = new Map(), into = new Set();
    for (const p of parts) { const q = parts.find(o => o !== p && !into.has(o) && same(moved(p, u, v), o, TOL)); if (q) { next.set(p, q); into.add(q); } }
    const first = parts.filter(p => !into.has(p)), runs = first.map(p => { let n = 1; for (let q = p; (q = next.get(q)); ) n++; return n; }), k = Math.min(...runs);
    // The edge two squares share is there once: a run may be one longer than the others.
    if (k < 2 || runs.some(n => n > k + 1) || !(first.length >= 3 || first.some(p => p.kind === RING || p.kind === FILL))) continue;
    const b = span(first), w = b[2] - b[0], h = b[3] - b[1], over = Math.max(0, w - Math.abs(u)) * Math.max(0, h - Math.abs(v)), apart = Math.max(Math.abs(u) - w, Math.abs(v) - h);
    if (over > 0.5 * w * h || (apart > 0.5 && !eachCode(sym, tags, k))) continue;
    return symbolOf(P, first.map(p => p.id).sort((a, c) => a - c));
  }
  return null;
}

/** Does one code stand so many times right beside the symbol? Then each of the things it is made of has its own. */
function eachCode(sym, tags, k) {
  const n = new Map(); for (const t of tags) if (CODEY.test(t.text) && gap([sym.cx + sym.box[0], sym.cy + sym.box[1], sym.cx + sym.box[2], sym.cy + sym.box[3]], t.box) < Math.max(5, 0.8 * t.h)) n.set(t.text, (n.get(t.text) || 0) + 1);
  return Math.max(0, ...n.values()) === k;
}

// ---- the same symbol at another size: a view at 1:50 beside the plan at 1:100 ----

export const SIZES = [2, 0.5, 2.5, 0.4, 4, 0.25, 1.25, 0.8, 1.333, 0.75, 1.5, 0.667, 5, 0.2];
/**
 * Places where the symbol is drawn at another scale. They are often the same fittings again in an enlarged part of the
 * plan, so they are never counted without asking. With a code they are looked for where the code stands beside nothing;
 * without one, a symbol of a few strokes fits too much: a plain circle fits any circle at some size.
 * What is found is put into `f` (from found()); f.ask() then sorts it in.
 */
export const otherSizes = (sheet, sym, f, opts) => through(sizing(sheet, sym, f, opts));
export function* sizing(sheet, sym, f, { lines = [], budget = 3000, sizes = SIZES } = {}) {
  const until = performance.now() + budget, stop = () => performance.now() > until, own = sym.tag || '', before = f.big.length;
  if (own ? !f.codes.length : sym.parts.length < 4) return 0;
  for (const s of sizes) {
    if (own && f.codes.every(t => f.bigWords.has(t))) break;
    if (stop()) { f.cut = true; break; }                                          // not all of it was searched, and that has to be said
    if (sym.size * s < 1.5 || sym.size * s > 90) continue;
    const big = scaled(sym, s), loose = f.codes.filter(t => !f.bigWords.has(t)), r = Math.max(10, big.size * 1.2) * 1.6 + big.size;
    const where = own ? (x, y) => loose.some(t => x > t.box[0] - r && x < t.box[2] + r && y > t.box[1] - r && y < t.box[3] + r) : null;
    const hits = (yield* locate(sheet, big, { lines, need: 0.97, stop, where })).filter(h => (h.shape === 'same' || h.shape === 'row') && ![...f.hits, ...f.big.map(b => b.hit)].some(o => Math.hypot(o.x - h.x, o.y - h.y) < sym.size));
    f.cut ||= stop();
    if (!hits.length) continue;
    if (!own) { for (const h of hits) f.big.push({ hit: Object.assign(h, { times: s, kind: 'size' }) }); continue; }
    for (const p of pairUp(sheet, big, hits, loose, { lines }).pairs) if (p.sure && gap(p.hit.box, p.tag.box) < Math.max(10, big.size * 1.2)) { f.big.push({ hit: Object.assign(p.hit, { times: s, kind: 'size' }), tag: p.tag }); p.tag.words.forEach(t => f.bigWords.add(t)); }
  }
  return f.big.length - before;
}

// ---- sorting for the person ----

/**
 * What was found on one or more sheets, in lines: what is counted, what has to be looked at, and what is something else.
 * Gives [{ key, kind, state, tag, times, items: [{ it, x, y, box, page, n, group, pair }] }], state 'sure' | 'ask' | 'other';
 * `it` is the hit or the word that an answer is kept for. Also sets `state` on every hit of `alone`, which sum() goes by.
 *   'sure'   counted
 *   'ask'    one tap decides for each of them, or for all of the line
 *   'other'  told, not counted: another type, another symbol, a legend
 */
export function sortHits(founds, own, { names = false } = {}) {
  const groups = new Map(), words = own ? own.split(' ') : [], alone = founds.flatMap(f => f.alone);
  // Of the same kind perhaps: D1 WP, dl1 for DL1, 2xD1; and D1 C5 if it could not be told whether D1 or C4 is the type.
  const plain = x => x.toLowerCase().replace(/^\d+x(?=.)|x\d+$/, ''), mine = words.map(plain), akin = t => { const w = t.split(' ').map(plain); return !own || !t || mine.every(x => w.includes(x)) || w.every(x => mine.includes(x)) || words.some(x => CODEY.test(x) && w.includes(plain(x))); };
  const said = alone.filter(h => h.kind === 'tag').map(h => h.tag), many = names || (!own && new Set(said).size > 3 && new Set(said).size > 0.6 * said.length);
  // The same stroke more or less at three or more of them: that is another symbol, not a doubt.
  const often = new Map(); for (const h of alone) if (h.kind === 'more' || h.kind === 'less') { const k = `${h.kind} ${h.odd}`; often.set(k, (often.get(k) || 0) + 1); }
  // A plain ring in another pen without a code, where ours have theirs: the O of a word, a manhole. Two things are different.
  const coded = founds.reduce((n, f) => n + f.pairs.length, 0), bare = alone.filter(h => h.kind === 'untag').length, plainly = h => !!own && !h.tag && h.got.length === 1 && coded > 2 && coded + said.length > bare;
  const put = (key, kind, state, item, more = {}) => { if (!groups.has(key)) groups.set(key, { key, kind, state, tag: '', look: '', times: 1, rival: '', ...more, items: [] }); groups.get(key).items.push(item); };
  const spot = (h, pair = null) => ({ it: h, x: h.x, y: h.y, box: h.box, page: h.page, n: h.group ? h.group.length : 1, group: h.group, pair, home: h.home });
  for (const p of founds.flatMap(f => f.pairs)) {
    const h = p.hit, i = spot(h, p);
    if (p.sure) put('same', 'same', 'sure', i);
    else if (p.why === 'size') put(`size ${h.times} ${h.page ?? ''}`, 'size', 'ask', i, { times: h.times });
    else if (p.why === 'rival') put(`rival ${p.rival}`, 'rival', 'ask', i, { rival: p.rival });
    else put(p.why === 'colour' || p.why === 'line' ? `${p.why} ${h.look} ` : p.why, p.why, 'ask', i, { look: h.look });
  }
  for (const h of alone) {
    let state = 'ask', key = h.kind, tag = '';
    if (h.kind === 'same' || (h.home && many && h.kind === 'tag')) { state = 'sure'; key = 'same'; }
    else if (h.kind === 'legend') state = 'other';
    else if (h.kind === 'size') key = `size ${h.times} ${h.page ?? ''}`;                    // a sheet at another scale is a question of its own
    else if (h.kind === 'tag' && many) key = 'named';
    else if (h.kind === 'tag') { key = `tag ${h.tag}`; tag = h.tag; state = akin(h.tag) ? 'ask' : 'other'; }
    else if (h.kind === 'line') { state = akin(h.tag) ? 'ask' : 'other'; tag = own && h.tag ? h.tag : ''; key = `line ${h.look} ${tag}`; }
    else if (h.kind === 'colour') { state = h.grey || (own && h.tag) || plainly(h) ? 'other' : 'ask'; tag = state === 'other' && !h.grey ? h.tag : ''; key = `colour ${h.look} ${tag}`; }
    else if (h.kind === 'more' || h.kind === 'less') {
      if (h.kind === 'less' && h.more.length) { key = 'else'; state = 'other'; }
      else { if (h.tag) { key = `${h.kind} ${h.tag}`; tag = h.tag; } state = !own || !h.tag ? 'ask' : 'other'; if (state === 'ask' && often.get(`${h.kind} ${h.odd}`) > 2) { key = `${h.kind} ${h.odd}`; state = 'other'; } }
    }
    h.state = state;
    put(key, h.kind, state, spot(h), { tag, look: h.look, times: h.times || 1 });
  }
  for (const t of founds.flatMap(f => f.codes)) put('loose', 'loose', 'ask', { it: t, x: t.x, y: t.y, box: t.box, page: t.page, n: 1 });
  const rank = { sure: 0, ask: 1, other: 2 };
  return [...groups.values()].sort((a, b) => rank[a.state] - rank[b.state] || b.items.length - a.items.length);
}
