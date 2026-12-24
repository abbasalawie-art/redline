// Dark drawing: the sheet itself dark, light lines on a dark ground. It is only a way of looking: what is exported, printed, cut out or
// saved knows nothing of it. Apart from light or dark of the app (theme.js); kept on this device as prefs.darkSheet.
//
// What stood out from white paper stands out as much from the dark ground: the contrast a colour has on white sets the contrast it gets
// here, and its hue is kept. The viewer lays a table of colours made this way over the finished picture of the sheet; markups keep
// their own colour as long as it can be seen, and photos stay photos.
//   app.darkSheet.on    choose(on)    flip()    event 'look'
export const GROUND = '#1e2228';
/** What only this drawing has, and what only the one laid over it has, on white paper. Neither is red: that is what markups are drawn in. */
export const CHANGED = { here: '#0060be', there: '#ce5400' };

const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, enc = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], bright = c => lum(c.map(lin));
const isHex = c => typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
const long = c => (c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c).toLowerCase();
const rgbOf = c => { const l = long(c); return [1, 3, 5].map(i => parseInt(l.slice(i, i + 2), 16)); };
const hexOf = c => `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
/** How well one colour can be read on another, 1 to 21. */
export const contrast = (a, b) => { const x = bright(rgbOf(a)), y = bright(rgbOf(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const tables = new Map();
const at = (r, g, b) => ((b >> 2) << 12) | ((g >> 2) << 6) | (r >> 2);
/**
 * Strong colours that are as light as the paper (yellow, cyan, lime): how far they get at least on the way from the ground to white, by
 * contrast. On the dark sheet that is 4.5 to 1. Not more: the black words of the paper are white here, and have to be read on a fill of it.
 */
const SHINE = 0.54, MOST = 0.6, WORDS = 4.7;          // MOST: the lift ends here. WORDS: inks with less contrast to paper than this can lie under black words
/**
 * For every colour, in 64 steps for each part, the one it gets on this ground, as a canvas stores it. Made once.
 *
 * A point of the sheet is ink on paper: `a` is how much of it lies there, `C` the ink itself (one of its parts is 0). So the pale edge of a
 * thin line, a pale fill and the line itself are the same ink, laid on more or less thick, and stay so on the ground. The ink gets a colour
 * by its contrast: what stands out from white paper stands out as much from the ground (`plain`, the middle a little more, since light on
 * dark looks weaker), but a strong colour not less than SHINE, even one that is as light as the paper: there its colour made it seen, and a
 * dark ground takes that away. The darker inks of the same hue close up above it, each still lighter than the one before. The hue is kept.
 */
export function table(ground = GROUND) {
  if (tables.has(ground)) return tables.get(ground);
  const t = new Uint32Array(64 ** 3), g = rgbOf(ground), [G0, G1, G2] = g.map(lin), Lg = lum([G0, G1, G2]), most = Math.log(1.05 / (Lg + 0.05)), l21 = Math.log(21), least = most * SHINE;
  const fine = 1 << 14, E = Uint8Array.from({ length: fine + 1 }, (_, i) => enc(i / fine)), out = v => E[v <= 0 ? 0 : v >= 1 ? fine : (v * fine + 0.5) | 0], back = Float64Array.from({ length: 256 }, (_, i) => lin(i));
  // By how bright a colour is, 0 to 1: how far it stands out from paper (1: black), and what contrast it gets for that alone, as a logarithm.
  const far = new Float64Array(4097), plain = new Float64Array(4097); for (let i = 0; i <= 4096; i++) { const u = far[i] = Math.log(1.05 / (i / 4096 + 0.05)) / l21; plain[i] = most * u + 0.3 * Math.sin(Math.PI * u); }
  const of = L => (L * 4096 + 0.5) | 0, uW = Math.log(WORDS) / l21, upTo = most * uW + 0.3 * Math.sin(Math.PI * uW), light = ln => (Lg + 0.05) * Math.exp(ln) - 0.05, roof = light(most * MOST), part = Float64Array.from({ length: 64 * 64 }, (_, i) => ((i & 63) <= i >> 6 && i > 63 ? lin((i & 63) / (i >> 6) * 255) : 0));          // part[n * 64 + i]: i of n steps, as light
  for (let b = 0, i = 0; b < 64; b++) for (let gr = 0; gr < 64; gr++) for (let r = 0; r < 64; r++, i++) {
    const low = r < gr ? (r < b ? r : b) : gr < b ? gr : b, top = r > gr ? (r > b ? r : b) : gr > b ? gr : b, n = 63 - low;
    if (!n) { t[i] = ((255 << 24) | (g[2] << 16) | (g[1] << 8) | g[0]) >>> 0; continue; }
    const a = n / 63, C = n * 64, inkL = of(0.2126 * part[C + r - low] + 0.7152 * part[C + gr - low] + 0.0722 * part[C + b - low]);
    let ln = plain[inkL], p = 0, q = 0, s = 0, hue = 0, thick = a;
    if (top > low) {
      const v = (top - low) / n, H = (top - low) * 64, x = part[H + r - low], y = part[H + gr - low], z = part[H + b - low], Lh = 0.2126 * x + 0.7152 * y + 0.0722 * z, pure = of(Lh);
      if (plain[pure] < least && far[inkL] < uW) ln = least + Math.max(0, ln - plain[pure]) * (upTo - least) / (upTo - plain[pure]);
      const want = light(ln), down = want <= Lh ? want / Lh : 1, up = want <= Lh ? 0 : (want - Lh) / (1 - Lh);
      hue = 1 - (1 - v) ** 4;          // what is all but black has no hue to speak of
      p = (x * down + up * (1 - x)) * hue; q = (y * down + up * (1 - y)) * hue; s = (z * down + up * (1 - z)) * hue;
      thick = a + 4 * v * (1 - far[inkL] ** 3) * (a * (1 - a)) ** 2;          // half a point of a thin line: a colour needs a little more there than black
    }
    const k = (light(ln) - Lg) / (1 - Lg) * (1 - hue), rest = 1 - hue;
    let R = g[0] + thick * (out(p + G0 * rest + k * (1 - G0)) - g[0]), Gr = g[1] + thick * (out(q + G1 * rest + k * (1 - G1)) - g[1]), B = g[2] + thick * (out(s + G2 * rest + k * (1 - G2)) - g[2]);
    // Never less than its own contrast on paper asks for; nor more, but for what the lift gives: words on a fill are still read.
    const lr = back[(R + 0.5) | 0], lg = back[(Gr + 0.5) | 0], lb = back[(B + 0.5) | 0], L = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb, own = light(plain[of(0.2126 * part[63 * 64 + r] + 0.7152 * part[63 * 64 + gr] + 0.0722 * part[63 * 64 + b])]);
    if (L < own) { const f = (own - L) / (1 - L); R = out(lr + f * (1 - lr)); Gr = out(lg + f * (1 - lg)); B = out(lb + f * (1 - lb)); }
    const cap = own > roof ? own : roof;
    if (L > cap) { const f = (cap - Lg) / (L - Lg); R = out(G0 + f * (lr - G0)); Gr = out(G1 + f * (lg - G1)); B = out(G2 + f * (lb - G2)); }
    t[i] = ((255 << 24) | (((B + 0.5) | 0) << 16) | (((Gr + 0.5) | 0) << 8) | ((R + 0.5) | 0)) >>> 0;
  }
  tables.set(ground, t);
  return t;
}
/** A colour out of the table, whatever its contrast. */
export function turned(colour, ground = GROUND) {
  if (!isHex(colour)) return colour;
  const v = table(ground)[at(...rgbOf(colour))];
  return hexOf([v & 255, (v >> 8) & 255, (v >> 16) & 255]);
}
/** The colour of a markup on this ground: its own if it can be seen there, else the one out of the table. */
export function onDark(colour, ground = GROUND) {
  if (!isHex(colour)) return colour;
  if (contrast(colour, ground) >= 3 || bright(rgbOf(ground)) > 0.18) return long(colour);          // on a light fill it is as easy or hard to read as it is on paper
  return turned(colour, ground);
}

const breath = () => new Promise(go => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); });
const grounds = new Map(), BAND = 16, INK = 0, PALE = 1, FILL = 2, idx = p => ((p >>> 6) & 0x3f000) | ((p >>> 4) & 0xfc0) | ((p >>> 2) & 63);
/** What each colour of the table is to what lies on it: PALE, paper or a pale fill; FILL, one so strong and light that dark words were read on it; else INK. */
function kindsOf(ground) {
  if (grounds.has(ground)) return grounds.get(ground);
  const t = table(ground), k = new Uint8Array(t.length), Lg = bright(rgbOf(ground)), l = Float64Array.from({ length: 256 }, (_, i) => lin(i)), of = p => 0.2126 * l[p & 255] + 0.7152 * l[(p >> 8) & 255] + 0.0722 * l[(p >> 16) & 255];
  for (let i = 0; i < k.length; i++) {
    const r = Math.round((i & 63) * 255 / 63), g = Math.round(((i >> 6) & 63) * 255 / 63), b = Math.round((i >> 12) * 255 / 63), L = 0.2126 * l[r] + 0.7152 * l[g] + 0.0722 * l[b], to = of(t[i]);
    if (Math.max(r, g, b) - Math.min(r, g, b) > 100 && L > 0.2 && to <= L && to + 0.05 > 2.8 * (Lg + 0.05)) k[i] = FILL; else if (Math.min(r, g, b) >= 200) k[i] = PALE;          // not less: half a dot of blue on yellow is a light grey
  }
  grounds.set(ground, k);
  return k;
}
/** Lays the table over some of the dots of a picture. Most of a sheet is long runs of paper. */
export function layer(ground = GROUND) {
  const t = table(ground);
  return (px, from, end) => { let last = 0, to = 0; for (let i = from; i < end; i++) { const p = px[i]; if (p !== last) { last = p; to = t[idx(p)]; } px[i] = to; } };
}
/**
 * What lies on a strong light fill: the red words of a yellow note, a black number on a cyan duct. On the fill's dark colour red or blue would
 * be as light as the fill itself and be gone, so here everything keeps its own colour and only gets darker with the fill, as if less light fell on it.
 * On a fill is what has nothing but the fill all round it. A piece of ink that reaches the paper anywhere, such as the frame of the note or a line
 * that goes on over its edge, is of the paper as a whole, so no line and no letter changes colour half way.
 * Null if there is none, false if it was given up; else a function that colours some rows, and has `lay` do what is not on a fill. Rows from the top on.
 */
export async function onFills(ctx, w, h, ground, late) {
  const t = table(ground), kind = kindsOf(ground), seen = new Map(), bands = Math.ceil(h / BAND), x0 = new Int32Array(bands).fill(w), x1 = new Int32Array(bands), strips = async fn => { for (let y = 0; y < h; y += 256) { await breath(); if (late && late()) return false; const rows = Math.min(256, h - y); fn(new Uint32Array(ctx.getImageData(0, y, w, rows).data.buffer), y, rows); } return true; };
  // The colours that lie there as a surface: five dots in a row and more, with the same above and below.
  if (!await strips((px, y, rows) => {
    for (let r = 1; r < rows - 1; r += 3) {
      const at = r * w; let last = px[at], from = 0;
      for (let x = 1; x <= w; x++) {
        const p = x < w ? px[at + x] : -1; if (p === last) continue;
        if (x - from > 4 && kind[idx(last)] === FILL) { const mid = at + ((x + from) >> 1); if (px[mid - w] === last && px[mid + w] === last) { seen.set(last, (seen.get(last) || 0) + x - from); const b = Math.floor((y + r) / BAND); if (from < x0[b]) x0[b] = from; if (x > x1[b]) x1[b] = x; } }
        last = p; from = x;
      }
    }
  })) return false;
  const fills = [...seen].filter(([, n]) => n > 40).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([p]) => p); if (!fills.length) return null;
  // For every band of rows between which columns to look: as far as there is a fill in it or in the two above and below, a little on, and to the rim if it is near: a letter may be cut by it.
  const span = b => { let l = w, r = 0; for (let n = Math.max(0, b - 2); n <= Math.min(bands - 1, b + 2); n++) if (x1[n]) { l = Math.min(l, x0[n] - 24); r = Math.max(r, x1[n] + 24); } return r > l ? [l < 200 ? 0 : l, r > w - 200 ? w : r] : [0, 0]; }, ink = pieces(w, h, span, kind, fills);
  if (!await strips(ink.read)) return false;
  // How each fill dims its own light, part by part: at the fill's own colour just what the table has for it.
  const l = Float64Array.from({ length: 256 }, (_, i) => lin(i)), parts = p => [p & 255, (p >> 8) & 255, (p >> 16) & 255], dims = fills.map(p => { const c = parts(p), to = parts(t[idx(p)]), k = lum(to.map(v => l[v])) / lum(c.map(v => l[v])); return c.map((v, i) => { const off = l[to[i]] - k * l[v]; return Uint8Array.from({ length: 256 }, (_, j) => enc(Math.max(0, Math.min(1, k * l[j] + off)))); }); });
  const { runs, m, on } = ink.done(); let next = 0;
  return (px, y, rows, lay) => {
    let i = 0; const base = y * w, end = base + rows * w;
    for (; next < m && runs[next * 3] < end; next++) {
      const f = on(runs[next * 3 + 2]); if (f < 0) continue;
      const from = runs[next * 3] - base, to = from + runs[next * 3 + 1], [R, G, B] = dims[f]; lay(px, i, from); i = to;
      for (let j = from; j < to; j++) { const p = px[j]; px[j] = ((255 << 24) | (B[(p >> 16) & 255] << 16) | (G[(p >> 8) & 255] << 8) | R[p & 255]) >>> 0; }
    }
    lay(px, i, px.length);
  };
}
/**
 * The pieces of ink that hang together, found row by row, in each band of rows between the columns `span` gives for it. `read` takes the rows from the top on; `done` gives the runs of ink, three numbers each (where, how long, of which piece), and
 * `on`, on which fill a piece lies, or -1.
 */
function pieces(w, h, span, kind, fills) {
  const PAPER = -1, END = -99, OUT = -98, more = (a, n) => { const b = new Int32Array(Math.max(n, a.length * 2)); b.set(a); return b; };          // END: the end of the picture says nothing. OUT: what goes on to the side, where there is no fill, is not on one
  // -2 and less: a fill, or what differs from one by a hair, such as a line under a note that lets a little of it through. Else 0, ink.
  const code = new Map(), codeOf = p => { let c = code.get(p); if (c === undefined) { const i = fills.findIndex(f => Math.abs((f & 255) - (p & 255)) < 14 && Math.abs(((f >> 8) & 255) - ((p >> 8) & 255)) < 14 && Math.abs(((f >> 16) & 255) - ((p >> 16) & 255)) < 14); code.set(p, c = i < 0 ? 0 : -2 - i); } return c; };
  let above = new Int32Array(w).fill(END), row = new Int32Array(w), n = 1, m = 0, x0 = 0, x1 = w;
  let of = new Int32Array(4096), paper = new Int32Array(4096), fill = new Int32Array(4096), which = new Int32Array(4096), rim = new Int32Array(4096), runs = new Int32Array(12288);
  const root = i => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; };
  const read = (px, y, rows) => {
    for (let r = 0; r < rows; r++) {
      if ((y + r) % BAND === 0) { const [l, e] = span((y + r) / BAND); if (y + r) { above.fill(0, l, Math.min(e, Math.max(l, x0))); above.fill(0, Math.max(l, Math.min(e, x1)), e); } x0 = l; x1 = e; }          // what lies over the new columns is not known: 0
      if (x1 <= x0) continue;
      const W = x1 - x0;
      if (n + W >= of.length) { of = more(of, n + W + 1); paper = more(paper, n + W + 1); fill = more(fill, n + W + 1); which = more(which, n + W + 1); rim = more(rim, n + W + 1); }
      if ((m + W) * 3 >= runs.length) runs = more(runs, (m + W) * 3 + 3);
      const A = above, R = row, O = of, P = paper, F = fill, C = which, E = rim, Q = runs, at = r * w; let last = -1, what = PAPER, left = x0 ? OUT : END, start = 0, id = n, k = m;
      const up = i => { while (O[i] !== i) i = O[i] = O[O[i]]; return i; };
      for (let x = x0; x < x1; x++) {
        const p = px[at + x]; let a = A[x];
        if (p !== last) { last = p; const c = kind[idx(p)]; what = c === FILL ? codeOf(p) : c === PALE && ((p & 0xf0f0f0) === 0xf0f0f0 || px[at + x + 1] === p) ? PAPER : 0; }          // a pale dot by itself is the edge of a letter, drawn in three colours
        if (what) {          // paper or a fill
          if (left > 0) { if (what === PAPER) P[left]++; else { F[left]++; C[left] = -2 - what; } Q[k * 3] = at + x + y * w - (x - start); Q[k * 3 + 1] = x - start; Q[k * 3 + 2] = left; k++; }
          if (a > 0) { a = up(a); if (what === PAPER) P[a]++; else { F[a]++; C[a] = -2 - what; } }
          left = R[x] = what; continue;
        }
        if (a > 0) a = up(a);
        if (left > 0) {
          if (a > 0 && a !== left && (left = up(left)) !== a) { const b = a < left ? left : a; left = a < left ? a : left; O[b] = left; P[left] += P[b]; F[left] += F[b]; E[left] += E[b]; if (F[b]) C[left] = C[b]; }
        } else {
          const before = left; start = x; if (a > 0) left = a; else { left = id++; O[left] = left; }
          if (before === PAPER) P[left]++; else if (before === END) E[left]++; else if (before === OUT) P[left] += 1e5; else { F[left]++; C[left] = -2 - before; }
        }
        if (a === PAPER) P[left]++; else if (a === END) E[left]++; else if (a < 0) { F[left]++; C[left] = -2 - a; }
        R[x] = left;
      }
      if (left > 0) { if (x1 < w) P[left] += 1e5; else E[left]++; Q[k * 3] = at + start + y * w; Q[k * 3 + 1] = x1 - start; Q[k * 3 + 2] = left; k++; }
      n = id; m = k; above = R; row = A;
    }
  };
  // It lies on a fill if nothing of it is at the paper. A hair is let by: half a dot at the corner of a letter. What is cut by the end of the
  // picture more than it touches a fill is a ground itself, say a grey room with a note in it, seen close by.
  const done = () => ({ runs, m, on: i => { i = root(i); return fill[i] && paper[i] <= fill[i] * 0.03 && rim[i] <= fill[i] ? which[i] : -1; } });
  return { read, done };
}
/** Between which columns a shape without dents lies in row `y`: `pts` are its corners in turn. */
function rowOf(pts, y) {
  let l = Infinity, r = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    if ((p.y <= y) === (q.y <= y)) continue;
    const x = p.x + (y - p.y) / (q.y - p.y) * (q.x - p.x);
    if (x < l) l = x; if (x > r) r = x;
  }
  return [l, r];
}
/** A photo from points of the page to dots of a picture of it. */
export const placed = (r, k, dx = 0, dy = 0) => ({ x: r.x * k + dx, y: r.y * k + dy, w: r.w * k, h: r.h * k, ...(r.pts && { pts: r.pts.map(p => ({ x: p.x * k + dx, y: p.y * k + dy })) }) });
/** Lay the table over a picture, strip by strip with a pause between. `keep`: places that stay as they are, in pixels: boxes, or in one the shape with the corners `pts`. False if it was given up because `late()` said so. */
export async function darken(canvas, { ground = GROUND, keep = [], late } = {}) {
  const { width: w, height: h } = canvas, ctx = canvas.getContext('2d'), lay = layer(ground);
  const stay = keep.map(k => { const x0 = Math.max(0, Math.round(k.x)), y0 = Math.max(0, Math.round(k.y)); return { pts: k.pts, x0, y0, x1: Math.min(w, Math.round(k.x + k.w)), y1: Math.min(h, Math.round(k.y + k.h)) }; }).filter(k => k.x1 > k.x0 && k.y1 > k.y0);
  const words = await onFills(ctx, w, h, ground, late); if (words === false) return false;
  for (let y = 0; y < h; y += 256) {
    if (y) await breath();
    if (late && late()) return false;
    const rows = Math.min(256, h - y), img = ctx.getImageData(0, y, w, rows), px = new Uint32Array(img.data.buffer), saved = [];
    for (const k of stay) for (let r = Math.max(k.y0, y); r < Math.min(k.y1, y + rows); r++) {
      const [l, e] = k.pts ? rowOf(k.pts, r + 0.5) : [k.x0, k.x1], x0 = Math.max(k.x0, Math.round(l)), x1 = Math.min(k.x1, Math.round(e)), at = (r - y) * w;
      if (x1 > x0) saved.push([at + x0, px.slice(at + x0, at + x1)]);
    }
    if (words) words(px, y, rows, lay); else lay(px, 0, px.length);
    for (const [i, cut] of saved) px.set(cut, i);
    ctx.putImageData(img, 0, y);
  }
  return true;
}

/**
 * Where the photos on a page are, in points of the page: { x, y, w, h } and, if one does not fill its box, the corners `pts` of its shape.
 * Pieces that lie edge to edge count as one (drivers cut photos into bands); one of less than 0.4 % of the sheet is none. What is a photo is
 * judged by what is in it (isPhoto): a scan or a plan put in as a picture goes dark with the rest. `canvas`: the whole sheet as drawn,
 * before any of this. pdf.js has noted where the pictures are.
 */
export function photosOn(page, canvas) {
  const list = page.imageCoordinates, { width: w, height: h } = canvas, { width: W, height: H } = page.getViewport({ scale: 1 });
  if (!list || !list.length) return [];
  const boxes = [], near = 0.002, hair = 1 / 4096;          // they are noted that coarsely: rather a hair less than a rim of white round a photo
  for (let i = 0; i + 5 < list.length; i += 6) {
    const [ax, ay, bx, by, cx, cy] = list.subarray(i, i + 6), pts = [{ x: ax, y: ay }, { x: bx, y: by }, { x: bx + cx - ax, y: by + cy - ay }, { x: cx, y: cy }], xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const b = { x0: Math.max(0, Math.min(...xs)), y0: Math.max(0, Math.min(...ys)), x1: Math.min(1, Math.max(...xs)), y1: Math.min(1, Math.max(...ys)) };
    if (pts.some(p => Math.min(Math.abs(p.x - b.x0), Math.abs(p.x - b.x1)) > 0.004 || Math.min(Math.abs(p.y - b.y0), Math.abs(p.y - b.y1)) > 0.004)) b.pts = pts;          // it lies askew
    if (b.x1 > b.x0 && b.y1 > b.y0) boxes.push(b);
  }
  boxes.sort((a, b) => a.x0 - b.x0);
  // Pieces of one picture lie edge to edge and go equally far to both sides. What only overlaps is another picture, on it or under it.
  const like = (a, b) => Math.abs(a - b) < near, bands = (a, b) => b.y0 <= a.y1 + near && b.y1 >= a.y0 - near && (a.pts && b.pts ? true : (like(a.x0, b.x0) && like(a.x1, b.x1)) || (like(a.y0, b.y0) && like(a.y1, b.y1)));
  const of = boxes.map((_, i) => i), root = i => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; };
  if (boxes.length < 6000) for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j].x0 <= boxes[i].x1 + near; j++) if (bands(boxes[i], boxes[j])) of[root(j)] = root(i);
  const groups = new Map();
  boxes.forEach((b, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(b); });
  const out = [], area = b => (b.x1 - b.x0) * (b.y1 - b.y0);
  const sets = [...groups.values()];
  for (const g of sets) {
    const all = { x0: Math.min(...g.map(b => b.x0)), y0: Math.min(...g.map(b => b.y0)), x1: Math.max(...g.map(b => b.x1)), y1: Math.max(...g.map(b => b.y1)) }, sum = g.reduce((s, b) => s + area(b), 0);
    if (Math.min(sum, area(all)) < 0.004) continue;
    const askew = g.every(b => b.pts), solid = !g.some(b => b.pts) && sum > area(all) * 0.95, parts = solid ? [all] : g;
    if (!solid && !askew && g.length > 1) { sets.push(...g.map(b => [b])); continue; }          // bands of one photo fill their box; these are pictures of their own
    const x = Math.floor(all.x0 * w), y = Math.floor(all.y0 * h), bw = Math.min(w - x, Math.max(1, Math.round((all.x1 - all.x0) * w))), bh = Math.min(h - y, Math.max(1, Math.round((all.y1 - all.y0) * h)));
    if (bw * bh < 400) continue;          // on a small picture of the sheet there is nothing to judge by
    const px = new Uint32Array(canvas.getContext('2d').getImageData(x, y, bw, bh).data.buffer), corners = b => (b.pts || [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]).map(p => ({ x: p.x * w - x, y: p.y * h - y }));
    let mask = null;          // which dots of the box belong to a picture
    if (!solid) { mask = new Uint8Array(bw * bh); for (const b of parts) { const pts = corners(b); for (let r = 0; r < bh; r++) { const [l, e] = rowOf(pts, r + 0.5); if (e > l) mask.fill(1, r * bw + Math.max(0, Math.round(l)), r * bw + Math.min(bw, Math.round(e))); } } }
    const seen = isPhoto(px, bw, bh, mask, area(all));
    if (!seen) continue;
    const inPoints = b => ({ x: (b.x0 + hair) * W, y: (b.y0 + hair) * H, w: (b.x1 - b.x0 - 2 * hair) * W, h: (b.y1 - b.y0 - 2 * hair) * H, ...(b.pts && { pts: b.pts.map(p => ({ x: p.x * W, y: p.y * H })) }) });
    if (parts.length > 1 || parts[0].pts || !(seen.rim || seen.pts)) { out.push(...parts.map(inPoints)); continue; }
    // White round it is not of the photo: a frame, or the corners of one that lies askew in its picture.
    const b = seen.box, put = v => ({ x: (v.x + x) / w * W, y: (v.y + y) / h * H }), p = put({ x: b.x0, y: b.y0 }), q = put({ x: b.x1, y: b.y1 });
    out.push({ x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y, ...(seen.pts && { pts: seen.pts.map(put) }) });
  }
  return out;
}

const paperish = p => (p & 255) > 243 && ((p >> 8) & 255) > 243 && ((p >> 16) & 255) > 243;
/**
 * Is a picture a photo, or a drawing on paper? `share`: how much of the sheet it takes. Null, or { box: where it is without the white round
 * it, rim: is there any, pts: its corners if it lies askew in there }.
 * Paper is the one light tone that much of the picture has: white, or the grey or yellow of a scan. A drawing is thin lines on it, so
 * next to nearly every dot there is paper. In a photo there is not, over a third of it or more, and what is there has many tones; a
 * logo or a coloured plan has flat fills of a few. A picture that is dark already stays as well: it would come out as a light patch.
 */
function isPhoto(px, w, h, mask, share) {
  const rowWhite = (y, x0, x1) => { let other = 0; for (let x = x0, i = y * w + x0; x < x1; x++, i++) if ((!mask || mask[i]) && !paperish(px[i]) && ++other > (x1 - x0) * 0.004) return false; return true; };
  const colWhite = (x, y0, y1) => { let other = 0; for (let y = y0, i = y0 * w + x; y < y1; y++, i += w) if ((!mask || mask[i]) && !paperish(px[i]) && ++other > (y1 - y0) * 0.004) return false; return true; };
  const b = { x0: 0, y0: 0, x1: w, y1: h };
  while (b.y0 < b.y1 && rowWhite(b.y0, 0, w)) b.y0++;
  while (b.y1 > b.y0 && rowWhite(b.y1 - 1, 0, w)) b.y1--;
  while (b.x0 < b.x1 && colWhite(b.x0, b.y0, b.y1)) b.x0++;
  while (b.x1 > b.x0 && colWhite(b.x1 - 1, b.y0, b.y1)) b.x1--;
  const rim = b.x0 > 1 || b.y0 > 1 || b.x1 < w - 1 || b.y1 < h - 1, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  if (bw * bh < w * h * 0.1 || bw < 6 || bh < 6) return null;
  // Where in its last dot the photo ends: by how much less that takes from the white than the next one inwards. Seen five times as close a whole dot is a stripe.
  const dark = (x, y) => { const p = px[y * w + x]; return 765 - (p & 255) - ((p >> 8) & 255) - ((p >> 16) & 255); };
  const edge = (at, len) => { let a = 0, c = 0; for (let i = Math.floor(len * 0.1); i < len * 0.9; i++) { a += at(0, i); c += at(2, i); } return Math.min(1, Math.max(0, 1 - a / Math.max(1, c))) + 0.15; }, box = { ...b };
  if (b.x0) box.x0 += edge((d, i) => dark(b.x0 + d, b.y0 + i), bh); if (b.x1 < w) box.x1 -= edge((d, i) => dark(b.x1 - 1 - d, b.y0 + i), bh);
  if (b.y0) box.y0 += edge((d, i) => dark(b.x0 + i, b.y0 + d), bw); if (b.y1 < h) box.y1 -= edge((d, i) => dark(b.x0 + i, b.y1 - 1 - d), bw);
  // The tone of the paper.
  const step = Math.max(1, Math.floor(Math.sqrt(bw * bh / 24000))), tones = new Float64Array(34), sums = [0, 1, 2].map(() => new Float64Array(34));
  let n = 0;
  for (let y = b.y0; y < b.y1; y += step) for (let x = b.x0; x < b.x1; x += step) {
    const i = y * w + x; if (mask && !mask[i]) continue;
    n++;
    const p = px[i], r = p & 255, g = (p >> 8) & 255, l = (p >> 16) & 255, lo = Math.min(r, g, l), hi = Math.max(r, g, l);
    if (lo < 165 || hi - lo > 60) continue;
    const k = (r * 77 + g * 150 + l * 29) >> 11; tones[k]++; sums[0][k] += r; sums[1][k] += g; sums[2][k] += l;
  }
  if (!n) return null;
  let best = 31, most = 0; for (let k = 1; k < 32; k++) { const v = tones[k - 1] + tones[k] + tones[k + 1]; if (v >= most) { most = v; best = k; } }
  const mean = c => (sums[c][best - 1] + sums[c][best] + sums[c][best + 1]) / most, [pr, pg, pb] = most > n * 0.08 ? [0, 1, 2].map(c => mean(c) - 26) : [229, 229, 229];
  const paper = p => (p & 255) >= pr && ((p >> 8) & 255) >= pg && ((p >> 16) & 255) >= pb;
  // What has no paper within two dots, and what tones it has.
  const bins = new Map(); let deep = 0, rough = 0, night = 0, light = 0;
  for (let y = b.y0; y < b.y1; y += step) for (let x = b.x0; x < b.x1; x += step) {
    const i = y * w + x; if (mask && !mask[i]) continue;
    if (paper(px[i])) { light++; continue; }
    if (((px[i] & 255) * 77 + ((px[i] >> 8) & 255) * 150 + ((px[i] >> 16) & 255) * 29) >> 8 < 60) night++;
    let lo = 255, hi = 0, by = false;
    for (let v = Math.max(b.y0, y - 2); v <= Math.min(b.y1 - 1, y + 2) && !by; v++) for (let u = Math.max(b.x0, x - 2); u <= Math.min(b.x1 - 1, x + 2); u++) { const j = v * w + u, p = px[j]; if (mask && !mask[j]) continue; if (paper(p)) { by = true; break; } const g = ((p & 255) * 77 + ((p >> 8) & 255) * 150 + ((p >> 16) & 255) * 29) >> 8; if (g < lo) lo = g; if (g > hi) hi = g; }
    if (by) continue;
    deep++; if (hi - lo > 4) rough++;
    const p = px[i], key = ((p >> 3) & 31) | ((p >> 6) & 0x3e0) | ((p >> 9) & 0x7c00); bins.set(key, (bins.get(key) || 0) + 1);
  }
  let H = 0; for (const v of bins.values()) H -= v / deep * Math.log(v / deep);
  // A thing before a plain wall: there is much paper, but the thing has more tones than the ink of any drawing.
  const many = Math.exp(H), photo = ((deep > n * 0.33 && (many > 16 || (many > 6 && rough > deep * 0.7))) || (deep > n * 0.08 && many > 45 && rough > deep * 0.7)) && !(share > 0.6 && light > n * 0.45);
  if (!photo && night < n * 0.6) return null;
  // Askew in a white box: the shape round all that is not white, if there is hardly any white in it.
  const ends = [];
  for (let y = b.y0; y < b.y1; y++) { let l = b.x0, r = b.x1 - 1; const at = y * w; while (l <= r && ((mask && !mask[at + l]) || paperish(px[at + l]))) l++; while (r > l && ((mask && !mask[at + r]) || paperish(px[at + r]))) r--; if (l <= r) ends.push({ x: l, y }, { x: r + 1, y }, { x: l, y: y + 1 }, { x: r + 1, y: y + 1 }); }
  const pts = hull(ends); let size = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; size += p.x * q.y - q.x * p.y; }); size = Math.abs(size) / 2;
  if (size > bw * bh * 0.985) return { box, rim, pts: null };
  let inside = 0, empty = 0; for (let y = b.y0; y < b.y1; y += step) { const [l, r] = rowOf(pts, y + 0.5); for (let x = Math.ceil(l + 1); x < r - 1; x += step) { inside++; if (paperish(px[y * w + x])) empty++; } }
  return { box, rim, pts: empty < inside * 0.04 ? less(pts) : null };
}
/** The shape without dents round some points, its corners in turn. */
function hull(pts) {
  pts = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const half = list => { const o = []; for (const p of list) { while (o.length > 1 && (o[o.length - 1].x - o[o.length - 2].x) * (p.y - o[o.length - 2].y) - (o[o.length - 1].y - o[o.length - 2].y) * (p.x - o[o.length - 2].x) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(pts), ...half(pts.reverse())];
}
/** The same shape a dot smaller all round: its outermost dots are half white. */
function less(pts) {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return pts.map(p => { const d = Math.hypot(p.x - cx, p.y - cy), k = d > 4 ? 1 - 1.5 / d : 1; return { x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k }; });
}

const white = c => isHex(c) && rgbOf(c).every(v => v >= 250);
function boxOf(it) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of it.d) for (let i = 1; i + 1 < c.length; i += 2) { x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); }
  return { x0, y0, x1, y1 };
}
const within = (a, b) => a.x0 >= b.x0 - 0.5 && a.y0 >= b.y0 - 0.5 && a.x1 <= b.x1 + 0.5 && a.y1 <= b.y1 + 0.5;
/**
 * The items of one part of a markup in the colours for a dark sheet. What lies on a solid fill of its own is judged against that, all else
 * against the sheet. White that covers, or stands round something to part it from the lines below, becomes the ground.
 */
export function dressed(part, ground = GROUND) {
  const fills = [];
  const under = b => { for (let i = fills.length - 1; i >= 0; i--) if (within(b, fills[i].box)) return fills[i].colour; return ground; };
  return part.items.map(it => {
    const blend = it.blend === 'multiply' ? 'screen' : it.blend;
    if (it.t === 'text') { const l = it.lines[0]; return { ...it, color: onDark(it.color, l ? under({ x0: l.x, x1: l.x, y0: l.y, y1: l.y }) : ground) }; }
    if (it.t !== 'path') return { ...it, blend, tint: it.tint && onDark(it.tint, ground) };
    const box = it.fill || fills.length ? boxOf(it) : null, below = box ? under(box) : ground;
    const fill = it.fill && (white(it.fill) ? ground : onDark(it.fill, below)), stroke = it.stroke && (white(it.stroke) ? (it.fill && !white(it.fill) ? it.stroke : ground) : onDark(it.stroke, below));
    if (it.fill && it.opacity >= 0.6) fills.push({ box, colour: fill });
    return { ...it, blend, fill, stroke };
  });
}

// ---- symbols that are pictures ----
const kinds = new Map();         // asset id → what it is, or the promise of it
/** 'ink': lines without colour, to be turned light; 'mixed': in colour, with black in it; 'own': stays as it is, a photo or in colour. */
export function kindOf(a, then) {
  if (!a || a.kind !== 'img' || !a.alpha) return 'own';
  const k = kinds.get(a.id);
  if (typeof k === 'string') return k;
  const p = k || judge(a).catch(() => 'own').then(is => { kinds.set(a.id, is); return is; });
  if (!k) kinds.set(a.id, p);
  if (then) p.then(then);
  return null;
}
async function judge(a) {
  const pic = await createImageBitmap(new Blob([a.bytes], { type: a.mime })), f = Math.min(1, 200 / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(pic.width * f)); c.height = Math.max(1, Math.round(pic.height * f));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(pic, 0, 0, c.width, c.height); pic.close();
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  c.width = c.height = 0;
  let ink = 0, colour = 0, black = 0, middle = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 90) continue;
    const hi = Math.max(data[i], data[i + 1], data[i + 2]), lo = Math.min(data[i], data[i + 1], data[i + 2]);
    ink++;
    if (hi - lo > 36) colour++; else if (hi < 90) black++; else if (hi < 225) middle++;
  }
  if (!ink) return 'own';
  const full = ink > data.length / 4 * 0.9;
  if (colour < ink * 0.03) return full && middle > ink * 0.5 ? 'own' : 'ink';          // a photo without colour is all middle greys
  return !full && black > ink * 0.08 ? 'mixed' : 'own';
}

// ---- the switch ----
export function initDark(app) {
  const { h } = app.ui, root = document.documentElement;
  let on = !!app.prefs.darkSheet, turn = 0;
  const paint = () => { if (on) root.dataset.sheet = 'dark'; else delete root.dataset.sheet; root.style.setProperty('--ground', GROUND); for (const [k, c] of Object.entries(CHANGED)) root.style.setProperty(`--${k}`, on ? turned(c) : c); };          // --here, --there: for the keys to What changed

  async function choose(want) {
    if (!!want === on) return;
    on = !!want;
    app.prefs.darkSheet = on;
    app.savePrefs();
    const mine = ++turn;
    await app.viewer.setDark(on);          // the sheet first, so that all of it turns at one moment
    if (mine !== turn) return;
    paint();
    if (app.doc) app.renderAll();
    if (app.editing) app.editorReposition();
    app.emit('look');
    smallAgain();
  }

  /** A small picture of a page has just been drawn into `canvas`: dark like the sheet. */
  async function small(canvas, page) {
    if (!on) return;
    const { width: W } = page.getViewport({ scale: 1 }), k = canvas.width / W;
    await darken(canvas, { keep: (app.viewer.photosOf(page) || photosOn(page, canvas)).map(p => placed(p, k)) });
  }
  /** The list of the sheets is open: its small pictures once more. */
  async function smallAgain() {
    const mine = turn, d = app.doc;
    for (const canvas of document.querySelectorAll('.page-tile[data-page] canvas')) {
      const i = Number(canvas.closest('.page-tile').dataset.page);
      if (canvas.width < 20 || !d) continue;          // not drawn yet: it comes as the sheet is now
      try {
        const page = await d.pdf.getPage(i + 1);
        if (mine !== turn || app.doc !== d) return;
        if (!(await app.hasFields(d.pdf, i)) && app.viewer.copySmall(page, canvas)) continue;
        const c = h('canvas', { width: canvas.width, height: canvas.height });
        await app.revu.prepare(d.pdf, i);
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: page.getViewport({ scale: c.width / page.getViewport({ scale: 1 }).width }), recordImages: true, ...app.viewer.options(d.pdf) }).promise;
        await small(c, page);
        if (mine === turn) canvas.getContext('2d').drawImage(c, 0, 0);
        c.width = c.height = 0;
        app.viewer.letGo(page);
      } catch { /* closed in the meantime */ }
    }
  }

  app.darkSheet = {
    get on() { return on; },
    choose, small,
    flip: () => choose(!on),
    /** The colour the words of a text markup are drawn in, for the field they are typed in. */
    words(m) { const own = m.textColor || m.color; if (!on) return own; for (const p of app.shapesOf(m).parts) { const t = dressed(p).find(it => it.t === 'text'); if (t) return t.color; } return onDark(own); },
  };
  paint();
  app.viewer.setDark(on);

  app.ui.addSetting({ order: 6, build() {
    const box = h('input', { type: 'checkbox', id: 'set-dark-sheet', checked: on });
    box.addEventListener('change', () => choose(box.checked));
    return h('label', { class: 'switch', for: 'set-dark-sheet' }, box, h('span', {}, 'Dark drawing: light lines on a dark sheet. What you export or print stays white paper.'));
  } });
  app.ui.addMore('files', {
    order: 36, icon: 'dark', title: 'Dark drawing', text: () => `${on ? 'On' : 'Off'}. Light lines on a dark sheet. What you export or print stays white paper.`,
    onclick: () => { app.ui.closeSheet({ soft: true }); choose(!on); }, toggle: true, checked: () => on,
    menu: 'view', part: 4, menuOrder: 20, onmenu: () => choose(!on),
  });
}
