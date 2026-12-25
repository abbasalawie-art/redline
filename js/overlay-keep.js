// What becomes of the overlays of a drawing when it has other pages than before: a newer copy of it is opened, its markups go on to a new revision, a
// backup brings one. A sheet that is the same keeps its overlay where it lay; one that has changed keeps it too, with a note that it has to be lined up
// again (`check` at its place); of one that has gone the overlay stays in the list. And how two sets of overlays of one drawing become one.
//
// And there and back in a file: `forFile` gives what overlay-pdf.js puts into an exported PDF, with a note at each page of how it all lay; `inFile` reads it.
//
// "The same" is what a sheet draws, not how its file is written: other programs pack the streams anew, number the objects anew, put q and Q round the whole.
import { times, invert, matrixOf } from './overlay-fit.js';
import { rewrite, viewOf, unitOf, OVER_KEY } from './overlay-pdf.js';
import { shownBox } from './foreign.js';

const SPACE = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) SPACE[c] = 1;
const PICTURE = 16e6;             // pixels: a larger picture is compared as it is packed, without unpacking it
const PATIENCE = 10000;           // ms for finding sheets that are not where they were
const SAMPLE = 400;               // so many of its strokes stand for a sheet when it is compared with many others

/** Two sums of what goes through, one after the other: four bytes at a time, as pictures are large. */
function sum() {
  let x = 0x811c9dc5, y = 7, n = 0;
  return {
    all(b) {
      const words = b.length >> 2, w = new Uint32Array(b.byteOffset % 4 ? b.slice(0, words * 4).buffer : b.buffer, b.byteOffset % 4 ? 0 : b.byteOffset, words);
      let p = x, q = y;
      for (let i = 0; i < words; i++) { const v = w[i]; p = Math.imul(p ^ v, 16777619); p ^= p >>> 15; q = (Math.imul(q, 31) + v) | 0; }
      for (let i = words * 4; i < b.length; i++) { p = Math.imul(p ^ b[i], 16777619); q = (Math.imul(q, 31) + b[i]) | 0; }
      x = p; y = q; n += b.length;
    },
    text(t) { for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); x = Math.imul(x ^ c, 16777619); y = (Math.imul(y, 31) + c) | 0; } n += t.length; },
    get value() { return `${n}.${x >>> 0}.${y >>> 0}`; },
    get number() { return (x >>> 0) * 2097152 + ((y >>> 0) & 2097151); },
  };
}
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
  const names = new Set(), out = new Uint8Array(b.length);
  let i = 0, n = b.length, gap = false, k = 0;
  for (;;) { while (i < n && SPACE[b[i]]) i++; if (b[i] !== 113 || (i + 1 < n && !SPACE[b[i + 1]])) break; i++; }
  for (;;) { while (n > i && SPACE[b[n - 1]]) n--; if (n <= i || b[n - 1] !== 81 || (n - 1 > i && !SPACE[b[n - 2]])) break; n--; }
  for (; i < n; i++) {
    const c = b[i];
    if (SPACE[c]) { gap = true; continue; }
    if (gap) { out[k++] = 32; gap = false; }
    out[k++] = c;
    if (c !== 111 || b[i - 1] !== 68 || !SPACE[b[i - 2]] || (i + 1 < n && !SPACE[b[i + 1]])) continue;          // "/Name Do"
    let to = i - 2; while (to > 0 && SPACE[b[to]]) to--;
    let from = to; while (from > 0 && b[from] !== 47 && !SPACE[b[from]]) from--;
    if (b[from] === 47) names.add(String.fromCharCode(...b.subarray(from + 1, to + 1)));
  }
  s.all(out.subarray(0, k));
  return names;
}
/** What the pages of a PDF draw, each as a short sum. `packed`: its streams as they are packed, which is quick even
 * for hundreds of megabytes of lines; but another program may pack them anew. */
function reader(L, pdf, packed = false) {
  const N = L.PDFName.of, ctx = pdf.context, pages = pdf.getPages(), had = new Map(), forms = new Map();
  const called = (res, name) => { const list = res && res.lookup(N('XObject')); return list instanceof L.PDFDict ? list.lookup(L.PDFName.of(name.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))))) : null; };
  const drawn = (b, res, deep) => { const s = sum(); for (const name of take(s, b)) { const o = called(res, name); s.text(o && o.dict && deep < 12 ? `${name} ${of(o, res, deep)}` : name); } return s.value; };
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
  /** A page or a form and all that its resources have to draw with. */
  const asPacked = (s, c, res, deep) => {
    for (const x of c instanceof L.PDFArray ? c.asArray().map(r => ctx.lookup(r)) : [c]) s.all(x instanceof L.PDFRawStream ? x.contents : unpacked(L, x));
    const list = res && res.lookup(N('XObject'));
    if (list instanceof L.PDFDict) for (const [k, r] of list.entries().sort(([p], [q]) => (String(p) < String(q) ? -1 : 1))) {
      const o = ctx.lookup(r); if (!(o instanceof L.PDFRawStream)) continue;
      if (!forms.has(o)) { forms.set(o, 'itself'); const t = sum(), own = o.dict.lookup(N('Resources')); t.text(['Matrix', 'BBox', 'Width', 'Height'].map(n => String(o.dict.lookup(N(n)))).join()); if (deep < 12) asPacked(t, o, own instanceof L.PDFDict ? own : null, deep + 1); forms.set(o, t.value); }
      s.text(`${k} ${forms.get(o)}`);
    }
  };
  /** Its strokes and words in their order, each as a number. */
  const strokes = i => { const all = []; try { const b = content(i); rewrite(b, (op, args, from, to) => { if (op !== 'q' && op !== 'Q') { const s = sum(); s.all(b.subarray(from, to)); all.push(s.number); } return null; }); } catch { /* it cannot be read */ } return all; };
  return {
    n: pages.length,
    sum(i) { if (!had.has(i)) { let v; try { if (packed) { const s = sum(); asPacked(s, pages[i].node.Contents(), pages[i].node.Resources(), 0); v = s.value; } else v = drawn(content(i), pages[i].node.Resources(), 0); } catch { v = null; } had.set(i, v); } return had.get(i); },
    /** Its strokes and words, each as a number: those with the smallest numbers, which are the same ones on two sheets that have them. */
    pieces(i) { return [...new Set(strokes(i))].sort((x, y) => x - y).slice(0, SAMPLE); },
    strokes,
    /** The pictures and forms it draws, by name, each as a sum. */
    pictures(i) { const res = pages[i].node.Resources(); return new Map([...take(sum(), content(i))].map(name => { const o = called(res, name); return [name, o && o.dict ? of(o, res, 0) : '']; })); },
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
  const a = reader(L, was, true), b = reader(L, now, true), a2 = reader(L, was), b2 = reader(L, now), out = new Map(), until = Date.now() + PATIENCE;
  const equalIn = (x, y, i, j) => x.sum(i) !== null && x.sum(i) === y.sum(j), same = (i, j) => equalIn(a, b, i, j) || equalIn(a2, b2, i, j);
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
  const pair = new Map(), taken = new Set([...out.values()].map(m => m.to)), twins = new Set();
  for (const [i, m] of out) if (m.to >= 0) pair.set(i, m.to);
  const bySum = async (x, y) => {
    const olds = new Map(), news = new Map();
    for (const [r, to, skip] of [[x, olds, pair], [y, news, taken]]) for (let i = 0; i < r.n && Date.now() < until; i++) if (!skip.has(i)) { await pause(); const v = r.sum(i); if (v !== null) to.set(v, [...(to.get(v) || []), i]); }
    for (const [v, list] of olds) { const there = news.get(v) || []; list.forEach((i, k) => { if (k < there.length) { pair.set(i, there[k]); taken.add(there[k]); if (list.length > 1 && list.length !== there.length) twins.add(i); } }); }
  };
  await bySum(a, b);
  if (rest.some(i => !out.has(i) && !pair.has(i))) await bySum(a2, b2);
  for (const i of rest) if (pair.has(i)) put(i, pair.get(i), !twins.has(i));
  const lost = () => rest.filter(i => !out.has(i)), near = new Map(), known = i => pair.get(i) ?? near.get(i);
  /** The known sheets on both sides of one: how many stand between them, now and before. */
  const between = i => { let p = i - 1, n = i + 1; while (p >= 0 && known(p) === undefined) p--; while (n < a.n && known(n) === undefined) n++; const from = p < 0 ? -1 : known(p), to = n < a.n ? known(n) : b.n; return { was: n - p, now: to - from, to, at: from + (i - p) }; };
  // One alone between two known ones, before and now: it has changed.
  for (const i of lost()) { const g = between(i); if (g.was === 2 && g.now === 2 && !taken.has(g.at)) { put(i, g.at, false); near.set(i, g.at); taken.add(g.at); } }
  if (!lost().length) return out;
  // What is left has changed as well, or gone. First the pairs that have most of their strokes in common, the closest ones before the others.
  const olds = [], news = [], like = [];
  for (let i = 0; i < a.n && Date.now() < until; i++) if (known(i) === undefined) { await pause(); olds.push([i, a.pieces(i)]); }
  for (let j = 0; j < b.n && Date.now() < until; j++) if (!taken.has(j)) { await pause(); news.push([j, b.pieces(j)]); }
  for (const [i, x] of olds) for (const [j, y] of news) { const n = alike(x, y); if (n >= 0.4) like.push([n, i, j]); }
  for (const [, i, j] of like.sort((x, y) => y[0] - x[0])) if (!near.has(i) && !taken.has(j)) { near.set(i, j); taken.add(j); if (rest.includes(i)) put(i, j, false); }
  // Then by the place in the row, where as many stand between two known ones now as did before.
  for (const i of lost()) {
    const { was, now, to, at } = between(i);
    if ((was === now || (Date.now() >= until && at < to)) && !taken.has(at)) { put(i, at, false); taken.add(at); } else put(i, -1, false);
  }
  return out;
}

export const keysOf = over => ((over && over.layers) || []).map(l => l.key).filter(k => String(k).startsWith('over.'));
/** A layer as it is kept: without what is only so while it is on the screen. */
export const plain = l => { const { busy, fitting, lost, ...kept } = l; return JSON.parse(JSON.stringify(kept)); };
const copyOf = over => ({ ...JSON.parse(JSON.stringify({ ...over, of: undefined, layers: undefined })), layers: over.layers.map(plain) });
/** A place on a sheet that is shown in another way than when it was laid on: turned, cropped. `move`: from how it was shown to how it is. */
function moved(at, move, w, h) { const put = { ...at, W: w, H: h, m: times(move, matrixOf(at, at.w, at.h)) }; for (const k of ['turn', 's', 'dx', 'dy']) delete put[k]; return put; }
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

// ---- in a file ---------------------------------------------------------------------------------------
/**
 * What `addOverlayPages` puts into the file. sheets: [{ index, layers }], the lowest layer first; pagesOf(key): the pages of that PDF as pdf-lib has them;
 * name(layer): what the layer is called in the file. Each page gets a note of what lies how on it, so that the overlay is one again when Redline opens the file.
 * A layer that came out of a file itself (`was`) goes back as what it was before: its own PDF is on another device.
 */
export function forFile(L, pdf, over, sheets, { pagesOf, name = l => l.name }) {
  const r = reader(L, pdf);
  return sheets.map(({ index, layers }) => {
    const list = layers.map(l => ({ l, at: l.pages[index], page: pagesOf(l.key)[l.pages[index].page] })).filter(x => x.page);
    const told = list.map(({ l, at, page }) => {
      const w = l.was, box = page.getCropBox();
      return { id: l.id, n: over.layers.findIndex(x => x.id === l.id), name: l.name, key: w ? w.key : l.key, color: l.color ?? (w ? w.color : null), fade: l.fade, on: l.on, under: l.under, mpp: (l.mpps || [])[at.page] || null,
        at: { ...at, page: w ? w.pages[at.page] : at.page }, rot: page.getRotation().angle, unit: unitOf(page), box: [box.x, box.y, box.width, box.height], ...(l.key === 'self' ? { sum: r.sum(at.page) } : {}) };
    });
    return { index, pale: over.pale ?? 1, layers: list.map(({ l, at, page }) => ({ id: l.id, page, m: matrixOf(at, at.w, at.h), colour: l.color, fade: l.fade, hidden: !l.on || !!over.off, name: name(l) })),
      note: { v: 1, at: over.at || 0, pale: over.pale ?? 1, off: !!over.off, cur: over.cur, sum: r.sum(index), view: r.shape(index).view, layers: told } };
  }).filter(s => s.layers.length);
}

/** A PDF of its own from the pages of one overlay as they are in the file. `parts`: [{ form, box, rot, unit }]. */
async function rebuilt(L, from, parts) {
  const N = L.PDFName.of, d = await L.PDFDocument.create({ updateMetadata: false }), ctx = d.context, copier = L.PDFObjectCopier.for(from.context, ctx);
  for (const { form, rot, unit } of parts) {
    const box = form.dict.lookup(N('BBox')).asArray().map(v => from.context.lookup(v).asNumber()), page = d.addPage([box[2] - box[0], box[3] - box[1]]), packed = {};
    for (const k of ['Filter', 'DecodeParms']) { const v = form.dict.get(N(k)); if (v) packed[k] = copier.copy(v); }
    for (const k of ['MediaBox', 'CropBox']) page.node.set(N(k), ctx.obj(box));
    page.node.set(N('Contents'), ctx.register(L.PDFRawStream.of(ctx.obj({ ...packed, Length: form.contents.length }), form.contents)));
    for (const k of ['Resources', 'Group']) { const v = form.dict.get(N(k)); if (v) page.node.set(N(k), copier.copy(v)); }
    if (rot) page.setRotation(L.degrees(rot));
    if (unit !== 1) page.node.set(N('UserUnit'), ctx.obj(unit));
  }
  return d;
}

/**
 * The overlays in a file that Redline wrote, to be called before the pages with them are taken off. Null if there are none, else
 *   { stay, over(number) }    stay: the pages that have to stay in, because the sheet they belong to is not in this file: they are all there is of it
 * and over(number), with number(page) = the number of a sheet from now on, gives { over, files, changed, gone }: over as in app.doc.over; files: layer → { pages, mpps,
 * bytes() }, a PDF made of what is in the file, for a device that has not got the overlay's own; changed: the sheets that have changed since it was laid on.
 * Markups somebody has put on such a page belong to the sheet: they go there.
 */
export async function inFile(L, pdf) {
  const N = L.PDFName.of, all = pdf.getPages(), mine = new Set(all.filter(p => p.node.get(N(OVER_KEY))));
  if (!mine.size) return null;
  const r = reader(L, pdf), stay = new Set(), notes = [], parts = new Map(), sheets = all.map((_, i) => i).filter(i => !mine.has(all[i]));
  const find = (sum, first) => (sum ? (first >= 0 && r.sum(first) === sum ? first : sheets.find(i => r.sum(i) === sum) ?? -1) : -1);
  for (const p of mine) {
    const i = all.indexOf(p); let note = null, before = i;
    try { const v = p.node.lookup(N(OVER_KEY)); if (v.decodeText) note = JSON.parse(v.decodeText()); if (note && !(note.v === 1 && Array.isArray(note.layers))) note = null; } catch { note = null; }
    do before--; while (before >= 0 && mine.has(all[before]));
    const res = p.node.Resources(), forms = res && res.lookup(N('XObject')), names = forms instanceof L.PDFDict ? forms.keys().filter(k => /^\/Redline(Over|M)\d/.test(String(k))).length : 0;
    let on = find(note && note.sum, before), same = on >= 0;          // its sheet: the one that draws the same
    if (!same && before >= 0) {
      // Else the one before it, if a good part of what the two draw is the same. Of this page without what `addOverlayPages` has put at its end.
      const a = r.strokes(before), all = r.strokes(i), added = note ? note.added || 0 : 5 * names, b = all.slice(0, Math.max(0, all.length - added)), A = new Set(a), B = new Set(b), both = [...A].filter(v => B.has(v)).length;
      if (both >= (A.size + B.size - both) * 0.4) on = before;
      // Rewritten by a program that saves space, both in the same way: what is on this page is still what the sheet draws.
      if (note && on >= 0 && a.length === b.length && a.every((v, k) => v === b[k])) { const p1 = r.pictures(before), p2 = r.pictures(i); same = [...p1].every(([k, v]) => p2.get(k) === v); }
    }
    if (on < 0) { stay.add(p); continue; }
    const sheet = all[on], drawn = p.node.Annots();
    if (drawn && drawn.size()) {
      if (!sheet.node.Annots()) sheet.node.set(N('Annots'), pdf.context.obj([]));
      for (const ref of drawn.asArray()) { sheet.node.Annots().push(ref); const a = pdf.context.lookup(ref); if (a instanceof L.PDFDict) a.set(N('P'), sheet.ref); }
      p.node.delete(N('Annots'));
    }
    if (!note) continue;
    note.layers.forEach((l, k) => {
      const form = forms instanceof L.PDFDict ? forms.lookup(N(`${OVER_KEY}${k}`)) : null;
      if (!l || !l.id || !l.at || !(form instanceof L.PDFRawStream)) return;
      if (!parts.has(l.id)) parts.set(l.id, new Map());
      if (l.key !== 'self' && !parts.get(l.id).has(l.at.page)) parts.get(l.id).set(l.at.page, { form, rot: l.rot || 0, unit: l.unit || 1, mpp: l.mpp || null });
    });
    notes.push({ note, on, same, layers: note.layers.filter(l => l && parts.has(l.id)) });
  }
  if (!notes.length) return { stay, over: () => null };
  const files = new Map();
  for (const [id, list] of parts) if (list.size) { const d = await rebuilt(L, pdf, [...list.values()]); files.set(id, { pages: [...list.keys()], mpps: [...list.values()].map(x => x.mpp), bytes: () => d.save() }); }
  const lone = [...pdf.getPages()], self = new Map();          // what another sheet of the set was called then → the sheet it is now
  for (const { layers } of notes) for (const l of layers) if (l.key === 'self') { const j = find(l.sum, l.at.page); if (j >= 0) self.set(l.sum, lone[j]); }
  const shapes = notes.map(({ on }) => ({ page: all[on], ...r.shape(on) }));
  return {
    stay,
    over(number) {
      const by = new Map(), changed = new Set(), gone = new Set(), { at, pale, off, cur } = notes[0].note;
      notes.forEach(({ note, same, layers }, k) => {
        const sheet = shapes[k], index = number(sheet.page);
        if (index < 0) return;
        for (const l of layers) {
          if (!by.has(l.id)) by.set(l.id, { n: l.n, layer: { id: l.id, name: l.name, key: l.key, color: l.color, fade: l.fade ?? 1, on: l.on !== false, under: l.under !== false, mpps: null, pages: {} } });
          let put = { ...l.at };
          if (l.key === 'self') { const from = self.get(l.sum), page = from ? number(from) : -1; if (page < 0) { gone.add(l.sum); continue; } put.page = page; } else { const { layer } = by.get(l.id); layer.mpps = layer.mpps || []; layer.mpps[l.at.page] = l.mpp || null; }
          if (note.view && !equal(note.view, sheet.view)) put = moved(put, times(sheet.view, invert(note.view)), sheet.w, sheet.h);
          if (!same) { put.check = 'sheet'; changed.add(index); }
          by.get(l.id).layer.pages[index] = put;
        }
      });
      const layers = [...by.values()].sort((a, b) => a.n - b.n).map(({ layer }) => (Object.keys(layer.pages).length ? layer : { ...layer, left: true }));
      if (!layers.length) return null;
      for (const l of layers) if (l.mpps) l.mpps = Array.from(l.mpps, v => v ?? null);
      return { over: { v: 1, at, pale, ...(off ? { off } : {}), cur: layers.some(l => l.id === cur) ? cur : layers[0].id, layers }, files, changed: [...changed].sort((a, b) => a - b), gone: gone.size };
    },
  };
}
