// Do the lines of two sheets meet, and where would they?
//
// overlay-fit.js looks at pictures; this works with the lines themselves (snap-lines.js), to a tenth of a point. Used are the walls and
// grids: straight lines in the two main directions of the sheet. A place is a matrix that takes points of the overlay's page to the sheet.
//
//   wallsOf(index, w, h)            the lines of a sheet worth looking at, spread over it
//   settle(over, main, m, how)      the place near `m` where they meet, and whether that is certain
//   seek(over, main, how)           the same without a place to start from: any size, quarter turns
//
// Certain means: so many walls lie on walls to a fifth of a point that chance cannot have done it, no other place does nearly as well, and
// what is measured leaves no corner of the sheet more than a point out. Anything less is said to be uncertain.
const NOT_WALLS = 8 | 16;                // snap-lines.js: small figures, pieces of a curve. What it calls a hatch can be a row of double walls.
const D = Math.PI / 180;
const ON = 0.22;                          // a line this close to another lies on it: twice the grid of a plot at 600 dots an inch
const WIDE = 15;                          // how thick the lines lie is counted this far to either side

const mul = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const go = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const sizeOf = m => Math.hypot(m[0], m[1]);
const back = m => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };

/**
 * The longer lines of a sheet, { n, a: Float64Array x1 y1 x2 y2 …, w, h }. From each part of the sheet the longest, so that a dense corner does
 * not outvote the rest. Without the strips on the right and at the bottom: frame, title block and notes are the same on sheets that have nothing to do with each other.
 * `box`: from where to where anything is drawn on it, [x, y, w, h].
 */
export async function wallsOf(ix, w, h, { least = 14, each = 80, rest = null } = {}) {
  const NX = 12, NY = 9, cells = Array.from({ length: NX * NY }, () => []), { seg, flag } = ix;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0, n = ix.lines; i < n; i++) {
    if (rest && (i & 8191) === 8191) await rest();
    if (flag[i] & NOT_WALLS) continue;
    const j = i * 4, dx = seg[j + 2] - seg[j], dy = seg[j + 3] - seg[j + 1], l = Math.hypot(dx, dy);
    if (l < least) continue;
    x0 = Math.min(x0, seg[j], seg[j + 2]); x1 = Math.max(x1, seg[j], seg[j + 2]); y0 = Math.min(y0, seg[j + 1], seg[j + 3]); y1 = Math.max(y1, seg[j + 1], seg[j + 3]);
    const x = (seg[j] + seg[j + 2]) / 2 / w, y = (seg[j + 1] + seg[j + 3]) / 2 / h;
    if (x > 0.035 && x < 0.77 && y > 0.035 && y < 0.82) cells[Math.floor(y * NY) * NX + Math.floor(x * NX)].push([l, j]);
  }
  const got = [];
  for (const c of cells) { c.sort((p, q) => q[0] - p[0]); for (const [, j] of c.slice(0, each)) got.push(seg[j], seg[j + 1], seg[j + 2], seg[j + 3]); }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0);
  return { n: got.length / 4, a: Float64Array.from(got), w, h, box: [x0, y0, Math.min(w, x1) - x0, Math.min(h, y1) - y0] };
}
/**
 * Some offices plot their sheet in the middle of a much larger page. What two of them have drawn then ends at the same four sides, and the strips with the title
 * block are not at the edge of the paper but at the edge of that. Without those as well: do the lines that are left still speak for the place `m`? It can be a
 * plan without a frame as well, which ends at its own walls, so what is left need not prove it alone, only not speak against it.
 */
function innerToo(over, main, m) {
  const { box: p, w, h } = main, q = over.box, tol = 0.004 * Math.max(w, h);
  if (!p || !q || Math.min(p[2] / w, p[3] / h) > 0.9) return true;
  const [a, b] = [go(m, q[0], q[1]), go(m, q[0] + q[2], q[1] + q[3])];
  if ([Math.min(a[0], b[0]) - p[0], Math.min(a[1], b[1]) - p[1], Math.max(a[0], b[0]) - p[0] - p[2], Math.max(a[1], b[1]) - p[1] - p[3]].some(d => Math.abs(d) > tol)) return true;
  const cut = (s, t) => { const got = []; for (let i = 0; i < s.n * 4; i += 4) { const c = go(t, (s.a[i] + s.a[i + 2]) / 2, (s.a[i + 1] + s.a[i + 3]) / 2), u = (c[0] - p[0]) / p[2], v = (c[1] - p[1]) / p[3]; if (u > 0.035 && u < 0.77 && v > 0.035 && v < 0.82) got.push(...s.a.subarray(i, i + 4)); } return { ...s, n: got.length / 4, a: Float64Array.from(got) }; };
  const same = [1, 0, 0, 1, 0, 0], [o, u] = [cut(over, m), cut(main, same)], swap = o.n > 2 * u.n, pair = swap ? pairUp(u, o, back(m), 0.001) : pairUp(o, u, m, 0.001);
  return evidence(pair, { u: 0, v: 0 }, { u: 0, v: 0, g: 0, r: 0 }).sure > 0;
}

/** The main direction of the lines, in radians between -45 and 45 degrees: that of most of their length. */
function wayOf({ a, n }, m = null) {
  const bins = new Float64Array(360), of = [];
  for (let i = 0; i < n; i++) {
    const j = i * 4, u = a[j + 2] - a[j], v = a[j + 3] - a[j + 1], dx = m ? m[0] * u + m[2] * v : u, dy = m ? m[1] * u + m[3] * v : v, t = Math.atan2(dy, dx), q = t - Math.round(t / (Math.PI / 2)) * (Math.PI / 2), l = Math.hypot(dx, dy);
    of.push(q, l); bins[((Math.round(q / D / 0.25) % 360) + 360) % 360] += l;
  }
  let best = 0;
  const near = i => bins[(i + 359) % 360] + bins[i] + bins[(i + 1) % 360];
  for (let i = 0; i < 360; i++) if (near(i) > near(best)) best = i;
  const mid = (best > 180 ? best - 360 : best) * 0.25 * D;
  let sum = 0, all = 0;
  for (let i = 0; i < of.length; i += 2) { let d = of[i] - mid; d -= Math.round(d / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(d) < 0.4 * D) { sum += d * of[i + 1]; all += of[i + 1]; } }
  return mid + (all ? sum / all : 0);
}

/**
 * The lines along two directions square to each other, as { off, lo, hi, tilt }: how far out the line lies in its middle, from where to where it
 * runs, and how much it goes out on the way, in a frame turned by `way`. [0] runs along the frame, [1] across it. Sorted by `off`.
 */
function rows({ a, n }, way, slack, m = null) {
  const c = Math.cos(way), s = Math.sin(way), out = [[], []], T = Math.tan(slack);
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    let x1 = a[j], y1 = a[j + 1], x2 = a[j + 2], y2 = a[j + 3];
    if (m) { [x1, y1] = go(m, x1, y1); [x2, y2] = go(m, x2, y2); }
    const u1 = c * x1 + s * y1, v1 = c * y1 - s * x1, u2 = c * x2 + s * y2, v2 = c * y2 - s * x2, du = Math.abs(u2 - u1), dv = Math.abs(v2 - v1);
    if (dv <= T * du) out[0].push({ off: (v1 + v2) / 2, lo: Math.min(u1, u2), hi: Math.max(u1, u2), tilt: (v2 - v1) / (u2 - u1) });
    else if (du <= T * dv) out[1].push({ off: (u1 + u2) / 2, lo: Math.min(v1, v2), hi: Math.max(v1, v2), tilt: (u2 - u1) / (v2 - v1) });
  }
  return out.map(l => {
    l.sort((p, q) => p.off - q.off);
    return { n: l.length, off: Float64Array.from(l, r => r.off), lo: Float64Array.from(l, r => r.lo), hi: Float64Array.from(l, r => r.hi), tilt: Float64Array.from(l, r => r.tilt) };
  });
}
const first = (a, v) => { let i = 0, j = a.length; while (i < j) { const k = (i + j) >> 1; if (a[k] < v) i = k + 1; else j = k; } return i; };

/**
 * Two sheets in one frame. `A`: rows of the sheet below. `B`: rows of the overlay as it lies with `m`. What has still to change is a small move
 * about the middle `c`: { u, v } along and across the frame, `g` larger, `r` turned.
 */
function pairUp(over, main, m, slack) {
  const way = wayOf(main), A = rows(main, way, 0.4 * D), B = rows(over, way, slack + 0.4 * D, m), c = Math.cos(way), s = Math.sin(way), own = wayOf(over, m) - way, turn = Math.abs(own) < slack + 0.4 * D ? own : 0;
  // Walls in one row are one witness, however the overlay is turned just now: `row` counts them along its own direction.
  B.forEach((b, k) => {
    const at = Array.from({ length: b.n }, (_, i) => [b.off[i] + (k ? 1 : -1) * turn * ((b.lo[i] + b.hi[i]) / 2), i]).sort((p, q) => p[0] - q[0]);
    b.row = new Int32Array(b.n); b.rows = 0;
    let was = -1e9;
    for (const [v, i] of at) { if (v - was > 0.3) { b.rows++; was = v; } b.row[i] = b.rows - 1; }
  });
  return { A, B, way, frame: [c, -s, s, c, 0, 0], back: [c, s, -s, c, 0, 0] };
}
/** How many lines of A lie about a stretch, 15 points to either side. */
function about(a, off, lo, hi) {
  let n = 0, was = -1e9;
  for (let j = first(a.off, off - WIDE); j < a.n && a.off[j] <= off + WIDE; j++) if (a.off[j] - was > 0.3 && Math.min(a.hi[j], hi) - Math.max(a.lo[j], lo) > -WIDE) { n++; was = a.off[j]; }
  return n;
}
/** The say of each line in B when places are voted for: long ones more, and one that has a dozen beside it, any of which it might lie on, little. */
function weigh(A, B) { B.forEach((b, k) => { b.w = Float64Array.from(b.off, (off, i) => Math.min(1, (b.hi[i] - b.lo[i]) / 90) / (1 + about(A[k], off, b.lo[i], b.hi[i]) / 6)); }); }

/** One line of B at a small move: where it goes. */
const offAt = (k, off, along, mv, c) => (k ? off + mv.u + mv.g * (off - c.u) - mv.r * (along - c.v) : off + mv.v + mv.g * (off - c.v) + mv.r * (along - c.u));
const alongAt = (k, off, along, mv, c) => (k ? along + mv.v + mv.g * (along - c.v) + mv.r * (off - c.u) : along + mv.u + mv.g * (along - c.u) - mv.r * (off - c.v));

/**
 * Which line of A each of B lies on after the move, if one is within `tol` all along: calls got(k, i, how far off on the whole, and the two ends of
 * the stretch both run along as [where, how far off]). Both ends, or a long wall could be turned about its middle and nobody would notice.
 */
function meet({ A, B }, c, mv, tol, got) {
  for (const k of [0, 1]) {
    const a = A[k], b = B[k];
    for (let i = 0; i < b.n; i++) {
      const mid = (b.lo[i] + b.hi[i]) / 2, off = offAt(k, b.off[i], mid, mv, c), lo = alongAt(k, b.off[i], b.lo[i], mv, c), hi = alongAt(k, b.off[i], b.hi[i], mv, c), len = hi - lo, tilt = b.tilt[i] + (k ? -mv.r : mv.r);
      let best = tol, ends = null;
      for (let j = first(a.off, off - tol); j < a.n && a.off[j] <= off + tol; j++) {
        const l = Math.max(lo, a.lo[j]), h = Math.min(hi, a.hi[j]);
        if (h - l < 0.5 * Math.min(len, a.hi[j] - a.lo[j])) continue;
        const gap = w => a.off[j] + a.tilt[j] * (w - (a.lo[j] + a.hi[j]) / 2) - off - tilt * (w - (lo + hi) / 2), p = gap(l), q = gap(h), d = Math.sqrt((p * p + p * q + q * q) / 3);
        if (d < best) { best = d; ends = [[l, p], [h, q]]; }
      }
      if (ends) got(k, i, best, ends);
    }
  }
}

/** The best small move for a set of lines that lie on lines, and how well it is known. Least squares, four unknowns. */
function solve(eqs, c, hold = null) {
  const N = Array.from({ length: 4 }, () => new Float64Array(4)), y = new Float64Array(4), R = 1000;       // sizes and turns per 1000 points, so that all four are of one kind
  let sw = 0;
  for (const [k, off, along, d, w] of eqs) {
    const q = k ? [1, 0, (off - c.u) / R, -(along - c.v) / R] : [0, 1, (off - c.v) / R, (along - c.u) / R];
    sw += w;
    for (let i = 0; i < 4; i++) { y[i] += w * q[i] * d; for (let j = 0; j < 4; j++) N[i][j] += w * q[i] * q[j]; }
  }
  if (hold) for (const i of [2, 3]) N[i][i] += hold;
  const inv = invert4(N);
  if (!inv) return null;
  const x = inv.map(r => r[0] * y[0] + r[1] * y[1] + r[2] * y[2] + r[3] * y[3]);
  return { mv: { u: x[0], v: x[1], g: x[2] / R, r: x[3] / R }, inv, sw, R };
}
function invert4(M) {
  const a = M.map((r, i) => [...r, ...[0, 1, 2, 3].map(j => (i === j ? 1 : 0))]);
  for (let i = 0; i < 4; i++) {
    let p = i; for (let j = i + 1; j < 4; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j;
    if (Math.abs(a[p][i]) < 1e-9) return null;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i]; for (let j = 0; j < 8; j++) a[i][j] /= d;
    for (let j = 0; j < 4; j++) if (j !== i) { const f = a[j][i]; if (f) for (let q = 0; q < 8; q++) a[j][q] -= f * a[i][q]; }
  }
  return a.map(r => r.slice(4));
}
/** One small move after another, both about `c`. */
const then = (p, q) => ({ u: p.u + q.u + q.g * p.u - q.r * p.v, v: p.v + q.v + q.g * p.v + q.r * p.u, g: p.g + q.g + p.g * q.g - p.r * q.r, r: p.r + q.r + p.g * q.r + p.r * q.g });

/**
 * From a rough move to the exact one, and what speaks for it. `sure`: nats of evidence. Every distance from the middle at which walls lie on
 * walls counts once: rooms along one corridor are one witness, not ten.
 */
function refine(pair, c, mv, start = 1.4) {
  let sol = null;
  for (const tol of [start, start, start / 2, start / 2, 0.45, 0.3, 0.3]) {
    const eqs = [];
    meet(pair, c, mv, tol, (k, i, d, ends) => { const b = pair.B[k]; for (const [along, gap] of ends) eqs.push([k, offAt(k, b.off[i], (b.lo[i] + b.hi[i]) / 2, mv, c), along, gap, b.w[i] * (1 - (d / tol) ** 2) / 2]); });
    if (eqs.length < 8) return null;
    sol = solve(eqs, c, 0.02);
    if (!sol) return null;
    mv = then(mv, sol.mv);
  }
  return { mv, ...evidence(pair, c, mv), sol };
}
const SHARE = 0.3;                        // of two sheets that belong together at least so many of the one's walls are in the other
function evidence(pair, c, mv) {
  const ds = [], eqs = [], across = [0, 0], on = pair.B.map(b => new Float64Array(b.n).fill(9));
  let sure = 0;
  meet(pair, c, mv, ON, (k, i, d, ends) => { const b = pair.B[k]; on[k][i] = d; ds.push(d); for (const [along, gap] of ends) eqs.push([k, offAt(k, b.off[i], (b.lo[i] + b.hi[i]) / 2, mv, c), along, gap, 0.5]); });
  pair.B.forEach((b, k) => {
    const yes = new Float64Array(b.rows), no = new Float64Array(b.rows), sum = new Float64Array(b.rows), n = new Float64Array(b.rows);
    for (let i = 0; i < b.n; i++) {
      // In nats: what it speaks for a place if it lies on a line there, and against it if not. Where lines lie thick, a hatch, both are near nothing.
      const r = b.row[i], mid = (b.lo[i] + b.hi[i]) / 2, p = Math.min(SHARE, (Math.max(1, about(pair.A[k], offAt(k, b.off[i], mid, mv, c), alongAt(k, b.off[i], b.lo[i], mv, c), alongAt(k, b.off[i], b.hi[i], mv, c))) * 2 * ON) / (2 * WIDE)), long = Math.min(1, (b.hi[i] - b.lo[i]) / 40);
      if (on[k][i] < 9) { yes[r] = Math.max(yes[r], Math.log(SHARE / p) * long); sum[r] += on[k][i] ** 2; n[r]++; } else no[r] = Math.min(no[r], Math.log((1 - SHARE) / (1 - p)) * long);
    }
    // On the line to a hair says more than just beside it.
    for (let r = 0; r < b.rows; r++) { if (n[r]) across[k]++; sure += n[r] ? yes[r] + 0.4 - Math.min(1.7, sum[r] / n[r] / (2 * 0.12 ** 2)) : no[r]; }
  });
  return { sure, across, hits: ds.length, rms: ds.length ? Math.sqrt(ds.reduce((t, d) => t + d * d, 0) / ds.length) : 9, eqs };
}

/** How far a corner of the sheet can still be out, in points: from how the lines that meet are spread and how well they do. */
function cornerError(pair, c, fit, w, h) {
  const sol = solve(fit.eqs, c);
  if (!sol) return Infinity;
  // Lines of one grid line err together, so their number does not count in full.
  const { inv, R } = sol, sd = Math.max(fit.rms, 0.05) * Math.sqrt(Math.max(1, fit.hits / Math.max(1, fit.across[0] + fit.across[1])));
  let worst = 0;
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const [u, v] = go(pair.frame, x, y);
    for (const q of [[1, 0, (u - c.u) / R, -(v - c.v) / R], [0, 1, (v - c.v) / R, (u - c.u) / R]]) { let t = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) t += q[i] * inv[i][j] * q[j]; worst = Math.max(worst, Math.sqrt(Math.max(0, t)) * sd); }
  }
  return worst;
}

/** The small move as a matrix on the sheet, laid after `m`. */
function matrixFor(pair, c, mv, m) {
  const k = 1 + mv.g, t = [k, mv.r, -mv.r, k, c.u + mv.u - k * c.u + mv.r * c.v, c.v + mv.v - mv.r * c.u - k * c.v];
  return mul(mul(mul(pair.back, t), pair.frame), m);
}
/** How far two moves are apart at the corners of a box in the frame. */
function apart(p, q, c, box) {
  let worst = 0;
  for (const u of [box[0], box[2]]) for (const v of [box[1], box[3]]) worst = Math.max(worst, Math.hypot(p.u - q.u + (p.g - q.g) * (u - c.u) - (p.r - q.r) * (v - c.v), p.v - q.v + (p.g - q.g) * (v - c.v) + (p.r - q.r) * (u - c.u)));
  return worst;
}

/**
 * Votes for the rough move. For a given size and turn each line of the overlay says for every line beside it how far it would have to go; most
 * say the same where it is right. Along and across the frame are counted apart, so only size and turn have to be tried one by one.
 */
async function vote(pair, c, { near, grow, spin }, rest) {
  const { A, B } = pair, ks = [], BIN = 0.7, most = 260;
  let far = 300;
  for (const k of [0, 1]) {
    const a = A[k], b = B[k], order = Array.from({ length: b.n }, (_, i) => i).sort((p, q) => b.w[q] - b.w[p]).slice(0, most), one = [];
    for (const i of order) {
      const mid = (b.lo[i] + b.hi[i]) / 2, du = k ? b.off[i] - c.u : mid - c.u, dv = k ? mid - c.v : b.off[i] - c.v, W = near + (grow + spin) * Math.max(Math.abs(du), Math.abs(dv)), reach = near + (grow + spin) * Math.hypot(du, dv);
      far = Math.max(far, Math.abs(du), Math.abs(dv));
      let was = -1e9;
      for (let j = first(a.off, b.off[i] - W); j < a.n && a.off[j] <= b.off[i] + W; j++) {
        if (Math.min(a.hi[j], b.hi[i]) - Math.max(a.lo[j], b.lo[i]) < 0.5 * Math.min(a.hi[j] - a.lo[j], b.hi[i] - b.lo[i]) - reach) continue;
        if (a.off[j] - was < 0.3) continue;
        was = a.off[j];
        one.push(a.off[j] - b.off[i], k ? du : dv, k ? -dv : du, b.w[i]);
      }
    }
    ks.push(Float64Array.from(one));
  }
  const step = Math.max(0.0004, 0.9 / far), G = Math.ceil(grow / step), R = Math.ceil(spin / step), n = Math.ceil((2 * near) / BIN) + 3, bins = [new Float64Array(n), new Float64Array(n)], best = [];
  let least = 0;
  for (let gi = -G; gi <= G; gi++) {
    for (let ri = -R; ri <= R; ri++) {
      const g = gi * step, r = ri * step, peak = [];
      for (const k of [0, 1]) {
        const h = bins[k], v = ks[k];
        h.fill(0);
        for (let i = 0; i < v.length; i += 4) { const x = (v[i] - g * v[i + 1] - r * v[i + 2] + near) / BIN; if (x < 0 || x >= n - 1) continue; const q = x | 0, f = x - q; h[q] += v[i + 3] * (1 - f); h[q + 1] += v[i + 3] * f; }
        // The two best places of each direction: a double wall gives a second one close by.
        let p = -1, s = -1;
        const at = q => h[q] + 0.5 * ((q ? h[q - 1] : 0) + (q < n - 1 ? h[q + 1] : 0));
        for (let q = 0; q < n; q++) { if (p < 0 || at(q) > at(p)) p = q; }
        for (let q = 0; q < n; q++) if (Math.abs(q - p) > 2 && (s < 0 || at(q) > at(s))) s = q;
        peak.push([[p, at(p)], [s, s < 0 ? 0 : at(s)]]);
      }
      for (const [p, a] of peak[1]) for (const [q, b] of peak[0]) {
        const sc = a + b;
        if (sc <= least || p < 0 || q < 0) continue;
        best.push({ u: p * BIN - near, v: q * BIN - near, g, r, sc });
        if (best.length > 400) { best.sort((x, y) => y.sc - x.sc); best.length = 200; least = best[199].sc; }
      }
    }
    if (rest) await rest();
  }
  return best.sort((x, y) => y.sc - x.sc);
}

/** The same place moved along or across by any amount: does it do as well somewhere else? A row of equal bays would. */
function elsewhere(pair, c, mv, sure, box) {
  const tops = [0, 1].map(k => {
    const a = pair.A[k], b = pair.B[k], votes = new Map(), BIN = 1;
    for (let i = 0; i < b.n; i++) { const off = offAt(k, b.off[i], (b.lo[i] + b.hi[i]) / 2, mv, c); let was = -1e9; for (let j = 0; j < a.n; j++) { if (a.off[j] - was < 0.3) continue; was = a.off[j]; const q = Math.round((a.off[j] - off) / BIN); votes.set(q, (votes.get(q) || 0) + b.w[i]); } }
    return [0, ...[...votes].map(([q, v]) => [q, v + 0.5 * ((votes.get(q - 1) || 0) + (votes.get(q + 1) || 0))]).filter(([q]) => Math.abs(q) > 2).sort((p, q) => q[1] - p[1]).slice(0, 4).map(([q]) => q * BIN)];
  });
  let best = -1e9;
  for (const v of tops[0]) for (const u of tops[1]) {
    if (!u && !v) continue;
    const f = refine(pair, c, then(mv, { u, v, g: 0, r: 0 }), 1.2);
    if (f && f.sure > best && apart(f.mv, mv, c, box) > 2) best = f.sure;
  }
  return best;
}

const CHANCE = 24;                        // nats: as many places as are looked at, any of which might do by chance (e to the 20th), and a margin
const OUT = 0.45;                         // points that a corner of the sheet may still be out, as far as can be told: one in a hundred is then twice that
const LEAD = 10;                          // and so many more than for the next best place, or a fifth of all if that is more
/**
 * Near `m`: where do the walls of the overlay lie on walls? `at`: the point that is known best, in points of the sheet, and `near` how far it may
 * be out; `grow` and `spin`: how much size and turn may be. `both`: the pairs of points tapped, for between equals the place they speak for.
 * Gives { m, moved, met, sure, … }: `met` true, that is it, to a point at the corners of the sheet; false, they do not meet, `m` as it was;
 * null, there are too few lines on one of the two to say. `fits`: that is not certain, but where it lies now its lines lie on lines, and nowhere do they
 * clearly better: rows of a schedule, a schematic, a small plan. Then nobody can say that they do not meet (`met` is null).
 */
export async function settle(over, main, m, how = {}) {
  const r = await weighed(over, main, m, how);
  if (r.met) return innerToo(over, main, r.m) ? r : { ...r, m, moved: 0, met: false };
  return liesHere(over, main, m, how, Math.max(r.sure ?? 0, r.elsewhere ?? 0)) ? { ...r, met: null, fits: true } : r;
}
/** Do the lines lie on lines where it is now, with no other place clearly better (`than`: what speaks for the best one, close by or bays away)? */
function liesHere(over, main, m, { at = { x: main.w * 0.4, y: main.h * 0.45 } }, than) {
  if (!(sizeOf(m) > 0)) return false;
  const swap = over.n > 2 * main.n, t = swap ? back(m) : m, pair = swap ? pairUp(main, over, t, 0.002) : pairUp(over, main, t, 0.002), [w, h] = swap ? [over.w, over.h] : [main.w, main.h], p = go(pair.frame, ...(swap ? go(t, at.x, at.y) : [at.x, at.y])), c = { u: p[0], v: p[1] }, still = { u: 0, v: 0, g: 0, r: 0 };
  weigh(pair.A, pair.B);
  const f = refine(pair, c, still, 1), q = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => go(pair.frame, x, y));
  return !!f && f.sure > CHANCE && Math.min(...f.across) >= 3 && f.sure > than - Math.max(LEAD, 0.2 * than) && apart(f.mv, still, c, [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]) < 0.7 * (swap ? sizeOf(t) : 1);
}
async function weighed(over, main, m, how) {
  if (over.n <= 2 * main.n) return look(over, main, m, how);
  // The one with fewer lines is asked whether its lines are on the other: a part of a plan over the whole of it says nothing about the rest.
  const b = back(m), { at = { x: main.w * 0.4, y: main.h * 0.45 }, near: d = 16 } = how, p = go(b, at.x, at.y), r = await look(main, over, b, { ...how, at: { x: p[0], y: p[1] }, near: d * sizeOf(b) }), k = sizeOf(m);
  return { ...r, m: r.met ? back(r.m) : m, moved: r.moved * k, ...(r.best && { best: back(r.best), error: r.error * k, met: r.met && r.error * k < OUT }) };
}
async function look(over, main, m, { at = null, near = 16, grow = 0.02, spin = 0.02, chance = CHANCE, rest = null } = {}) {
  const s = sizeOf(m), pair = pairUp(over, main, m, spin), { A, B } = pair, no = met => ({ m, moved: 0, met });
  if (A[0].n + A[1].n < 12 || !(s > 0)) return no(null);
  if (B[0].rows + B[1].rows < 12) { const own = rows(over, wayOf(over, m), 0.4 * D, m); return no(own[0].n + own[1].n < 12 ? null : false); }          // too few, or turned some other way
  weigh(A, B);
  const p = go(pair.frame, ...(at ? [at.x, at.y] : [main.w * 0.4, main.h * 0.45])), c = { u: p[0], v: p[1] }, W = main.w, H = main.h, q = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => go(pair.frame, x, y)), box = [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))];
  const rough = await vote(pair, c, { near, grow, spin }, rest), tried = [], far = near * 1.5 + 2;
  if (!rough.length) return no(null);          // nothing of the one runs beside anything of the other, along or across
  let fits = [];
  const keep = f => { if (!f || Math.abs(f.mv.u) > far || Math.abs(f.mv.v) > far) return; const had = fits.findIndex(o => apart(o.mv, f.mv, c, box) < 1); if (had < 0) fits.push(f); else if (fits[had].sure < f.sure) fits[had] = f; };
  for (const r of rough) {
    if (tried.length >= 40) break;
    if (tried.some(t => apart(t, r, c, box) < 1.8)) continue;
    tried.push(r);
    keep(refine(pair, c, r));
    if (rest) await rest();
  }
  // Those that did best once more with a wider look round: two that end in the same place are one.
  const best8 = fits.sort((a, b) => b.sure - a.sure).slice(0, 8);
  fits = [];
  for (const f of best8) { const g = refine(pair, c, f.mv, 3); keep(g && g.sure > f.sure ? g : f); if (rest) await rest(); }
  fits.sort((a, b) => b.sure - a.sure);
  const best = fits[0], out = judge(pair, c, best, fits[1], box, W, H, chance);
  if (!best) return { ...no(false), ...out };
  if (rest) await rest();
  const fit = matrixFor(pair, c, best.mv, m);
  return { m: out.met ? fit : m, moved: out.met ? apart(best.mv, { u: 0, v: 0, g: 0, r: 0 }, c, box) : 0, ...out, best: fit };
}
function judge(pair, c, best, second, box, W, H, chance) {
  if (!best) return { met: false, sure: 0 };
  const out = best.sure > chance ? elsewhere(pair, c, best.mv, best.sure, box) : -1e9, error = cornerError(pair, c, best, W, H), lead = best.sure - Math.max(second ? second.sure : -1e9, out);
  const met = best.sure > chance && best.across[0] >= 3 && best.across[1] >= 3 && best.across[0] + best.across[1] >= 8 && lead > Math.max(LEAD, 0.2 * best.sure) && error < OUT;
  return { met, sure: best.sure, lead, next: second ? second.sure : null, elsewhere: out, error, rms: best.rms, across: best.across, hits: best.hits };
}

const ALONE = 40;                         // without a place to start from there are a thousand times as many to look at
/**
 * Anywhere, in any size: a wall is as long in the one drawing as in the other, so every pair of walls of the two says a size and a place. Those
 * that most say are looked at closely. `turns`: quarter turns of the overlay to try. Gives { turn, s, dx, dy, … } or null when nothing is certain.
 */
export async function seek(over, main, { turns = [0, 1, 2, 3], from = 0.2, to = 5, rest = null } = {}) {
  const way = wayOf(main), A = rows(main, way, 0.4 * D), found = [];
  if (A[0].n + A[1].n < 8 || over.n < 8) return null;
  const longest = (r, n) => Array.from({ length: r.n }, (_, i) => i).sort((p, q) => (r.hi[q] - r.lo[q]) - (r.hi[p] - r.lo[p])).slice(0, n);
  for (const turn of turns) {
    const [w, h] = [over.w, over.h], q = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, h, 0], [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, w]][turn], B = rows(over, way, 0.6 * D, q), [cu, cv] = go([Math.cos(way), -Math.sin(way), Math.sin(way), Math.cos(way), 0, 0], (turn % 2 ? h : w) / 2, (turn % 2 ? w : h) / 2);
    const SIZE = 1 << 19, votes = new Float32Array(SIZE), keys = new Float64Array(SIZE).fill(-1), LS = 0.004, BIN = 5, slot = key => { let i = (Math.imul(key % 4294967291, 2654435761) >>> 13) & (SIZE - 1); for (let n = 0; n < 40; n++, i = (i + 1) & (SIZE - 1)) { if (keys[i] === key) return i; if (keys[i] < 0) return ~i; } return null; };
    const key = (l, u, v) => ((l + 1024) * 4096 + (u + 2048)) * 4096 + (v + 2048);
    for (const k of [0, 1]) {
      const a = A[k], b = B[k], as = longest(a, 260), bs = longest(b, 260);
      for (const i of as) {
        const la = a.hi[i] - a.lo[i];
        for (const j of bs) {
          const lb = b.hi[j] - b.lo[j], s = la / lb;
          if (s < from || s > to || la < 24 || lb < 12) continue;
          const along = a.lo[i] - s * b.lo[j], off = a.off[i] - s * b.off[j], u = (k ? off : along) + s * cu, v = (k ? along : off) + s * cv;
          if (Math.abs(u) > 10000 || Math.abs(v) > 10000) continue;
          const id = key(Math.round(Math.log(s) / LS), Math.round(u / BIN), Math.round(v / BIN)), at = slot(id);
          if (at === null) continue;
          const w8 = Math.min(1, la / 80);
          if (at < 0) { keys[~at] = id; votes[~at] = w8; } else votes[at] += w8;
        }
        if (rest) await rest();
      }
    }
    for (let i = 0; i < SIZE; i++) if (votes[i] > 2) { const id = keys[i], v = (id % 4096) - 2048, r = Math.floor(id / 4096), u = (r % 4096) - 2048, l = Math.floor(r / 4096) - 1024; let n = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const at = slot(key(l + x, u + y, v + z)); if (at !== null && at >= 0) n += votes[at]; } found.push({ turn, q, s: Math.exp(l * LS), u: u * BIN, v: v * BIN, n, cu, cv }); }
    if (rest) await rest();
  }
  found.sort((a, b) => b.n - a.n);
  const looked = [], round = [Math.cos(way), Math.sin(way), -Math.sin(way), Math.cos(way), 0, 0], frame = [Math.cos(way), -Math.sin(way), Math.sin(way), Math.cos(way), 0, 0];
  let best = null, second = -1e9;
  for (const f of found) {
    if (looked.length >= 24 || (looked.length >= 8 && best && best.met && best.sure > 100 && best.sure > 2 * second)) break;
    if (looked.some(o => o.turn === f.turn && Math.abs(o.s / f.s - 1) < 0.007 && Math.hypot(o.u - f.u, o.v - f.v) < 9)) continue;
    looked.push(f);
    const m = mul(mul(round, [f.s, 0, 0, f.s, f.u - f.s * f.cu, f.v - f.s * f.cv]), mul(frame, f.q)), at = go(round, f.u, f.v);
    const r = await settle(over, main, m, { at: { x: at[0], y: at[1] }, near: 10, grow: 0.006, spin: 0.002, chance: ALONE, rest });
    if (!r.best) continue;
    if (best && same(best.best, r.best, over)) { if (r.sure > best.sure) best = { ...r, turn: f.turn }; continue; }
    if (!best || r.sure > best.sure) { if (best) second = Math.max(second, best.sure); best = { ...r, turn: f.turn }; } else second = Math.max(second, r.sure);
  }
  if (!best) return null;
  const s = sizeOf(best.best), t = (Math.atan2(best.best[1], best.best[0]) - best.turn * Math.PI / 2), square = Math.abs(Math.sin(t)) < 0.00015;
  return { ...best, met: best.met && best.sure - second > Math.max(LEAD, 0.2 * best.sure) && square, m: best.best, s, square, second, looked: looked.length };
}
const same = (p, q, { w, h }) => [[0, 0], [w, 0], [0, h], [w, h]].every(([x, y]) => { const a = go(p, x, y), b = go(q, x, y); return Math.hypot(a[0] - b[0], a[1] - b[1]) < 10; });          // so close the look round a place has compared them already
