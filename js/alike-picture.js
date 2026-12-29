// Finding a symbol again in a picture: for scans and for symbols that are pictures, where there are no strokes to compare.
// Slides a cut-out of the symbol over the sheet, turned in quarter turns and mirrored, and says how alike each place is.
// Much weaker than alike.js: it can tell shapes apart, not a letter from another. Its hits are to be looked at, never counted unseen.
//
// A picture here is { w, h, ink }: ink is one byte per dot, 0 for white paper, 255 for black or any full colour.

/** Dots of a canvas picture as ink: the lowest of red, green and blue, so that yellow counts like black. */
export function inkOf(data, w, h) {
  const ink = new Uint8Array(w * h);
  for (let i = 0, k = 0; i < ink.length; i++, k += 4) ink[i] = 255 - Math.min(data[k], data[k + 1], data[k + 2]);
  return { w, h, ink };
}
/** What a box is good for: '' if something is drawn in it, 'empty' if there is only paper, 'small' if it is too small to compare anything. Paper may be grey, and is never quite even. */
export function boxOf(pic, [x0, y0, x1, y1]) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(pic.w, Math.round(x1)); y1 = Math.min(pic.h, Math.round(y1));
  if (x1 <= x0 || y1 <= y0) return 'empty';
  if (x1 - x0 < 5 || y1 - y0 < 5) return 'small';
  const many = new Uint32Array(256); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) many[pic.ink[y * pic.w + x]]++;
  const all = (x1 - x0) * (y1 - y0); let paper = 0, other = 0; for (let n = many[0]; n < all / 2; n += many[++paper]);
  for (let v = 0; v < 256; v++) if (Math.abs(v - paper) > 30) other += many[v];
  return other < 12 ? 'empty' : '';
}
/** Half, a third … of the size, by the mean of the dots. */
function smaller({ w, h, ink }, f) {
  const W = Math.floor(w / f), H = Math.floor(h / f), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0; for (let v = 0; v < f; v++) for (let u = 0, k = (y * f + v) * w + x * f; u < f; u++) s += ink[k + u];
    out[y * W + x] = s / (f * f);
  }
  return { w: W, h: H, ink: out };
}
/** The cut-out, as differences from its mean, in one of eight positions: turn 0 to 3 quarter turns, mirrored or not. */
function cutOut({ w, ink }, x0, y0, n, m, turn, flip) {
  const W = turn & 1 ? m : n, H = turn & 1 ? n : m, d = new Float32Array(W * H); let sum = 0;
  for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
    const v = ink[(y0 + y) * w + x0 + x], u = flip ? n - 1 - x : x;
    const [X, Y] = turn === 0 ? [u, y] : turn === 1 ? [m - 1 - y, u] : turn === 2 ? [n - 1 - u, m - 1 - y] : [y, n - 1 - u];
    d[Y * W + X] = v; sum += v;
  }
  const mean = sum / d.length; let sq = 0;
  for (let i = 0; i < d.length; i++) { d[i] -= mean; sq += d[i] * d[i]; }
  return { W, H, d, mean, norm: Math.sqrt(sq), turn, flip };
}
/** How alike the picture is at (x, y): 1 the same, 0 nothing in common. */
function score({ w, h, ink }, t, x, y) {
  if (x < 0 || y < 0 || x + t.W > w || y + t.H > h) return 0;
  let s = 0, sq = 0, c = 0;
  for (let v = 0, k = 0; v < t.H; v++) for (let u = 0, i = (y + v) * w + x; u < t.W; u++, k++, i++) { const a = ink[i]; s += a; sq += a * a; c += a * t.d[k]; }
  const spread = sq - s * s / t.d.length;
  return spread > 1 ? c / (t.norm * Math.sqrt(spread)) : 0;
}
const tick = () => new Promise(r => setTimeout(r));

/**
 * Every place that looks like the cut-out [x0, y0, x1, y1] of the picture, best first: { x, y, w, h, score }.
 * coarse: how many times smaller the first look is. need: from which likeness on a place is given back.
 */
export async function findPicture(pic, [x0, y0, x1, y1], { coarse = 2, need = 0.6, stop = null, slice = 12 } = {}) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); const n = Math.min(pic.w, Math.round(x1)) - x0, m = Math.min(pic.h, Math.round(y1)) - y0;
  if (n < 5 || m < 5) return [];
  const small = coarse > 1 ? smaller(pic, coarse) : pic, sn = Math.max(3, Math.round(n / coarse)), sm = Math.max(3, Math.round(m / coarse)), sx = Math.min(small.w - sn, Math.round(x0 / coarse)), sy = Math.min(small.h - sm, Math.round(y0 / coarse));
  // Sums over any rectangle in one go: most of a sheet is white and needs no look
  const { w, h, ink } = small, sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += ink[y * w + x]; sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + s; } }
  const spots = []; let t0 = performance.now(), seen = new Set();
  for (const flip of [false, true]) for (const turn of [0, 1, 2, 3]) {
    const s = cutOut(small, sx, sy, sn, sm, turn, flip), key = s.d.map(v => Math.round(v / 40)).join();
    if (!s.norm || seen.has(key)) continue; seen.add(key);                                // looks the same turned: no need to look twice
    const f = cutOut(pic, x0, y0, n, m, turn, flip), ink0 = s.mean * s.d.length, W = w + 1;
    let row = new Float32Array(w), above = new Float32Array(w), top = new Float32Array(w);
    for (let y = 0; y + s.H <= h; y++) {
      if ((y & 15) === 0 && performance.now() - t0 > slice) { if (stop && stop()) return []; await tick(); t0 = performance.now(); }
      [top, above, row] = [above, row, top]; row.fill(0);
      for (let x = 0; x + s.W <= w; x++) {
        const a = sums[(y + s.H) * W + x + s.W] - sums[y * W + x + s.W] - sums[(y + s.H) * W + x] + sums[y * W + x];
        if (a < ink0 * 0.6 || a > ink0 * 2.6) continue;
        row[x] = score(small, s, x, y);
      }
      if (y > 0) for (let x = 1; x < w - 1; x++) { const v = above[x]; if (v > need * 0.72 && v >= above[x - 1] && v > above[x + 1] && v >= row[x] && v >= row[x - 1] && v >= row[x + 1] && v > top[x] && v > top[x - 1] && v > top[x + 1]) spots.push([v, x, y - 1, f]); }
    }
  }
  // A second look at full size, a dot or two around
  const found = [];
  for (const [, x, y, f] of spots) {
    let best = 0, X = 0, Y = 0;
    for (let v = -coarse; v <= coarse; v++) for (let u = -coarse; u <= coarse; u++) { const s = score(pic, f, x * coarse + u, y * coarse + v); if (s > best) { best = s; X = x * coarse + u; Y = y * coarse + v; } }
    if (best >= need) found.push({ x: X + f.W / 2, y: Y + f.H / 2, w: f.W, h: f.H, score: best });
  }
  found.sort((a, b) => b.score - a.score);
  const out = [], near = Math.min(n, m) * 0.5;
  for (const q of found) if (!out.some(o => Math.abs(o.x - q.x) < near && Math.abs(o.y - q.y) < near)) out.push(q);
  return out;
}
