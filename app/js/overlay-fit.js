// Lining up one sheet on another by itself.
//
// Two witnesses: the words both sheets share (carry.js) and the picture (the line work of one slid over the other, by
// Fourier transform). Words give the size and turn exactly but can be led astray by a legend that moved; the picture
// sees whether lines lie on lines but has to be told the size. So the words and the known scales propose, and the
// picture decides and says how sure it is.
//
// A fit lays the overlay's page on the page under it, both as displayed (points, top left, y down):
//   { turn, s, dx, dy }  quarter turns clockwise, then s times larger, then moved. By hand it can also have `m`, a matrix.
// Where the lines themselves can be read (snap-lines.js) they are asked, to a tenth of a point: overlay-meet.js.
//
// All of it runs on the main thread. Whatever takes more than a moment is a generator that stops now and then: run through at once
// (atOnce, for the tests), or with a pause whenever 8 ms have gone by, so that a key, a finger or another tab is answered (rests).
import { lineUp, wordsInCommon, strongest } from './carry.js';
import { rests, STOPPED } from './snap-lines.js';
import { wallsOf, settle, seek } from './overlay-meet.js';

const atOnce = g => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const paced = async (g, rest) => { for (;;) { const r = g.next(); if (r.done) return r.value; await rest(); } };

export const times = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
export const invert = ([a, b, c, d, e, f]) => { const t = a * d - b * c; return [d / t, -b / t, -c / t, a / t, (c * f - d * e) / t, (b * e - a * f) / t]; };
export const apply = (m, p) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
/** w, h: size of the overlay's page as displayed, before the fit turns it. */
export function matrixOf({ turn = 0, s = 1, dx = 0, dy = 0, m = null }, w, h) {
  if (m) return m;
  const q = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, h, 0], [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, w]][turn & 3];
  return [q[0] * s, q[1] * s, q[2] * s, q[3] * s, q[4] * s + dx, q[5] * s + dy];
}

// ---- by hand ------------------------------------------------------------------
/** One pair of points: only the place changes. Two: size, turn and place. `was` is the matrix so far; pairs are { from (overlay's page), to }. */
export function byPoints(pairs, was, { sizes = [] } = {}) {
  const [a, b] = pairs;
  if (!a) return { m: was };
  if (!b) { const p = apply(was, a.from); const m = was.slice(); m[4] += a.to.x - p.x; m[5] += a.to.y - p.y; return { m }; }
  const ux = b.from.x - a.from.x, uy = b.from.y - a.from.y, vx = b.to.x - a.to.x, vy = b.to.y - a.to.y, L2 = ux * ux + uy * uy;
  if (L2 < 1 || Math.hypot(vx, vy) < 1) return null;
  let s = Math.hypot(vx, vy) / Math.sqrt(L2), t = Math.atan2(vy, vx) - Math.atan2(uy, ux), round = [];
  // A tap is out by a point or two. Where that is all that stands between the size and a likely one, or a square turn, take that.
  const slack = 3 / Math.min(Math.sqrt(L2), Math.hypot(vx, vy)), near = [sizes[0], 1, ...LADDER, ...sizes].find(v => v > 0 && Math.abs(v / s - 1) < Math.max(0.004, slack));           // the PDFs' own scales first, the paper last
  if (near) { if (Math.abs(near / s - 1) > 1e-6) round.push('size'); s = near; }
  const q = Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
  if (Math.abs(t - q) < Math.max(0.004, slack)) { if (Math.abs(t - q) > 1e-6) round.push('turn'); t = q; }
  const c = Math.cos(t) * s, d = Math.sin(t) * s, mx = (a.from.x + b.from.x) / 2, my = (a.from.y + b.from.y) / 2, nx = (a.to.x + b.to.x) / 2, ny = (a.to.y + b.to.y) / 2;
  return { m: [c, d, -d, c, nx - c * mx + d * my, ny - d * mx - c * my], s, angle: t, round };
}

// ---- by the picture -------------------------------------------------------------
const tables = new Map();
function table(n) {
  if (tables.has(n)) return tables.get(n);
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  const t = { cos, sin, rev }; tables.set(n, t); return t;
}
function* rows(re, im, n, dir) {
  const { cos, sin, rev } = table(n);
  for (let off = 0; off < n * n; off += n) {
    if (off % (n * 32) === 0) yield;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[off + i]; re[off + i] = re[off + j]; re[off + j] = t; t = im[off + i]; im[off + i] = im[off + j]; im[off + j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = off; i < off + n; i += len) for (let k = 0, t = 0; k < half; k++, t += step) {
        const c = cos[t], s = dir * sin[t], a = i + k, b = a + half, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
}
function* flip(a, n) { const B = 32; for (let y0 = 0; y0 < n; y0 += B, yield) for (let x0 = y0; x0 < n; x0 += B) for (let y = y0; y < y0 + B; y++) for (let x = Math.max(x0, y + 1); x < x0 + B; x++) { const t = a[y * n + x]; a[y * n + x] = a[x * n + y]; a[x * n + y] = t; } }
/** In place, columns and rows swapped, which does not matter as long as it is undone the same way. */
function* fft(re, im, n, dir) { yield* rows(re, im, n, dir); yield* flip(re, n); yield* flip(im, n); yield* rows(re, im, n, dir); }

/** Line work only: the average round each pixel is taken away, so that fills and hatches do not outshout the walls. */
export const lines = (a, n) => atOnce(lineWork(a, n));
function* lineWork(a, n) {
  const r = 3, w = 2 * r + 1, tmp = new Float32Array(n * n), avg = new Float32Array(n * n), out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) { if (y % 64 === 0) yield; let sum = 0; for (let x = 0; x < n; x++) { sum += a[y * n + x]; if (x >= w) sum -= a[y * n + x - w]; if (x >= w - 1) tmp[y * n + x - r] = sum; } }
  for (let y = 0; y < n; y++) { if (y % 64 === 0) yield; for (let x = 0; x < n; x++) avg[y * n + x] = (y ? avg[(y - 1) * n + x] : 0) + tmp[y * n + x]; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!x && y % 64 === 0) yield;
    const lo = Math.max(0, y - r - 1), hi = Math.min(n - 1, y + r);
    out[y * n + x] = Math.max(0, a[y * n + x] - (avg[hi * n + x] - (y - r - 1 >= 0 ? avg[lo * n + x] : 0)) / (w * w));
  }
  return out;
}
export const transformOf = (a, n) => atOnce(transform(a, n));
function* transform(a, n) { const re = new Float32Array(a), im = new Float32Array(n * n); yield* fft(re, im, n, 1); return { re, im, n }; }

/** Where `b` has to move to lie on A (in pixels), and how far the best place stands out from the next best (1 = not at all). */
export const shiftOf = (A, B) => atOnce(shift(A, B));
function* shift(A, B) {
  const n = A.n, re = new Float32Array(n * n), im = new Float32Array(n * n);
  for (let i = 0; i < re.length; i++) {
    if (i % 65536 === 0) yield;
    const xr = A.re[i] * B.re[i] + A.im[i] * B.im[i], xi = A.im[i] * B.re[i] - A.re[i] * B.im[i], m = xr * xr + xi * xi;
    // Between plain correlation (long walls drown the rest) and pure phase (noise counts as much as lines).
    const w = m > 1e-12 ? Math.pow(m, -0.375) : 0;
    re[i] = xr * w; im[i] = xi * w;
  }
  // The transforms have rows and columns swapped, so this comes out swapped back.
  yield* fft(re, im, n, -1);
  let best = -1, at = 0;
  for (let i = 0; i < re.length; i++) if (re[i] > best) { best = re[i]; at = i; }
  yield;
  const x = at % n, y = (at / n) | 0, far = (i, j) => Math.min(Math.abs(i - j), n - Math.abs(i - j));
  let second = 1e-9;
  for (let j = 0; j < n; j++) { if (j % 128 === 127) yield; const fy = far(j, y); for (let i = 0; i < n; i++) if (re[j * n + i] > second && (fy > 4 || far(i, x) > 4)) second = re[j * n + i]; }
  const v = (i, j) => re[((j + n) % n) * n + ((i + n) % n)], sub = (l, c, r) => { const d = l - 2 * c + r; return d ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0; };
  const px = x + sub(v(x - 1, y), best, v(x + 1, y)), py = y + sub(v(x, y - 1), best, v(x, y + 1));
  return { dx: px > n / 2 ? px - n : px, dy: py > n / 2 ? py - n : py, peak: best / second };
}

/** Of the overlay's line work, the share that lies on line work of the sheet under it, against the share when it is pushed aside a little. */
export const overlap = (a, b, n) => atOnce(overlaps(a, b, n));
function* overlaps(a, b, n) {
  const on = new Uint8Array(n * n), pts = [];
  for (let i = 0; i < a.length; i++) { if (i % 131072 === 0) yield; if (!(a[i] > 0.12)) continue; const x = i % n, y = (i / n) | 0; for (let j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 1); j++) for (let k = Math.max(0, x - 1); k <= Math.min(n - 1, x + 1); k++) on[j * n + k] = 1; }
  for (let i = 0; i < b.length; i++) if (b[i] > 0.12) pts.push(i);
  if (pts.length < 150) return { hit: 0, gain: 0, ink: pts.length };
  const share = (dx, dy) => { let c = 0, of = 0; for (const p of pts) { const x = (p % n) + dx, y = ((p / n) | 0) + dy; if (x < 0 || y < 0 || x >= n || y >= n) continue; of++; if (on[y * n + x]) c++; } return of ? c / of : 0; };
  yield;
  const hit = share(0, 0), beside = [];
  for (const [x, y] of [[9, 5], [-9, 5], [5, -9], [-5, -9], [14, -3], [-14, 3], [3, 14], [-3, 14]]) { yield; beside.push(share(x, y)); }
  const side = beside.sort((p, q) => p - q)[4];
  return { hit, gain: side ? hit / side : 0, ink: pts.length };
}

const canvasOf = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
function* dark(c) {
  const n = c.width, x = c.getContext('2d', { willReadFrequently: true }), out = new Float32Array(n * n), S = 128;
  for (let y = 0; y < n; y += S, yield) { const d = x.getImageData(0, y, n, Math.min(S, n - y)).data; for (let i = 0, j = y * n; i < d.length; i += 4, j++) out[j] = 1 - Math.min(d[i], d[i + 1], d[i + 2]) / 255; }
  return out;
}
/** A sheet drawn once for looking at its lines more than once: what `pic` may be below. */
export async function pictureOf({ page, w, h }, options = {}, n = 2048) { const k = n / Math.max(w, h); return { canvas: await picture(page, n, k, options), k }; }
/** A page drawn into an n × n square, `k` pixels a point. `pic` = { canvas, k } is a picture there is already: ink on white or on clear, or a dark sheet (`ground`: its paper). */
async function picture(page, n, k, options, pic = null) {
  const c = canvasOf(n), ctx = c.getContext('2d', { alpha: !!pic, willReadFrequently: true });
  if (pic) {
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(k / pic.k, 0, 0, k / pic.k, 0, 0); ctx.drawImage(pic.canvas, 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (pic.ink) { ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, n, n); }
    ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = pic.ground || '#fff'; ctx.fillRect(0, 0, n, n);
    if (pic.ground) for (const [how, colour] of [['difference', '#fff'], ['lighter', pic.ground]]) { ctx.globalCompositeOperation = how; ctx.fillStyle = colour; ctx.fillRect(0, 0, n, n); }          // its negative, and the paper white
    return c;
  }
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, n, n);
  await page.render({ canvas: c, canvasContext: ctx, viewport: page.getViewport({ scale: k }), annotationMode: 0, ...options }).promise;
  return c;
}
/** Where on its paper a sheet has anything drawn, [x, y, w, h] in points. A speck of dirt is nothing. */
function* drawnIn(a, n, k, w, h) {
  const W = Math.min(n, Math.ceil(w * k)), H = Math.min(n, Math.ceil(h * k)), cols = new Uint16Array(W), rows = new Uint16Array(H);
  for (let y = 0; y < H; y++) { if (y % 128 === 0) yield; for (let x = 0; x < W; x++) if (a[y * n + x] > 0.12) { cols[x]++; rows[y]++; } }
  const ends = l => [l.findIndex(v => v > 1), l.findLastIndex(v => v > 1) + 1], [x0, x1] = ends(cols), [y0, y1] = ends(rows);
  return x1 && y1 ? [x0 / k, y0 / k, (x1 - x0) / k, (y1 - y0) / k] : [0, 0, w, h];
}
/**
 * The sheet both are drawn on: mostly the paper. But some offices plot theirs in the middle of a much larger page. What two of them have drawn then ends at the
 * same four sides, and the title block both share is not at the edge of the paper, but at the edge of that. `p`, `q`: drawnIn of both, as they lie.
 */
const sheetOf = (p, q, w, h) => (Math.min(p[2] / w, p[3] / h) < 0.9 && [p[0] - q[0], p[1] - q[1], p[0] + p[2] - q[0] - q[2], p[1] + p[3] - q[1] - q[3]].every(d => Math.abs(d) < 0.004 * Math.max(w, h)) ? p : [0, 0, w, h]);
/** The part of a sheet that is its drawing: without the frame, and without the strips on the right and at the bottom where title blocks are. */
function* inside(a, n, k, [x, y, w, h]) {
  const out = a.slice(), x0 = (x + w * 0.035) * k, x1 = (x + w * 0.77) * k, y0 = (y + h * 0.035) * k, y1 = (y + h * 0.82) * k;
  yield;
  for (let y = 0; y < n; y++) { if (y % 128 === 0) yield; if (y < y0 || y > y1) out.fill(0, y * n, (y + 1) * n); else for (let x = 0; x < n; x++) if (x < x0 || x > x1) out[y * n + x] = 0; }
  return out;
}

/** Only the long straight lines, level or upright: walls and grids. Names of rooms are typed anew on every drawing and lie a little elsewhere. */
export const longLines = (a, n, least) => atOnce(longOnes(a, n, least));
function* longOnes(a, n, least = 26) {
  const out = new Float32Array(n * n), T = 0.1;
  for (let y = 0; y < n; y++) for (let x = 0, s = -1; x <= n; x++) { if (!x && y % 64 === 0) yield; const on = x < n && a[y * n + x] > T; if (on && s < 0) s = x; else if (!on && s >= 0) { if (x - s >= least) for (let i = s; i < x; i++) out[y * n + i] = a[y * n + i]; s = -1; } }
  for (let x = 0; x < n; x++) for (let y = 0, s = -1; y <= n; y++) { if (!y && x % 64 === 0) yield; const on = y < n && a[y * n + x] > T; if (on && s < 0) s = y; else if (!on && s >= 0) { if (y - s >= least) for (let i = s; i < y; i++) out[i * n + x] = a[i * n + x]; s = -1; } }
  return out;
}

/** Small squares spread over the sheet, matched one by one: how far each of them has still to go, [{ x, y, dx, dy }] in points. `nx`, `ny`: how many. `.asked`: how many have lines of both in them. */
function* squares(P, Q, N, K, W, H, { reach = 9, nx = 5, ny = 4 } = {}) {
  let asked = 0;
  const T = 256, got = [], cut = (a, x0, y0) => { const o = new Float32Array(T * T); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const e = Math.min(x, y, T - 1 - x, T - 1 - y); o[y * T + x] = a[(y0 + y) * N + x0 + x] * Math.min(1, e / 24); } return o; };
  const ink = a => { let c = 0; for (const v of a) if (v > 0.12) c++; return c; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x0 = Math.round((0.05 + (0.68 / (nx - 1)) * i) * W * K), y0 = Math.round((0.05 + (0.6 / (ny - 1)) * j) * H * K);
    if (x0 + T > N || y0 + T > N) continue;
    yield;
    const a = cut(P, x0, y0), b = cut(Q, x0, y0);
    if (ink(a) < 250 || ink(b) < 250) continue;
    asked++;
    const r = yield* shift(yield* transform(a, T), yield* transform(b, T));
    if (r.peak > 1.35 && Math.hypot(r.dx, r.dy) < reach) got.push({ x: (x0 + T / 2) / K, y: (y0 + T / 2) / K, dx: r.dx / K, dy: r.dy / K });
  }
  return Object.assign(got, { asked });
}
/**
 * The last touch, in a finer picture. Together the squares say what is left of the move and, if `size` may change, of the size. `P` and `Q`
 * are line work of both, N pixels wide, K pixels a point.
 * Gives { e, tx, ty, tiles, left }: a point p goes to e·p + t. Null when too few squares say the same.
 */
function* lastTouch(P, Q, N, K, W, H, { size = false, reach = 9 } = {}) {
  const got = yield* squares(P, Q, N, K, W, H, { reach });
  let fine = [];
  for (const c of got) { const near = got.filter(g => Math.hypot(g.dx - c.dx, g.dy - c.dy) < 1.6); if (near.length > fine.length) fine = near; }
  if (fine.length < 3 || fine.length < got.length * 0.4) return null;
  const mean = k => fine.reduce((t, g) => t + g[k], 0) / fine.length, cx = mean('x'), cy = mean('y'), ux = mean('dx'), uy = mean('dy');
  let g = 0;
  if (size && fine.length >= 6) { let up = 0, down = 0; for (const q of fine) { up += (q.x - cx) * (q.dx - ux) + (q.y - cy) * (q.dy - uy); down += (q.x - cx) ** 2 + (q.y - cy) ** 2; } g = down ? up / down : 0; if (Math.abs(g) > 0.004) g = 0; }
  return { e: 1 + g, tx: ux - g * cx, ty: uy - g * cy, tiles: fine.length, left: Math.max(...fine.map(q => Math.hypot(q.dx - ux - g * (q.x - cx), q.dy - uy - g * (q.y - cy)))) };
}

/**
 * Do the walls lie on walls? Two sheets of a set share a frame, a stamp, a page of notes to the letter, and still have nothing to do with each
 * other. So the inside of the sheet is looked at piece by piece: where both have long lines, how many of these pieces have them on top of each
 * other, clearly more than a little beside. `sx`, `sy`: what Q still has to move, in pixels. `box`: where on the paper the drawn sheet lies, in points.
 * `way`: 1, only the level lines, N, only the upright ones. Gives { met, of }.
 */
function* wallsMeet(P, Q, N, K, [bx, by, bw, bh], sx = 0, sy = 0, way = 0) {
  const X0 = Math.round((bx + bw * 0.035) * K), X1 = Math.round((bx + bw * 0.77) * K), Y0 = Math.round((by + bh * 0.035) * K), Y1 = Math.round((by + bh * 0.82) * K), nx = 9, ny = 6, T = 0.12, R = 5 * way, dot = (a, i) => a[i] > T && (!way || (a[i - R] > T && a[i + R] > T)), side = [[8, 8], [-8, 8], [8, -8], [-8, -8], [13, 6], [-13, -6], [6, -13], [-6, 13]];
  const on = (x, y) => { const i = y * N + x; return x > 0 && y > 0 && x < N - 1 && y < N - 1 && (dot(P, i) || dot(P, i - 1) || dot(P, i + 1) || dot(P, i - N) || dot(P, i + N)); };
  let met = 0, of = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    yield;
    const x0 = Math.round(X0 + (X1 - X0) * i / nx), x1 = Math.round(X0 + (X1 - X0) * (i + 1) / nx), y0 = Math.round(Y0 + (Y1 - Y0) * j / ny), y1 = Math.round(Y0 + (Y1 - Y0) * (j + 1) / ny);
    let a = 0, b = 0, hit = 0, beside = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (dot(P, y * N + x)) a++;
      if (!dot(Q, y * N + x)) continue;
      b++;
      const u = x + sx, v = y + sy;
      if (on(u, v)) hit++;
      for (const [dx, dy] of side) if (on(u + dx, v + dy)) beside++;
    }
    if (a < 60 || b < 60) continue;
    of++; beside /= side.length;
    if (hit > 0.25 * Math.min(a, b) && hit > beside * 2) met++;
  }
  return { met, of };
}

/**
 * How walls lie on walls all over the drawn sheet: { box, walls, all, level, upright }, each { met, of }. `P`, `Q`: line work of both, `move`: as in wallsMeet.
 * `apart`: either the level lines or the upright ones do not meet. The rows of a grid go through the whole house, so two halves of a floor share them wherever
 * along it they are laid. On real sheets that belong together at least a third of either met, on two halves none or one in ten.
 */
async function wallsAll(P, Q, N, K, W, H, move, run, LP = null, LQ = null) {
  LP ||= await run(longOnes(P, N)); LQ ||= await run(longOnes(Q, N));
  const box = sheetOf(await run(drawnIn(P, N, K, W, H)), await run(drawnIn(Q, N, K, W, H)), W, H), look = (p, q, way) => run(wallsMeet(p, q, N, K, box, ...move, way));
  const walls = await look(LP, LQ), all = await look(P, Q), level = await look(LP, LQ, 1), upright = await look(LP, LQ, N);
  return { box, walls, all, level, upright, apart: [level, upright].some(d => d.of >= 5 && d.met < d.of * 0.2) };
}

/** What small squares say together, any that say something else left out: what is left of the move, the size and the turn. Three unknown kinds, so two squares propose and the rest vote. */
function together(got, w, h) {
  let best = [];
  const perPair = (a, b) => { const x = b.x - a.x, y = b.y - a.y, u = b.dx - a.dx, v = b.dy - a.dy, L = x * x + y * y; return { g: (x * u + y * v) / L, r: (x * v - y * u) / L }; };
  const off = ({ g, r }, a, q) => Math.hypot(a.dx + g * (q.x - a.x) - r * (q.y - a.y) - q.dx, a.dy + g * (q.y - a.y) + r * (q.x - a.x) - q.dy);
  for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) {
    if (Math.hypot(got[i].x - got[j].x, got[i].y - got[j].y) < 250) continue;
    const t = perPair(got[i], got[j]), say = got.filter(q => off(t, got[i], q) < 1);
    if (say.length > best.length) best = say;
  }
  if (best.length < 4) return null;
  const n = best.length, mean = k => best.reduce((t, q) => t + q[k], 0) / n, cx = mean('x'), cy = mean('y'), ux = mean('dx'), uy = mean('dy');
  let g = 0, r = 0, L = 0;
  for (const q of best) { const x = q.x - cx, y = q.y - cy; g += x * q.dx + y * q.dy; r += x * q.dy - y * q.dx; L += x * x + y * y; }
  g /= L; r /= L;
  const mid = { x: cx, y: cy, dx: ux, dy: uy }, rms = Math.sqrt(best.reduce((t, q) => t + off({ g, r }, mid, q) ** 2, 0) / n), sd = Math.max(rms, 0.08);
  const error = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => sd * Math.sqrt(1 / n + ((x - cx) ** 2 + (y - cy) ** 2) / L)));
  return { m: [1 + g, r, -r, 1 + g, ux - g * cx + r * cy, uy - g * cy - r * cx], tiles: n, of: got.length, rms, error, wide: L / n };
}
const farthest = (m, w, h) => Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => { const p = apply(m, { x, y }); return Math.hypot(p.x - x, p.y - y); }));
/** How much better the place has to be than the next best one. Two regular grids of the same bay gave at most 1.95, a plan on itself 2.35 and mostly more than 4. */
const ALONE = 2.2;
/** By the pictures: a scan has no lines to ask. `look` keeps them between calls. */
async function picturesMeet(over, main, m, { options = {}, mainOptions = {}, look, near, rest }) {
  const ink = async c => { try { return await paced(lineWork(await paced(dark(c), rest), c.width), rest); } finally { c.width = c.height = 0; } };
  const kept = c => { if (!look.gone) return c; c.width = c.height = 0; throw STOPPED; };          // the hand has left while it was drawn
  let at = m, last = null;
  for (const [n, reach, most] of [[1024, Math.min(48, Math.max(12, near * 1024 / Math.max(main.w, main.h))), 2], [2048, 16, 3]]) {
    const k = n / Math.max(main.w, main.h), kb = n / Math.max(over.w, over.h), had = look[n] || {}, own = n > 1024;          // the fine one is drawn for this: at any other scale a scan is stretched to whole pixels, half a point over the sheet
    if (!had.main) had.main = await ink(await picture(main.page, n, k, mainOptions, own ? null : main.pic));
    if (!had.over) had.over = kept(await picture(over.page, n, kb, options, own ? null : over.pic));
    look[n] = had;
    /** The overlay as line work, as it lies at `m`. */
    const laid = had.laid = m => {
      const c = canvasOf(n), x = c.getContext('2d', { alpha: false, willReadFrequently: true }), w = Math.ceil(over.w * kb), h = Math.ceil(over.h * kb);
      x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.imageSmoothingQuality = 'high';
      x.setTransform(...m.slice(0, 4).map(v => v * k / kb), m[4] * k, m[5] * k);
      x.drawImage(had.over, 0, 0, w, h, 0, 0, w, h);
      return ink(c);
    };
    /** How far each square has still to go with the overlay at `m`. */
    const left = async m => paced(squares(had.main, await laid(m), n, k, main.w, main.h, { reach, nx: 7, ny: 5 }), rest);
    for (let i = 0; i < most; i++) {
      let got = await left(at), t = together(got, main.w, main.h);
      const { asked } = got;
      const there = t && farthest(t.m, main.w, main.h) < 1.5;
      if (there && own) {
        // A thin line in a picture lies on whole pixels. Looked at again a part of a pixel to the side, that evens out.
        const all = new Map(got.map(q => [q.x + ' ' + q.y, [q]]));
        for (const [ox, oy] of [[0.5, 0], [0, 0.5], [0.5, 0.5]].map(o => o.map(v => v / k))) for (const q of await left(times([1, 0, 0, 1, ox, oy], at))) { const l = all.get(q.x + ' ' + q.y); if (l) l.push({ ...q, dx: q.dx + ox, dy: q.dy + oy }); }
        got = [...all.values()].map(l => ({ ...l[0], dx: l.reduce((t, q) => t + q.dx, 0) / l.length, dy: l.reduce((t, q) => t + q.dy, 0) / l.length }));
        t = together(got, main.w, main.h);
      }
      if (!t) { last = { tiles: 0, of: got.length, asked }; break; }
      at = times(t.m, at); last = { ...t, asked };
      if (there) break;
    }
  }
  const { tiles, of, asked, rms = 9, error = 9, wide = 0 } = last;
  let met = asked < 6 ? null : tiles >= 8 && tiles >= 0.6 * of && rms < 0.4 && error < 0.45 && wide > (0.12 * main.w) ** 2, peak;
  if (met) {
    // A regular grid lies on any other, and on itself a bay further on. So the plans as a whole have to say this place too, clearly before any other.
    const n = 1024, k = n / Math.max(main.w, main.h), whole = async a => paced(transform(await paced(inside(a, n, k, [0, 0, main.w, main.h]), rest), n), rest), c = await paced(shift(await whole(look[n].main), await whole(await look[n].laid(at))), rest);
    peak = c.peak;
    if (Math.hypot(c.dx, c.dy) > 2 || (await wallsAll(look[2048].main, await look[2048].laid(at), 2048, 2 * k, main.w, main.h, [0, 0], g => paced(g, rest))).apart) met = false; else if (peak < ALONE) met = null;          // elsewhere it fits better; or it fits as well a bay further on, and nobody can tell
  }
  return { m: at, best: at, tiles, of, rms, error, peak, met };
}
/**
 * Placed roughly by hand: where do the lines close by say it belongs, and do they meet there? `over`, `main`: the sheets, { page, w, h, pic, lines }
 * with the lines as snap-lines.js reads them, or none for a scan. `at`: the point that is known best, `near` how far it may be out in points,
 * `grow` and `spin` how much size and turn may be. `look` keeps what has been worked out between calls.
 * Gives { m, moved, met }. `met`: true, they do, and no corner of the sheet is out by half a millimetre; false, they do not, then `m` is as it
 * was; null, there is too little on one of the two to tell.
 *
 * Before it says that they do not meet it asks what finds a place by itself (lineUpPages), once: two drawings with little in common but the walls have too much
 * that speaks against, line for line, and lie right all the same. What would be green there cannot be wrong here. That takes a second or two, so only
 * where many lines do lie on each other, along and across: anywhere else the answer is there at once.
 */
export async function placeNear(over, main, m, { at = null, near = 16, grow = 0.01, spin = 0.01, look = {}, rest, stop, ...how }) {
  let r = null;
  if (over.lines && main.lines) {
    if (!look.walls) look.walls = { over: await wallsOf(over.lines, over.w, over.h, { each: 30, rest }), main: await wallsOf(main.lines, main.w, main.h, { rest }) };
    r = await settle(look.walls.over, look.walls.main, m, { at: at || undefined, near, grow, spin, rest });
  }
  // A sheet that is mostly a picture can still have a few lines, a frame, a stamp: they do not say much, so the pictures are asked as well.
  if (!r || !r.met && (r.met === null || Math.min(look.walls.over.n, look.walls.main.n) < 60)) {
    const p = await picturesMeet(over, main, m, { ...how, look, near, rest });
    if (r && r.fits && p.met && farthest(times(p.m, invert(m)), main.w, main.h) < 1.5) p.m = m;          // the lines lie on lines already, closer than a picture can tell
    if (!r || p.met || (r.met === null && !r.fits)) r = p;
  }
  if ((r.met === false || r.fits) && r.across && Math.min(...r.across) >= 10 && r.error < 0.08 && over.words && main.words) {
    const f = look.self || (look.self = await lineUpPages(over, main, { ...how, stop, ladder: false }));
    if (!f) throw STOPPED;
    const p = f.sure === 2 && matrixOf(f, over.w, over.h);
    if (p && farthest(times(p, invert(m)), main.w, main.h) < near + (grow + spin) * Math.hypot(main.w, main.h) / 2) r = { m: p, met: true };
  }
  const by = r.met ? farthest(times(r.m, invert(m)), main.w, main.h) : 0;
  return { ...r, m: r.met ? r.m : m, moved: by };
}

const nearly = (a, b, tol = 0.003) => Math.abs(a / b - 1) < tol;
export const LADDER = [2, 0.5, 1.25, 0.8, 1.5, 2 / 3, 4 / 3, 0.75, 2.5, 0.4, 5, 0.2, 4, 0.25];       // one usual scale to another: 1:50 on 1:100 and so on

/**
 * How `over` lies on `main`. Both are { page (pdf.js), words (wordsFrom), w, h, mpp }: mpp = metres a point where the PDF says so.
 * Gives { turn, s, dx, dy, sure, by, votes, common, peak, gain }. `sure`: 2 = checked by lines lying on lines, 1 = the words say so but
 * the lines could not confirm it, 0 = not found (what is given is only a place to start from).
 * `ladder`: false, only the sizes that something speaks for. `lines()` gives the lines of both, { over, main } as snap-lines.js reads them, or null: they are asked when all else has found nothing.
 * Null when `stop()` says that nobody waits for it any more. Nothing is left behind then.
 */
export async function lineUpPages(over, main, how = {}) {
  const pics = [];          // every canvas made on the way: they go, however this ends
  try { return await lineUpBy(over, main, how, pics); } catch (e) { if (e === STOPPED) return null; throw e; } finally { for (const c of pics) c.width = c.height = 0; }
}
async function lineUpBy(over, main, { options = {}, mainOptions = {}, n = 1024, say = null, stop = () => false, lines: read = null, ladder = true }, pics) {
  const rest = rests(8, stop), run = g => paced(g, rest), kept = c => { pics.push(c); return c; };
  const t0 = performance.now(), W = main.w, H = main.h, k = n / Math.max(W, H), common = wordsInCommon(over.words, main.words).length;
  const paperOf = turn => { const w = turn % 2 ? over.h : over.w, h = turn % 2 ? over.w : over.h; return nearly(W / w, H / h, 0.012) ? W / w : 0; };
  const level = (over.w > over.h) === (W > H), turns = level ? [0, 2] : [1, 3];

  // What the words say: size, turn, and the moves that more than a few of them share, the still ones in the title block included.
  const asked = [], add = (turn, s, dx = null, dy = null, votes = 0, by = 'picture') => { if (s > 0.05 && s < 20 && !asked.some(c => c.turn === turn && nearly(c.s, s) && (c.dx === dx || (dx !== null && c.dx !== null && Math.hypot(c.dx - dx, c.dy - dy) < 2)))) asked.push({ turn, s, dx, dy, votes, by }); };
  const f = lineUp(over.words, main.words, over, main);
  let more = f.ps.map(p => ({ dx: p.dx, dy: p.dy, x: p.x, y: p.y }));
  for (let i = 0; i < 3 && more.length >= 4; i++) { const top = strongest(more); if (!top || top.votes < 4) break; add(f.turn, f.s, top.dx, top.dy, top.votes, 'words'); const had = new Set(top.members); more = more.filter(p => !had.has(p)); }
  if (f.sheet) add(f.turn, f.s, f.sheet.dx, f.sheet.dy, f.sheet.votes, 'words');

  // Sizes worth trying by the picture: from the words, the scales both PDFs carry, the paper.
  const sizes = [];
  if (f.turn !== undefined && common >= 4) add(f.turn, f.s);
  if (over.mpp && main.mpp) sizes.push(over.mpp / main.mpp);
  for (const t of turns) { if (paperOf(t)) sizes.push(paperOf(t)); }
  sizes.push(1);
  for (const s of sizes) for (const t of turns) add(t, s);

  const big = n * 2, kb = big / Math.max(over.w, over.h);
  const mainPic = kept(await picture(main.page, big, k * 2, mainOptions, main.pic));
  await rest();
  const overPic = kept(await picture(over.page, big, kb, options, over.pic)), t1 = performance.now();
  await rest();
  const work = kept(canvasOf(n)), ctx = work.getContext('2d', { alpha: false, willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(mainPic, 0, 0, n, n);
  const A = await run(inside(await run(lineWork(await run(dark(work)), n)), n, k, [0, 0, W, H])), FA = await run(transform(A, n));
  /** The overlay as it would lie with a fit, as line work. */
  const laid = async (fit, k_ = k, c = ctx, n_ = n) => {
    const ctx = c, k = k_, n = n_, work = c.canvas;
    const m = matrixOf(fit, over.w, over.h), p = m.map(v => v * k / kb);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, n, n);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(p[0], p[1], p[2], p[3], m[4] * k, m[5] * k);
    // Only the page: beyond it the square is empty.
    ctx.drawImage(overPic, 0, 0, Math.ceil(over.w * kb), Math.ceil(over.h * kb), 0, 0, Math.ceil(over.w * kb), Math.ceil(over.h * kb));
    await rest();
    return run(lineWork(await run(dark(work)), n));
  };
  const seen = [], byShape = new Map();
  const weigh = async c => {
    const key = `${c.turn} ${c.s.toFixed(4)}`;
    if (!byShape.has(key)) { const b = await laid({ turn: c.turn, s: c.s }), r = await run(shift(FA, await run(transform(b, n)))); byShape.set(key, { dx: r.dx / k, dy: r.dy / k, peak: r.peak }); }
    const p = byShape.get(key), fits = [{ ...c, dx: p.dx, dy: p.dy, peak: p.peak, by: 'picture', votes: 0 }];
    if (c.dx !== null) fits.push({ ...c, peak: 0 });
    for (const fit of fits) {
      if (seen.some(x => x.turn === fit.turn && nearly(x.s, fit.s) && Math.hypot(x.dx - fit.dx, x.dy - fit.dy) < 0.6)) continue;
      const o = await run(overlaps(A, await laid(fit), n)), agree = common ? f.ps.filter(q => fit.turn === f.turn && nearly(fit.s, f.s) && Math.hypot(q.dx - fit.dx, q.dy - fit.dy) < 2.5).length : 0;
      seen.push({ ...fit, gain: o.gain, hit: o.hit, votes: Math.max(fit.votes, agree) });
    }
  };
  /**
   * Lines on lines, clearly better than beside it, and the best place stands out. On real sheets the pairs that belong together
   * gave a peak of 2.5 to 30, the ones that do not at most 1.8. A size nobody spoke for has to do better.
   */
  const good = c => (c.peak >= (c.wild ? 2.2 : 1.8) && c.gain >= (c.wild ? 1.25 : 1.12)) || (c.peak >= 1.8 && c.votes >= 8);
  const better = (a, b) => (good(b) - good(a)) || (b.gain * Math.min(2, Math.max(1, b.peak)) - a.gain * Math.min(2, Math.max(1, a.peak)));
  for (const c of asked) await weigh(c);
  let tried = 0;
  if (ladder && !seen.some(good)) {
    // Nothing lies right yet: the usual scales against each other, upright.
    for (const s of LADDER) { tried++; if (say) say(tried, LADDER.length); await weigh({ turn: turns[0], s, dx: null, dy: null, votes: 0, by: 'picture', wild: true }); if (seen.some(good)) break; }
  }
  seen.sort(better);
  let best = seen[0];
  const worded = seen.slice().sort((a, b) => b.votes - a.votes)[0];
  let sure = best && good(best) ? 2 : 0;
  if (!sure && worded && worded.votes >= 8 && worded.votes >= common * 0.4) { best = worded; sure = 1; }
  const start = () => {                                                         // a place to start from: same middle, same paper
    const turn = turns[0], s = paperOf(turn) || (over.mpp && main.mpp ? over.mpp / main.mpp : 1), w = (turn % 2 ? over.h : over.w) * s, h = (turn % 2 ? over.w : over.h) * s;
    best = { turn, s, dx: (W - w) / 2, dy: (H - h) / 2, peak: best ? best.peak : 0, gain: best ? best.gain : 0, votes: 0, by: 'none' };
  };
  if (!sure) start(); else {
    const mine = nearly(best.s, f.s) && best.turn === f.turn ? strongest(f.ps.filter(q => Math.hypot(q.dx - best.dx, q.dy - best.dy) < 2.5), 0.6) : null;
    if (mine && mine.votes >= 6) best = { ...best, s: f.s, dx: mine.dx, dy: mine.dy, votes: mine.votes, by: best.by === 'words' ? 'words' : 'both' };
    // The scales in both PDFs settle the size; so does the same paper at the same size. Otherwise the lines measure it.
    const mpps = over.mpp && main.mpp ? over.mpp / main.mpp : 0, said = [mpps, nearly(paperOf(best.turn) || 0, 1, 0.0005) ? 1 : 0].find(v => v && nearly(best.s, v, 0.004)), known = !!said;
    const resize = (b, s) => { const e = s / b.s; return { ...b, s, dx: W * 0.4 * (1 - e) + b.dx * e, dy: H * 0.4 * (1 - e) + b.dy * e }; };       // about the middle of the plan
    if (known && said !== best.s) best = resize(best, said);
    // Now the walls: names are typed anew on every drawing and lie a little elsewhere, long lines do not.
    const c = kept(canvasOf(big)), x = c.getContext('2d', { alpha: false, willReadFrequently: true });
    x.drawImage(mainPic, 0, 0); const P = await run(lineWork(await run(dark(c)), big)), Q = await laid(best, k * 2, x, big);
    c.width = c.height = 0;
    const LP = await run(longOnes(P, big)), LQ = await run(longOnes(Q, big)), t = await run(lastTouch(LP, LQ, big, k * 2, W, H, { size: !known })) || await run(lastTouch(P, Q, big, k * 2, W, H, { size: !known })), off = t ? Math.hypot(t.tx + (t.e - 1) * W / 2, t.ty + (t.e - 1) * H / 2) : 0;
    // Words that are the very same text say it to a hundredth of a point, the picture to a tenth.
    if (t && !(best.s === 1 && mine && mine.votes >= 6 && off < 0.4)) best = { ...best, s: best.s * t.e, dx: best.dx * t.e + t.tx, dy: best.dy * t.e + t.ty };
    // Measured to about 2 in 10 000: a likely size that close is the size.
    if (t && !known) { const near = [1, ...LADDER, Math.SQRT2, Math.SQRT1_2, paperOf(best.turn)].find(v => v && nearly(best.s, v, 0.0006)); if (near) best = resize(best, near); }
    if (best.s === 1 && nearly(paperOf(best.turn) || 0, 1, 0.0005) && !(mine && mine.votes >= 6) && Math.hypot(best.dx, best.dy) < 0.4) best = { ...best, dx: 0, dy: 0 };      // one sheet of the same frame on another
    const move = t ? [((t.e - 1) * W / 2 + t.tx) * k * 2, ((t.e - 1) * H / 2 + t.ty) * k * 2].map(Math.round) : [0, 0], { box, walls, all, level, upright, apart } = await wallsAll(P, Q, big, k * 2, W, H, move, run, LP, LQ);
    best.walls = [walls.met, walls.of, all.met, all.of, level.met, level.of, upright.met, upright.of, ...box.map(Math.round)];
    if (t) best = { ...best, tiles: t.tiles, left: t.left, nudged: off };
    // "By itself" is said only when walls lie on walls over a good part of the plan, or half of all there is on the sheet lies on the same.
    // A frame, a stamp and the notes of an office are the same on sheets that have nothing to do with each other.
    const meet = (walls.met >= Math.max(8, walls.of * 0.28) || walls.met >= Math.max(3, walls.of * 0.5) || all.met >= Math.max(8, all.of * 0.5)) && !apart;
    if (sure === 2 && !meet) sure = 1;
    if (sure === 1 && best.votes < 6) { sure = 0; start(); }
  }
  if (sure < 2 && read) {
    // The pictures did not find it: a size nobody spoke for, or lines too few and thin to stand out. The lines themselves say every size there is.
    const got = await read(stop), f = got && await seek(await wallsOf(got.over, over.w, over.h, { each: 30, rest }), await wallsOf(got.main, W, H, { rest }), { turns: [...turns, ...[0, 1, 2, 3].filter(t => !turns.includes(t))], rest });
    if (f && f.met) {
      // Measured to about 1 in 100 000: a likely size that close is the size. The middle of the plan stays where it lies.
      const said = [over.mpp && main.mpp ? over.mpp / main.mpp : 0, 1, ...LADDER, Math.SQRT2, Math.SQRT1_2, paperOf(f.turn)].find(v => v && nearly(f.s, v, 0.0001)), s = said || f.s, mid = apply(invert(f.m), { x: W * 0.4, y: H * 0.45 }), q = apply(matrixOf({ turn: f.turn, s }, over.w, over.h), mid);
      best = { turn: f.turn, s, dx: W * 0.4 - q.x, dy: H * 0.45 - q.y, by: 'lines', votes: 0, peak: best.peak, gain: best.gain };
      sure = 2;
    }
    best.lines = f && { sure: f.sure, second: f.second, across: f.across, error: f.error, ms: rest.longest };
  }
  const r3 = v => Math.round(v * 1000) / 1000;
  return { turn: best.turn, s: best.s, dx: r3(best.dx), dy: r3(best.dy), sure, by: best.by, votes: best.votes || 0, common, peak: r3(best.peak), gain: r3(best.gain || 0), tried, tiles: best.tiles, left: best.left && r3(best.left), nudged: best.nudged && r3(best.nudged), walls: best.walls, lines: best.lines, longest: r3(rest.longest), ms: { draw: Math.round(t1 - t0), think: Math.round(performance.now() - t1) }, seen: seen.slice(0, 4).map(c => ({ turn: c.turn, s: r3(c.s), dx: r3(c.dx), dy: r3(c.dy), peak: r3(c.peak), gain: r3(c.gain), by: c.by, votes: c.votes })) };
}
