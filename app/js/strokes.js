// What a sheet is drawn with, taken apart into pieces that can be compared: lines, arcs, circles, filled areas and
// letters, each with its place, its colour and when it was drawn.
//
// It reads the same list of drawing steps as the snaps do (see snap-lines.js), but for another purpose. A snap wants the
// drafting put back together; to find a symbol again every stroke has to stay as the CAD program wrote it, in the order
// it wrote them, because a block comes out as the same few strokes in the same order wherever it stands.
//
// Everything is in page points as displayed: top left, y down.

export const SEG = 1, ARC = 2, RING = 3, FILL = 4, TEXT = 5, PIC = 6;
const TAU = Math.PI * 2;
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const N = 8;      // numbers kept for a piece
const JOINT = 0.1;  // two strokes meet if their ends are closer than one step of a plot at 600 dots an inch (0.12)

/**
 * The pieces of one sheet. `at` holds 8 numbers a piece:
 *   SEG, ARC   both ends, the middle of it, its length, how far the middle is off the straight line
 *   RING       centre, centre, centre, once round, radius
 *   FILL       centre of area, the longer way it spreads (as a point one spread off), centre, area, how much it spreads the other way
 *   TEXT       both ends of the baseline, the middle of the word, its length, height of the letters
 *   PIC        two corners, the middle, its diagonal, 0
 */
export class Pieces {
  constructor(W, H) {
    this.W = W; this.H = H; this.n = 0;
    this.at = new Float32Array(N * 4096); this.kind = new Uint8Array(4096); this.style = new Uint16Array(4096); this.step = new Int32Array(4096); this.word = new Int32Array(4096);
    this.styles = []; this.styleOf = new Map(); this.words = [];
    this.pics = 0; this.picArea = 0; this.dropped = 0;
  }
  add(kind, ax, ay, bx, by, mx, my, s, e, style, step, word = -1) {
    if (this.n === this.kind.length) {
      const grow = (a, T) => { const b = new T(a.length * 2); b.set(a); return b; };
      this.at = grow(this.at, Float32Array); this.kind = grow(this.kind, Uint8Array); this.style = grow(this.style, Uint16Array); this.step = grow(this.step, Int32Array); this.word = grow(this.word, Int32Array);
    }
    const i = this.n++, a = this.at; let k = i * N;
    a[k++] = ax; a[k++] = ay; a[k++] = bx; a[k++] = by; a[k++] = mx; a[k++] = my; a[k++] = s; a[k] = e;
    this.kind[i] = kind; this.style[i] = style; this.step[i] = step; this.word[i] = word;
    return i;
  }
  look(color, width, layer, dash) {
    const key = `${color}|${width}|${layer}|${dash}`;
    let k = this.styleOf.get(key);
    if (k === undefined) { k = this.styles.length; if (k > 65000) return 0; this.styles.push({ color, width, layer, dash }); this.styleOf.set(key, k); }
    return k;
  }
  /** The box round a piece: [x0, y0, x1, y1]. */
  box(i) {
    const a = this.at, k = i * N;
    if (this.kind[i] === RING) { const r = a[k + 7]; return [a[k] - r, a[k + 1] - r, a[k] + r, a[k + 1] + r]; }
    if (this.kind[i] === FILL) { const b = this.fills.get(i); return b; }
    if (this.kind[i] === TEXT) { const h = a[k + 7] * 0.5; return [Math.min(a[k], a[k + 2], a[k + 4] - h), Math.min(a[k + 1], a[k + 3], a[k + 5] - h), Math.max(a[k], a[k + 2], a[k + 4] + h), Math.max(a[k + 1], a[k + 3], a[k + 5] + h)]; }
    return [Math.min(a[k], a[k + 2], a[k + 4]), Math.min(a[k + 1], a[k + 3], a[k + 5]), Math.max(a[k], a[k + 2], a[k + 4]), Math.max(a[k + 1], a[k + 3], a[k + 5])];
  }
  fills = new Map();
  /** Keep only the pieces for which this says yes, in the order they have. */
  only(keep) {
    const fills = new Map(); let n = 0;
    for (let i = 0; i < this.n; i++) {
      if (!keep(i)) continue;
      if (n !== i) { this.at.copyWithin(n * N, i * N, i * N + N); this.kind[n] = this.kind[i]; this.style[n] = this.style[i]; this.step[n] = this.step[i]; this.word[n] = this.word[i]; }
      if (this.fills.has(i)) fills.set(n, this.fills.get(i));
      n++;
    }
    this.n = n; this.fills = fills;
  }
}

/** An area with a border of straight pieces, for asking whether a point is in it: one closed line after the other, the way round counts or it does not. */
class Area {
  constructor(d, m, evenOdd) {
    const [a, b, c, e, tx, ty] = m, lines = []; let l = null, px = 0, py = 0; this.odd = evenOdd;
    const to = (u, v) => { px = a * u + c * v + tx; py = b * u + e * v + ty; if (!l) lines.push(l = []); l.push(px, py); };
    for (let i = 0; i < d.length;) {
      const op = d[i++];
      if (op === 0) { l = null; to(d[i++], d[i++]); }
      else if (op === 1) to(d[i++], d[i++]);
      else if (op === 2 || op === 3) {
        const sx = px, sy = py, q = []; for (let k = 0; k < (op === 2 ? 3 : 2); k++) { const u = d[i++], v = d[i++]; q.push(a * u + c * v + tx, b * u + e * v + ty); }
        if (!l) lines.push(l = [sx, sy]);
        for (let k = 1; k <= 8; k++) { const t = k / 8, r = 1 - t; op === 2 ? l.push(r * r * r * sx + 3 * r * r * t * q[0] + 3 * r * t * t * q[2] + t * t * t * q[4], r * r * r * sy + 3 * r * r * t * q[1] + 3 * r * t * t * q[3] + t * t * t * q[5]) : l.push(r * r * sx + 2 * r * t * q[0] + t * t * q[2], r * r * sy + 2 * r * t * q[1] + t * t * q[3]); }
        px = l.at(-2); py = l.at(-1);
      } else if (op === 4) { if (l) { px = l[0]; py = l[1]; } l = null; } else break;
    }
    this.lines = lines.filter(q => q.length > 4).map(q => Float32Array.from(q)); this.size = this.lines.reduce((t, q) => t + q.length / 2, 0);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of this.lines) for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); }
    this.box = [x0, y0, x1, y1];
  }
  /** An upright rectangle: then its box says it all. */
  get plain() { const [x0, y0, x1, y1] = this.box, on = (v, a, b) => Math.abs(v - a) < 0.05 || Math.abs(v - b) < 0.05, q = this.lines[0]; if (this.lines.length !== 1 || q.length > 10 || q.length < 8) return false; for (let i = 0; i < q.length; i += 2) if (!on(q[i], x0, x1) || !on(q[i + 1], y0, y1) || (i && Math.abs(q[i] - q[i - 2]) > 0.05 && Math.abs(q[i + 1] - q[i - 1]) > 0.05)) return false; return true; }
  has(x, y) {
    let n = 0;
    for (const q of this.lines) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { const up = q[i + 1] > y; if (up !== q[j + 1] > y && x < (q[j] - q[i]) * (y - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) n += this.odd || up ? 1 : -1; }
    return this.odd ? (n & 1) === 1 : n !== 0;
  }
  /** How far the border is. */
  edge(x, y) {
    let d = Infinity;
    for (const q of this.lines) for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { const dx = q[i] - q[j], dy = q[i + 1] - q[j + 1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - q[j]) * dx + (y - q[j + 1]) * dy) / l)) : 0; d = Math.min(d, Math.hypot(x - q[j] - t * dx, y - q[j + 1] - t * dy)); }
    return d;
  }
}
const SIDES = 130;      // a circle is plotted in as many strokes at most, or they are so short that they are judged as an arc is
const CORNERS = 3000;   // an area with more corners than this is taken by its box

/** What a solid area was painted over is not to be seen: a light under a patch of white is none to be ordered. */
function hide(P, covers) {
  if (!covers.length || !P.n) return;
  // By place, so that a sheet with thousands of small areas does not take thousands of times as long
  const cell = 24, nx = Math.ceil(P.W / cell) + 2, ny = Math.ceil(P.H / cell) + 2, clamp = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v / cell) + 1)), of = i => clamp(P.at[i * N + 5], ny) * nx + clamp(P.at[i * N + 4], nx), head = new Int32Array(nx * ny + 1), gone = new Uint8Array(P.n); let any = false;
  for (let i = 0; i < P.n; i++) head[of(i) + 1]++;
  for (let i = 0; i < nx * ny; i++) head[i + 1] += head[i];
  const list = new Int32Array(P.n), put = head.slice(); for (let i = 0; i < P.n; i++) list[put[of(i)]++] = i;
  for (const { area, before } of covers) {
    const [x0, y0, x1, y1] = area.box, under = (x, y) => x > x0 + 0.3 && x < x1 - 0.3 && y > y0 + 0.3 && y < y1 - 0.3 && (area.flat || (area.has(x, y) && area.edge(x, y) > 0.3));
    for (let r = clamp(y0, ny), re = clamp(y1, ny); r <= re; r++) for (let c = clamp(x0, nx), ce = clamp(x1, nx); c <= ce; c++) for (let q = head[r * nx + c], e = head[r * nx + c + 1]; q < e; q++) {
      const i = list[q]; if (i >= before || gone[i]) continue;
      const k = i * N, a = P.at, ring = P.kind[i] === RING ? a[k + 7] : 0, b = P.kind[i] >= RING && P.box(i);
      // All of it has to lie under: of a ring whose middle is filled in there is still the ring.
      const points = ring ? [[ring, 0], [-ring, 0], [0, ring], [0, -ring], [ring * 0.7, ring * 0.7], [-ring * 0.7, ring * 0.7], [ring * 0.7, -ring * 0.7], [-ring * 0.7, -ring * 0.7]].map(([u, v]) => [a[k] + u, a[k + 1] + v]) : b ? [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]], [a[k + 4], a[k + 5]]] : [[a[k + 4], a[k + 5]], [a[k], a[k + 1]], [a[k + 2], a[k + 3]]];
      if (points.every(([x, y]) => under(x, y))) { gone[i] = 1; any = true; }
    }
  }
  if (any) P.only(i => !gone[i]);
}

/** The circle through three points, or null. */
function through(ax, ay, mx, my, bx, by) {
  const x1 = mx - ax, y1 = my - ay, x2 = bx - ax, y2 = by - ay, d = 2 * (x1 * y2 - y1 * x2);
  if (Math.abs(d) < 1e-9) return null;
  const s1 = x1 * x1 + y1 * y1, s2 = x2 * x2 + y2 * y2, x = (y2 * s1 - y1 * s2) / d, y = (x1 * s2 - x2 * s1) / d;
  return { x: x + ax, y: y + ay, r: Math.hypot(x, y) };
}

/** The circle that corners i to j of a line lie on, with how far it runs round, or null: within a grid step of a plot at 600 dots an inch. */
function round(p, i, j) {
  const n = j - i + 1; let mx = 0, my = 0;
  for (let q = i; q <= j; q++) { mx += p[q * 2]; my += p[q * 2 + 1]; }
  mx /= n; my /= n;
  let uu = 0, vv = 0, uv = 0, uz = 0, vz = 0, zz = 0;
  for (let q = i; q <= j; q++) { const u = p[q * 2] - mx, v = p[q * 2 + 1] - my, z = u * u + v * v; uu += u * u; vv += v * v; uv += u * v; uz += u * z; vz += v * z; zz += z; }
  const den = uu * vv - uv * uv; if (den < 1e-9 * zz * zz) return null;
  const a = (uz * vv - vz * uv) / den / 2, b = (vz * uu - uz * uv) / den / 2, r = Math.sqrt(a * a + b * b + zz / n), x = mx + a, y = my + b;
  if (r > 60 || r < 0.6) return null;
  let sweep = 0, back = 0, last = Math.atan2(p[i * 2 + 1] - y, p[i * 2] - x);
  for (let q = i; q <= j; q++) {
    if (Math.abs(Math.hypot(p[q * 2] - x, p[q * 2 + 1] - y) - r) > 0.13) return null;
    const t = Math.atan2(p[q * 2 + 1] - y, p[q * 2] - x); let d = t - last; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
    sweep += d; back += Math.abs(d); last = t;
  }
  return Math.abs(sweep) > 1.2 && back < Math.abs(sweep) * 1.15 ? { x, y, r, sweep } : null;
}

/**
 * Read the pieces of a page from its drawing steps.
 *   steps   { fnArray, argsArray }
 *   OPS     pdfjs.OPS
 *   vp      page.getViewport({ scale: 1 })
 *   shows   (what) => boolean: is this layer on?
 *   slice   longest time in ms to work at a stretch (0: all at once)
 *   stop    () => true to give up
 *   longest strokes longer than this are of no use for a symbol and are left out
 */
export async function readPieces({ steps, OPS, vp, shows = () => true, slice = 8, stop = null, longest = 160 }) {
  const out = new Pieces(vp.width, vp.height), F = steps.fnArray, G = steps.argsArray, n = F.length;
  let m = vp.transform.slice(), clip = [0, 0, vp.width, vp.height], pend = false, hidden = 0, skip = 0, t0 = performance.now();
  let g = { stroke: '#000000', fill: '#000000', width: 1, dash: '', clear: false, clearFill: false, size: 1, alpha: 1, faint: false, hscale: 1, space: 0, wspace: 0, mode: 0, rise: 0, lead: 0, vertical: false };
  let tm = [1, 0, 0, 1, 0, 0], tl = tm;
  const stack = [], layers = [];
  let layer = '';
  const STROKE = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const FILLS = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const save = () => { stack.push([m, clip, { ...g }]); };
  const restore = () => { const s = stack.pop(); if (s) [m, clip, g] = s; };
  const covers = [];                                  // solid areas, and how many pieces there were when they were painted
  const cut = b => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [u, v] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { const x = m[0] * u + m[2] * v + m[4], y = m[1] * u + m[3] * v + m[5]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const { shapes } = clip; clip = [Math.max(clip[0], x0), Math.max(clip[1], y0), Math.min(clip[2], x1), Math.min(clip[3], y1)]; clip.shapes = shapes;
  };
  /** A view that is cut off along a slanting line, or an L: the box round it would let in what is not to be seen. */
  const shape = (d, odd) => { const a = new Area(d, m, odd); if (a.size && a.size <= CORNERS && !a.plain) clip.shapes = [...(clip.shapes || []), a]; };
  const seen = (x, y) => x >= clip[0] - 0.5 && x <= clip[2] + 0.5 && y >= clip[1] - 0.5 && y <= clip[3] + 0.5 && (!clip.shapes || clip.shapes.every(a => a.has(x, y) || a.edge(x, y) < 0.5));
  /** A solid area hides what was drawn before it, unless something shines through or it is cut off by an edge of its own. */
  const cover = (d, odd) => {
    if (g.alpha < 0.99 || g.faint || g.fill === 'pattern') return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const [a, b, c, e, tx, ty] = m;
    for (let i = 0; i < d.length;) { const op = d[i++], k = op < 2 ? 1 : op === 2 ? 3 : op === 3 ? 2 : 0; for (let j = 0; j < k; j++) { const u = d[i++], v = d[i++], x = a * u + c * v + tx, y = b * u + e * v + ty; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (op > 4) return; }
    if (!(x1 - x0 > 4 && y1 - y0 > 4) || clip.shapes || covers.length > 40000) return;
    const area = new Area(d, m, odd); if (area.size > CORNERS || !area.size) return;
    area.flat = area.plain; area.box = [Math.max(area.box[0], clip[0] - 1), Math.max(area.box[1], clip[1] - 1), Math.min(area.box[2], clip[2] + 1), Math.min(area.box[3], clip[3] + 1)];
    if (isWhite(g.fill)) endBlob();
    endRun(); endArc(); covers.push({ area, before: out.n });
  };

  // ---- filled areas: a solid hatch comes as a run of slivers. They are gathered into the one area they make up. ----
  let blob = null;
  const endBlob = () => {
    const b = blob; blob = null;
    if (!b || b.a < 0.02) return;
    const x = b.sx / b.a, y = b.sy / b.a, xx = Math.max(0, b.xx / b.a - x * x), yy = Math.max(0, b.yy / b.a - y * y), xy = b.xy / b.a - x * y;
    const t = (xx + yy) / 2, d = Math.hypot((xx - yy) / 2, xy), big = Math.sqrt(Math.max(0, t + d)), low = Math.sqrt(Math.max(0, t - d)), w = 0.5 * Math.atan2(2 * xy, xx - yy);
    if (Math.max(b.x1 - b.x0, b.y1 - b.y0) > longest) return;
    const i = out.add(FILL, x, y, x + big * Math.cos(w), y + big * Math.sin(w), x, y, b.a, low, b.style, b.step);
    out.fills.set(i, [b.x0, b.y0, b.x1, b.y1, b.edge, b.n]);
  };
  const fillPath = (d, step) => {
    const style = out.look(g.fill, 0, layer, 'fill'), [a, b, c, e, tx, ty] = m;
    // one path: its area and spread, corner by corner (curves by their three inner points)
    let A = 0, SX = 0, SY = 0, XX = 0, YY = 0, XY = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, px = 0, py = 0, ox = 0, oy = 0, first = true, edge = 0, pa = 0, psx = 0, psy = 0, pxx = 0, pyy = 0, pxy = 0;
    const to = (x, y) => {
      const u = px - ox, v = py - oy, s = x - ox, t = y - oy, z = u * t - s * v;
      pa += z / 2; psx += z * (u + s) / 6; psy += z * (v + t) / 6; pxx += z * (u * u + u * s + s * s) / 12; pyy += z * (v * v + v * t + t * t) / 12; pxy += z * (u * t + 2 * u * v + 2 * s * t + s * v) / 24;
      edge += Math.hypot(x - px, y - py); px = x; py = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    };
    const done = () => {
      if (!first) edge += Math.hypot(ox - px, oy - py);            // an area that nobody closed is closed by whoever paints it
      if (first || !pa) { pa = psx = psy = pxx = pyy = pxy = 0; return; }
      if (pa < 0) { pa = -pa; psx = -psx; psy = -psy; pxx = -pxx; pyy = -pyy; pxy = -pxy; }
      A += pa; SX += psx + ox * pa; SY += psy + oy * pa; XX += pxx + 2 * ox * psx + ox * ox * pa; YY += pyy + 2 * oy * psy + oy * oy * pa; XY += pxy + ox * psy + oy * psx + ox * oy * pa;
      pa = psx = psy = pxx = pyy = pxy = 0;
    };
    for (let i = 0; i < d.length;) {
      const op = d[i++];
      if (op === 0) { done(); const u = d[i++], v = d[i++]; px = ox = a * u + c * v + tx; py = oy = b * u + e * v + ty; first = false; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
      else if (op === 1) { const u = d[i++], v = d[i++]; to(a * u + c * v + tx, b * u + e * v + ty); }
      else if (op === 2 || op === 3) {
        const q = []; for (let k = 0; k < (op === 2 ? 3 : 2); k++) { const u = d[i++], v = d[i++]; q.push([a * u + c * v + tx, b * u + e * v + ty]); }
        const sx = px, sy = py;
        for (let k = 1; k <= 4; k++) { const t = k / 4, r = 1 - t; if (op === 2) to(r * r * r * sx + 3 * r * r * t * q[0][0] + 3 * r * t * t * q[1][0] + t * t * t * q[2][0], r * r * r * sy + 3 * r * r * t * q[0][1] + 3 * r * t * t * q[1][1] + t * t * t * q[2][1]); else to(r * r * sx + 2 * r * t * q[0][0] + t * t * q[1][0], r * r * sy + 2 * r * t * q[0][1] + t * t * q[1][1]); }
      } else if (op === 4) { to(ox, oy); } else break;
    }
    done();
    if (!(A > 0) || !seen((x0 + x1) / 2, (y0 + y1) / 2)) return;
    endRun(); endArc();
    if (blob && (blob.style !== style || x0 > blob.x1 + 3 || x1 < blob.x0 - 3 || y0 > blob.y1 + 3 || y1 < blob.y0 - 3)) endBlob();
    if (!blob) blob = { style, step, a: 0, sx: 0, sy: 0, xx: 0, yy: 0, xy: 0, edge: 0, n: 0, x0, y0, x1, y1 };
    blob.edge += edge; blob.n++; blob.a += A; blob.sx += SX; blob.sy += SY; blob.xx += XX; blob.yy += YY; blob.xy += XY;
    blob.x0 = Math.min(blob.x0, x0); blob.y0 = Math.min(blob.y0, y0); blob.x1 = Math.max(blob.x1, x1); blob.y1 = Math.max(blob.y1, y1);
  };

  // ---- strokes ----
  let arc = null;                                   // an arc being put together from curves that run on from one another
  const endArc = () => {
    const w = arc; arc = null;
    if (!w) return;
    const { cx, cy, r, a0, sweep, style, step } = w;
    if (Math.abs(sweep) > TAU - 0.05) { if (seen(cx, cy) && r * 2 <= longest) out.add(RING, cx, cy, cx, cy, cx, cy, TAU * r, r, style, step); return; }
    const p = t => [cx + r * Math.cos(a0 + sweep * t), cy + r * Math.sin(a0 + sweep * t)], [ax, ay] = p(0), [mx, my] = p(0.5), [bx, by] = p(1), len = Math.abs(sweep) * r;
    if (len <= longest && seen(mx, my)) out.add(ARC, ax, ay, bx, by, mx, my, len, Math.hypot(mx - (ax + bx) / 2, my - (ay + by) / 2), style, step);
  };
  const line = (ax, ay, bx, by, style, step) => {
    const l = Math.hypot(bx - ax, by - ay);
    if (l > longest) { out.dropped++; return; }
    if (l < 0.01 || !seen((ax + bx) / 2, (ay + by) / 2)) return;
    out.add(SEG, ax, ay, bx, by, (ax + bx) / 2, (ay + by) / 2, l, 0, style, step);
  };
  /** Is the line back where it began? A circle that is drawn twice over, or there and back, is two circles. */
  const home = (p, i, q) => Math.hypot(p[i * 2] - p[q * 2], p[i * 2 + 1] - p[q * 2 + 1]) < 0.2;
  /** Lines that run on from one another and bend evenly are a curve plotted as short pieces: give back the arc or circle. */
  let run = [], runStyle = 0, runStep = 0;
  const endRun = () => {
    const p = run, k = p.length / 2, style = runStyle, step = runStep; run = [];
    if (k < 2) return;
    let i = 0;
    while (i < k - 1) {
      let j = i;
      // Pieces so short that the plotter's grid bends them at random: judged by whether all their corners lie on one circle.
      if (k - i > 9) {
        let q = i, c = null;
        const long = e => Math.hypot(p[e * 2 + 2] - p[e * 2], p[e * 2 + 3] - p[e * 2 + 1]), back = e => Math.hypot(p[e * 2] - p[i * 2], p[e * 2 + 1] - p[i * 2 + 1]);
        // Back where it began, for the first time: once round, or something else.
        for (let e = i + 9, to = Math.min(k - 1, i + SIDES); e <= to; e++) if (home(p, i, e)) { while (e < k - 1 && back(e + 1) < back(e)) e++; const all = round(p, i, e); if (all && Math.abs(all.sweep) > TAU * 0.97) { c = all; q = e; } break; }
        // An arc: as far as the corners stay on one circle. The larger it is, the longer are the pieces that the grid still bends at random.
        if (!c) for (const most of [1.3, 2.6]) {
          let e = i, fit = null, left = false;
          while (e < k - 1 && long(e) < most) {
            e++;
            if (!home(p, i, e)) left = true; else if (left && e - i >= 9) { fit = round(p, i, e); if (fit) break; left = false; }
          }
          if (!fit && e - i >= 9) fit = round(p, i, e);
          if (fit && e > q) { c = fit; q = e; }
          if (e === k - 1) break;
        }
        // One piece in it is a little longer than the others: it goes on as long as the corners stay on it, or it would be in two halves.
        if (c && !home(p, i, q)) {
          let e = q; while (e < k - 1 && long(e) < 5 && Math.abs(Math.hypot(p[e * 2 + 2] - c.x, p[e * 2 + 3] - c.y) - c.r) < 0.25) { e++; if (home(p, i, e)) break; }
          const all = e > q && round(p, i, e); if (all) { c = all; q = e; }
        }
        if (c) {
          const shut = home(p, i, q) || Math.abs(c.sweep) > TAU * 0.97;
          if (!shut) { arc = { cx: c.x, cy: c.y, r: c.r, a0: Math.atan2(p[i * 2 + 1] - c.y, p[i * 2] - c.x), sweep: c.sweep, style, step }; endArc(); }
          else if (seen(c.x, c.y)) out.add(RING, c.x, c.y, c.x, c.y, c.x, c.y, TAU * c.r, c.r, style, step);
          i = q; continue;
        }
      }
      if (k - i > 6) {
        // how far on does it bend the same way in small steps?
        let ax = p[i * 2 + 2] - p[i * 2], ay = p[i * 2 + 3] - p[i * 2 + 1], way = 0; j = i + 1;
        while (j < k - 1) {
          const bx = p[j * 2 + 2] - p[j * 2], by = p[j * 2 + 3] - p[j * 2 + 1], cr = ax * by - ay * bx, t = Math.atan2(cr, ax * bx + ay * by), la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
          if (Math.abs(t) > 0.7 || Math.abs(t) < 0.01 || (way && Math.sign(t) !== way && Math.abs(cr) > 0.15 * Math.max(la, lb)) || lb > la * 2.2 + 0.3 || lb < la * 0.45 - 0.3) break;
          if (Math.abs(cr) > 0.1 * Math.max(la, lb)) way = Math.sign(t);
          j++; ax = bx; ay = by;
          if (j - i >= 6 && home(p, i, j)) break;
        }
      }
      if (j - i >= 6) {
        const h = Math.floor((i + j) / 2), shut = home(p, i, j), e = shut ? i + Math.floor((j - i) * 2 / 3) : j, mid = shut ? i + Math.floor((j - i) / 3) : h;
        const c = through(p[i * 2], p[i * 2 + 1], p[mid * 2], p[mid * 2 + 1], p[e * 2], p[e * 2 + 1]);
        let off = 0; if (c) for (let q = i; q <= j; q++) off = Math.max(off, Math.abs(Math.hypot(p[q * 2] - c.x, p[q * 2 + 1] - c.y) - c.r));
        if (c && c.r < 400 && off < 0.16) {
          if (shut) { if (seen(c.x, c.y)) out.add(RING, c.x, c.y, c.x, c.y, c.x, c.y, TAU * c.r, c.r, style, step); }
          else {
            const a = Math.atan2(p[i * 2 + 1] - c.y, p[i * 2] - c.x), b = Math.atan2(p[j * 2 + 1] - c.y, p[j * 2] - c.x), mm = Math.atan2(p[h * 2 + 1] - c.y, p[h * 2] - c.x), turn = (u, v) => { let d = v - u; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
            arc = { cx: c.x, cy: c.y, r: c.r, a0: a, sweep: turn(a, mm) + turn(mm, b), style, step }; endArc();
          }
          i = j; continue;
        }
        j = i;
      }
      line(p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], style, step); i++;
    }
  };
  const curve = (ax, ay, bx, by, cx, cy, dx, dy, style, step) => {
    const t1x = bx - ax, t1y = by - ay, t2x = dx - cx, t2y = dy - cy, den = t1x * t2y - t1y * t2x, l1 = Math.hypot(t1x, t1y), l2 = Math.hypot(t2x, t2y);
    const mx = (ax + 3 * bx + 3 * cx + dx) / 8, my = (ay + 3 * by + 3 * cy + dy) / 8;
    const c = through(ax, ay, mx, my, dx, dy), q = (u, v) => Math.abs(Math.hypot(u - c.x, v - c.y) - c.r);
    if (c && c.r < 2000 && Math.abs(den) > 1e-6 * l1 * l2) {
      const p = t => { const u = 1 - t; return [u * u * u * ax + 3 * u * u * t * bx + 3 * u * t * t * cx + t * t * t * dx, u * u * u * ay + 3 * u * u * t * by + 3 * u * t * t * cy + t * t * t * dy]; }, tol = Math.max(0.08, c.r * 0.01);
      if (q(...p(0.25)) < tol && q(...p(0.75)) < tol) {
        const a0 = Math.atan2(ay - c.y, ax - c.x), am = Math.atan2(my - c.y, mx - c.x), a1 = Math.atan2(dy - c.y, dx - c.x), turn = (u, v) => { let d = v - u; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }, sweep = turn(a0, am) + turn(am, a1);
        const w = arc, near = Math.max(0.25, c.r * 0.03), more = [...p(0.25), mx, my, ...p(0.75), dx, dy];
        if (w && w.style === style && step - w.last < 9 && Math.sign(w.sweep) === Math.sign(sweep) && Math.abs(w.sweep) < TAU - 0.05) {
          // Runs on from the one before. A small circle on the grid of a plotter is four curves with four centres: judged as a whole.
          const k = w.p.length, runs = Math.abs(w.p[k - 2] - ax) < JOINT && Math.abs(w.p[k - 1] - ay) < JOINT, all = runs && c.r < 60 && [...w.p, ...more], fit = all && round(all, 0, all.length / 2 - 1);
          if (fit && Math.abs(fit.sweep) < TAU * 1.02) { w.cx = fit.x; w.cy = fit.y; w.r = fit.r; w.a0 = Math.atan2(all[1] - fit.y, all[0] - fit.x); w.sweep = fit.sweep; w.p = all; w.last = step; return; }
          if (Math.abs(w.cx - c.x) < near && Math.abs(w.cy - c.y) < near && Math.abs(w.r - c.r) < near && Math.abs(Math.sin((a0 - w.a0 - w.sweep) / 2)) < 0.03) { w.sweep += sweep; w.p.push(...more); w.last = step; return; }
        }
        endArc(); arc = { cx: c.x, cy: c.y, r: c.r, a0, sweep, style, step, last: step, p: [ax, ay, ...more] };
        return;
      }
    }
    endArc();
    // neither: kept whole, by its ends and its middle
    const len = (Math.hypot(mx - ax, my - ay) + Math.hypot(dx - mx, dy - my));
    if (len > 0.01 && len <= longest && seen(mx, my)) out.add(ARC, ax, ay, dx, dy, mx, my, len, Math.hypot(mx - (ax + dx) / 2, my - (ay + dy) / 2), style, step);
  };
  const strokePath = (d, step, shut) => {
    const [a, b, c, e, tx, ty] = m, style = out.look(g.stroke, Math.round(g.width * Math.sqrt(Math.abs(a * e - b * c)) * 20) / 20, layer, g.dash);
    let x = 0, y = 0, sx = 0, sy = 0, open = false;
    // Lines and curves that start where the one before ended are followed from one path into the next: Revit writes a circle as twenty strokes.
    const go = (u, v) => {
      const k = run.length;
      if (k && (runStyle !== style || Math.abs(run[k - 2] - x) > JOINT || Math.abs(run[k - 1] - y) > JOINT || k > 800)) endRun();
      if (!run.length) { run.push(x, y); runStyle = style; runStep = step; }
      run.push(u, v); x = u; y = v;
    };
    for (let i = 0; i < d.length;) {
      const op = d[i++];
      if (op === 0) {
        if (shut && open && (x !== sx || y !== sy)) go(sx, sy);
        const u = d[i++], v = d[i++]; x = sx = a * u + c * v + tx; y = sy = b * u + e * v + ty; open = false;
      } else if (op === 1) { endArc(); const u = d[i++], v = d[i++]; go(a * u + c * v + tx, b * u + e * v + ty); open = true; }
      else if (op === 2 || op === 3) {
        endRun();
        const q = []; for (let k = 0; k < (op === 2 ? 3 : 2); k++) { const u = d[i++], v = d[i++]; q.push(a * u + c * v + tx, b * u + e * v + ty); }
        const [ax, ay, bx, by, dx, dy] = op === 2 ? q : [x + (q[0] - x) * 2 / 3, y + (q[1] - y) * 2 / 3, q[2] + (q[0] - q[2]) * 2 / 3, q[3] + (q[1] - q[3]) * 2 / 3, q[2], q[3]];
        curve(x, y, ax, ay, bx, by, dx, dy, style, step); x = dx; y = dy; open = true;
      } else if (op === 4) { if (Math.hypot(x - sx, y - sy) > 0.02) { endArc(); go(sx, sy); } x = sx; y = sy; open = false; } else break;
    }
    if (shut && open && Math.hypot(x - sx, y - sy) > 0.02) { endArc(); go(sx, sy); }
  };

  const endAll = () => { endBlob(); endRun(); endArc(); };
  const isWhite = v => typeof v === 'string' && v.toLowerCase() === '#ffffff';
  /** One word, or one line of words, from w0 to w1 along the baseline of the matrix q. */
  const say = (word, q, w0, w1, step) => {
    const h = g.size * Math.hypot(q[2], q[3]) * 0.72, ux = q[0], uy = q[1], v = Math.hypot(q[2], q[3]) || 1, at = out.at;
    if (h < 0.4) return;                                                                // facts of furniture out of a BIM file, written 0.005 points high
    let ax = q[4] + ux * w0, ay = q[5] + uy * w0; const bx = q[4] + ux * w1, by = q[5] + uy * w1, style = out.look(g.fill, 0, layer, 'text');
    // Some plots write a word letter by letter: put it together again.
    const last = out.n - 1, k = last * 8;
    if (last >= 0 && out.kind[last] === TEXT && out.style[last] === style && step - out.step[last] < 9 && Math.abs(at[k + 7] - h) < 0.05 * h) {
      const l = Math.hypot(ux, uy) || 1, dx = ax - at[k + 2], dy = ay - at[k + 3], along = (dx * ux + dy * uy) / l, off = Math.abs(dx * uy - dy * ux) / l, len = Math.hypot(at[k + 2] - at[k], at[k + 3] - at[k + 1]) || 1, turn = ((at[k + 2] - at[k]) * ux + (at[k + 3] - at[k + 1]) * uy) / len / l;
      if (off < 0.12 * h && turn > 0.995 && along > -0.12 * h && along < (out.words[out.word[last]].length > 1 && word.length > 1 ? 0.55 : 0.15) * h) { word = out.words[out.word[last]] + (along > 0.2 * h ? ' ' : '') + word; ax = at[k]; ay = at[k + 1]; out.n--; }
    }
    const mx = (ax + bx) / 2 + q[2] / v * h / 2, my = (ay + by) / 2 + q[3] / v * h / 2;
    if (!seen(mx, my)) return;
    out.words.push(word);
    out.add(TEXT, ax, ay, bx, by, mx, my, Math.hypot(bx - ax, by - ay), h, style, step, out.words.length - 1);
  };
  const show = (glyphs, step) => {
    const q = mul(m, tm), quiet = hidden || g.mode === 3 || g.mode === 7 || isWhite(g.fill);
    let w = 0, s = '', from = 0;
    const put = to => { const word = s.trim(); if (word && !quiet) say(word, q, from, to, step); s = ''; };
    for (const c of glyphs) {
      if (typeof c === 'number') {
        const d = -c / 1000 * g.size * g.hscale;
        if (Math.abs(d) > 0.5 * g.size * g.hscale) { put(w); from = w + d; }                        // a leap, on or back: two words of two places in one go
        else if (d > 0.18 * g.size * g.hscale && s && !s.endsWith(' ')) s += ' ';
        w += d; continue;
      }
      if (!c) continue;
      s += c.unicode || ''; w += ((c.width || 0) / 1000 * g.size + g.space + (c.isSpace ? g.wspace : 0)) * g.hscale;
      if (c.isSpace && !s.trim()) { s = ''; from = w; }
    }
    put(w);
    tm = mul(tm, [1, 0, 0, 1, w, 0]);
  };

  for (let i = 0; i < n; i++) {
    if (slice && (i & 255) === 0 && performance.now() - t0 > slice) { if (stop && stop()) return null; await tick(); t0 = performance.now(); }
    const f = F[i], a = G[i];
    if (skip) { if (f === OPS.endAnnotation) skip--; else if (f === OPS.beginAnnotation) skip++; continue; }
    switch (f) {
      case OPS.constructPath: {
        const how = a[0], d = a[1] && a[1][0];
        if (d && !hidden) {
          if (FILLS.has(how) && !g.clearFill) cover(d, how === OPS.eoFill || how === OPS.eoFillStroke || how === OPS.closeEOFillStroke);
          const s = STROKE.has(how) && !g.clear && !isWhite(g.stroke), fl = FILLS.has(how) && !g.clearFill && !isWhite(g.fill);
          if (fl) fillPath(d, i); else if (STROKE.has(how) || !isWhite(g.fill)) endBlob();
          // A solid that is also outlined with no width is only a solid.
          if (s && !(fl && g.width * Math.hypot(m[0], m[1]) < 0.02)) { endBlob(); strokePath(d, i, how === OPS.closeStroke || how === OPS.closeFillStroke || how === OPS.closeEOFillStroke); }
        }
        if (pend) { if (a[2]) { cut(a[2]); if (d) shape(d, pend === 'odd'); } pend = false; }
        break;
      }
      case OPS.clip: pend = true; break;
      case OPS.eoClip: pend = 'odd'; break;
      case OPS.save: save(); break;
      case OPS.restore: restore(); break;
      case OPS.transform: m = mul(m, a); break;
      case OPS.setLineWidth: g.width = a[0]; break;
      case OPS.setDash: g.dash = a[0] && a[0].length ? Array.from(a[0], v => Math.round(v * 10) / 10).join(' ') : ''; break;
      case OPS.setGState: for (const [k, v] of a[0]) { if (k === 'CA') g.clear = v < 0.05; else if (k === 'ca') { g.clearFill = v < 0.05; g.alpha = v; } else if (k === 'BM') g.faint = g.faint === 'all' ? 'all' : v !== 'source-over' && v !== 'Normal'; else if (k === 'SMask') g.faint = g.faint === 'all' || v ? 'all' : false; else if (k === 'LW') g.width = v; else if (k === 'Font') g.size = v[1]; } break;
      case OPS.setStrokeRGBColor: g.stroke = a[0]; g.clear = false; break;
      case OPS.setFillRGBColor: g.fill = a[0]; g.clearFill = false; break;
      case OPS.setStrokeColorN: g.stroke = 'pattern'; break;
      case OPS.setFillColorN: g.fill = 'pattern'; break;
      case OPS.setStrokeTransparent: g.clear = true; break;
      case OPS.setFillTransparent: g.clearFill = true; break;
      case OPS.paintFormXObjectBegin: save(); if (a[0]) m = mul(m, a[0]); if (a[1]) cut(a[1]); break;
      case OPS.paintFormXObjectEnd: restore(); break;
      case OPS.beginGroup: save(); if (g.alpha < 0.99 || g.faint) g.faint = 'all'; g.alpha = 1; break;             // it is painted as one, with what holds outside of it
      case OPS.endGroup: restore(); break;
      case OPS.beginMarkedContent: layers.push([layer, true]); break;
      case OPS.beginMarkedContentProps: { const oc = a[0] === 'OC', on = !oc || shows(a[1]); layers.push([layer, on]); if (!on) hidden++; if (oc && a[1]) layer = a[1].id || a[1].ids && a[1].ids[0] || layer; break; }
      case OPS.endMarkedContent: { const l = layers.pop(); if (l) { layer = l[0]; if (!l[1]) hidden--; } break; }
      case OPS.beginText: tm = tl = [1, 0, 0, 1, 0, 0]; break;
      case OPS.setFont: g.size = a[1]; break;
      case OPS.setCharSpacing: g.space = a[0]; break;
      case OPS.setWordSpacing: g.wspace = a[0]; break;
      case OPS.setHScale: g.hscale = a[0] / 100; break;
      case OPS.setLeading: g.lead = a[0]; break;
      case OPS.setTextRenderingMode: g.mode = a[0]; break;
      case OPS.setTextMatrix: tm = tl = Array.from(a[0] && a[0].length ? a[0] : a); break;
      case OPS.moveText: tm = tl = mul(tl, [1, 0, 0, 1, a[0], a[1]]); break;
      case OPS.setLeadingMoveText: g.lead = -a[1]; tm = tl = mul(tl, [1, 0, 0, 1, a[0], a[1]]); break;
      case OPS.nextLine: tm = tl = mul(tl, [1, 0, 0, 1, 0, -g.lead]); break;
      case OPS.showText: endAll(); show(a[0], i); break;
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: case OPS.paintSolidColorImageMask: {
        if (hidden) break;
        const x = m[4] + (m[0] + m[2]) / 2, y = m[5] + (m[1] + m[3]) / 2, dg = Math.hypot(m[0] + m[2], m[1] + m[3]), w = Math.hypot(m[0], m[1]) * Math.hypot(m[2], m[3]);
        out.pics++; out.picArea += w;                                                       // a scan often comes in strips
        if (dg <= longest && seen(x, y)) endAll(), out.add(PIC, m[4], m[5], m[4] + m[0] + m[2], m[5] + m[1] + m[3], x, y, dg, 0, out.look('picture', 0, layer, ''), i);
        break;
      }
      case OPS.beginAnnotation: skip = 1; break;
    }
  }
  endAll();
  hide(out, covers);
  out.time = performance.now() - t0;
  return out;
}

const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
