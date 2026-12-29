// The pictures of what is laid over a sheet (overlay.js says what lies where).
//
// Every layer has pictures of its own on top of the page (#over). They hold line work as see-through ink:
//   base    the whole page, upright as in its own PDF and laid by CSS. What is lined up by, and what shows until there is a better one
//   fine    the whole page as it lies on the sheet, dot for dot as the viewer has the sheet itself. A picture that the browser makes
//           smaller loses its thin lines, and one that does not lie dot on dot loses half of them: these are as strong as the drawing's own
//   detail  the part in view, as sharp as the screen, when zoomed in
// With two sheets side by side each half has a set of its own (`half`: an entry of app.views, main.js), and goes on with it whichever is in hand.
// Fading, switching and recolouring need no new drawing. Moved, sized or turned they are laid by CSS until they are drawn anew.
import { matrixOf, times, invert, apply } from './overlay-fit.js';
import { layer, onFills, turned } from './dark.js';

const touch = window.matchMedia('(pointer: coarse)').matches;
/**
 * Pixels: the whole page of a layer, that page as it lies, its part in view, and the most of each for all layers together. MB of drawing steps kept of the
 * layers, and while one is being drawn, of that page and the sheet under it together. Pictures put by.
 */
const ROOM = touch ? { base: 3e6, fine: 5e6, part: 5e6, all: 8e6, steps: 120, both: 400, by: 1 } : { base: 4e6, fine: 5e6, part: 6e6, all: 12e6, steps: 250, both: 2500, by: 4 };
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// On a dark sheet half a dot of ink is laid on thicker, as the table does it with the drawing's own lines (dark.js): there and back.
const THICK = Uint8Array.from({ length: 256 }, (_, i) => { const a = i / 255; return Math.round(255 * (a + 3.8 * (a * (1 - a)) ** 2)); }), THIN = new Uint8Array(256);
for (let i = 0, j = 0; i < 256; i++) { while (THICK[j] < i) j++; THIN[i] = j; }
function relay(canvas, by) {
  const { width: w, height: h } = canvas, ctx = canvas.getContext('2d');
  for (let y = 0; y < h; y += 256) { const img = ctx.getImageData(0, y, w, Math.min(256, h - y)), d = img.data; for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] = by[d[i]]; ctx.putImageData(img, 0, y); }
}

/**
 * Turn a picture on white paper into ink on clear paper: the darker a point, the more of the colour. Without a colour each point
 * keeps its own. Works in strips, so that no second copy of a large picture is needed. `dark`: for a dark sheet, light ink of its own colours; `words`: what lies on its strong fills (onFills in dark.js). `thick`: one colour laid on thicker, by a list.
 */
export function toInk(from, to, w, h, colour, dark = false, thick = null, words = null) {
  const lay = dark && !colour && layer('#000000');
  const [cr, cg, cb] = colour ? rgbOf(colour) : [0, 0, 0], flat = (cb << 16) | (cg << 8) | cr;
  for (let y = 0; y < h; y += 256) {
    const img = from.getImageData(0, y, w, Math.min(256, h - y)), px = new Uint32Array(img.data.buffer), n = px.length;
    if (lay) { if (words) words(px, y, n / w, lay); else lay(px, 0, n); }
    for (let i = 0; i < n; i++) {
      const p = px[i];
      if (lay) {
        const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255, a = r > g ? (r > b ? r : b) : g > b ? g : b, k = a ? 255 / a : 0;
        px[i] = a ? ((a << 24) | ((b * k) << 16) | ((g * k) << 8) | (r * k)) >>> 0 : 0;
        continue;
      }
      if ((p & 0xffffff) === 0xffffff) { px[i] = 0; continue; }
      const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255, a = 255 - (r < g ? (r < b ? r : b) : g < b ? g : b);
      if (colour) { px[i] = (((thick ? thick[a] : a) << 24) | flat) >>> 0; continue; }
      const k = 255 / a, w0 = 255 - a;
      px[i] = ((a << 24) | (((b - w0) * k) << 16) | (((g - w0) * k) << 8) | ((r - w0) * k)) >>> 0;
    }
    to.putImageData(img, 0, y);
  }
}

/** `working(is)` is told while a page is being drawn. `on(l)`: is this layer to be seen; `placeOf(l, page)`: how it lies there; `pdfOf(l)`: its PDF, or an error that `lost(l, error)` is told of. */
export function createPictures(app, half, { layers, on, placeOf, pdfOf, lost, working }) {
  const { h } = app.ui, { viewer: sheet, el: { over } } = half, live = new Map();          // layer id → { box, base, fine, detail, what: the picture in it, page, w, h, k, colour, whole, sharp, part }
  const shelf = new Map();                         // finished pictures of the last pages, by what they show: a sheet turned back to has its overlay at once
  const boxes = new Map();                         // where on its page each stroke is, by what was drawn: the part in view then draws only the strokes that touch it
  const held = new Map();                          // pages whose drawing steps pdf.js still has → MB
  const weights = new Map();                       // MB of drawing steps by what is drawn, once it is known
  const veil = h('div', { class: 'over-veil' }), scratch = document.createElement('canvas'), stats = [];
  let run = 0, task = null, last = { base: null, detail: null };

  const blank = c => { c.width = c.height = 0; }, away = v => { v.box.remove(); for (const c of [v.base, v.fine, v.detail]) blank(c); };
  const matrix = at => matrixOf(at, at.w, at.h);
  function boxFor(l) {
    if (!live.has(l.id)) {
      const base = h('canvas'), fine = h('canvas', { class: 'fine' }), detail = h('canvas', { class: 'det' });
      for (const c of [base, fine, detail]) c.width = c.height = 1;
      live.set(l.id, { box: h('div', { class: 'lay' }, base, fine, detail), base, fine, detail, what: null });
    }
    return live.get(l.id);
  }
  /** The colour of a layer as it is drawn: on a dark sheet the one that stands out as much from black as its own does from white. */
  const inkOf = l => (l.color && app.darkSheet.on ? turned(l.color, '#000000') : l.color);
  /** What a picture of a page of this layer depends on, its colour aside: one colour is made another by a wash. */
  const whatOf = (l, page) => `${l.key} ${page} ${l.color ? 'ink' : app.darkSheet.on ? 'own dark' : 'own'} ${JSON.stringify(half.doc.layers || 0)}`;

  /** Order, fade, on or off: all by style, nothing is drawn. The first in the list lies on top. */
  function dress() {
    const list = layers(), here = new Set(list.map(l => l.id)), pale = 1 - ((half.doc && half.doc.over && half.doc.over.pale) ?? 1);
    for (const [id, v] of live) if (!here.has(id)) { away(v); live.delete(id); }
    const seen = list.filter(l => on(l) && placeOf(l) && !sheet.comparing);
    // This drawing paler: paper over it, below the overlays.
    if (pale > 0 && seen.length) { veil.style.opacity = pale; over.prepend(veil); } else veil.remove();
    for (const l of list.slice().reverse()) {
      const v = boxFor(l);
      over.append(v.box);
      v.box.style.display = seen.includes(l) ? '' : 'none';
      v.box.style.opacity = l.fade;
      v.box.classList.toggle('under', !!l.under);
    }
  }
  /** Lay the pictures by its place. Clear paper on clear paper: where the sharp part lies the coarse picture has to make way. */
  function lie(l) {
    const v = boxFor(l), at = placeOf(l), { w: W, h: H } = sheet.size, c = v.base, fits = !!at && !!v.what && v.page === at.page;
    v.box.style.visibility = fits ? '' : 'hidden';           // the picture may still be of the page before
    if (!fits) return;
    const m = matrix(at), d = v.sharp, whole = v.whole && v.whole.what === v.what ? v.whole : null;
    Object.assign(c.style, { left: 0, top: 0, width: `${at.w / W * 100}%`, height: `${at.h / H * 100}%`, transformOrigin: '0 0', transform: `translate(${m[4] / at.w * 100}%, ${m[5] / at.h * 100}%) matrix(${m.slice(0, 4).map(x => x.toFixed(9)).join(', ')}, 0, 0)` });
    c.style.visibility = whole ? 'hidden' : ''; v.fine.style.display = whole ? 'block' : 'none';
    // Those that were drawn as it lay then are moved to where it lies now.
    if (whole) v.fine.style.transform = since(whole.m, m, 0, 0, W, H);
    if (d) Object.assign(v.detail.style, { transformOrigin: `${-d.x0 / (d.x1 - d.x0) * 100}% ${-d.y0 / (d.y1 - d.y0) * 100}%`, transform: since(v.lay, m, d.x0, d.y0, d.x1, d.y1) });
    const hole = (to, w, hh) => { if (!d) return ''; const pts = [[d.x0, d.y0], [d.x0, d.y1], [d.x1, d.y1], [d.x1, d.y0], [d.x0, d.y0]].map(([x, y]) => { const p = apply(to, { x, y }); return `${p.x / w * 100}% ${p.y / hh * 100}%`; }); return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${pts.join(', ')})`; };
    c.style.clipPath = d ? hole(invert(v.lay), at.w, at.h) : '';
    if (whole) v.fine.style.clipPath = d ? hole(times(whole.m, invert(v.lay)), W, H) : '';
  }
  /** The style that takes a picture of a part of the sheet from where its lines lay, by `was`, to where they lie now. Only pushed along it stays on whole dots of the screen. */
  function since(was, now, x0, y0, x1, y1) {
    const [a, b, c, d, e, f] = times(now, invert(was)), k = sheet.view.scale * (window.devicePixelRatio || 1), still = Math.abs(a - 1) + Math.abs(b) + Math.abs(c) + Math.abs(d - 1) < 1e-7, on = v => (still ? Math.round(v * k) / k : v), x = on(e), y = on(f);
    if (still && !x && !y) return '';
    return `translate(${x / (x1 - x0) * 100}%, ${y / (y1 - y0) * 100}%)${still ? '' : ` matrix(${[a, b, c, d].map(n => n.toFixed(9)).join(', ')}, 0, 0)`}`;
  }
  function noPart(v) { v.detail.style.display = 'none'; v.detail.width = v.detail.height = 1; v.sharp = v.part = null; }
  function noFine(v) { v.fine.style.display = 'none'; v.fine.width = v.fine.height = 1; v.whole = null; }

  // ---- what is kept, and for how long ----
  /** The picture in a box is of another page now: put it by, for as long as there is room. */
  function putBy(v) {
    noFine(v);
    if (!v.what) return;
    const { what, base, page, k, colour } = v, c = h('canvas');
    shelf.delete(what);
    shelf.set(what, { base, page, k, colour });
    c.width = c.height = 1;
    base.replaceWith(c); base.style.cssText = '';
    v.base = c; v.what = null;
    while (shelf.size > ROOM.by) { const [key, old] = shelf.entries().next().value; blank(old.base); shelf.delete(key); }
  }
  /** Take it off the shelf again, if it is there. */
  function takeDown(l, what) {
    const had = shelf.get(what), v = boxFor(l);
    if (!had) return false;
    shelf.delete(what);
    putBy(v);
    v.base.replaceWith(had.base); blank(v.base);
    Object.assign(v, { base: had.base, page: had.page, k: had.k, colour: had.colour, what });
    wash(v, inkOf(l));
    return true;
  }
  /**
   * pdf.js keeps the drawing steps of a page until it is told to let go: up to a few hundred MB for a dense sheet, and here there is a
   * second one beside that of the drawing. Kept are those of the pages that show now, the light ones, so that zooming is quick.
   */
  function letGo(page, what) {
    const mb0 = sheet.weight(page);
    if (mb0 < 1e6) weights.set(what, Math.max(mb0, weights.get(what) || 0));
    held.delete(page); held.set(page, mb0);
    const now = new Set(layers().filter(on).map(l => { const v = live.get(l.id); return v && v.from; }));
    let mb = 0;
    for (const [p, m] of [...held].reverse()) if (!now.has(p) || (mb += m) > ROOM.steps) { held.delete(p); sheet.letGo(p); }
  }
  /** Two dense sheets at the same time can be more than there is: then the one drawn already lets go of its steps before the other is read. */
  let told = false;
  function makeRoom(what) {
    const mine = weights.get(what);
    if (!sheet.spare(Math.max(ROOM.steps, ROOM.both - (mine ?? ROOM.both / 2))) || told || !mine) return;
    told = true;
    app.ui.toast('Both sheets are dense. Zooming takes longer with the overlay on.');
  }
  const remember = (what, page) => { if (!page.recordedBBoxes) return; boxes.delete(what); boxes.set(what, page.recordedBBoxes); if (boxes.size > 8) boxes.delete(boxes.keys().next().value); };
  /** Only the strokes that touch a part of this sheet, if it is known where they are. */
  function touching(at, what, d) {
    const b = boxes.get(what);
    if (!b) return {};
    const back = invert(matrix(at)), q = [[d.x0, d.y0], [d.x1, d.y0], [d.x0, d.y1], [d.x1, d.y1]].map(([x, y]) => apply(back, { x, y })), xs = q.map(p => p.x / at.w), ys = q.map(p => p.y / at.h);
    const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
    return { operationsFilter: i => !b.isEmpty(i) && b.minX(i) <= X1 && b.maxX(i) >= X0 && b.minY(i) <= Y1 && b.maxY(i) >= Y0 };
  }

  // ---- drawing ----
  async function render(page, w, hh, more) {
    if (scratch.width !== w || scratch.height !== hh) { scratch.width = w; scratch.height = hh; }
    const ctx = scratch.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, hh);
    task = page.render({ canvas: scratch, canvasContext: ctx, viewport: page.getViewport({ scale: 1 }), ...more });
    working(true);
    try { await task.promise; } finally { working(false); }
    return ctx;
  }
  const note = (kind, w, hh, t0, t1) => { stats.push({ kind, w, h: hh, draw: Math.round(t1 - t0), ink: Math.round(performance.now() - t1) }); if (stats.length > 60) stats.shift(); };
  const share = (most, n) => Math.min(most, ROOM.all / Math.max(1, n));
  const strong = () => (app.darkSheet.on ? THICK : null), heavy = what => (weights.get(what) || 0) > ROOM.steps;
  const count = () => layers().filter(l => on(l) && placeOf(l)).length;

  /** In its own colours on a dark sheet: what of the picture just drawn lies on a strong fill, or null. False: another drawing has begun. */
  const wordsIn = (l, ctx, w, hh, my) => (app.darkSheet.on && !inkOf(l) ? onFills(ctx, w, hh, '#000000', () => my !== run) : null);

  /** The whole page of a layer, upright as in its own PDF. Once per page: a new place needs no new picture. */
  async function drawBase(l, my) {
    const pdf = await pdfOf(l), at = placeOf(l), v = boxFor(l);
    if (my !== run || !at) return;
    if (at.page >= pdf.numPages) throw new Error('no page');
    const what = whatOf(l, at.page);
    if (v.what === what) return;
    if (takeDown(l, what)) { v.from = null; noPart(v); return lie(l); }
    const page = await pdf.getPage(at.page + 1), s = Math.min(3, Math.sqrt(share(ROOM.base, count()) / (at.w * at.h))), w = Math.max(1, Math.round(at.w * s)), hh = Math.max(1, Math.round(at.h * s)), t0 = performance.now();
    if (my !== run) return;
    page.recordedBBoxes = null;
    makeRoom(what);
    let ctx;
    try { ctx = await render(page, w, hh, { transform: [s, 0, 0, s, 0, 0], ...sheet.options(pdf), recordOperations: true }); } catch (e) { letGo(page, what); throw e; }
    remember(what, page);
    const words = my === run && await wordsIn(l, ctx, w, hh, my);
    if (my !== run || words === false) return letGo(page, what);
    const t1 = performance.now();
    putBy(v);
    v.base.width = w; v.base.height = hh;
    toInk(ctx, v.base.getContext('2d'), w, hh, inkOf(l), app.darkSheet.on, null, words);
    Object.assign(v, { page: at.page, k: s, what, colour: inkOf(l), from: page });
    noPart(v); note('base', w, hh, t0, t1);
    lie(l);
    try { if (!last.detail) await drawFine(l, my, page); } finally { letGo(page, what); }          // while its steps are there
  }
  /** The same page as it lies on the sheet, in the dots of the viewer's own picture of it. `read`: its page, if it is there already. */
  async function drawFine(l, my, read = null) {
    const area = last.base, at = placeOf(l), v = boxFor(l), { w: W, h: H } = sheet.size;
    if (!area || !at || l.fitting || my !== run || !v.what || v.page !== at.page) return;
    const m = matrix(at), had = v.whole, what = v.what, same = had && had.what === what && had.s === area.s && had.W === W && had.H === H;
    if (same && had.m.every((x, i) => Math.abs(x - m[i]) < 1e-6)) return;
    if (heavy(what) && !read && (last.detail || (same && had.m.every((x, i) => i > 3 || Math.abs(x - m[i]) < 1e-7)))) return;          // to read a dense page again only for this takes too long: pushed along it is as good
    const page = read || await (await pdfOf(l)).getPage(at.page + 1), s = area.s * Math.min(1, Math.sqrt(share(ROOM.fine, count()) / (W * H * area.s ** 2))), w = Math.max(1, Math.round(W * s)), hh = Math.max(1, Math.round(H * s));
    if (my !== run) return;
    if (!read) { v.from = page; makeRoom(what); }
    const t0 = performance.now();
    let ctx;
    try { ctx = await render(page, w, hh, { transform: times([s, 0, 0, s, 0, 0], m), ...sheet.options(await pdfOf(l)) }); } finally { if (!read) letGo(page, what); }
    const words = my === run && await wordsIn(l, ctx, w, hh, my);
    if (my === run && v.gliding) await v.gliding;
    if (my !== run || words === false) return;
    const t1 = performance.now(), c = v.fine;
    c.width = w; c.height = hh;
    toInk(ctx, c.getContext('2d'), w, hh, inkOf(l), app.darkSheet.on, strong(), words);
    v.whole = { what, m, s: area.s, W, H }; v.colour = inkOf(l);
    note('fine', w, hh, t0, t1);
    lie(l);
  }
  /** The part in view, as sharp as the screen shows it: { s, x0, y0, x1, y1 } as the viewer drew the page itself. */
  async function drawPart(l, area, my) {
    const pdf = await pdfOf(l), at = placeOf(l, area.page), v = boxFor(l);
    if (!at || my !== run || !v.what || v.page !== at.page) return;
    const page = await pdf.getPage(at.page + 1), { w: W, h: H } = sheet.size, px = (area.x1 - area.x0) * (area.y1 - area.y0) * area.s ** 2, s = area.s * Math.min(1, Math.sqrt(share(ROOM.part, count()) / px)), w = Math.max(1, Math.round((area.x1 - area.x0) * s)), hh = Math.max(1, Math.round((area.y1 - area.y0) * s));
    if (my !== run) return;
    v.from = page;
    makeRoom(v.what);
    const what = v.what, m = matrix(at), t0 = performance.now();
    let ctx;
    try { ctx = await render(page, w, hh, { transform: times([s, 0, 0, s, -area.x0 * s, -area.y0 * s], m), ...sheet.options(pdf), ...touching(at, v.what, area) }); } finally { letGo(page, what); }
    const words = my === run && await wordsIn(l, ctx, w, hh, my);
    if (my === run && v.gliding) await v.gliding;
    if (my !== run || words === false) return;
    const t1 = performance.now(), c = v.detail, p = (a, of) => `${(a / of) * 100}%`;
    c.width = w; c.height = hh;
    toInk(ctx, c.getContext('2d'), w, hh, inkOf(l), app.darkSheet.on, strong(), words);
    v.sharp = v.part = area; v.lay = m;
    Object.assign(c.style, { display: 'block', left: p(area.x0, W), top: p(area.y0, H), width: p(area.x1 - area.x0, W), height: p(area.y1 - area.y0, H) });
    note('part', w, hh, t0, t1);
    lie(l);
  }
  /** Draw what is not there yet: first all pages, then the part in view of each, then what is round it. `only`: one layer. */
  async function draw(only = null) {
    const my = ++run, { page } = half;
    try { if (task) task.cancel(); } catch { /* done */ }
    for (const kind of ['base', 'part', 'fine']) for (const l of layers()) {
      if ((only && l !== only) || !on(l) || !placeOf(l) || sheet.comparing || sheet.shown !== page || (kind === 'part' && (!last.detail || last.detail.page !== page || boxFor(l).part === last.detail))) continue;
      try { if (kind === 'base') await drawBase(l, my); else if (kind === 'part') await drawPart(l, last.detail, my); else await drawFine(l, my); } catch (e) {
        if (e && e.name === 'RenderingCancelledException') return;
        console.warn('overlay', e && e.message);
        lost(l, e);
      }
      if (my !== run) return;
    }
    if (my !== run) return;
    blank(scratch);
    if (only && layers().length > 1) draw();          // the others may have been on their way
  }
  /** The viewer has just drawn the page itself (or its part in view): the layers follow. */
  function drawn(what, area) {
    if (what === 'page') {
      last = { base: null, detail: null };
      for (const v of live.values()) { noPart(v); noFine(v); v.box.style.visibility = 'hidden'; }
      dress();
      if (!sheet.comparing) for (const l of layers()) { const at = placeOf(l); if (at && on(l) && (boxFor(l).what === whatOf(l, at.page) || takeDown(l, whatOf(l, at.page)))) lie(l); }
      return;
    }
    if (what === 'detail') last.detail = area;
    else { last.detail = null; if (what === 'base') last.base = area; for (const l of layers()) { noPart(boxFor(l)); lie(l); } }
    if (what === 'base') dress();
    if (layers().length) draw();
  }
  /** One colour to another is a wash over the ink. */
  function wash(v, colour) {
    if (!colour || !v.colour || v.colour === colour) return;
    for (const k of [v.base, v.fine, v.detail]) { const x = k.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, k.width, k.height); x.globalCompositeOperation = 'source-over'; }
    v.colour = colour;
  }
  function recolour(l) { const v = boxFor(l); if (l.color && v.colour) wash(v, inkOf(l)); else { noPart(v); draw(l); } }
  /** The sheet is dark now, or white again: so are the pictures on it. One colour is washed over; those in their own are drawn anew. */
  function look() {
    let anew = false;
    for (const l of layers()) { const v = boxFor(l), at = placeOf(l); if (l.color && v.colour) { if (v.colour !== inkOf(l)) for (const c of [v.fine, v.detail]) if (c.width > 1) relay(c, app.darkSheet.on ? THICK : THIN); wash(v, inkOf(l)); } else if (v.what && at && v.what !== whatOf(l, at.page)) { noPart(v); anew = true; } }
    if (anew) draw();
  }

  /** Another drawing comes into view: the pictures are put by for when this one comes back. */
  function leave() {
    for (const [id, v] of live) { if (v.what && !v.what.startsWith('self ')) putBy(v); away(v); live.delete(id); }
    forget('self');
    for (const p of held.keys()) sheet.letGo(p);
    held.clear(); veil.remove(); blank(scratch); last = { base: null, detail: null };
  }
  /** Everything of one PDF, or of all: its pages are other ones now, or the drawing is closed. */
  function forget(key = null) {
    run++;
    try { if (task) task.cancel(); } catch { /* done */ }
    const its = what => key === null || what.startsWith(`${key} `);
    for (const [what, s] of shelf) if (its(what)) { blank(s.base); shelf.delete(what); }
    for (const what of [...boxes.keys()]) if (its(what)) boxes.delete(what);
    for (const [id, v] of live) if (key === null || (v.what && its(v.what))) { away(v); live.delete(id); }
    if (key === null) { for (const p of held.keys()) sheet.letGo(p); held.clear(); veil.remove(); blank(scratch); last = { base: null, detail: null }; }
  }

  /** For whoever draws a page of a layer himself (What changed): the strokes noted the first time, only those that touch a part after that, and nothing kept that is heavy. */
  const forCompare = (l, at) => {
    const what = () => whatOf(l, at.page);
    return {
      more: (page, part) => { working(true); makeRoom(what()); if (part) return touching(at, what(), part); if (boxes.has(what())) return {}; page.recordedBBoxes = null; return { recordOperations: true }; },
      done: page => { working(false); weights.set(what(), sheet.weight(page)); remember(what(), page); if (sheet.weight(page) > ROOM.steps) try { page.cleanup(); } catch { /* closed */ } },
    };
  };

  return {
    dress, lie, draw, drawn, recolour, look, leave, forget, forCompare, stats,
    /** Is the picture of the page it lies with now up? */
    ready: l => { const v = live.get(l.id), at = placeOf(l); return !!v && !!at && v.what === whatOf(l, at.page); },
    /** The pictures on screen, for looking at the lines without drawing either sheet again. */
    picOf: l => { const v = boxFor(l); return v.what ? { canvas: v.base, k: v.k, ink: true } : null; },
    mainPic: () => { const c = half.el.base, W = sheet.size.w; return last.base && last.base.page === half.page && !sheet.comparing && c.width > 1300 ? { canvas: c, k: Math.abs(last.base.s * W - c.width) < 1 ? last.base.s : c.width / W, ground: sheet.ground } : null; },
    /** While it is dragged its pictures move with the pointer, by points on the sheet. */
    shift(l, dx, dy) { const s = sheet.view.scale, r = window.devicePixelRatio || 1, px = v => Math.round(v * s * r) / r; boxFor(l).box.style.transform = dx || dy ? `translate(${px(dx)}px, ${px(dy)}px)` : ''; },
    /** It lies differently. `glide`: seen to move there. */
    moved(l, { glide = false } = {}) {
      const v = boxFor(l), end = glide ? new Promise(go => setTimeout(go, 450)) : null;
      v.box.style.transform = ''; v.box.classList.toggle('glide', glide); v.gliding = end;
      if (end) end.then(() => { if (v.gliding === end) { v.gliding = null; v.box.classList.remove('glide'); } });
      v.part = null; lie(l);
    },
    fade(l) { boxFor(l).box.style.opacity = l.fade; },
    pale(v) { veil.style.opacity = 1 - v; },
    /** `sharp`: the part in view is drawn as it lies now; `whole`: so is the page. */
    canvases: l => { const v = boxFor(l), at = placeOf(l); return { base: v.base, fine: v.fine, detail: v.detail, sharp: !!v.part, whole: !!at && !!v.whole && v.whole.what === v.what && v.whole.s === (last.base || {}).s && matrix(at).every((x, i) => Math.abs(x - v.whole.m[i]) < 1e-6) }; },
    /** MB of pictures and of drawing steps kept. */
    get held() { let px = 0; for (const v of [...live.values(), ...shelf.values()]) for (const c of [v.base, v.fine, v.detail]) if (c) px += c.width * c.height; return { pictures: px * 4 / 1e6, steps: [...held.values()].reduce((a, b) => a + b, 0) }; },
  };
}
