// The lines of a drawing, and the points on them worth snapping to.
//
// pdf.js keeps the list of drawing steps of a page after it has drawn it (page._intentStates, as layers.js already
// uses). In 6.5.438 a path in it is one step:
//   constructPath  [how it is painted, [Float32Array], Float32Array [x0, y0, x1, y1]]
// where the first array is 0 x y (move), 1 x y (line), 2 x1 y1 x2 y2 x y (curve), 3 x1 y1 x y (quadratic), 4 (close)
// in the coordinates of the step, and is left as it is by drawing. Walking it costs no second reading of the page.
//
// readLines() turns that into page points as displayed (top-left origin, y down), with the drafting put back together:
// dashes become the one line they stand for (things in a row, battens or tray, stay as they are drawn: see "Rows"), short
// chords and curves become arcs with a centre, hair-thin filled boxes become their middle line. makeIndex() puts a grid over it and find() gives the best snap near a point.
//
// All of it is done in short stretches with a pause between them (rests), so that neither drawing nor leafing waits for it,
// and it is given up as soon as nobody wants it any more.

export const END = 1, MID = 2, INT = 4, CEN = 8, QUA = 16, PER = 32, NEA = 64;
export const USUAL = END | MID | INT | CEN | PER;

// What is known about a line, in one byte.
const A_END = 1, B_END = 2, HAS_MID = 4, SMALL = 8, FACET = 16, HATCH = 32;
const TAU = Math.PI * 2;
const SMALL_PT = 9;            // a figure smaller than this (3 mm on paper) is lettering or a tick: it only counts when nothing larger is near
const HAIR = 1.3;              // a filled box thinner than this is a drawn line
const JOIN = 0.03;             // two ends closer than this are the same point
const DASH_PT = 8;             // pieces shorter than this (2.8 mm on paper) in a row are dashes, whatever else is on the sheet
const PIECE_PT = 40;           // even ones longer than this (14 mm) are things

const ONE = -1, THINGS = -2, MAYBE = -3;
const PLAIN = [1 / 5, 1 / 4, 1 / 3, 2 / 5, 1 / 2, 3 / 5, 2 / 3, 3 / 4, 4 / 5, 5 / 6, 6 / 5, 5 / 4, 4 / 3, 3 / 2];       // of 300, 600, 900, 1200, 1500, 1800

class Floats {
  constructor(n) { this.a = new Float32Array(n); this.n = 0; }
  room(k) { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } }
}
class Bytes {
  constructor(n) { this.a = new Uint8Array(n); this.n = 0; }
  push(v) { if (this.n === this.a.length) { const b = new Uint8Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; }
}

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/** The circle through a run of points (least squares), or null. */
function circleOf(px, py, i, j) {
  const n = j - i + 1, ox = px[i], oy = py[i];
  let sx = 0, sy = 0;
  for (let k = i; k <= j; k++) { sx += px[k] - ox; sy += py[k] - oy; }
  const mx = sx / n, my = sy / n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (let k = i; k <= j; k++) { const u = px[k] - ox - mx, v = py[k] - oy - my, uu = u * u, vv = v * v; suu += uu; svv += vv; suv += u * v; suuu += uu * u; svvv += vv * v; suvv += u * vv; svuu += v * uu; }
  const det = suu * svv - suv * suv;
  if (det < 1e-9 * (suu + svv) * (suu + svv)) return null;
  const a = (suuu + suvv) / 2, b = (svvv + svuu) / 2;
  const u = (a * svv - b * suv) / det, v = (b * suu - a * suv) / det;
  return { x: u + mx + ox, y: v + my + oy, r: Math.sqrt(u * u + v * v + (suu + svv) / n) };
}

/** Everything a page's lines are collected into. Also used for Redline's own markups. */
export class Lines {
  constructor(W, H, { cap = 600000 } = {}) {
    this.W = W; this.H = H; this.cap = cap;
    this.seg = new Floats(4096); this.flag = new Bytes(1024); this.arc = new Floats(320);
    this.px = []; this.py = [];                          // the chain being followed: lines that run on from one another
    this.clip = [0, 0, W, H];
    this.minLen = 0.05;
    this.dash = null; this.hat = null;
    this.stat = { lines: 0, dashes: 0, chords: 0, bezier: 0, hair: 0, clipped: 0, text: 0, glyph: 0, double: 0, hatch: 0, dropped: 0, white: 0, off: 0, covered: 0 };
    this.words = null;
    this.covers = [];
    this.rows = [];                                      // even rows that may be dashes or things: settle() says
    this.pts = []; this.ptAt = [];                       // single points: x, y, kind; and how many covers there were before each
    this.picture = 0;
  }
  get count() { return this.seg.n / 4; }
  get arcs() { return this.arc.n / 5; }

  /** Boxes with lettering drawn as lines (AutoCAD's SHX notes): what lies inside them is not snapped to. */
  setWords(boxes) {
    if (!boxes || !boxes.length) return;
    const C = 24, nx = Math.ceil(this.W / C) + 1, by = new Map();
    for (const b of boxes) for (let j = Math.floor(b.y / C); j <= Math.floor((b.y + b.h) / C); j++) for (let i = Math.floor(b.x / C); i <= Math.floor((b.x + b.w) / C); i++) { const k = j * nx + i; if (!by.has(k)) by.set(k, []); by.get(k).push(b); }
    this.words = { C, nx, by };
  }
  inWords(x1, y1, x2, y2) {
    const { C, nx, by } = this.words, l = by.get(Math.floor(y1 / C) * nx + Math.floor(x1 / C));
    if (!l) return false;
    const m = 0.8;
    for (const b of l) if (x1 >= b.x - m && x1 <= b.x + b.w + m && y1 >= b.y - m && y1 <= b.y + b.h + m && x2 >= b.x - m && x2 <= b.x + b.w + m && y2 >= b.y - m && y2 <= b.y + b.h + m) return true;
    return false;
  }

  // ---- one line, one arc ----
  put(x1, y1, x2, y2, f) {
    const c = this.clip;
    if (this.words && this.inWords(x1, y1, x2, y2)) { this.stat.text++; return; }
    if (x1 < c[0] || x1 > c[2] || x2 < c[0] || x2 > c[2] || y1 < c[1] || y1 > c[3] || y2 < c[1] || y2 > c[3]) {
      // Cut it to the part that shows. A cut end is not an end of the line.
      const dx = x2 - x1, dy = y2 - y1;
      let t0 = 0, t1 = 1;
      for (const [p, q] of [[-dx, x1 - c[0]], [dx, c[2] - x1], [-dy, y1 - c[1]], [dy, c[3] - y1]]) {
        if (p === 0) { if (q < -JOIN) { this.stat.clipped++; return; } } else { const t = q / p; if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; }
      }
      if (t0 >= t1) { this.stat.clipped++; return; }
      const L = Math.hypot(dx, dy);
      if (t1 < 1 && (1 - t1) * L > JOIN) { x2 = x1 + t1 * dx; y2 = y1 + t1 * dy; f &= ~(B_END | HAS_MID); }
      if (t0 > 0 && t0 * L > JOIN) { x1 += t0 * dx; y1 += t0 * dy; f &= ~(A_END | HAS_MID); }
    }
    if (Math.abs(x2 - x1) < this.minLen && Math.abs(y2 - y1) < this.minLen) { this.stat.dropped++; return; }
    const s = this.seg;
    if (s.n + 4 > s.a.length) { if (s.n / 4 >= this.cap) this.thin(); s.room(4); }
    const a = s.a; let n = s.n;
    a[n++] = x1; a[n++] = y1; a[n++] = x2; a[n++] = y2; s.n = n;
    this.flag.push(f);
  }
  /** Too many: let the shortest go until there is room again. */
  thin() {
    this.rows = [];                                      // their numbers no longer hold: those rows stay as they are
    const a = this.seg.a, fl = this.flag.a;
    while (this.seg.n / 4 > this.cap * 0.7 && this.minLen < 50) {
      this.minLen = this.minLen < 0.5 ? 0.5 : this.minLen * 1.5;
      const q = this.minLen * this.minLen;
      let k = 0, c = 0;
      for (let i = 0, n = this.seg.n / 4; i < n; i++) {
        while (c < this.covers.length && this.covers[c].seg <= i) this.covers[c++].seg = k;
        const j = i * 4, dx = a[j + 2] - a[j], dy = a[j + 3] - a[j + 1];
        if (dx * dx + dy * dy < q) { this.stat.dropped++; continue; }
        if (k !== i) { a.copyWithin(k * 4, j, j + 4); fl[k] = fl[i]; }
        k++;
      }
      while (c < this.covers.length) this.covers[c++].seg = k;
      this.seg.n = k * 4; this.flag.n = k;
    }
  }

  // ---- what lies under a filled area ----
  // AutoCAD's Wipeout, a white box behind a note, Revu's Erase Content: lines painted over cannot be seen, so they are not caught.
  /** A filled area with nothing showing through it. `P`, `Q`: its corners. */
  cover(P, Q) {
    const c = this.clip, x0 = Math.max(c[0], Math.min(...P)), y0 = Math.max(c[1], Math.min(...Q)), x1 = Math.min(c[2], Math.max(...P)), y1 = Math.min(c[3], Math.max(...Q));
    if (x1 - x0 < 4 || y1 - y0 < 4 || this.covers.length >= 40000) return;
    this.end();
    if (!this.seg.n && !this.arc.n) return;
    const box = P.length === 4 && P.every((x, i) => Math.abs(x - P[(i + 1) % 4]) < 0.01 || Math.abs(Q[i] - Q[(i + 1) % 4]) < 0.01);
    this.covers.push({ x0, y0, x1, y1, P: box ? null : P, Q, seg: this.seg.n / 4, arc: this.arc.n / 5 });
  }
  /** Is this point under it, and not just at its edge? */
  static under(c, x, y) {
    const m = 0.3;
    if (x < c.x0 + m || x > c.x1 - m || y < c.y0 + m || y > c.y1 - m) return false;
    if (!c.P) return true;
    const { P, Q } = c, n = P.length;
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      if ((Q[i] > y) !== (Q[j] > y) && x < ((P[j] - P[i]) * (y - Q[i])) / (Q[j] - Q[i]) + P[i]) inside = !inside;
      const dx = P[i] - P[j], dy = Q[i] - Q[j], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - P[j]) * dx + (y - Q[j]) * dy) / l2));
      if (Math.hypot(P[j] + t * dx - x, Q[j] + t * dy - y) < m) return false;
    }
    return inside;
  }
  /** Take out what has been painted over since it was drawn. The end of a line that goes under is no end to be seen. */
  async uncover(rest = null) {
    const { covers, W, H } = this;
    if (!covers.length) return;
    const C = 32, nx = Math.ceil(W / C) + 1, grid = new Map(), { under } = Lines;
    for (const c of covers) for (let j = Math.floor(Math.max(0, c.y0) / C); j <= Math.floor(Math.min(H, c.y1) / C); j++) for (let i = Math.floor(Math.max(0, c.x0) / C); i <= Math.floor(Math.min(W, c.x1) / C); i++) { const k = j * nx + i; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c); }
    const over = (x, y) => grid.get(Math.floor(y / C) * nx + Math.floor(x / C)), a = this.seg.a, fl = this.flag.a, r = this.arc.a;
    let k = 0;
    for (let i = 0, n = this.count; i < n; i++) {
      if (rest && (i & 4095) === 4095) await rest();
      const j = i * 4, x1 = a[j], y1 = a[j + 1], x2 = a[j + 2], y2 = a[j + 3], p = over(x1, y1), q = over(x2, y2);
      let f = fl[i], gone = false;
      if (p) for (const c of p) if (c.seg > i && under(c, x1, y1)) { if (under(c, x2, y2) && (!c.P || under(c, (x1 + x2) / 2, (y1 + y2) / 2))) { gone = true; break; } f &= ~A_END; }
      if (!gone && q) for (const c of q) if (c.seg > i && f & B_END && under(c, x2, y2)) f &= ~B_END;
      if (gone) { this.stat.covered++; continue; }
      if (k !== i) a.copyWithin(k * 4, j, j + 4);
      fl[k++] = f;
    }
    this.seg.n = k * 4; this.flag.n = k; k = 0;
    for (let i = 0, n = this.arcs; i < n; i++) {
      const j = i * 5, x = r[j], y = r[j + 1], d = r[j + 2] * 0.98, p = over(x, y);
      if (p && p.some(c => c.arc > i && [[d, 0], [0, d], [-d, 0], [0, -d]].every(([u, v]) => under(c, x + u, y + v)))) { this.stat.covered++; continue; }
      if (k !== i) r.copyWithin(k * 5, j, j + 5);
      k++;
    }
    this.arc.n = k * 5;
    const { pts, ptAt } = this, seen = ptAt.map((at, i) => !covers.some((c, n) => n >= at && under(c, pts[i * 3], pts[i * 3 + 1])));
    this.pts = pts.filter((_, i) => seen[Math.floor(i / 3)]); this.ptAt = ptAt.filter((_, i) => seen[i]);
    this.covers = [];
  }
  /** An arc from angle a0 over `sweep` (may be negative on the way in). */
  putArc(cx, cy, r, a0, sweep) {
    const c = this.clip;
    if (!(r > 0.2) || r > 20000) return;
    if (this.words && this.inWords(cx - r * 0.7, cy - r * 0.7, cx + r * 0.7, cy + r * 0.7)) { this.stat.text++; return; }
    if (sweep < 0) { a0 += sweep; sweep = -sweep; }
    if (sweep > TAU - 0.02) { sweep = TAU; a0 = 0; }
    a0 = ((a0 % TAU) + TAU) % TAU;
    if (cx + r < c[0] || cx - r > c[2] || cy + r < c[1] || cy - r > c[3]) { this.stat.clipped++; return; }
    const s = this.arc; s.room(5);
    // On from the last one, on the same circle: one arc. A circle often comes in two halves, and they have no ends.
    if (s.n && sweep < TAU) {
      const b = s.a, j = s.n - 5, tol = Math.max(0.05, r * 0.01), meet = (p, q) => Math.abs(Math.sin((p - q) / 2)) < 0.02;
      if (b[j + 4] < TAU && Math.abs(b[j] - cx) < tol && Math.abs(b[j + 1] - cy) < tol && Math.abs(b[j + 2] - r) < tol) {
        const on = meet(b[j + 3] + b[j + 4], a0), back = meet(a0 + sweep, b[j + 3]), all = b[j + 4] + sweep;
        if ((on || back) && all < TAU + 0.05) { if (!on) b[j + 3] = a0; b[j + 4] = all; if (on && back) { b[j + 3] = 0; b[j + 4] = TAU; } return; }
      }
    }
    // An arc cut by the edge of a view keeps its centre as long as part of it shows.
    const a = s.a; let n = s.n;
    a[n++] = cx; a[n++] = cy; a[n++] = r; a[n++] = a0; a[n++] = sweep; s.n = n;
  }

  // ---- chains: lines that run on from one another, whether in one path or many ----
  line(x1, y1, x2, y2) {
    const { px, py } = this, n = px.length;
    if (n && Math.abs(px[n - 1] - x1) < JOIN && Math.abs(py[n - 1] - y1) < JOIN) { px.push(x2); py.push(y2); if (n > 4000) this.flush(); return; }
    if (n) this.flush();
    px.push(x1, x2); py.push(y1, y2);
  }
  flush() {
    const { px, py } = this, n = px.length;
    if (n < 2) { px.length = py.length = 0; return; }
    if (n === 2) this.single(px[0], py[0], px[1], py[1]);
    else {
      // A dash that goes round a corner: up to the corner it is the last of its line, after it the first of the next.
      const open = n <= 5 && (Math.abs(px[0] - px[n - 1]) > 0.15 || Math.abs(py[0] - py[n - 1]) > 0.15), from = open && this.dash && this.dash.gap && this.goesOn(this.dash, px[0], py[0], px[1], py[1], true) ? 1 : 0;
      this.endDash();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) { const x = px[i], y = py[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const small = Math.max(x1 - x0, y1 - y0) < SMALL_PT ? SMALL : 0;
      // A closed figure as wide as it is high: a circle, however roughly plotted?
      if (n >= 9 && Math.abs(px[0] - px[n - 1]) < 0.15 && Math.abs(py[0] - py[n - 1]) < 0.15 && Math.abs((x1 - x0) - (y1 - y0)) < 0.2 + 0.02 * (x1 - x0)) {
        const c = circleOf(px, py, 0, n - 2);
        if (c && this.fits(c, 0, n - 1, px, py, 0.1)) {
          if (this.cornered(0, n - 1)) this.sides(0, n - 1, small, c); else { this.putArc(c.x, c.y, c.r, 0, TAU); this.stat.chords += n - 1; }
          px.length = py.length = 0; return;
        }
      }
      let i = from;
      this.plain = 0;
      while (i < n - 1) {
        if (open && i === n - 2) { const a = px[i], b = py[i], c = px[i + 1], d = py[i + 1]; this.dash = { gap: 0, longest: Math.hypot(c - a, d - b), low: small, p: [a, b, c, d] }; break; }
        const j = n - i > 5 ? this.bend(i, n) : i;
        if (j - i >= 5) {
          const c = circleOf(px, py, i, j), round = c && this.fits(c, i, j, px, py, 0.06);
          if (this.cornered(i, j)) this.sides(i, j, small, round && c);
          else if (round) { this.arcFrom(c, px, py, i, j); this.stat.chords += j - i; }
          else for (let k = i; k < j; k++) this.put(px[k], py[k], px[k + 1], py[k + 1], small | FACET | (k === i ? A_END : 0) | (k === j - 1 ? B_END : 0));      // a spline or an ellipse: only its ends are ends
          i = j;
        } else { this.put(px[i], py[i], px[i + 1], py[i + 1], small | A_END | B_END | HAS_MID); this.stat.lines++; i++; }
      }
    }
    px.length = py.length = 0;
  }
  /**
   * Bent so roughly that its corners are seen? CAD draws a circle with so many pieces that none leaves it by more than 0.2 pt.
   * A column with twelve sides or a bay window has fewer, and its corners are what is measured.
   */
  cornered(i, j) {
    const { px, py } = this;
    for (let k = i + 1; k < j; k++) {
      const ax = px[k] - px[k - 1], ay = py[k] - py[k - 1], bx = px[k + 1] - px[k], by = py[k + 1] - py[k], side = Math.sqrt(Math.min(ax * ax + ay * ay, bx * bx + by * by));
      if (side < 2.8) continue;                          // too short to leave the curve, however sharp it turns
      const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
      if (turn > 0.3 && side * turn > 8 * 0.22) return true;
    }
    return false;
  }
  /** Its sides, each a line of its own, and the centre `c` if it has one. */
  sides(i, j, small, c) {
    const { px, py, clip } = this;
    for (let k = i; k < j; k++) this.put(px[k], py[k], px[k + 1], py[k + 1], small | A_END | B_END | HAS_MID);
    this.stat.lines += j - i;
    if (c && c.x > clip[0] && c.x < clip[2] && c.y > clip[1] && c.y < clip[3] && !(this.words && this.inWords(c.x, c.y, c.x, c.y))) { this.pts.push(c.x, c.y, CEN); this.ptAt.push(this.covers.length); }
  }
  /** How far from point i the chain keeps bending gently the same way, in pieces of about one length; i if it hardly bends. */
  bend(i, n) {
    const { px, py } = this;
    if (i < this.plain) return i;
    let k = i + 1, ax = px[k] - px[i], ay = py[k] - py[i], al = Math.hypot(ax, ay), way = 0, sum = 0;
    while (k < n - 1) {
      const bx = px[k + 1] - px[k], by = py[k + 1] - py[k], bl = Math.hypot(bx, by), cr = ax * by - ay * bx, t = Math.atan2(cr, ax * bx + ay * by), s = Math.sign(t), big = Math.max(al, bl);
      if (Math.abs(t) > 0.62) break;                                          // 35 degrees at most
      const faint = Math.abs(cr) < 0.1 * big;                                 // no more than the grid of the plot can do by itself
      if (faint ? Math.abs(t) < 0.002 || big > 6 : way && s !== way) break;
      if (big > 1.2 && k > i + 1 && k < n - 2 && (bl > al * 1.6 || bl < al * 0.6)) break;      // the first and last piece may be short
      if (!faint) way = s;
      sum += t; k++; ax = bx; ay = by; al = bl;
    }
    if (Math.abs(sum) < 0.26) { this.plain = k - 4; return i; }
    return k;
  }
  /** Do the points, and the pieces between them, lie on the circle? `d`: how far off a point may be. */
  fits(c, i, j, px, py, d) {
    const tol = Math.max(d, Math.min(0.5, c.r * 0.006));
    if (c.r > 5000) return false;
    for (let k = i; k <= j; k++) if (Math.abs(Math.hypot(px[k] - c.x, py[k] - c.y) - c.r) > tol) return false;
    if (d < 0.12) for (let k = i; k < j; k++) if (c.r - Math.hypot((px[k] + px[k + 1]) / 2 - c.x, (py[k] + py[k + 1]) / 2 - c.y) > tol + c.r * 0.06) return false;      // a hexagon is not a circle
    return true;
  }

  // ---- dashes: single lines one after another with even gaps ----
  // A plot at 600 dots an inch puts every end on a grid of 0.12 pt, so a short dash can point a few degrees off its line.
  single(x1, y1, x2, y2) {
    const L = Math.hypot(x2 - x1, y2 - y1), d = this.dash;
    if (L < 1e-6 && !d) return;
    if (d) {
      if (this.goesOn(d, x1, y1, x2, y2)) return;
      this.endDash();
      if (L < 1e-6) return;
    }
    this.dash = { gap: 0, longest: L, low: 0, p: [x1, y1, x2, y2] };
  }
  /** Take a piece as the next dash of `d`, if it is one. `alike`: only if it is no longer than the others. */
  goesOn(d, x1, y1, x2, y2, alike = false) {
    const p = d.p, n = p.length, ex = p[n - 2], ey = p[n - 1], gx = x1 - ex, gy = y1 - ey, gap = Math.hypot(gx, gy), L = Math.hypot(x2 - x1, y2 - y1);
    if (!(gap > 0.05 && gap < 22 && gap < 6 * Math.max(d.longest, 0.5) && (!d.gap || (gap < d.gap * 1.8 + 0.1 && gap > d.gap * 0.5 - 0.1)) && n < 4000) || (alike && L > d.longest * 1.2 + 0.1)) return false;
    // On in about the same direction: the gap against the way the last piece went, the new piece against the gap.
    const lx = ex - p[n - 4], ly = ey - p[n - 3], ll = Math.hypot(lx, ly), on = ll < 0.4 || lx * gx + ly * gy > 0.8 * ll * gap, on2 = L < 0.4 || gx * (x2 - x1) + gy * (y2 - y1) > 0.8 * gap * L;
    if (!on || !on2) return false;
    d.gap = Math.max(d.gap, gap); d.longest = Math.max(d.longest, L); p.push(x1, y1, x2, y2);
    return true;
  }
  endDash() {
    const d = this.dash;
    if (!d) return;
    this.dash = null;
    const p = d.p, n = p.length / 4;
    if (n >= 6) {
      const px = [], py = [];
      for (let i = 0; i < p.length; i += 2) { px.push(p[i]); py.push(p[i + 1]); }
      if (this.off(p, 0, n - 1)[0] > 0.6) {
        const c = circleOf(px, py, 0, px.length - 1);
        if (c && c.r < 3000 && Math.hypot(p[6] - p[4], p[7] - p[5]) < 13 && this.fits(c, 0, px.length - 1, px, py, 0.14)) { this.arcFrom(c, px, py, 0, px.length - 1); this.stat.dashes += n; return; }
      }
    }
    this.pieces(p, 0, n - 1, d.low);
  }
  /** The dash of i..j whose ends lie farthest from the straight line from the first start to the last end. */
  off(p, i, j) {
    const x = p[i * 4], y = p[i * 4 + 1], dx = p[j * 4 + 2] - x, dy = p[j * 4 + 3] - y, l = Math.hypot(dx, dy) || 1;
    let far = 0, at = i;
    for (let k = i; k <= j; k++) for (let q = 0; q < 4; q += 2) { const e = Math.abs((p[k * 4 + q] - x) * dy - (p[k * 4 + q + 1] - y) * dx) / l; if (e > far) { far = e; at = k; } }
    return [far, at];
  }
  // ---- Rows: one line with dashes, or things that stand in a row? ----
  // Both come as single strokes with even gaps, and nothing in the PDF tells them apart. On paper dashes are short, or are long
  // and short in turn, or their line ends in the middle of one; battens, tray and piers are all of a length. What cannot be told
  // stays as it is drawn: an end too many can be passed over, one that is not offered makes a wrong length.
  /**
   * What the straight row i..j is: ONE line, THINGS, or MAYBE a line, which settle() decides when the whole sheet is known. A
   * number k: two rows, the second from k on.
   */
  told(p, i, j) {
    const n = j - i + 1, len = k => Math.hypot(p[k * 4 + 2] - p[k * 4], p[k * 4 + 3] - p[k * 4 + 1]), gap = k => Math.hypot(p[k * 4 + 4] - p[k * 4 + 2], p[k * 4 + 5] - p[k * 4 + 3]);
    // The first and the last piece may be cut short, or drawn longer to make the line come out.
    let big = 0, low = Infinity;
    for (let k = i + 1; k < j; k++) { const l = len(k); if (l > big) big = l; if (l < low) low = l; }
    // An end that is longer still is a line of its own, which begins after a gap as wide.
    const more = most => (len(i) > most ? i + 1 : len(j) > most ? j : 0);
    if (big < DASH_PT) return (n > 4 && more(1.6 * big + 0.5)) || ONE;
    const gaps = []; for (let k = i; k < j; k++) gaps.push(gap(k));
    const G = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
    // Of 1200 and 600 in turn nobody can say what they are, unless it goes on and on.
    const share = n < 18 ? 0.42 : 0.55;
    if (low > share * big) {
      if (big - low <= 0.5) {
        let odd = -1, most = 0.5;                       // the first and the last gap may be cut short as well
        gaps.forEach((g, k) => { const d = (k === 0 || k === gaps.length - 1) && g < G ? 0 : Math.abs(g - G); if (d > most) { most = d; odd = k; } });
        if (odd >= 0) return i + odd + 1;
        const L = (big + low) / 2, r = G / L, two = more(L + G / 2 + 0.5);
        if (two) return two;
        return L > PIECE_PT || r < 0.12 || r > 1.3 ? THINGS : MAYBE;            // lengths of tray have hardly a joint between them
      }
    } else { const period = this.inTurn(big, low, share, G, i, j, len, gaps); if (period) return more((big + period) / 2 + 0.5) || ONE; }
    let odd = -1, most = Math.max(0.5, 0.15 * G);
    gaps.forEach((g, k) => { const d = Math.abs(g - G); if (d > most) { most = d; odd = k; } });
    return odd < 0 ? THINGS : i + odd + 1;
  }
  /** Long and short in turn, dash and dot: every long one as long as the others, the short ones too, and as many each time. Gives the length after which it begins anew, or 0. */
  inTurn(big, low, share, G, i, j, len, gaps) {
    if (low > 3 ? G < 0.45 * low || G > 1.7 * low : G < 0.8) return 0;
    // A wall and a pier in turn, or 1500 and 600, look like that too. Of the long patterns only those that CAD has.
    if (low > (low > 0.3 * big ? 7.5 : 9) && share < 0.5 && (j - i < 6 || G > 1.25 * low || (G < 0.8 * low && (low > 0.3 * big || Math.abs(G - low / 2) > 0.5)))) return 0;
    if (G > 0.75 * big || gaps.some((g, k) => Math.abs(g - G) > Math.max(0.5, (low > 3 ? 0.2 : 0.3) * G) && !((k === 0 || k === gaps.length - 1) && g < G))) return 0;
    let was = null, run = 0, turns = 0;
    const most = { true: 0, false: 0 }, all = { true: 0, false: 0 };                  // how many long ones, and how many short ones, come together
    for (let k = i + 1; k < j; k++) {
      const l = len(k), long = l > share * big;
      if (Math.abs(l - (long ? big : low)) > (long ? Math.max(0.5, 0.03 * big) : 0.6)) return 0;
      if (long === was) { run++; continue; }
      if (turns > 1) { if (all[was] && all[was] !== run) return 0; all[was] = run; }              // the first ones and the last may not all be there
      if (was !== null && run > most[was]) most[was] = run;
      was = long; run = 1; turns++;
    }
    if (run > most[was]) most[was] = run;
    return turns < 2 || (all.true && most.true > all.true) || (all.false && most.false > all.false) ? 0 : most.true * (big + G) + most.false * (low + G);
  }
  /**
   * A row that may be dashes is one line if the sheet proves it: lines with the same dash and gap end in the middle of a dash,
   * at three different places or more, or at two if they are long. Things are whole, and what is shorter is so in a plain
   * proportion (a 600 beside 1200s). A row of whole pieces is one of those lines only if most with its dash and gap
   * are cut. (A line that begins with a whole dash ends with one as often as it would end in a gap.)
   */
  settle() {
    const { rows, covers } = this;
    if (!rows.length) return;
    this.rows = [];
    const by = new Map(), key = (l, g) => l * 1000 + g, cut = (c, L) => Math.abs(c - 1) > Math.max(0.03, 0.15 / L), plain = (c, L) => PLAIN.some(k => Math.abs(c - k) < Math.max(0.012, 0.1 / L));
    for (const r of rows) {
      r.l = Math.round(r.L * 4); r.g = Math.round(r.G * 4);
      r.cuts = [r.a, r.b].filter(c => cut(c, r.L)); r.odd = r.cuts.filter(c => !plain(c, r.L));
      const k = key(r.l, r.g); if (!by.has(k)) by.set(k, []); by.get(k).push(r);
    }
    const known = new Map(), places = c => { c.sort((a, b) => a - b); let n = 0, at = -1; for (const v of c) if (v - at > 0.03) { n++; at = v; } return n; };
    /** What the lines with this dash and gap say about it: 0 nothing, 1 it is a line if it ends in the middle of a dash, 2 in any case. */
    const proof = r => {
      const k = key(r.l, r.g);
      if (!known.has(k)) {
        const all = []; for (let l = -1; l < 2; l++) for (let g = -1; g < 2; g++) all.push(...(by.get(key(r.l + l, r.g + g)) || []));
        const n = places(all.flatMap(q => q.odd)), whole = all.filter(q => !q.cuts.length).length, short = r.L < 13;
        known.set(k, n > (short ? 2 : 3) && whole <= (all.length - whole) * (short ? 0.25 + r.G / r.L : 0.25) ? 2 : n > 2 || places(all.flatMap(q => (q.n >= 8 ? q.odd : []))) > 1 ? 1 : 0);
      }
      return known.get(k);
    };
    const s = this.seg, keep = this.clip;
    let to = -1, from = 0, c = 0;                       // what lies from `from` on has yet to move up to `to`
    const move = end => { if (to < 0) { to = end; return; } s.a.copyWithin(to * 4, from * 4, end * 4); this.flag.a.copyWithin(to, from, end); to += end - from; };
    const total = this.count; s.room(4);                 // one more than there are, so that none has to go for it
    for (const r of rows) {
      const short = r.L < 13, even = r.cuts.length > 1 && Math.abs(r.a - r.b) < 0.03;            // CAD lays the same piece of a dash at both ends
      // By itself: forty things in one row and close together, or eight of 600 with one of 437, are hardly seen.
      const alone = r.n > 39 ? (short || r.odd.length) && r.G < 0.7 * r.L : short && r.n > 7 && r.odd.length;
      if (proof(r) < (alone ? 0 : r.odd.length || even ? 1 : 2)) continue;
      // Put down as one line where the row began, cut to the view it is in.
      while (c < covers.length && covers[c].seg <= r.at) { if (to >= 0) covers[c].seg -= from - to; c++; }
      move(r.at); from = r.at + r.put;
      this.clip = r.clip; s.n = total * 4; this.flag.n = total;
      this.put(r.p[r.i * 4], r.p[r.i * 4 + 1], r.p[r.j * 4 + 2], r.p[r.j * 4 + 3], A_END | B_END | HAS_MID);
      if (s.n > total * 4) { s.a.copyWithin(to * 4, total * 4, total * 4 + 4); this.flag.a[to] = this.flag.a[total]; to++; }
      this.stat.dashes += r.n; this.stat.lines -= r.n;
    }
    this.clip = keep; s.n = total * 4; this.flag.n = total;
    if (to < 0) return;
    for (; c < covers.length; c++) covers[c].seg -= from - to;
    move(total); s.n = to * 4; this.flag.n = to;
  }
  /** Three pieces are three lines more often than one with dashes: they have to look it. The first and last may be cut short. */
  three(p, k) {
    const l = o => Math.hypot(p[k + o + 2] - p[k + o], p[k + o + 3] - p[k + o + 1]), len = l(4), g1 = l(2), g2 = l(6);
    return len < 9 && Math.max(l(0), l(8)) < len + 0.2 && Math.abs(g1 - g2) < 0.2 && g1 < len * 1.3 && this.off(p, k / 4, k / 4 + 2)[0] < 0.16;
  }
  pieces(p, i, j, low = 0) {
    const n = j - i + 1, f = A_END | B_END | HAS_MID, at0 = this.seg.n / 4;
    let maybe = false;
    if (n >= 4 || (n === 3 && this.three(p, i * 4))) {
      const [far, at] = this.off(p, i, j), what = far < 0.16 ? this.told(p, i, j) : Math.min(j - 1, Math.max(i, at)) + 1;
      if (what === ONE) { this.put(p[i * 4], p[i * 4 + 1], p[j * 4 + 2], p[j * 4 + 3], f); this.stat.dashes += n; return; }
      if (what >= 0) { this.pieces(p, i, what - 1, low); this.pieces(p, what, j); return; }
      maybe = what === MAYBE;
    }
    for (let k = i * 4; k < j * 4 + 4; k += 4) this.put(p[k], p[k + 1], p[k + 2], p[k + 3], f | (k === i * 4 ? low : 0) | (Math.max(Math.abs(p[k + 2] - p[k]), Math.abs(p[k + 3] - p[k + 1])) < SMALL_PT / 2 ? SMALL : 0));
    this.stat.lines += n;
    if (!maybe) return;
    const l = k => Math.hypot(p[k * 4 + 2] - p[k * 4], p[k * 4 + 3] - p[k * 4 + 1]), m = (i + j) >> 1, L = l(m);
    this.rows.push({ at: at0, put: this.seg.n / 4 - at0, n, p, i, j, L, G: Math.hypot(p[m * 4 + 4] - p[m * 4 + 2], p[m * 4 + 5] - p[m * 4 + 3]), a: l(i) / L, b: l(j) / L, clip: this.clip });
  }
  arcFrom(c, px, py, i, j) {
    let sweep = 0, was = Math.atan2(py[i] - c.y, px[i] - c.x);
    const a0 = was;
    for (let k = i + 1; k <= j; k++) { const a = Math.atan2(py[k] - c.y, px[k] - c.x); let d = a - was; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; sweep += d; was = a; }
    this.putArc(c.x, c.y, c.r, a0, sweep);
  }

  /** A curve: an arc if it is one, otherwise short pieces with only its ends as ends. */
  curve(ax, ay, bx, by, cx, cy, dx, dy) {
    this.flush();
    const t1x = bx - ax, t1y = by - ay, t2x = dx - cx, t2y = dy - cy, den = t1x * t2y - t1y * t2x, l1 = Math.hypot(t1x, t1y), l2 = Math.hypot(t2x, t2y);
    const chord = Math.hypot(dx - ax, dy - ay);
    if (l1 > 1e-6 && l2 > 1e-6 && Math.abs(den) > 1e-6 * l1 * l2 && Math.abs(l1 - l2) < 0.04 * (l1 + l2) + 0.02) {
      // Centre: where the lines square to the curve at its two ends meet.
      const e = ax * t1x + ay * t1y, f = dx * t2x + dy * t2y, ox = (e * t2y - f * t1y) / den, oy = (f * t1x - e * t2x) / den;
      const r = Math.hypot(ax - ox, ay - oy), r2 = Math.hypot(dx - ox, dy - oy), mx = (ax + 3 * bx + 3 * cx + dx) / 8 - ox, my = (ay + 3 * by + 3 * cy + dy) / 8 - oy, tol = Math.max(0.05, r * 0.006);
      if (r < 20000 && Math.abs(r - r2) < tol && Math.abs(Math.hypot(mx, my) - r) < tol) {
        const a0 = Math.atan2(ay - oy, ax - ox), am = Math.atan2(my, mx), a1 = Math.atan2(dy - oy, dx - ox), turn = (a, b) => { let d = b - a; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
        this.stat.bezier++;
        return this.joinArc(ox, oy, (r + r2) / 2, a0, turn(a0, am) + turn(am, a1));
      }
    }
    this.endArc();
    const n = Math.min(12, Math.max(2, Math.ceil((l1 + l2 + Math.hypot(cx - bx, cy - by)) / 6))), small = chord < SMALL_PT ? SMALL : 0;
    let qx = ax, qy = ay;
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t, x = a * ax + b * bx + c * cx + d * dx, y = a * ay + b * by + c * cy + d * dy;
      this.put(qx, qy, x, y, small | FACET | (i === 1 ? A_END : 0) | (i === n ? B_END : 0));
      qx = x; qy = y;
    }
  }
  joinArc(cx, cy, r, a0, sweep) {
    const w = this.wait;
    if (w) {
      const tol = Math.max(0.05, r * 0.01), end = w.a0 + w.sweep;
      if (Math.abs(w.cx - cx) < tol && Math.abs(w.cy - cy) < tol && Math.abs(w.r - r) < tol && Math.sign(w.sweep) === Math.sign(sweep) && Math.abs(Math.sin((a0 - end) / 2)) < 0.02) { w.sweep += sweep; return; }
      this.endArc();
    }
    this.wait = { cx, cy, r, a0, sweep };
  }
  endArc() { const w = this.wait; if (w) { this.wait = null; this.putArc(w.cx, w.cy, w.r, w.a0, w.sweep); } }
  end() { this.flush(); this.endDash(); this.endArc(); }
}

/** One painted path. `d` is pdf.js's array, `m` takes it to page points. */
function addPath(out, d, m, stroke, close) {
  const [a, b, c, e, tx, ty] = m;
  const n = d.length;
  if (stroke) {
    let sx = 0, sy = 0, x = 0, y = 0, open = false;
    for (let i = 0; i < n;) {
      const op = d[i++];
      if (op === 1) {
        const u = d[i++], v = d[i++], nx = a * u + c * v + tx, ny = b * u + e * v + ty;
        if (out.wait) out.endArc();
        out.line(x, y, nx, ny); x = nx; y = ny; open = true;
      } else if (op === 0) {
        if (close && open && (x !== sx || y !== sy)) out.line(x, y, sx, sy);
        const u = d[i++], v = d[i++]; x = sx = a * u + c * v + tx; y = sy = b * u + e * v + ty; open = false;
        if (out.wait) out.endArc();
      } else if (op === 2 || op === 3) {
        let x1, y1, x2, y2;
        if (op === 2) { x1 = d[i++]; y1 = d[i++]; x2 = d[i++]; y2 = d[i++]; } else { x1 = x2 = d[i++]; y1 = y2 = d[i++]; }
        const u = d[i++], v = d[i++], nx = a * u + c * v + tx, ny = b * u + e * v + ty;
        let ax = a * x1 + c * y1 + tx, ay = b * x1 + e * y1 + ty, bx = a * x2 + c * y2 + tx, by = b * x2 + e * y2 + ty;
        if (op === 3) { const qx = ax, qy = ay; ax = x + (2 / 3) * (qx - x); ay = y + (2 / 3) * (qy - y); bx = nx + (2 / 3) * (qx - nx); by = ny + (2 / 3) * (qy - ny); }
        out.curve(x, y, ax, ay, bx, by, nx, ny); x = nx; y = ny; open = true;
      } else if (op === 4) {
        if (Math.abs(x - sx) > JOIN || Math.abs(y - sy) > JOIN) { if (out.wait) out.endArc(); out.line(x, y, sx, sy); }
        x = sx; y = sy; open = false;
      } else return;
    }
    if (close && open && (x !== sx || y !== sy)) out.line(x, y, sx, sy);
    if (out.wait) out.endArc();
    return;
  }
  // Filled only. A box as thin as a line is a line; small shapes with many corners are letters; the rest are outlines.
  let i = 0;
  while (i < n) {
    const P = [], Q = [];
    let curves = 0, i0 = i;
    for (let go = true; i < n && go;) {
      const op = d[i];
      if (op === 0 && i > i0) break;
      i++;
      if (op === 0 || op === 1) { const u = d[i++], v = d[i++]; P.push(a * u + c * v + tx); Q.push(b * u + e * v + ty); }
      else if (op === 2) { curves++; i += 4; const u = d[i++], v = d[i++]; P.push(a * u + c * v + tx); Q.push(b * u + e * v + ty); }
      else if (op === 3) { curves++; i += 2; const u = d[i++], v = d[i++]; P.push(a * u + c * v + tx); Q.push(b * u + e * v + ty); }
      else if (op === 4) go = false;
      else return;
    }
    let k = P.length;
    if (k > 2 && Math.abs(P[k - 1] - P[0]) < 1e-3 && Math.abs(Q[k - 1] - Q[0]) < 1e-3) k--;
    if (k < 2) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, area = 0;
    for (let q = 0; q < k; q++) { const r = (q + 1) % k; if (P[q] < x0) x0 = P[q]; if (P[q] > x1) x1 = P[q]; if (Q[q] < y0) y0 = Q[q]; if (Q[q] > y1) y1 = Q[q]; area += P[q] * Q[r] - P[r] * Q[q]; }
    const size = Math.max(x1 - x0, y1 - y0); area = Math.abs(area) / 2;
    if (!curves && k === 4) {
      const l = q => Math.hypot(P[(q + 1) % 4] - P[q], Q[(q + 1) % 4] - Q[q]), e0 = (l(0) + l(2)) / 2, e1 = (l(1) + l(3)) / 2, L = Math.max(e0, e1), wide = L ? area / L : 0;
      if (wide < HAIR && L > 3 * wide) {
        const s = e0 >= e1 ? 1 : 0;              // from the middle of one short side to the middle of the other
        out.line((P[s] + P[s + 1]) / 2, (Q[s] + Q[s + 1]) / 2, (P[(s + 2) % 4] + P[(s + 3) % 4]) / 2, (Q[(s + 2) % 4] + Q[(s + 3) % 4]) / 2);
        out.stat.hair++;
        continue;
      }
    }
    if (size < SMALL_PT * 1.5 && k > 6 && !curves) { out.stat.glyph++; continue; }
    if (size < SMALL_PT * 1.5 && curves && !(area > 0.4 * (x1 - x0) * (y1 - y0) && k >= 3 && k <= 9 && Math.abs((x1 - x0) - (y1 - y0)) < 0.03 * size)) { out.stat.glyph++; continue; }
    if (curves) { addPath(out, d.subarray(i0, i), m, true, true); continue; }
    if (k > 400) { out.stat.glyph++; continue; }
    for (let q = 0; q < k; q++) out.line(P[q], Q[q], P[(q + 1) % k], Q[(q + 1) % k]);
    out.flush();
  }
}

/** What a rest throws when the work is given up. */
export const STOPPED = new Error('given up');
/**
 * A pause whenever `ms` of work have gone by, so that the screen stays alive. `stop` is asked after each: true gives the work
 * up (STOPPED is thrown). `longest` is the longest stretch so far in ms, `pauses` how many there were.
 */
export function rests(ms = 8, stop = null) {
  let t0 = performance.now();
  const r = async () => {
    const t = performance.now() - t0;
    if (t <= ms) return;
    if (t > r.longest) r.longest = t;
    r.pauses++;
    await tick();
    if (stop && stop()) throw STOPPED;
    t0 = performance.now();
  };
  r.longest = r.pauses = 0;
  return r;
}
const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

/** The steps pdf.js kept from drawing this page, or null. */
export function keptSteps(page) {
  const states = page && page._intentStates;
  if (!states || typeof states.values !== 'function') return null;
  for (const s of states.values()) if (s && s.operatorList && s.operatorList.lastChunk && s.operatorList.fnArray.length) return s.operatorList;
  return null;
}

/**
 * Read the lines of a page from its drawing steps.
 *   steps    { fnArray, argsArray }
 *   OPS      pdfjs.OPS
 *   vp       page.getViewport({ scale: 1 })
 *   shows    (what) => boolean: is this layer on?  (optional content settings' isVisible)
 *   words    [{ x, y, w, h }] boxes with lettering drawn as lines
 *   rest     from rests(): the pauses. Without it all at once.
 */
export async function readLines({ steps, OPS, vp, shows = () => true, words = null, rest = null, cap = 600000 }) {
  const out = new Lines(vp.width, vp.height, { cap });
  out.setWords(words);
  const F = steps.fnArray, G = steps.argsArray, n = F.length;
  let m = vp.transform.slice(), stack = [], clip = out.clip, white = false, clear = false, pend = false;
  const seen = [], layers = new Map();
  let hidden = 0, mask = 0, skip = 0;
  const PICTURE = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintSolidColorImageMask]);
  const STROKE = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const CLOSES = new Set([OPS.closeStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const FILL = new Set([OPS.fill, OPS.eoFill]);
  const FILLS = new Set([OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const save = () => { stack.push([m, clip, white, clear, fillWhite, solid, thin, blend, odd]); };
  const restore = () => { const s = stack.pop(); if (s) { const c = clip; [m, clip, white, clear, fillWhite, solid, thin, blend, odd] = s; if (c !== clip) { out.end(); out.clip = clip; } } };
  let fillWhite = false;
  // Does a fill hide what is under it? `solid`: a plain colour. `thin`: let through by its strength, `blend`: or by how it is
  // mixed, its own or that of the group it is in. `odd`: cut to a shape that is no box.
  let solid = true, thin = false, blend = false, odd = false;
  const corners = d => {                     // of a path that is one figure of straight lines, or null
    const P = [], Q = [];
    for (let i = 0; i < d.length;) {
      const op = d[i++];
      if (op === 4) { if (i < d.length) return null; break; }
      if (op > 1 || (op === 0 && P.length) || P.length > 64) return null;
      const u = d[i++], v = d[i++]; P.push(m[0] * u + m[2] * v + m[4]); Q.push(m[1] * u + m[3] * v + m[5]);
    }
    const n = P.length;
    if (n > 1 && Math.abs(P[0] - P[n - 1]) < 1e-3 && Math.abs(Q[0] - Q[n - 1]) < 1e-3) { P.pop(); Q.pop(); }
    return P.length > 2 ? [P, Q] : null;
  };
  const paint = (d, box) => {
    if (!solid || thin || blend || odd || !box) return;
    const w = Math.abs(m[0] * (box[2] - box[0])) + Math.abs(m[2] * (box[3] - box[1])), h = Math.abs(m[1] * (box[2] - box[0])) + Math.abs(m[3] * (box[3] - box[1])), c = w >= 4 && h >= 4 && corners(d);
    if (c) out.cover(...c);
  };
  const isBox = d => { const c = corners(d); return !!c && c[0].length === 4 && c[0].every((x, i) => Math.abs(x - c[0][(i + 1) % 4]) < 0.01 || Math.abs(c[1][i] - c[1][(i + 1) % 4]) < 0.01); };
  const cut = box => {                       // box: 4 numbers in the current coordinates
    const X = [], Y = [];
    for (const [u, v] of [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]]) { X.push(m[0] * u + m[2] * v + m[4]); Y.push(m[1] * u + m[3] * v + m[5]); }
    out.end();
    clip = [Math.max(clip[0], Math.min(...X)), Math.max(clip[1], Math.min(...Y)), Math.min(clip[2], Math.max(...X)), Math.min(clip[3], Math.max(...Y))];
    out.clip = clip;
  };
  const isWhite = v => { const s = Array.isArray(v) || ArrayBuffer.isView(v) ? v[0] : v; return typeof s === 'string' ? s.toLowerCase() === '#ffffff' : false; };
  for (let i = 0; i < n; i++) {
    if (rest && (i & 255) === 255) await rest();
    const f = F[i], g = G[i];
    if (skip) { if (f === OPS.endAnnotation) skip--; else if (f === OPS.beginAnnotation) skip++; continue; }
    switch (f) {
      case OPS.constructPath: {
        const how = g[0], d = g[1] && g[1][0];
        if (d && !hidden && !mask) {
          if (FILL.has(how) || FILLS.has(how)) paint(d, g[2]);
          if (STROKE.has(how)) { if (white || clear) out.stat.white++; else addPath(out, d, m, true, CLOSES.has(how)); }
          else if (FILL.has(how)) { if (fillWhite) out.stat.white++; else addPath(out, d, m, false, true); }
        } else if (hidden) out.stat.off++;
        if (pend) { pend = false; if (g[2]) cut(g[2]); if (d && !odd) odd = !isBox(d); }
        break;
      }
      case OPS.clip: case OPS.eoClip: pend = true; break;
      case OPS.save: save(); break;
      case OPS.restore: restore(); break;
      case OPS.transform: m = mul(m, g); break;
      case OPS.setGState: for (const [k, v] of g[0]) { if (k === 'CA') clear = v < 0.05; else if (k === 'ca') thin = v < 0.95; else if (k === 'BM') blend = v !== 'source-over'; else if (k === 'SMask' && v) blend = true; } break;
      case OPS.setStrokeRGBColor: white = isWhite(g); break;
      case OPS.setStrokeColorN: case OPS.setStrokeTransparent: white = f === OPS.setStrokeTransparent; break;
      case OPS.setFillRGBColor: fillWhite = isWhite(g); solid = true; break;
      case OPS.setFillColorN: fillWhite = solid = false; break;
      case OPS.setFillTransparent: fillWhite = true; solid = false; break;
      case OPS.paintFormXObjectBegin: save(); if (g[0]) m = mul(m, g[0]); if (g[1]) cut(g[1]); break;
      case OPS.paintFormXObjectEnd: restore(); break;
      case OPS.beginGroup: save(); if (g[0] && g[0].bbox) { const keep = m; if (g[0].matrix) m = mul(m, g[0].matrix); cut(g[0].bbox); m = keep; } seen.push(!!(g[0] && g[0].smask)); if (g[0] && g[0].smask) mask++; break;
      case OPS.endGroup: if (seen.pop()) mask--; restore(); break;
      case OPS.beginMarkedContent: layers.set(layers.size, true); break;
      case OPS.beginMarkedContentProps: { const on = g[0] !== 'OC' || shows(g[1]); if (!on) hidden++; layers.set(layers.size, on); break; }
      case OPS.endMarkedContent: { const k = layers.size - 1; if (k >= 0) { if (!layers.get(k)) hidden--; layers.delete(k); } break; }
      case OPS.beginAnnotation: skip = 1; break;
      // A picture fills the unit square of its coordinates. What share of the sheet the pictures cover, all together.
      default: if (PICTURE.has(f) && !hidden && !mask) out.picture += Math.abs(m[0] * m[3] - m[1] * m[2]) / (vp.width * vp.height);
    }
  }
  out.end();
  out.settle();
  await out.uncover(rest);
  return out;
}

/** The same line drawn twice counts once. Also marks the lines of a hatch: many level with each other, evenly apart. */
export async function tidy(L, rest = null) {
  const n = L.count, a = L.seg.a, fl = L.flag.a;
  // Hatch: in drawing order, six or more parallel lines a small even distance apart. A line broken round a word comes as
  // several pieces on the same straight line, and a line left out makes a double step. It goes on across: the two sides of a wall, piece after
  // piece, only go to and fro. `lo`, `hi`: how far across it has come, from its first line at fx, fy.
  let first = 0, rows = 0, step = 0, ux = 0, uy = 0, ox = 0, oy = 0, fx = 0, fy = 0, lo = 0, hi = 0;
  const close = to => { if (rows >= 5) for (let j = first; j < to; j++) { fl[j] |= HATCH; L.stat.hatch++; } };
  for (let i = 0; i < n; i++) {
    const j = i * 4, dx = a[j + 2] - a[j], dy = a[j + 3] - a[j + 1], l = Math.hypot(dx, dy);
    if (rest && (i & 8191) === 8191) await rest();
    let ok = false;
    if (i > first && Math.abs(dx * uy - dy * ux) < Math.max(0.004 * l, 0.03)) {
      const d = Math.abs((a[j] - ox) * uy - (a[j + 1] - oy) * ux);
      if (d < 0.08) ok = rows > 0;                                            // another piece of the same line
      else if (d < 16) {
        const k = step ? Math.round(d / step) : 1;
        if (!step || (k >= 1 && k <= 4 && Math.abs(d - k * step) < 0.1 + 0.02 * step)) { if (!step) step = d; const s = (a[j] - fx) * uy - (a[j + 1] - fy) * ux; if (s > hi + step / 2) { hi = s; rows++; } else if (s < lo - step / 2) { lo = s; rows++; } ok = true; }
      }
      if (ok) { ox = a[j]; oy = a[j + 1]; }
    }
    if (!ok) { close(i); first = i; rows = 0; step = 0; if (l > 0.3) { ux = dx / l; uy = dy / l; } else ux = uy = 0; ox = fx = a[j]; oy = fy = a[j + 1]; lo = hi = 0; }
  }
  close(n);
  // doubles
  let size = 1; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), mask = size - 1, q = v => Math.round(v * 20);
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (rest && (i & 8191) === 8191) await rest();
    const j = i * 4;
    let x1 = q(a[j]), y1 = q(a[j + 1]), x2 = q(a[j + 2]), y2 = q(a[j + 3]);
    if (x1 > x2 || (x1 === x2 && y1 > y2)) { let t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; }
    let h = Math.imul(x1, 73856093) ^ Math.imul(y1, 19349663) ^ Math.imul(x2, 83492791) ^ Math.imul(y2, 41729);
    h = (h ^ (h >>> 15)) & mask;
    let twin = -1;
    for (;; h = (h + 1) & mask) {
      const o = table[h];
      if (o < 0) break;
      const p = o * 4; let u1 = q(a[p]), v1 = q(a[p + 1]), u2 = q(a[p + 2]), v2 = q(a[p + 3]);
      if (u1 > u2 || (u1 === u2 && v1 > v2)) { let t = u1; u1 = u2; u2 = t; t = v1; v1 = v2; v2 = t; }
      if (u1 === x1 && v1 === y1 && u2 === x2 && v2 === y2) { twin = o; break; }
    }
    if (twin >= 0) { L.stat.double++; if (!(fl[i] & HATCH)) fl[twin] &= ~HATCH; continue; }
    table[h] = k;
    if (k !== i) { a.copyWithin(k * 4, j, j + 4); fl[k] = fl[i]; }
    k++;
  }
  L.seg.n = k * 4; L.flag.n = k;
  return L;
}

/** A grid over the lines, and find(). */
export async function makeIndex(L, rest = null) {
  const work = indexing(L);
  for (;;) { const step = work.next(); if (step.done) return step.value; if (rest) await rest(); }
}
/** The same at once, for the few lines of the markups. */
export function indexNow(L) {
  const work = indexing(L);
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}
function* indexing(L) {
  const { W, H } = L, nS = L.count, nA = L.arcs, seg = L.seg.a.slice(0, nS * 4), flag = L.flag.a.slice(0, nS), arc = L.arc.a.slice(0, nA * 5);
  const pts = Float32Array.from(L.pts || []), nP = pts.length / 3;        // single points: x, y, kind
  const items = nS + nA * 2 + nP;                       // each arc twice: its curve and its centre
  const cell = Math.max(6, Math.min(64, Math.sqrt((W * H) / Math.max(400, Math.min(120000, items * 1.5)))));
  const nx = Math.ceil(W / cell), ny = Math.ceil(H / cell);
  const cxOf = v => (v < 0 ? 0 : v >= W ? nx - 1 : Math.floor(v / cell)), cyOf = v => (v < 0 ? 0 : v >= H ? ny - 1 : Math.floor(v / cell));
  /** Every cell an item passes through. */
  function cells(id, put) {
    if (id < nS) {
      const j = id * 4; let x1 = seg[j], y1 = seg[j + 1], x2 = seg[j + 2], y2 = seg[j + 3];
      let i0 = cxOf(x1), i1 = cxOf(x2), j0 = cyOf(y1), j1 = cyOf(y2);
      if (i0 === i1 || j0 === j1) { if (i0 > i1) { const t = i0; i0 = i1; i1 = t; } if (j0 > j1) { const t = j0; j0 = j1; j1 = t; } for (let y = j0; y <= j1; y++) for (let x = i0; x <= i1; x++) put(y * nx + x); return; }
      // Row by row: the part of the line inside the row.
      if (y1 > y2) { let t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; t = j0; j0 = j1; j1 = t; }
      const k = (x2 - x1) / (y2 - y1);
      for (let y = j0; y <= j1; y++) {
        const ya = Math.max(y1, y * cell), yb = Math.min(y2, (y + 1) * cell), xa = x1 + (ya - y1) * k, xb = x1 + (yb - y1) * k;
        const lo = cxOf(Math.min(xa, xb) - 0.01), hi = cxOf(Math.max(xa, xb) + 0.01);
        for (let x = lo; x <= hi; x++) put(y * nx + x);
      }
    } else if (id < nS + nA) {
      const j = (id - nS) * 5, cx = arc[j], cy = arc[j + 1], r = arc[j + 2], a0 = arc[j + 3], sw = arc[j + 4], n = Math.max(1, Math.min(2000, Math.ceil((r * sw) / (cell * 0.5))));
      let was = -1;
      for (let k = 0; k <= n; k++) { const a = a0 + (sw * k) / n, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); if (x < 0 || y < 0 || x > W || y > H) continue; const c = cyOf(y) * nx + cxOf(x); if (c !== was) { put(c); was = c; } }
    } else { const k = id - nS - nA, x = k < nA ? arc[k * 5] : pts[(k - nA) * 3], y = k < nA ? arc[k * 5 + 1] : pts[(k - nA) * 3 + 1]; if (x >= 0 && y >= 0 && x <= W && y <= H) put(cyOf(y) * nx + cxOf(x)); }
  }
  const start = new Uint32Array(nx * ny + 1);
  for (let id = 0; id < items; id++) { if ((id & 8191) === 8191) yield; cells(id, c => { start[c + 1]++; }); }
  for (let c = 0; c < nx * ny; c++) start[c + 1] += start[c];
  const list = new Uint32Array(start[nx * ny]), at = start.slice(0, nx * ny);
  for (let id = 0; id < items; id++) { if ((id & 8191) === 8191) yield; cells(id, c => { list[at[c]++] = id; }); }
  const mark = new Uint32Array(items); let stamp = 0;

  const has = (a, a0, sw) => { let d = (a - a0) % TAU; if (d < 0) d += TAU; return d <= sw + 1e-3 || d > TAU - 1e-3; };
  const near = [], dist = [];
  const MOST = 48;                // lines looked at for crossings: the nearest ones

  /**
   * The best snap within `R` page points of (x, y), or null.
   *   modes   which kinds, added together
   *   from    { x, y }: where the line being drawn starts (Perpendicular needs it)
   *   scale   screen pixels in a page point: figures too small to see on screen are passed over
   */
  function find(x, y, R, modes = USUAL, { from = null, scale = 1, all = null } = {}) {
    if (++stamp === 0xffffffff) { mark.fill(0); stamp = 1; }
    near.length = dist.length = 0;
    let best = null, bs = Infinity;
    const R2 = R * R, tiny = 5 / scale;
    // Points of one kind win by being nearest; between equals the more telling one. In parts of the catch radius.
    const offer = (px, py, kind, extra, id) => {
      const dx = px - x, dy = py - y, q = dx * dx + dy * dy;
      if (q > R2) return;
      const s = Math.sqrt(q) / R + extra;
      if (all) all.push({ x: px, y: py, kind, d: Math.sqrt(q), s, id });
      if (s < bs) { bs = s; best = { x: px, y: py, kind, d: Math.sqrt(q), id }; }
    };
    const i0 = cxOf(x - R), i1 = cxOf(x + R), j0 = cyOf(y - R), j1 = cyOf(y + R);
    for (let cy = j0; cy <= j1; cy++) for (let c = cy * nx + i0, e = cy * nx + i1; c <= e; c++) for (let k = start[c], z = start[c + 1]; k < z; k++) {
      const id = list[k];
      if (mark[id] === stamp) continue;
      mark[id] = stamp;
      if (id < nS) {
        const j = id * 4, x1 = seg[j], y1 = seg[j + 1], x2 = seg[j + 2], y2 = seg[j + 3], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
        let t = ((x - x1) * dx + (y - y1) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x1 + t * dx - x, ey = y1 + t * dy - y, q = ex * ex + ey * ey;
        if (q > R2) continue;
        const f = flag[id];
        if (l2 < tiny * tiny && !(f & FACET)) continue;
        const low = (f & SMALL ? 0.45 : 0) + (f & HATCH ? 0.6 : 0);
        if (modes & END) { if (f & A_END) offer(x1, y1, END, low, id); if (f & B_END) offer(x2, y2, END, low, id); }
        if (modes & MID && f & HAS_MID && l2 > 9 * R2) offer((x1 + x2) / 2, (y1 + y2) / 2, MID, low + 0.15, id);
        if (modes & PER && from && !(f & FACET)) { const u = ((from.x - x1) * dx + (from.y - y1) * dy) / l2; if (u >= 0 && u <= 1) { const fx = x1 + u * dx, fy = y1 + u * dy; if (Math.hypot(fx - from.x, fy - from.y) > R * 0.5) offer(fx, fy, PER, low + 0.25, id); } }
        near.push(id); dist.push(q);
      } else if (id < nS + nA) {
        const j = (id - nS) * 5, ox = arc[j], oy = arc[j + 1], r = arc[j + 2], a0 = arc[j + 3], sw = arc[j + 4], dx = x - ox, dy = y - oy, h = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        if (r < tiny / 2) continue;
        // Of a circle no larger than the reach it is the middle that is meant: a lamp, a column.
        const low = r * 2 < SMALL_PT ? 0.3 : 0, ends = sw < TAU, tight = !ends && r < R ? 0.35 : 0;
        if (modes & END && ends) { offer(ox + r * Math.cos(a0), oy + r * Math.sin(a0), END, low, id); offer(ox + r * Math.cos(a0 + sw), oy + r * Math.sin(a0 + sw), END, low, id); }
        if (Math.abs(h - r) > R || !has(a, a0, sw)) continue;
        if (modes & MID && ends && r * sw > R) offer(ox + r * Math.cos(a0 + sw / 2), oy + r * Math.sin(a0 + sw / 2), MID, low + 0.15, id);
        if (modes & QUA) for (let k = 0; k < 4; k++) { const b = (k * Math.PI) / 2; if (has(b, a0, sw)) offer(ox + r * Math.cos(b), oy + r * Math.sin(b), QUA, low + 0.2 + tight, id); }
        if (modes & PER && from) { const b = Math.atan2(from.y - oy, from.x - ox); for (const c2 of [b, b + Math.PI]) if (has(c2, a0, sw)) offer(ox + r * Math.cos(c2), oy + r * Math.sin(c2), PER, low + 0.25 + tight, id); }
        near.push(id); dist.push((h - r) * (h - r));
      } else if (id >= nS + nA * 2) {
        const j = (id - nS - nA * 2) * 3; if (pts[j + 2] & modes) offer(pts[j], pts[j + 1], pts[j + 2], 0, id);
      } else if (modes & CEN) {
        const j = (id - nS - nA) * 5, r = arc[j + 2];
        if (r * scale < 4) continue;
        offer(arc[j], arc[j + 1], CEN, 0.05 + (r * 2 < SMALL_PT ? 0.2 : 0), id);
      }
    }
    if (modes & INT && near.length > 1) {
      let ids = near;
      if (near.length > MOST) { const o = near.map((id, i) => i).sort((p, q) => dist[p] - dist[q]); ids = o.slice(0, MOST).map(i => near[i]); }
      for (let p = 0; p < ids.length; p++) for (let q = p + 1; q < ids.length; q++) cross(ids[p], ids[q], (px, py, low) => offer(px, py, INT, low + 0.02, ids[p]));
    }
    if (best || !(modes & NEA)) return best;
    let d = R2, w = -1;
    for (let i = 0; i < near.length; i++) if (dist[i] < d) { d = dist[i]; w = near[i]; }
    if (w < 0) return null;
    if (w < nS) { const j = w * 4, dx = seg[j + 2] - seg[j], dy = seg[j + 3] - seg[j + 1], t = Math.max(0, Math.min(1, ((x - seg[j]) * dx + (y - seg[j + 1]) * dy) / (dx * dx + dy * dy))); return { x: seg[j] + t * dx, y: seg[j + 1] + t * dy, kind: NEA, d: Math.sqrt(d), id: w }; }
    const j = (w - nS) * 5, a = Math.atan2(y - arc[j + 1], x - arc[j]);
    return { x: arc[j] + arc[j + 2] * Math.cos(a), y: arc[j + 1] + arc[j + 2] * Math.sin(a), kind: NEA, d: Math.sqrt(d), id: w };
  }

  /** Every snap within reach, the best first, one for each place: Tab steps through them. */
  function every(x, y, R, modes, opt = {}) {
    const all = [], out = [], same = 1.5 / (opt.scale || 1);
    find(x, y, R, modes, { ...opt, all });
    for (const q of all.sort((a, b) => a.s - b.s)) if (!out.some(o => Math.abs(o.x - q.x) < same && Math.abs(o.y - q.y) < same)) { out.push(q); if (out.length > 11) break; }
    return out;
  }

  /** Where two of them cross. */
  function cross(p, q, put) {
    const ps = p < nS, qs = q < nS;
    if (ps && qs) {
      const i = p * 4, j = q * 4, ax = seg[i], ay = seg[i + 1], bx = seg[i + 2] - ax, by = seg[i + 3] - ay, cx = seg[j], cy = seg[j + 1], dx = seg[j + 2] - cx, dy = seg[j + 3] - cy, den = bx * dy - by * dx, lb = Math.hypot(bx, by), ld = Math.hypot(dx, dy);
      if (Math.abs(den) < 0.02 * lb * ld) return;                    // level with each other, or nearly
      const t = ((cx - ax) * dy - (cy - ay) * dx) / den, u = ((cx - ax) * by - (cy - ay) * bx) / den, et = 0.15 / lb, eu = 0.15 / ld;      // a hair short of touching still counts
      if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) return;
      const f = flag[p], g = flag[q];
      put(ax + t * bx, ay + t * by, ((f | g) & SMALL ? 0.45 : 0) + ((f | g) & HATCH ? 0.6 : 0));
    } else if (ps !== qs) {
      const i = (ps ? p : q) * 4, j = ((ps ? q : p) - nS) * 5, ax = seg[i], ay = seg[i + 1], bx = seg[i + 2] - ax, by = seg[i + 3] - ay, ox = arc[j], oy = arc[j + 1], r = arc[j + 2];
      const A = bx * bx + by * by, B = 2 * (bx * (ax - ox) + by * (ay - oy)), C = (ax - ox) ** 2 + (ay - oy) ** 2 - r * r, D = B * B - 4 * A * C;
      if (D < 0) return;
      const s = Math.sqrt(D), e = 0.15 / Math.sqrt(A);
      for (const t of [(-B - s) / (2 * A), (-B + s) / (2 * A)]) if (t > -e && t < 1 + e) { const x = ax + t * bx, y = ay + t * by; if (has(Math.atan2(y - oy, x - ox), arc[j + 3], arc[j + 4])) put(x, y, flag[ps ? p : q] & (SMALL | HATCH) ? 0.45 : 0); }
    } else {
      const i = (p - nS) * 5, j = (q - nS) * 5, dx = arc[j] - arc[i], dy = arc[j + 1] - arc[i + 1], d = Math.hypot(dx, dy), r = arc[i + 2], s = arc[j + 2];
      if (d < 0.05 || d > r + s || d < Math.abs(r - s)) return;
      const a = (r * r - s * s + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r * r - a * a)), mx = arc[i] + (a * dx) / d, my = arc[i + 1] + (a * dy) / d;
      for (const k of [1, -1]) { const x = mx + (k * h * dy) / d, y = my - (k * h * dx) / d; if (has(Math.atan2(y - arc[i + 1], x - arc[i]), arc[i + 3], arc[i + 4]) && has(Math.atan2(y - arc[j + 1], x - arc[j]), arc[j + 3], arc[j + 4])) put(x, y, 0); }
    }
  }
  /**
   * Level or upright from `from`, where that line meets the drawing near (x, y): "15 000 across, to the wall". A line it meets
   * squarely is a Perpendicular, any other an Intersection, and only what `modes` asks for is given.
   */
  function along(from, x, y, R, modes = USUAL) {
    const lv = Math.abs(y - from.y) <= Math.abs(x - from.x);
    near.length = 0; let best = null, bd = R;
    if (++stamp === 0xffffffff) { mark.fill(0); stamp = 1; }
    const q = lv ? { x, y: from.y } : { x: from.x, y }, i0 = cxOf(q.x - R), i1 = cxOf(q.x + R), j0 = cyOf(q.y - R), j1 = cyOf(q.y + R);
    for (let cy = j0; cy <= j1; cy++) for (let c = cy * nx + i0, e = cy * nx + i1; c <= e; c++) for (let k = start[c], z = start[c + 1]; k < z; k++) {
      const id = list[k]; if (id >= nS || mark[id] === stamp) continue; mark[id] = stamp;
      const j = id * 4, x1 = seg[j], y1 = seg[j + 1], dx = seg[j + 2] - x1, dy = seg[j + 3] - y1, d = lv ? dy : dx;
      const l = Math.hypot(dx, dy), square = Math.abs(lv ? dx : dy) < 0.003 * l;
      if (Math.abs(d) < 0.02 * l || !(modes & (square ? PER : INT))) continue;
      const t = (lv ? from.y - y1 : from.x - x1) / d; if (t < 0 || t > 1) continue;
      const px = x1 + t * dx, py = y1 + t * dy, w = lv ? Math.abs(px - x) : Math.abs(py - y);
      if (w < bd) { bd = w; best = { x: lv ? px : from.x, y: lv ? from.y : py, kind: square ? PER : INT, d: w, id, level: true }; }
    }
    return best;
  }
  /** Everything that shows inside a box: for the magnifier. */
  function within(x0, y0, x1, y1, line, bow) {
    if (++stamp === 0xffffffff) { mark.fill(0); stamp = 1; }
    const i0 = cxOf(x0), i1 = cxOf(x1), j0 = cyOf(y0), j1 = cyOf(y1);
    for (let cy = j0; cy <= j1; cy++) for (let k = start[cy * nx + i0], z = start[cy * nx + i1 + 1]; k < z; k++) {
      const id = list[k];
      if (mark[id] === stamp) continue;
      mark[id] = stamp;
      if (id < nS) { const j = id * 4; line(seg[j], seg[j + 1], seg[j + 2], seg[j + 3]); } else if (id < nS + nA) { const j = (id - nS) * 5; bow(arc[j], arc[j + 1], arc[j + 2], arc[j + 3], arc[j + 4]); }
    }
  }
  const bytes = seg.byteLength + flag.byteLength + arc.byteLength + start.byteLength + list.byteLength + mark.byteLength;
  return { find, every, along, within, seg, flag, arc, lines: nS, arcs: nA, cell, nx, ny, entries: list.length, bytes, start, list };
}
