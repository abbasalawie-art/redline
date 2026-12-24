// What becomes of the overlays of a drawing when it has other pages than before: a newer copy of it is opened, its markups go on to a new revision, a
// backup brings one. A sheet that is the same keeps its overlay where it lay; one that has changed keeps it too, with a note that it has to be lined up
// again (`check` at its place); of one that has gone the overlay stays in the list. And how two sets of overlays of one drawing become one.
//
// "The same" is what a sheet draws, not how its file is written: other programs pack the streams anew, number the objects anew, put q and Q round the whole.
import { times, invert, matrixOf } from './overlay-fit.js';
import { rewrite, viewOf, unitOf } from './overlay-pdf.js';
import { shownBox } from './foreign.js';

const SPACE = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) SPACE[c] = 1;
const PICTURE = 16e6;             // pixels: a larger picture is compared as it is packed, without unpacking it
const PATIENCE = 10000;           // ms for finding sheets that are not where they were
const SAMPLE = 400;               // so many of its strokes stand for a sheet when it is compared with many others

/** Two sums of what goes through, one after the other. */
const sum = () => { let x = 0x811c9dc5, y = 7, n = 0; const one = c => { x = Math.imul(x ^ c, 16777619); y = (Math.imul(y, 31) + c) | 0; n++; }; return { one, all: b => { for (let i = 0; i < b.length; i++) one(b[i]); }, text: t => { for (let i = 0; i < t.length; i++) one(t.charCodeAt(i)); }, get value() { return `${n}.${x >>> 0}.${y >>> 0}`; }, get number() { return (x >>> 0) * 2097152 + ((y >>> 0) & 2097151); } }; };
const unpacked = (L, s) => (s instanceof L.PDFRawStream ? L.decodePDFRawStream(s).decode() : s && s.getUnencodedContents ? s.getUnencodedContents() : new Uint8Array(0));
/** The content of a page or a form in one piece. */
function contentOf(L, ctx, c) {
  const list = (c instanceof L.PDFArray ? c.asArray().map(r => ctx.lookup(r)) : [c]).map(s => unpacked(L, s)), out = new Uint8Array(list.reduce((n, b) => n + b.length + 1, 0));
  let at = 0;
  for (const b of list) { out.set(b, at); at += b.length; out[at++] = 10; }
  return out;
}
/** Into a sum: a run of spaces as one, without the q and Q round the whole. Gives the names of the pictures and forms it draws. */
function take(s, b) {
  const names = new Set();
  let i = 0, n = b.length, gap = false;
  for (;;) { while (i < n && SPACE[b[i]]) i++; if (b[i] !== 113 || (i + 1 < n && !SPACE[b[i + 1]])) break; i++; }
  for (;;) { while (n > i && SPACE[b[n - 1]]) n--; if (n <= i || b[n - 1] !== 81 || (n - 1 > i && !SPACE[b[n - 2]])) break; n--; }
  for (; i < n; i++) {
    const c = b[i];
    if (SPACE[c]) { gap = true; continue; }
    if (gap) { s.one(32); gap = false; }
    s.one(c);
    if (c !== 111 || b[i - 1] !== 68 || !SPACE[b[i - 2]] || (i + 1 < n && !SPACE[b[i + 1]])) continue;          // "/Name Do"
    let to = i - 2; while (to > 0 && SPACE[b[to]]) to--;
    let from = to; while (from > 0 && b[from] !== 47 && !SPACE[b[from]]) from--;
    if (b[from] === 47) names.add(String.fromCharCode(...b.subarray(from + 1, to + 1)));
  }
  return names;
}
/** What the pages of a PDF draw, each as a short sum. */
function reader(L, pdf) {
  const N = L.PDFName.of, ctx = pdf.context, pages = pdf.getPages(), had = new Map(), forms = new Map();
  const drawn = (b, res, deep) => { const s = sum(), list = res && res.lookup(N('XObject')); for (const name of take(s, b)) { const o = list instanceof L.PDFDict ? list.lookup(L.PDFName.of(name.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))))) : null; s.text(o && o.dict && deep < 12 ? `${name} ${of(o, res, deep)}` : name); } return s.value; };
  function of(o, res, deep) {
    if (forms.has(o)) return forms.get(o);
    forms.set(o, 'itself');
    const d = o.dict, nums = k => { const v = d.lookup(N(k)); return v instanceof L.PDFArray ? v.asArray().map(x => { const n = ctx.lookup(x); return n && n.asNumber ? Math.round(n.asNumber() * 1000) : 0; }).join() : ''; }, num = k => { const v = d.lookup(N(k)); return v && v.asNumber ? v.asNumber() : 0; };
    let value;
    if (d.lookup(N('Subtype')) === N('Form')) { const own = d.lookup(N('Resources')); value = `${nums('Matrix')} ${nums('BBox')} ${drawn(contentOf(L, ctx, o), own instanceof L.PDFDict ? own : res, deep + 1)}`; } else {
      const s = sum(), w = num('Width'), h = num('Height');
      let b = o.contents || new Uint8Array(0);
      if (w * h <= PICTURE) try { b = unpacked(L, o); } catch { /* a photo, or a fax: as it is packed */ }
      s.all(b); value = `${w} ${h} ${s.value}`;
    }
    forms.set(o, value);
    return value;
  }
  const content = i => contentOf(L, ctx, pages[i].node.Contents());
  return {
    n: pages.length,
    sum(i) { if (!had.has(i)) { let v; try { v = drawn(content(i), pages[i].node.Resources(), 0); } catch { v = null; } had.set(i, v); } return had.get(i); },
    /** Its strokes and words, each as a number: those with the smallest numbers, which are the same ones on two sheets that have them. */
    pieces(i) { const all = new Set(); try { const b = content(i); rewrite(b, (op, args, from, to) => { if (op !== 'q' && op !== 'Q') { const s = sum(); s.all(b.subarray(from, to)); all.add(s.number); } return null; }); } catch { /* it cannot be read */ } return [...all].sort((x, y) => x - y).slice(0, SAMPLE); },
    /** PDF space → the page as displayed, and its size there. */
    shape(i) { const p = pages[i], box = shownBox(p), k = unitOf(p), on = p.getRotation().angle % 180 !== 0; return { view: viewOf(p), w: (on ? box.height : box.width) * k, h: (on ? box.width : box.height) * k }; },
  };
}
/** How much of two sheets is the same, 0 to 1, from their `pieces`. */
function alike(a, b) { const in_ = new Set(b), both = new Set(a.filter(v => in_.has(v))), all = [...new Set([...a, ...b])].sort((x, y) => x - y).slice(0, SAMPLE); return all.length ? all.filter(v => both.has(v)).length / all.length : 0; }
const equal = (a, b, slack = 0.01) => a.every((v, i) => Math.abs(v - b[i]) <= slack);

/**
 * Where are these sheets of `was` in `now`? Gives a Map: sheet → { to, same, move, w, h }, `to` -1 if it has gone. `same`: it draws the same. `move`: from the
 * sheet as it was shown to how it is shown now, if it was turned or cropped. `hints`: sheet → where somebody has said it is.
 */
export async function matchSheets(L, was, now, want, { hints = null, pause = async () => {} } = {}) {
  const a = reader(L, was), b = reader(L, now), out = new Map(), until = Date.now() + PATIENCE, same = (i, j) => a.sum(i) !== null && a.sum(i) === b.sum(j);
  const put = (i, to, is) => {
    if (to < 0) return out.set(i, { to: -1, same: false, move: null });
    const p = a.shape(i), q = b.shape(to), moved = !equal(p.view, q.view);
    return out.set(i, { to, same: is, move: moved ? times(q.view, invert(p.view)) : null, w: q.w, h: q.h });
  };
  const all = [...want].filter(i => i >= 0 && i < a.n).sort((x, y) => x - y), rest = [];
  for (const i of all) if (hints && hints.has(i)) { await pause(); const to = hints.get(i); put(i, to, to >= 0 && same(i, to)); } else rest.push(i);
  // As many sheets as before, and each still under its number: nearly always, and then the others need not be looked at.
  if (a.n === b.n) { let still = true; for (const i of rest) { await pause(); if (!(still = still && same(i, i))) break; } if (still) for (const i of rest) put(i, i, true); }
  if (rest.every(i => out.has(i))) return out;

  // Some are not where they were. Every sheet that is the same shows where it has gone, and what has changed stands between two of those. Sheets that are the
  // same to the letter keep their order; with one of them more or less nobody can say which is which.
  const pair = new Map(), taken = new Set([...out.values()].map(m => m.to)), olds1 = new Map(), news1 = new Map(), twins = new Set();
  for (const [i, m] of out) if (m.to >= 0) pair.set(i, m.to);
  for (const [r, to, skip] of [[a, olds1, pair], [b, news1, taken]]) for (let i = 0; i < r.n && Date.now() < until; i++) if (!skip.has(i)) { await pause(); const v = r.sum(i); if (v !== null) to.set(v, [...(to.get(v) || []), i]); }
  for (const [v, list] of olds1) { const there = news1.get(v) || []; list.forEach((i, k) => { if (k < there.length) { pair.set(i, there[k]); taken.add(there[k]); if (list.length > 1 && list.length !== there.length) twins.add(i); } }); }
  for (const i of rest) if (pair.has(i)) put(i, pair.get(i), !twins.has(i));
  const lost = () => rest.filter(i => !out.has(i));
  if (!lost().length) return out;
  // What is left has changed, or gone. First the pairs that have most of their strokes in common, the closest ones before the others.
  const olds = [], news = [], like = [];
  for (let i = 0; i < a.n && Date.now() < until; i++) if (!pair.has(i)) { await pause(); olds.push([i, a.pieces(i)]); }
  for (let j = 0; j < b.n && Date.now() < until; j++) if (!taken.has(j)) { await pause(); news.push([j, b.pieces(j)]); }
  for (const [i, x] of olds) for (const [j, y] of news) { const n = alike(x, y); if (n >= 0.4) like.push([n, i, j]); }
  const near = new Map();
  for (const [, i, j] of like.sort((x, y) => y[0] - x[0])) if (!near.has(i) && !taken.has(j)) { near.set(i, j); taken.add(j); if (rest.includes(i)) put(i, j, false); }
  // Then by the place in the row, where as many stand between two known ones now as did before.
  const known = i => pair.get(i) ?? near.get(i);
  for (const i of lost()) {
    let p = i - 1, n = i + 1; while (p >= 0 && known(p) === undefined) p--; while (n < a.n && known(n) === undefined) n++;
    const from = p < 0 ? -1 : known(p), to = n < a.n ? known(n) : b.n, j = from + (i - p);
    if (to - from === n - p && !taken.has(j)) { put(i, j, false); taken.add(j); } else put(i, -1, false);
  }
  return out;
}

export const keysOf = over => ((over && over.layers) || []).map(l => l.key).filter(k => String(k).startsWith('over.'));
/** A layer as it is kept: without what is only so while it is on the screen. */
export const plain = l => { const { busy, fitting, lost, ...kept } = l; return JSON.parse(JSON.stringify(kept)); };
const copyOf = over => ({ ...JSON.parse(JSON.stringify({ ...over, layers: undefined })), layers: over.layers.map(plain) });
/** The sheets something lies on, and those of the set that lie over another. */
const sheetsOf = over => new Set(over.layers.flatMap(l => [...Object.keys(l.pages || {}), ...Object.keys(l.next || {}), ...(l.key === 'self' ? [...Object.values(l.pages || {}).map(at => at.page), ...Object.values(l.next || {})] : [])]).map(Number));

/** With every place marked `check`: why it has to be looked at. */
export function doubt(over, why = 'maybe') { const o = copyOf(over); for (const l of o.layers) for (const at of Object.values(l.pages || {})) at.check = at.check || why; return o; }

/**
 * The overlays of a drawing for other pages: `was` and `now` are its pages as pdf-lib has them. Gives { over, changed, gone }: a new set, the sheets by their
 * numbers now whose overlay has to be lined up again, and how many sheets with an overlay are not there any more.
 */
export async function follow(L, over, was, now, how = {}) {
  const map = await matchSheets(L, was, now, sheetsOf(over), how), o = copyOf(over), changed = new Set(), gone = new Set();
  for (const l of o.layers) {
    const pages = {}, next = {}, self = l.key === 'self', had = Object.keys(l.pages || {}).length;
    for (const [i, at] of Object.entries(l.pages || {})) {
      const on = map.get(Number(i)), from = self ? map.get(at.page) : null;
      if (!on || on.to < 0) { gone.add(Number(i)); continue; }
      if (self && (!from || from.to < 0)) { gone.add(at.page); continue; }
      const put = { ...at };
      if (on.move || (from && from.move)) {
        let m = matrixOf(at, at.w, at.h);
        if (on.move) { m = times(on.move, m); Object.assign(put, { W: on.w, H: on.h }); }
        if (from && from.move) { m = times(m, invert(from.move)); Object.assign(put, { w: from.w, h: from.h }); }
        for (const k of ['turn', 's', 'dx', 'dy']) delete put[k];
        put.m = m;
      }
      if (self) put.page = from.to;
      if (!on.same) put.check = 'sheet'; else if (from && !from.same) put.check = 'over';
      if (put.check) changed.add(on.to);
      pages[on.to] = put;
    }
    for (const [i, page] of Object.entries(l.next || {})) { const on = map.get(Number(i)), from = self ? map.get(page) : { to: page }; if (on && on.to >= 0 && from && from.to >= 0) next[on.to] = from.to; }
    l.pages = pages;
    if (Object.keys(next).length) l.next = next; else delete l.next;
    if (had && !Object.keys(pages).length) l.left = true;
  }
  return { over: o, changed: [...changed].sort((x, y) => x - y), gone: gone.size };
}

/**
 * Two sets of overlays of the same pages, from here and from a backup or another window, as one. Of what both have the newer counts. What only one of them
 * has stays, unless it was taken off in the other (`out`).
 */
export function merge(a, b) {
  if (!a || !Array.isArray(a.layers)) return b || null;
  if (!b || !Array.isArray(b.layers)) return a;
  const [n, o] = (b.at || 0) > (a.at || 0) ? [b, a] : [a, b], ids = new Set(n.layers.map(l => l.id)), off = new Set(n.out || []), old = new Map(o.layers.map(l => [l.id, l]));
  const layers = [...n.layers.map(l => { const x = old.get(l.id); return x && x.key === l.key ? { ...l, pages: { ...x.pages, ...l.pages } } : l; }), ...o.layers.filter(l => !ids.has(l.id) && !off.has(l.id))];
  const all = new Set(layers.map(l => l.id)), out = [...new Set([...(o.out || []), ...(n.out || [])])].filter(id => !all.has(id)).slice(-60);
  return copyOf({ ...n, cur: all.has(n.cur) ? n.cur : layers.length ? layers[0].id : null, layers, ...(out.length ? { out } : {}) });
}
