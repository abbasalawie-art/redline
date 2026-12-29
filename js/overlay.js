// Overlay: pages of other PDFs laid over the drawing, each in a colour of its own on clear paper, or what changed between the two.
//   app.overlay.toggleAll()    start({ mode })    on: boolean    event 'overlay'
//   app.overlay.drawn(what, area)    the viewer has just put up a sheet, or a part of it: what lies over it follows (viewer.js, `hooks.drawn`)
//
// Which PDF lies how on which sheet is kept with the drawing, in app.doc.over: { v: 1, pale, off, mode, cur, layers: [{ id, name, key, color,
// fade, on, under, mpps, pages: { sheet: place } }] }, the first on top. A place is { page, w, h, turn, s, dx, dy } or { page, w, h, m }, with
// `sure`, `by` and `votes` for the words beside it, and `check` once it has to be lined up again: the sheet has changed since. What was being lined up
// when another sheet or drawing came into view is in the layer's `next` ({ sheet: page }) and goes on there by itself; `left`: every sheet it lay on has
// gone. `out` are the layers that were taken off, `at` is when any of it last changed. The PDFs themselves are in the files store under "over.<sum>"; the
// key 'self' is another sheet of the same set. A layer that came in with an exported PDF, on a device that has not got the overlay's own PDF, has one made of
// what was in that file, in the colours it had there; `was` is what it is where it came from. `filed`: the file of this drawing has the overlays in it, and
// Save puts them in again. Two layers are not in it: one laid on here since (`added`), and one that Save could not put in (`unfiled`).
// The pictures are made in overlay-draw.js, the maths is in overlay-fit.js, lining up by hand in overlay-hand.js, the page in an exported PDF in
// overlay-pdf.js; what becomes of it all when the drawing gets other pages in overlay-keep.js.
import { icon } from './icons.js';
import { COLORS } from './tooldefs.js';
import { wordsFrom, wordsInCommon } from './carry.js';
import { FORMS_ON_TOP } from './viewer.js';
import { lineUpPages, pictureOf, matrixOf, times, invert } from './overlay-fit.js';
import { createPictures } from './overlay-draw.js';
import { createHand } from './overlay-hand.js';
import { follow, doubt, merge, plain, keysOf, forFile } from './overlay-keep.js';
import { readScales } from './scales.js';
import { newId } from './tools.js';
import * as store from './store.js';
import { loadDoc } from './pdf-export.js';
import { asOnScreen } from './off-layers.js';
import { STOPPED, whileOpen } from './work.js';

const MOST = 4, INKS = ['#ce5400', '#0891b2', '#db2777', '#16a34a'], NEW = { fade: 0.8, on: true, under: true };
const BIG = 60e6;            // a file larger than this is not read a second time only for its scale

export function initOverlay(app) {
  const { h } = app.ui, bar = document.getElementById('overbar'), stage = app.el.stage;
  const pdfs = new Map(), locks = new Map();          // key of a file → promise of its pdf.js document; what opened it
  const coming = new Set();                            // files that are on their way in
  const waiting = new Map();                           // id of a drawing → { key, run }: what goes on when it is in view again
  const reads = new WeakMap(), runs = new WeakMap();   // what is known of the pages of a PDF; a layer → the lining up that counts, an older one gives way
  let busy = 0, just = null;                           // `just`: the layer that was taken off a moment ago, as long as the message about it can be pressed

  // Of the drawing in hand, unless another is named: that of the half beside.
  const state = (d = app.doc) => { const o = d && d.over; return o && Array.isArray(o.layers) ? o : null; };
  const layers = (d = app.doc) => (state(d) ? state(d).layers : []);
  const cur = (d = app.doc) => { const st = state(d); return st ? st.layers.find(l => l.id === st.cur) || st.layers[0] || null : null; };
  const placeOf = (l, page = app.doc.pageIndex) => (l.pages && l.pages[page]) || null;
  const off = (d = app.doc) => !state(d) || !!state(d).off;
  const on = (l, d = app.doc) => !off(d) && l.on;
  const inChanges = (d = app.doc) => !!state(d) && state(d).mode === 'changes';
  const short = name => name.replace(/\.pdf$/i, '');
  const nameOf = l => (l.key === 'self' && placeOf(l) ? app.sheets.nameOf(placeOf(l).page) : short(l.name));
  const matrix = at => matrixOf(at, at.w, at.h);

  // ---- files ------------------------------------------------------------------------
  const open = async (key, bytes, name) => { const lock = { password: locks.get(key), of: name && short(name) }, pdf = await app.loadPdfjs(bytes, lock); if (lock.password) locks.set(key, lock.password); return pdf; };
  function pdfOf(l, d = app.doc) {
    if (l.key === 'self') return Promise.resolve(d.pdf);
    if (!pdfs.has(l.key)) {
      const p = store.loadFile(l.key).then(buf => { if (!buf) throw new Error('gone'); return open(l.key, new Uint8Array(buf), l.name); });
      pdfs.set(l.key, p);
      p.catch(() => { if (pdfs.get(l.key) === p) pdfs.delete(l.key); });
    }
    return pdfs.get(l.key);
  }
  /** Close the PDFs that no drawing in view uses. */
  function closeOthers() {
    const used = new Set(app.views.flatMap(v => layers(v.doc)).map(l => l.key));
    for (const [key, p] of [...pdfs]) if (!used.has(key) && !coming.has(key)) { pdfs.delete(key); p.then(app.closePdf, () => {}); }
  }
  /** What a step of Undo does to an overlay, if it is one of those (`act`). */
  const opIn = step => (step.startsWith('{"over":') ? JSON.parse(step).over : null);
  /** Every file that this window still needs: of what lies over the drawings that are open, what Undo may bring back, what is on its way in. */
  function needed() {
    const all = new Set([...coming, ...[...waiting.values()].map(w => w.key)]);
    for (const { doc, undo, redo } of app.drawings()) {
      for (const key of keysOf(doc.over)) all.add(key);
      for (const step of [...undo, ...redo]) { const op = opIn(step); if (op && op.put) all.add(op.put.key); }
    }
    all.delete('self');
    return all;
  }
  // Another window of the browser clears up as well, and sees only what is stored. So each file that is needed here is held with a lock, and only one that nobody holds is removed.
  const held = new Map(), lockOf = key => `redline overlay ${key}`;
  /** Hold what is needed and let go of the rest. Over when all of that is so. */
  function tend() {
    const need = needed(), gone = [];
    for (const [key, one] of [...held]) if (!need.has(key)) { held.delete(key); one.free(); gone.push(one.gone); }
    if (navigator.locks) for (const key of need) if (!held.has(key)) {
      const one = { free: () => { one.done = true; } };
      one.got = new Promise(got => { one.gone = navigator.locks.request(lockOf(key), { mode: 'shared' }, () => { got(); return new Promise(free => { if (one.done) free(); else one.free = free; }); }).catch(got); });
      held.set(key, one);
    }
    return Promise.all([...[...held.values()].map(one => one.got), ...gone]);
  }
  /** Files under "over." that no drawing uses any more. */
  async function sweep() {
    const keys = (await store.fileKeys()).filter(key => String(key).startsWith('over.'));
    if (!keys.length) return;
    await tend();
    const used = new Set((await store.listDocs()).flatMap(d => keysOf(d.over)));
    const drop = key => (needed().has(key) ? null : store.dropFile(key, d => keysOf(d.over).includes(key)));
    for (const key of keys) if (!used.has(key) && !needed().has(key)) await (navigator.locks ? navigator.locks.request(lockOf(key), { ifAvailable: true }, lock => lock && drop(key)) : drop(key));
  }
  /** It has come, or it will not: if nothing has it, it goes again. */
  function settled(key) {
    coming.delete(key);
    closeOthers(); tend();
    if (!needed().has(key)) app.saveNow().then(sweep).catch(() => {});
  }
  /** Another drawing came into view in the middle of something: `run` goes on with it when the one with this id is back. */
  function wait(id, key, run) { waiting.set(id, { key, run }); tend(); app.whenFree().then(goOn); }
  /** The drawing in view: what was not finished on it goes on. */
  function goOn() {
    const id = app.doc && app.doc.id, had = id && !app.opening() && waiting.get(id);
    if (had) { waiting.delete(id); Promise.resolve(had.run()).catch(e => console.warn('overlay', e)); } else resume();
  }
  /** What lining up needs to know about a page. STOPPED is thrown if its PDF is closed meanwhile: pdf.js would never answer. */
  async function read(pdf, i) {
    if (!reads.has(pdf)) reads.set(pdf, new Map());
    const had = reads.get(pdf);
    if (!had.has(i)) had.set(i, whileOpen(pdf, async () => {
      const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), text = await page.getTextContent().catch(() => ({ items: [] }));
      return { page, w: vp.width, h: vp.height, words: wordsFrom(text.items, await app.annotsOf(i, pdf), vp.transform) };
    }));
    return had.get(i);
  }

  // An overlay belongs to the sheet it was laid on: it shows in whichever half that sheet is, and its bar when that half is in hand. So each half has
  // pictures of its own, and a comparison of its own, which stay as they are when the other one is taken in hand.
  const sets = new WeakMap();          // an entry of app.views → { pics, doc, pdf: what they are of, mine: what is compared there, told: the sheet on the screen is in the two colours of that }
  function setOf(v) {
    if (!sets.has(v)) sets.set(v, { doc: null, pdf: null, mine: null, told: false, pics: createPictures(app, v, { layers: () => layers(v.doc), on: l => on(l, v.doc), placeOf: (l, page = v.page) => placeOf(l, page), pdfOf: l => pdfOf(l, v.doc), lost, working: is => working(is, v) }) });
    return sets.get(v);
  }
  const here = () => setOf(app.view).pics;
  /** What becomes of an overlay is seen in every half that shows the drawing in hand. */
  const all = fn => { for (const v of app.views) if (v.doc === app.doc) fn(setOf(v).pics); };
  const pics = {
    dress: () => all(p => p.dress()), moved: (l, how) => all(p => p.moved(l, how)), fade: l => all(p => p.fade(l)), pale: x => all(p => p.pale(x)), recolour: l => all(p => p.recolour(l)),
    /** Over when it is there in the half in hand. */
    draw(l) { const mine = here(); all(p => { if (p !== mine) p.draw(l); }); return mine.draw(l); },
    ready: l => here().ready(l), picOf: l => here().picOf(l), mainPic: () => here().mainPic(), shift: (l, x, y) => here().shift(l, x, y), canvases: l => here().canvases(l), forget: key => all(p => p.forget(key)),
    get held() { return here().held; }, get stats() { return here().stats; },
  };

  // Two dense sheets can be more than a tablet has: the browser then ends the app without a word, and would do so again each time the drawing
  // is opened. So it is noted while an overlay is being drawn; if the note is still there at the next start, the overlay stays put away at first.
  const NOTE = 'redline.overlay';
  let died = null;
  try { died = localStorage.getItem(NOTE); localStorage.removeItem(NOTE); } catch { /* private mode */ }
  const drawing = new Set();          // the halves where one is being drawn
  /** Lining up counts as well: that goes on by itself when the drawing is opened again. */
  function note(is = drawing.size > 0 || busy > 0) { const d = is && !document.hidden && (([...drawing].pop() || {}).doc || app.doc); try { if (d) localStorage.setItem(NOTE, d.id); else localStorage.removeItem(NOTE); } catch { /* private mode */ } }
  function working(is, v) { if (is) drawing.add(v); else drawing.delete(v); note(); }
  window.addEventListener('pagehide', () => note(false));
  document.addEventListener('visibilitychange', () => note());
  function putAway() {
    if (!died || !app.doc || app.doc.id !== died) return;
    died = null;
    if (!layers().length || off()) return;
    state().off = true; kept();
    const { doc } = app;
    app.ui.toast('The overlay is hidden. Redline stopped while drawing it.', { label: 'Show', run: () => { if (app.split.to(doc, 'to show it') && off()) toggleAll(); } });
  }
  /** Its picture could not be drawn: the bar says why. */
  function lost(l, e) { l.lost = e && e.message === 'gone' ? 'gone' : e && e.message === 'no page' ? 'page' : 'shut'; paint(); }

  // ---- a new layer ----------------------------------------------------------------------
  const pick = h('input', { type: 'file', id: 'over-file', accept: 'application/pdf,.pdf', hidden: true });
  document.body.append(pick);
  let wanted = {};          // for the file that is being chosen: { doc, mode, instead }
  const choose = how => { wanted = { ...how, doc: app.doc }; pick.click(); };
  pick.addEventListener('change', async e => { const f = e.target.files[0], how = wanted; e.target.value = ''; if (f && (how.doc || app.doc)) await add(f.name, new Uint8Array(await f.arrayBuffer()), how); });

  /** The list to choose from: what has a tab, another sheet of this set, what is on this device, any file. In `mode` 'changes' it is a comparison. */
  async function start({ mode = 'overlay' } = {}) {
    if (!app.doc) return;
    const st = state(), changes = mode === 'changes';
    if (hand.now) hand.stop(true);
    if (changes && layers().length && (st.off || !inChanges())) { st.off = false; return setMode('changes'); }
    if (layers().length >= MOST) return app.ui.toast('Four overlays are the most at once');
    const doc = app.doc, tabs = app.tabs.list.filter(t => !t.current), ids = new Set([doc.id, ...tabs.map(t => t.id)]), box = h('div', { class: 'over-list' });
    const row = (title, text, onclick) => h('button', { class: 'choice', onclick }, h('b', {}, title), text ? h('span', {}, text) : null), of = d => (d && d.pageCount ? `${d.pageCount} ${d.pageCount === 1 ? 'page' : 'pages'}` : '');
    const fetch = (id, name) => async () => { const b = await store.loadFile(id).catch(() => null); if (b) return add(name, new Uint8Array(b), { mode, doc }); app.ui.toast('That drawing is no longer on this device'); };
    const list = d => row(d.name, of(d), fetch(d.id, d.name));
    const fill = docs => {
      const rest = docs.filter(d => !ids.has(d.id)), about = new Map(docs.map(d => [d.id, d])), more = rest.slice(8), every = h('div', {}, rest.slice(0, 8).map(list));
      if (more.length) every.append(h('button', { class: 'btn over-all', onclick: e => { e.currentTarget.replaceWith(...more.map(list)); } }, `Show all ${rest.length}`));
      box.replaceChildren(...[
        tabs.length || doc.pageCount > 1 ? h('h3', { class: 'sheet-group' }, 'Open now') : null,
        ...tabs.map(t => row(t.when ? `${t.name}, ${t.when}` : t.name, of(about.get(t.id)), fetch(t.id, t.name))),
        doc.pageCount > 1 ? row('Another sheet of this set', changes ? 'The same plan on another sheet.' : 'Power over lighting, or one level over another.', () => { app.ui.closeSheet(); choosePage({ name: doc.name, key: 'self', pdf: doc.pdf, mode }); }) : null,
        rest.length ? h('h3', { class: 'sheet-group' }, 'On this device') : null, rest.length ? every : null,
        h('button', { class: 'btn primary over-pick', onclick: () => choose({ mode }), html: `${icon('files', 22)}<span>Choose a PDF…</span>` })].filter(Boolean));
    };
    fill([]);
    app.ui.openSheet(changes ? 'Compare with another revision' : 'Overlay another PDF', box);
    fill(await store.listDocs().catch(() => []));
  }

  /** The pages of `pdf` by how much each is like the sheet in view: the words they share, those of the title block hardly counted. */
  async function likeliest(pdf, skip = -1) {
    const main = await read(app.doc.pdf, app.doc.pageIndex), scores = [], until = performance.now() + 12000;
    for (let i = 0; i < pdf.numPages && performance.now() < until; i++) {
      if (i === skip) continue;
      if (i % 4 === 3) app.ui.busy(`Looking for the sheet that fits… ${i + 1} of ${pdf.numPages}`);
      const p = await read(pdf, i), all = wordsInCommon(p.words, main.words), plan = all.filter(q => q.nx < main.w * 0.75 && q.ny < main.h * 0.8);
      scores.push({ i, n: plan.length + all.length * 0.1 });
    }
    return scores.sort((a, b) => b.n - a.n);
  }
  /** The sheet itself comes first: two dense ones drawn at the same time need more memory than one after the other. */
  const quiet = async () => { const { doc, view } = app, { viewer } = view; for (let t = 0; t < 60000 && app.doc === doc && app.view === view && !viewer.comparing && (viewer.shown !== doc.pageIndex || view.el.layer.classList.contains('loading')); t += 60) await new Promise(r => setTimeout(r, 60)); };
  /** One page that stands out needs no question. */
  const clear = best => !!best.length && best[0].n >= 5 && !(best[1] && best[1].n > best[0].n * 0.7);

  /** Another PDF, from its bytes, over `doc`. `instead`: a layer whose own PDF has gone gets this one. */
  async function add(name, bytes, { mode = 'overlay', instead = null, doc = app.doc } = {}) {
    const { id } = doc, key = `over.${app.sumOf(bytes)}`, still = () => !!app.doc && app.doc.id === id;
    /** Another drawing is in view by now. The file is kept, and it goes on from here when this one is back: nothing may land on the other. */
    const later = () => { app.ui.toast(`The overlay waits on ${doc.name}`); wait(id, key, async () => { const buf = await store.loadFile(key); if (buf) await add(name, new Uint8Array(buf), { mode, instead: instead && layers().find(l => l.id === instead.id) }); }); };
    if (still()) { app.ui.closeSheet(); app.ui.busy('Opening the overlay…'); }
    coming.add(key);
    let asks = false;          // the pages are up to choose from
    try {
      const pdf = await open(key, bytes, name);
      if (pdfs.has(key)) app.closePdf(pdf); else pdfs.set(key, Promise.resolve(pdf));
      await tend();
      if (!(await store.fileKeys()).includes(key)) await store.saveFile(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      const src = { name, key, pdf: await pdfs.get(key), mpps: await scalesOf(bytes, locks.get(key)), mode };
      if (!still()) return later();
      if (instead) {
        const { was } = instead;
        if (was) for (const at of Object.values(instead.pages)) at.page = was.pages[at.page] ?? at.page;          // what came in with a file has only the pages that were in it
        if (key !== (was || instead).key) await swapped(instead, src.pdf);
        Object.assign(instead, { name, key, mpps: src.mpps }); delete instead.lost; delete instead.was;
        app.ui.busy(null); changed(); await pics.draw(instead);
        return;
      }
      let page = 0;
      if (src.pdf.numPages > 1) {
        await quiet();
        const best = await likeliest(src.pdf);
        if (!still()) return later();
        if (!clear(best)) { app.ui.busy(null); asks = true; return choosePage(src, best.map(b => b.i)); }
        page = best[0].i;
      }
      app.ui.busy(null);
      await put(src, page);
    } catch (e) {
      if (e === STOPPED) return later();          // the drawing was closed or got other pages while the two were compared
      console.warn('overlay', e);
      if (/quota/i.test(`${e && e.name}`)) app.ui.alert('There is no room left on this device', 'Remove drawings you no longer need from Files and try again.');
      else if (/Password|destroyed/i.test(`${e && e.name} ${e && e.message}`)) app.ui.toast('It was not opened');
      else app.ui.alert('That file would not open', 'It may not be a PDF, or it may be damaged.');
    } finally { if (still()) app.ui.busy(null); if (!asks) settled(key); }
  }
  /** Another PDF than the one it was lined up with: it lies where that one lay, and what was said of the fit was said of that one. */
  async function swapped(l, pdf) {
    for (const [i, at] of Object.entries(l.pages)) {
      const { w, h } = at.page < pdf.numPages ? await read(pdf, at.page) : at, { turn, s, dx, dy, met, ...rest } = at;
      l.pages[i] = { ...rest, w, h, m: matrix(at), check: 'other' };
    }
  }
  /** Metres a point on each of its pages, as the PDF says: the largest view. That gives the size at once. */
  async function scalesOf(bytes, password) {
    if (bytes.length > BIG) return null;
    const area = v => (v.box[2] - v.box[0]) * (v.box[3] - v.box[1]);
    try { return (readScales(app.PDFLib, await loadDoc(app.PDFLib, bytes, password)) || []).map(v => (v && v.length ? v.slice().sort((a, b) => area(b) - area(a))[0].mpp : null)); } catch { return null; }          // it can be laid over all the same
  }

  /** Small pictures of the pages, the likeliest first. */
  function choosePage(src, order = null, then = i => put(src, i)) {
    const all = Array.from({ length: src.pdf.numPages }, (_, i) => i).filter(i => !(src.key === 'self' && i === app.doc.pageIndex)), top = order ? order.slice(0, 3) : [], list = [...top, ...all.filter(i => !top.includes(i))];
    const doc = app.doc, grid = h('div', { class: 'page-grid' }), queue = [];
    let open = true, going = false, took = false, task = null;
    const pump = async () => {
      if (going) return;
      going = true;
      while (queue.length && open) {
        const { i, c } = queue.shift();
        try {
          const p = await src.pdf.getPage(i + 1), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(260 / v.width, 200 / v.height) });
          c.width = vp.width; c.height = vp.height;
          if (src.key === 'self' && app.views.some(v => v.viewer.copySmall(p, c))) continue;
          try { task = p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, recordImages: true }); await task.promise; await app.darkSheet.small(c, p); } finally { task = null; app.viewer.letGo(p); }
        } catch { /* no picture */ }
      }
      going = false;
    };
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); queue.push({ i: Number(e.target.dataset.i), c: e.target }); } pump(); }, { rootMargin: '200px' });
    list.forEach((i, n) => { const c = h('canvas', { width: 4, height: 3, 'data-i': i }); grid.append(h('button', { class: 'page-tile', onclick: async () => { took = true; app.ui.closeSheet(); if (app.doc === doc) await then(i); if (coming.has(src.key)) settled(src.key); } }, c, h('span', {}, src.key === 'self' ? app.sheets.nameOf(i) : `Page ${i + 1}`, n < top.length ? h('span', { class: 'badge' }, '  · likely') : null))); io.observe(c); });
    app.ui.openSheet(src.key === 'self' ? 'Which sheet of this set?' : `Which page of ${short(src.name)}?`, h('div', {}, order ? h('p', { class: 'muted' }, top.length ? 'No single page fits this sheet clearly. The most likely ones come first.' : 'No page of it fits this sheet clearly.') : null, grid), { wide: true, onClose: () => {
      open = false; io.disconnect(); if (task) task.cancel();
      if (took) return;
      if (app.opening()) wait(doc.id, src.key, async () => choosePage(src.key === 'self' ? { ...src, pdf: app.doc.pdf } : src, order, then));          // not called off: another drawing is coming into view
      if (coming.has(src.key)) settled(src.key);
    } });
  }

  async function put(src, page) {
    const doc = app.doc, st = state() || (doc.over = { v: 1, pale: 1, layers: [] }), used = new Set(st.layers.map(l => l.color));
    const l = { id: newId(), name: src.key === 'self' ? app.sheets.nameOf(page) : src.name, key: src.key, color: INKS.find(c => !used.has(c)) || INKS[0], ...NEW, mpps: src.mpps || null, pages: {}, ...(st.filed ? { added: true } : {}) };
    app.pushUndo({ take: l.id }); app.ui.refresh();
    st.layers.unshift(l);
    st.cur = l.id; st.off = false; st.mode = src.mode === 'changes' ? 'changes' : null;
    if (app.compare.on) app.compare.stop();
    await fitOn(l, page, { step: false });
  }

  // ---- lining up --------------------------------------------------------------------------
  /** The way the stage draws the sheet: in any other pdf.js would read it a second time. */
  const asShown = pdf => ({ annotationMode: FORMS_ON_TOP, ...app.viewer.options(pdf) });
  const mainMpp = () => app.scaleOf(app.doc.pageIndex);
  const mppOf = (l, page) => (l.key === 'self' ? app.scaleOf(page) : (l.mpps || [])[page] || null);
  /** The lines of page `page` of a layer and of the sheet in view, as the snaps read them, or null where one of the two has none. `stale`: nobody wants them any more. */
  const guest = async (l, page = placeOf(l).page) => ({ pdf: await pdfOf(l), page, layers: l.key === 'self' ? app.doc.layers : null });
  async function linesOf(l, page, stale) {
    const over = await app.snap.linesOf(await guest(l, page), { stale, drawing: () => !pics.ready(l) && !l.lost }), main = over && await app.snap.linesOf(null, { stale });
    return main && { over, main };
  }
  const pending = (l, page = app.doc.pageIndex) => !!l.next && l.next[page] !== undefined;
  const drop = (l, page) => { if (l.next) { delete l.next[page]; if (!Object.keys(l.next).length) delete l.next; } };
  /** No lining up of this one counts any more. */
  const halt = l => { runs.delete(l); delete l.busy; delete l.fitting; };
  /**
   * Lay page `page` of a layer on the sheet in view: at once in the middle, then where words and lines say. It is noted in `next` until it is done: with another
   * sheet or drawing in view it stops, and `resume` starts it again. `step`: Undo puts it back where it lay.
   */
  async function fitOn(l, page, { step = true } = {}) {
    const { doc, view } = app, at = doc.pageIndex, me = {}, there = l.pages[at], had = there && (there.sure || (there.by && there.by !== 'stopped')) && there.page === page ? there : null;
    let own = null;
    const still = () => runs.get(l) === me && app.doc === doc && app.view === view && doc.pageIndex === at && layers().includes(l);
    const say = text => { if (still()) { l.busy = text; status(); } };
    const undo = step ? app.pushUndo({ lie: l.id, sheet: at, place: there ? { ...there } : null }) : null;
    runs.set(l, me); l.next = { ...l.next, [at]: page };
    busy++; l.busy = 'Opening…'; delete l.lost; note(); app.ui.refresh(); changed();
    try {
      const pdf = await pdfOf(l);
      // Nobody waits for a PDF that is closed meanwhile, or nothing would ever be lined up again: `busy` would stay.
      await whileOpen(pdf, () => whileOpen(doc.pdf, async () => {
        const o = await read(pdf, page), m = await read(doc.pdf, at);
        if (!still()) return;
        const a = mppOf(l, page), b = mainMpp(), s = a && b ? a / b : Math.max(m.w, m.h) / Math.max(o.w, o.h), size = { page, w: o.w, h: o.h, W: m.w, H: m.h };
        if (!had) { l.pages[at] = { ...size, turn: 0, s, dx: (m.w - o.w * s) / 2, dy: (m.h - o.h * s) / 2, sure: 0, by: '' }; delete l.left; }
        l.fitting = true; compareNow(); pics.dress();
        l.busy = 'Lining up…'; paint();
        await quiet();
        if (!still()) return;
        const mine = pics.mainPic() || (own = await pictureOf(m, asShown(doc.pdf)));          // now, while the steps of drawing it are still there
        for (let i = 0; i < 100 && still() && !pics.ready(l) && !l.lost; i++) { await pics.draw(l); if (!pics.ready(l)) await new Promise(r => setTimeout(r, 100)); }
        if (!still() || l.lost) return;
        const f = await lineUpPages({ ...o, mpp: a, pic: pics.picOf(l) }, { ...m, mpp: b, pic: mine }, { options: app.viewer.options(pdf), stop: () => !still(), lines: stop => linesOf(l, page, stop), say: (n, of) => say(`Trying the usual scales, ${n} of ${of}…`) });
        if (!f || !still()) return;
        app.overlay.lastFit = f;
        drop(l, at);
        if (f.sure || !had) l.pages[at] = { ...size, turn: f.turn, s: f.s, dx: f.dx, dy: f.dy, sure: f.sure, by: f.by, votes: f.votes };
        else { app.ui.toast('It could not be lined up by itself. It stays where it was.'); unstep(undo); }
        pics.moved(l, { glide: true });
        kept();
      }));
    } catch (e) {
      if (still() && e !== STOPPED) lost(l, e);
    } finally {
      if (own) own.canvas.width = own.canvas.height = 0;
      busy--; note();
      if (runs.get(l) === me) halt(l);
      view.viewer.letGo((await read(doc.pdf, at).catch(() => ({}))).page);
      if (app.doc === doc) changed(); else resume();
    }
    if (app.doc === doc && doc.pageIndex === at && layers().includes(l) && !hand.now) await pics.draw(l);
  }
  /** What was being lined up on this sheet when the person went elsewhere: it starts again. One after the other. */
  function resume() {
    if (!app.doc || off() || hand.now || busy || app.opening()) return;
    const at = app.doc.pageIndex, l = layers().find(x => x.on && !x.lost && pending(x, at));
    if (l) fitOn(l, l.next[at], { step: false });
  }
  /** Nobody waits for it any more: it stays where it lies. Shown at once, though the run may take a moment to notice. */
  function stopFit(l) {
    if (!runs.has(l)) return false;
    const at = app.doc.pageIndex, p = l.pages[at];
    halt(l); drop(l, at);          // or it would start again at once
    if (p && !p.sure && !p.by) l.pages[at] = { ...p, by: 'stopped' };
    changed(); return true;
  }
  app.keys.onEsc(65, () => { const l = cur(); return !!l && !!l.fitting && stopFit(l); });
  /** Which sheet of the overlay belongs on the one in view, and where. */
  async function nextPage(l) {
    const pdf = await pdfOf(l).catch(e => { lost(l, e); });
    if (!pdf) return;
    if (pdf.numPages === 1) return fitOn(l, 0);
    const doc = app.doc, at = doc.pageIndex;
    app.ui.busy('Looking for the sheet that fits…');
    const best = await likeliest(pdf, l.key === 'self' ? at : -1).catch(e => { if (e !== STOPPED) throw e; }).finally(() => app.ui.busy(null));
    if (!best || app.doc !== doc || doc.pageIndex !== at) return;
    if (!clear(best)) return choosePage({ name: l.name, key: l.key, pdf }, best.map(b => b.i), i => fitOn(l, i));
    return fitOn(l, best[0].i);
  }
  const hand = createHand(app, pics, {
    placeOf, paint: () => paint(),
    placeAt: ({ l, page, was }, m, met) => { l.pages[page] = { page: was.page, w: was.w, h: was.h, W: was.W, H: was.H, m: m.slice(), sure: 2, by: 'hand', ...(met === undefined ? {} : { met }) }; kept(); },
    begin(l) { const st = state(); halt(l); st.cur = l.id; st.off = false; l.on = true; changed(); if (!pics.ready(l)) pics.draw(l); },
    end({ l, doc, page, was, back }, keep) {
      if (!keep && back.length) l.pages[page] = was;
      if (keep && !back.length && was.check) { const { check, met, ...at } = l.pages[page]; l.pages[page] = { ...at, sure: 2, by: 'hand' }; }          // looked at, and it is right as it lies. That the lines meet was said of the sheet before
      if (keep && JSON.stringify(l.pages[page]) !== JSON.stringify(was)) { drop(l, page); if (app.doc === doc) { app.pushUndo({ lie: l.id, sheet: page, place: was }); app.ui.refresh(); } }
      if (app.doc !== doc) return;
      pics.moved(l); changed(); pics.draw(l);
    },
    sizes: l => { const at = placeOf(l), a = mppOf(l, at.page), b = mainMpp(); return [a && b ? a / b : 0, app.viewer.size.w / at.w, app.viewer.size.h / at.w]; },
    guest,
    async sheets({ l }, stale) {
      const at = placeOf(l).page, pdf = await pdfOf(l), over = await read(pdf, at), main = await read(app.doc.pdf, app.doc.pageIndex), lines = await linesOf(l, at, stale);
      return { over: { ...over, mpp: mppOf(l, at), pic: pics.picOf(l), lines: lines && lines.over }, main: { ...main, mpp: mainMpp(), pic: pics.mainPic(), lines: lines && lines.main }, options: app.viewer.options(pdf), mainOptions: asShown(app.doc.pdf) };
    },
  });

  // ---- what changed ------------------------------------------------------------------------------
  /** Somebody else lays a PDF over the sheet (carry.js, compare.js): his is the one to see. */
  const taken = v => { const st = state(v.doc); setOf(v).mine = null; if (st) { st.mode = null; if (v.doc !== app.doc) app.saveSoon(); } changed(); };
  /** Grey for what both have, a colour for what only one has: the comparison of the viewer, with the place of the current overlay. Again only if something about it is other than before. */
  const compareNow = () => { for (const v of app.views) if (v.doc === app.doc) compareIn(v); };
  /** `v`: the half. It stays that one until its PDF is there. */
  async function compareIn(v) {
    const { doc, viewer } = v, s = setOf(v), l = cur(doc), want = !!l && inChanges(doc) && on(l, doc) && !(hand.now && hand.now.doc === doc) && !l.fitting && !l.lost;
    if (!want) { if (s.mine) { s.mine = null; viewer.setCompare(null); } return; }
    const what = JSON.stringify([l.id, l.key, l.pages]);
    if (s.mine === what) return;
    let pdf;
    try { pdf = await pdfOf(l, doc); } catch (e) { return lost(l, e); }
    if (!app.views.includes(v) || v.doc !== doc || cur(doc) !== l || !inChanges(doc) || s.mine === what) return;
    s.mine = what; s.told = false; paint();
    viewer.setCompare(pdf, i => { const at = placeOf(l, i); return at && at.page < pdf.numPages ? { page: at.page, m: matrix(at), ...s.pics.forCompare(l, at), failed: e => lost(l, e) } : null; }, () => taken(v));
    s.pics.dress();
  }
  /** The viewer has put up a sheet, or a part of it. Until it is in the two colours the bar does not say what these are: the plain drawing would read as "nothing has changed". */
  function drawn(what, area, v = app.view) {
    const s = setOf(v);
    if (what === 'page') { renewIn(v); if (!v.act) compareIn(v); }          // of a sheet that is turned beside the one in hand nobody else tells
    s.pics.drawn(what, area);
    const is = what === 'base' ? !!s.mine && v.viewer.comparing : what === 'page' ? false : s.told;
    if (is !== s.told) { s.told = is; if (v.act && inChanges()) paint(); }
  }
  function setMode(mode) { const st = state(); if (!st) return; if (hand.now) hand.stop(true); st.mode = mode === 'changes' ? mode : null; if (mode === 'changes') cur().on = true; changed(); if (mode !== 'changes') pics.draw(); }

  /** It is stored, with the time: of two copies of it the newer one counts (`merge`). */
  function kept() { const st = state(); if (st) st.at = Date.now(); if (app.doc) app.saveSoon(); }
  /** Something about the overlays is different: what is on the sheet, the bar and the button in the strip follow, and it is kept. */
  function changed() { kept(); tend(); compareNow(); pics.dress(); paint(); app.emit('overlay'); resume(); }
  function toggleAll() {
    const st = state();
    if (!app.doc) return;
    if (!st || !st.layers.length) return start();
    if (hand.now) hand.stop(true);
    if (app.overlay.on) st.off = true; else { st.off = false; if (!st.layers.some(l => l.on)) for (const l of st.layers) l.on = true; }
    changed();
    if (!st.off) pics.draw();
  }

  // ---- the bar --------------------------------------------------------------------------------------
  // On a phone the button beside it says the second half.
  const CHECK = { sheet: 'This sheet has changed. Line it up again.', over: 'The sheet laid over it has changed. Line it up again.', maybe: 'This sheet may have changed. Check its place.', other: 'It is another PDF now. Check its place.' };
  const verdict = l => {
    const at = placeOf(l);
    return l.busy ? ['', l.busy] : !l.lost && pending(l) ? ['', 'Not lined up yet'] : l.lost === 'gone' ? ['bad', 'Its PDF is no longer on this device'] : l.lost === 'page' ? ['bad', 'That page is no longer in its PDF'] : l.lost ? ['bad', 'Its PDF would not open'] : !at ? ['', l.left ? 'The sheet it was on has gone' : 'Not on this sheet'] : at.check ? ['warn', (CHECK[at.check] || CHECK.maybe).split(app.look.phone ? /\. .*$/ : null)[0]] : at.by === 'hand' ? (at.met ? ['good', 'Matched by hand'] : at.met === false ? ['warn', app.look.phone ? 'By hand. The lines do not meet.' : 'Placed by hand. The lines do not meet.'] : ['', 'Placed by hand'])
      : at.by === 'stopped' ? ['', 'Not lined up yet'] : at.sure === 2 ? ['good', 'Lined up by itself'] : at.sure === 1 ? ['warn', `${app.look.phone ? 'By' : 'Lined up by'} ${at.votes} words only. Check it.`] : ['bad', 'Could not line this up'];
  };
  const btn = (name, label, onclick, extra = {}) => h('button', { class: 'tb', 'data-key': label, title: label, 'aria-label': label, html: `${icon(name)}<span class="lbl">${label}</span>`, onclick, ...extra });
  const only = (name, label, onclick, extra = {}) => h('button', { class: 'tb icon', 'data-key': label, 'aria-label': label, title: label, html: icon(name), onclick, ...extra });
  const sw = c => h('span', { class: c ? 'sw' : 'sw mixed', style: c ? `--c:${c}` : null });
  const colourName = c => (c ? (COLORS.find(([v]) => v === c) || [, ['Orange', 'Teal', 'Pink', 'Green'][INKS.indexOf(c)] || 'Its colour'])[1] : 'Its own colours');

  /** On a phone the bar stands in the place of the options: it makes room for a tool, and for what is picked. */
  const inTheWay = () => app.look.phone && !hand.now && !busy && (app.tool !== 'select' || app.picked().length > 0);
  function paint() {
    const l = cur(), show = !!l && !off() && !inTheWay();
    app.ui.redraw(bar, () => {
      bar.replaceChildren();
      bar.classList.remove('needs');
      bar.hidden = !show;
      stage.classList.toggle('overlaid', show);
      if (show) bar.append(...(hand.now ? handParts() : parts(l)));
    });
    if (show) tighten();
  }
  /** Only the words: the slider may have a finger on it. */
  function status() { const l = cur(), e = bar.querySelector('.over-said'); if (!l || !e || hand.now) return paint(); const [kind, text] = verdict(l); e.className = `over-said ${kind}`; e.lastChild.textContent = text; tighten(); }

  function parts(l) {
    const list = layers(), changes = inChanges(), { told } = setOf(app.view), at = placeOf(l), [kind, text] = verdict(l), name = nameOf(l);
    const chips = list.length < 2 ? null : h('div', { class: 'over-chips', role: 'group', 'aria-label': 'Overlays' }, list.map(x => h('button', {
      class: x.on ? 'over-chip' : 'over-chip dim', 'data-key': x.id, 'aria-pressed': String(x === l), 'aria-label': `${nameOf(x)}${x.on ? '' : ', hidden'}`, title: nameOf(x), onclick: () => { state().cur = x.id; changed(); },
    }, sw(x.color), h('b', {}, nameOf(x)))));
    const eye = only(l.on ? 'eye' : 'eyeoff', 'Show the overlay', () => { l.on = !l.on; changed(); if (l.on) pics.draw(l); }, { 'aria-pressed': String(l.on), title: l.on ? 'Hide this overlay' : 'Show this overlay' });
    const colour = h('button', { class: 'tb icon over-colour', 'data-key': 'Colour', 'aria-label': `Colour: ${colourName(l.color)}`, title: `Colour: ${colourName(l.color)}`, onclick: e => app.ui.openPop(e.currentTarget, h('div', { class: 'over-pop' }, colours(l))) }, sw(l.color));
    const who = h('div', { class: 'over-who' }, h('b', { title: name }, name), h('span', { class: `over-said ${kind}`, role: 'status' }, h('i', { class: 'dot' }), h('span', {}, text)));
    const fade = h('input', { type: 'range', 'data-key': 'Fade', min: 0, max: 100, step: 1, value: Math.round(l.fade * 100), 'aria-label': 'How strong the overlay is' });
    const fill = () => { fade.style.setProperty('--n', fade.value / 100); fade.setAttribute('aria-valuetext', `${fade.value} percent`); };
    fade.addEventListener('input', () => { l.fade = fade.value / 100; fill(); pics.fade(l); kept(); });
    fill();
    const how = changes ? h('div', { class: told ? 'over-key' : 'over-key waits' }, h('b', { role: 'status' }, told ? '' : 'Comparing…'), h('span', {}, sw('var(--here)'), 'Only in this drawing'), h('span', {}, sw('var(--there)'), 'Only in the overlay'))
      : h('label', { class: 'over-fade', style: `--c:${l.color || 'var(--ink-2)'}` }, h('span', { class: 'lbl' }, 'Fade'), fade);
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, [[false, 'Overlay'], [true, 'What changed']].map(([v, t]) => h('button', { 'data-key': t, 'aria-pressed': String(v === changes), onclick: () => { if (v !== changes) setMode(v ? 'changes' : null); } }, t)));
    // What to do next stands where Line up stands: nothing can be lined up that is not there.
    const first = l.lost === 'gone' ? btn('files', 'Choose the PDF again', () => choose({ instead: l })) : l.lost === 'shut' ? btn('redo', 'Try again', () => { delete l.lost; changed(); pics.draw(l); }) : l.lost === 'page' ? btn('points', 'Choose the page', () => anotherPage(l))
      : !at ? btn('points', 'Lay it on this sheet', () => nextPage(l)) : btn('points', 'Line up', e => lineUpPop(l, e.currentTarget), { 'aria-haspopup': 'true' });
    first.classList.add('over-first');
    if (l.busy && !l.fitting) first.disabled = true;          // while it is being lined up the hand can take over
    else if (!l.fitting && (l.lost || !at || at.check || (!at.sure && at.by !== 'hand') || at.met === false)) first.classList.add('primary');
    const needs = !at || !!l.lost;
    bar.classList.toggle('needs', needs);
    return [chips, needs ? null : eye, chips ? null : colour, who, needs ? null : how, needs ? null : seg, h('span', { class: 'over-gap' }), first, only('more', 'Overlay options', e => options(l, e.currentTarget), { 'aria-haspopup': 'true' }), only('close', 'Take the overlay off', () => remove(l))].filter(Boolean);
  }
  function handParts() {
    const [what, more] = hand.words(), { mode, back } = hand.now;
    return [h('div', { class: 'over-say', role: 'status' }, h('b', {}, what), more ? h('span', {}, more) : null),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Line up by hand' }, [['move', 'Drag it'], ['points', 'Match points']].map(([v, t]) => h('button', { 'data-key': t, 'aria-pressed': String(mode === v), onclick: () => hand.setMode(v) }, t))),
      h('div', { class: 'over-do' }, btn('undo', 'Undo', hand.undo, { disabled: !back.length }), h('button', { class: 'tb', 'data-key': 'Cancel', onclick: () => hand.stop(false) }, 'Cancel'), h('button', { class: 'tb primary', 'data-key': 'Done', onclick: () => hand.done() }, 'Done'))];
  }
  /** Too little room: first the words that say nothing new give way, then the names, at last there are two rows. What it says about the fit always stays. */
  function tighten() {
    bar.dataset.tight = 0;
    if (app.look.phone) return;
    for (let n = 1; n <= 4 && bar.scrollWidth > bar.clientWidth + 1; n++) bar.dataset.tight = n;
  }
  let width = 0;
  new ResizeObserver(() => { if (bar.clientWidth === width || bar.hidden) return; width = bar.clientWidth; tighten(); }).observe(bar);

  // ---- what its buttons open ----
  const colours = l => h('div', { class: 'pop-grid' }, [null, ...INKS, ...COLORS.map(([c]) => c).filter(c => c !== '#ffffff' && !INKS.includes(c))].map(c => h('button', { class: 'chip swatch', 'aria-label': colourName(c), title: colourName(c), 'aria-pressed': String(l.color === c), onclick: () => { l.color = c; app.ui.closePop(); pics.recolour(l); changed(); } }, sw(c))));
  function lineUpPop(l, a) {
    const row = (t, text, f) => h('button', { class: 'choice', onclick: () => { app.ui.closePop(); f(); } }, h('b', {}, t), h('span', {}, text));
    app.ui.openPop(a, h('div', { class: 'over-pop' },
      row('Match points', `${app.look.pc ? 'Click' : 'Tap'} a corner on each. One pair moves it, two set size and turn as well.`, () => hand.start(l, 'points')),
      row('Drag it', `Slide it over with ${app.look.pc ? 'the mouse' : 'a finger'}.`, () => hand.start(l, 'move')),
      l.fitting ? row('Stop', 'Leave it where it lies now.', () => stopFit(l)) : row('Line up by itself again', 'By the words and lines both sheets have.', () => fitOn(l, placeOf(l).page))));
  }
  async function anotherPage(l) {
    const pdf = await pdfOf(l).catch(e => { lost(l, e); });
    if (pdf) choosePage({ name: l.name, key: l.key, pdf }, null, i => fitOn(l, i));
  }
  function options(l, a) {
    const st = state(), list = st.layers, again = () => { app.ui.closePop(); changed(); }, row = (t, ...k) => h('div', { class: 'over-row' }, h('span', {}, t), ...k);
    const pale = h('input', { type: 'range', min: 10, max: 100, step: 1, value: Math.round((st.pale ?? 1) * 100), 'aria-label': 'How strong this drawing is' }), fill = () => pale.style.setProperty('--n', (pale.value - 10) / 90);
    pale.addEventListener('input', () => { st.pale = pale.value / 100; fill(); pics.dress(); kept(); });
    fill();
    const line = (t, f, extra = {}) => h('button', { class: 'over-line', onclick: () => { app.ui.closePop(); f(); }, ...extra }, t);
    app.ui.openPop(a, h('div', { class: 'over-pop' },
      h('h3', {}, 'Its colour'), colours(l),
      row('It lies', h('div', { class: 'seg' }, [[true, 'Under the lines'], [false, 'On top']].map(([v, t]) => h('button', { 'aria-pressed': String(!!l.under === v), onclick: () => { l.under = v; again(); } }, t)))),
      row('This drawing', h('div', { class: 'over-fade', style: '--c:var(--ink-2)' }, pale)),
      h('div', { class: 'over-lines' },
        l.lost === 'gone' ? null : line('Another page…', () => anotherPage(l)),
        list.length < MOST ? line('Add another PDF…', () => { st.off = false; start({ mode: st.mode || 'overlay' }); }) : null,
        list.length > 1 ? line('Move up', () => { const i = list.indexOf(l); list.splice(i, 1); list.splice(i ? i - 1 : list.length, 0, l); changed(); }, { disabled: list[0] === l || undefined }) : null,
        line('Export with the overlay', exportWith))));
  }

  // ---- Undo -----------------------------------------------------------------------------------------
  // Laying one on, taking it off and giving it another place are steps, in the same row as the markups. How it looks (fade, colour, hidden, on top) is
  // no step, as zooming is none: an overlay that comes back looks as it did when it went. A step holds only what it is about, never all overlays as they were.
  /**
   * Do what a step says: { put: a layer, at, cur, mode }, { take: id }, { lie: id, sheet, place }. Gives the step that takes it back, and in words what is
   * so now (null if there was nothing to do). `as`: the layer itself, if it is still at hand.
   */
  function act(op, as = null) {
    const st = state() || (app.doc.over = { v: 1, pale: 1, layers: [] }), id = op.put ? op.put.id : op.take || op.lie, i = st.layers.findIndex(l => l.id === id), l = st.layers[i];
    if (hand.now) hand.stop(false);
    if (op.put) {
      if (l) return [{ take: id }, null];
      const back = as || plain(op.put);
      st.layers.splice(Math.min(op.at, st.layers.length), 0, back);
      st.out = (st.out || []).filter(x => x !== id);
      Object.assign(st, { cur: op.cur, mode: op.mode, off: false });
      changed(); pics.draw();
      return [{ take: id }, `${nameOf(back)} is back on the drawing`];
    }
    if (!l) return [op, null];
    if (op.take) {
      const back = { put: plain(l), at: i, cur: st.cur, mode: st.mode }, name = nameOf(l);
      halt(l);
      st.layers.splice(i, 1);
      if (st.cur === id) st.cur = st.layers.length ? st.layers[Math.min(i, st.layers.length - 1)].id : null;
      if (!st.layers.length) Object.assign(st, { off: false, mode: null });
      st.out = [...(st.out || []), id].slice(-60);          // what is left says that there was one: a backup does not bring it back
      changed();
      return [back, `${name} is off the drawing`];
    }
    const { sheet, place } = op, back = { lie: id, sheet, place: l.pages[sheet] ? { ...l.pages[sheet] } : null }, where = sheet === app.doc.pageIndex ? '' : ` on ${app.sheets.nameOf(sheet)}`;
    halt(l); drop(l, sheet);
    if (place) l.pages[sheet] = { ...place }; else delete l.pages[sheet];
    pics.moved(l); changed(); pics.draw(l);
    return [back, place ? `${nameOf(l)} lies where it did before${where}` : `${nameOf(l)} is off ${where ? where.slice(4) : 'this sheet'}`];
  }
  /** A step that came to nothing. */
  function unstep(step) {
    const s = app.undoStack, i = step ? s.lastIndexOf(step) : -1;
    if (i < 0) return;
    if (i === s.length - 1) app.dropUndo(); else s.splice(i, 1);
    app.ui.refresh();
  }
  function remove(l) {
    const { doc } = app;
    if (hand.now) hand.stop(true);
    const [back, text] = act({ take: l.id }), step = app.pushUndo(back);
    app.ui.refresh(); just = l; tend();
    app.ui.toast(text, { label: 'Undo', run: () => {
      if (!app.split.to(doc, 'and press Undo there')) return;
      if (app.doc !== doc) return app.ui.toast('This can no longer be undone');          // opened anew since, and its steps with it
      unstep(step); act({ ...back, put: l }, l);
    }, gone: () => { just = null; tend(); } });
  }

  // ---- in the PDF --------------------------------------------------------------------------------------
  /** The sheets that have something laid over them, for the export: { index, layers }, the lowest first. `every`: what is hidden now as well, what could not be shown, and what is just being lined up once more, where it lies. */
  const laid = (every = false) => Array.from({ length: app.doc ? app.doc.pageCount : 0 }, (_, index) => ({ index, layers: layers().filter(l => (every || (l.on && !l.lost)) && placeOf(l, index) && (!pending(l, index) || (every && placeOf(l, index).by))).reverse() })).filter(s => s.layers.length);
  /** The pages of an overlay as they go into a file. None if its PDF is gone, or will not open: one with a password asks for it, as on the screen. `seen`: with its layers as they are on the screen, not as its own PDF has them. */
  async function pagesOf(l, seen = false) {
    try {
      const buf = await store.loadFile(l.key), read = async () => (await loadDoc(app.PDFLib, new Uint8Array(buf), locks.get(l.key))).getPages();
      const pages = buf ? await read().catch(e => { if (l.unfiled) throw e; return pdfOf(l).then(read); }) : [];          // one that the file has not got anyway is not asked for with every Save
      if (seen && pages.length) asOnScreen(app.PDFLib, pages[0].doc, app.doc.layers);
      return pages;
    } catch (e) { console.warn('the overlay for the file', e); return []; }
  }
  /** The drawing with its markups, and behind each sheet that has overlays the same sheet with them. `without`: the overlays of these sheets that could not be put in. */
  async function build(sheets = laid(), seen = true) {
    const { addOverlayPages } = await import('./overlay-pdf.js'), L = app.PDFLib, { doc } = app, over = JSON.parse(JSON.stringify(state())), pdf = await loadDoc(L, await app.buildPdf({ flatten: false })), srcs = new Map([['self', pdf.getPages()]]);
    for (const l of new Set(sheets.flatMap(s => s.layers))) if (!srcs.has(l.key)) srcs.set(l.key, await pagesOf(l, seen));
    const without = [...new Set(sheets.flatMap(({ index, layers: on }) => on.filter(l => !srcs.get(l.key)[placeOf(l, index).page])))];
    const { left, to } = addOverlayPages(L, pdf, forFile(L, pdf, over, sheets, { pagesOf: key => srcs.get(key), name: l => `Overlay: ${short(l.name)}` }));
    if (app.doc === doc) await app.sheets.carryLabels(pdf, to);          // a sheet keeps its number
    return { bytes: await pdf.save(), left, without };
  }
  /**
   * What Save writes. A file that came with the overlays in it keeps them: they would be gone for everybody else who opens it. Gives { bytes, without, done }:
   * without: the names of those that its file has and that cannot be put in again, so that Save asks before it takes them out; absent: these, and those laid on
   * since that cannot be put in either; done(): it is written.
   */
  async function forSave() {
    const { doc } = app, sheets = state() && state().filed ? laid(true) : [], own = new Set(sheets.flatMap(s => s.layers)), { bytes, without: not } = sheets.length ? await build(sheets, false) : { bytes: await app.buildPdf({}), without: [] };
    const names = list => [...new Set([...(doc.overIn || []), ...list.map(l => l.name)].map(short))], due = not.filter(l => !l.unfiled);
    return { bytes, without: names(due.filter(l => !l.added)), absent: names(due), done() { doc.overIn = null; for (const l of own) { delete l.added; if (not.includes(l)) l.unfiled = true; else delete l.unfiled; } } };
  }
  const toFile = async () => (await forSave()).bytes;
  /** The names of the overlays that the file of this drawing (as it is stored) has and this device has not. */
  async function lacking(d) {
    const gone = [];
    for (const l of (d.over && d.over.filed && d.over.layers) || []) if (l.key !== 'self' && !l.added && !l.unfiled && !(await store.hasFile(l.key))) gone.push(l.name);
    return [...new Set([...(d.overIn || []), ...gone].map(short))];
  }
  /**
   * The overlays that a file had in it (`over` of importPdf), for the drawing it becomes; `had`: what lies over that already. Where this device has the PDF of
   * one it is laid on from that; else from what was in the file. Gives { over, changed, gone, missing, said, done }: missing: the names of those that could not be
   * kept here, with what is to be said about them; over: null if there are no others; done once the drawing is stored.
   */
  async function fromFile({ over: came, files, changed, gone }, had = null) {
    const done = [], end = () => done.forEach(f => f()), not = [], inFile = new Set(came.layers.map(l => l.id));
    let full = false;
    for (const l of came.layers) try {
      if (l.key === 'self') continue;
      done.push(await expect([l.key]));
      if (await store.hasFile(l.key)) continue;
      const { pages, mpps, bytes } = files.get(l.id), b = await bytes(), key = `over.${app.sumOf(b)}`, was = { key: l.key, color: l.color, pages };
      done.push(await expect([key]));
      if (!(await store.hasFile(key))) await store.saveFile(key, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      for (const at of Object.values(l.pages)) at.page = pages.indexOf(at.page);
      Object.assign(l, { key, was, color: null, mpps });
    } catch (e) { console.warn('the overlay in the file', e); not.push(l); full ||= /quota/i.test(`${e && e.name}`); }
    const one = not.length === 1, missing = not.map(l => l.name), said = !not.length ? '' : `${full ? `There was no room on this device for the ${one ? 'overlay' : 'overlays'} in it` : `The ${one ? 'overlay' : 'overlays'} in it would not open here`}: ${one ? 'that is' : 'they are'} only in the file.`;
    came.layers = came.layers.filter(l => !not.includes(l));
    if (not.length && !came.layers.length) return { over: null, missing, said, done: end };
    if (had && Array.isArray(had.layers)) {          // one whose PDF is gone from here lies as it does in the file, with what was in that
      const gone = []; for (const l of had.layers) if (l.key !== 'self' && came.layers.some(x => x.id === l.id) && !(await store.hasFile(l.key))) gone.push(l);
      had = { ...had, layers: had.layers.filter(l => !gone.includes(l)) };
    }
    const over = merge(had, came); for (const l of over.layers) { delete l.unfiled; if (inFile.has(l.id)) delete l.added; else l.added = true; }
    const odd = new Set(over.layers.flatMap(l => Object.entries(l.pages).filter(([, at]) => at.check).map(([i]) => Number(i))));
    return { over: { ...over, filed: true }, changed: changed.filter(i => odd.has(i)), gone, missing, said, done: end };
  }
  async function exportWith() {
    if (!app.doc.writable) return app.ui.exportSheet();
    if (!(await app.drafts.settle('export'))) return;
    const n = laid().length, loose = laid().filter(s => s.layers.some(l => { const at = placeOf(l, s.index); return at.check || at.met === false || (!at.sure && at.by !== 'hand'); })).map(s => app.sheets.nameOf(s.index));
    app.ui.busy('Building PDF…');
    try {
      const { bytes, without } = await build();
      const wrong = [loose.length ? `${loose.length > 3 ? `On ${loose.length} sheets` : `On ${listed(loose)}`} it is not lined up.` : '', without.length ? `${listed(without.map(nameOf))} would not open and ${without.length === 1 ? 'is' : 'are'} not in it.` : ''].filter(Boolean).join(' ');
      app.ui.deliver(bytes, app.exportName('with overlay'), 'application/pdf', `${n === 1 ? 'The sheet with its overlay is the page after it.' : `Each of the ${n} sheets with an overlay has it on the page after it.`} Every overlay is a layer that Revu can switch off.${wrong && ` ${wrong}`}`, null, wrong);
    } catch (e) { console.error(e); app.ui.alert('Export did not work', String((e && e.message) || e)); } finally { app.ui.busy(null); }
  }
  app.ui.addExport({ order: 5, build: () => (laid().length || (app.doc && (app.doc.overIn || layers().some(l => l.on && l.lost))) ? h('p', { class: 'muted over-out' }, 'The overlay is not in the file.') : null) });
  app.ui.addExport({ order: 25, build: () => (laid().length ? h('button', { class: 'choice', onclick: exportWith }, h('b', {}, 'With the overlay'), h('span', {}, 'A page more behind each sheet that has one, as a layer to switch on and off.')) : null) });

  // ---- drawings and sheets come and go ------------------------------------------------------------------------------
  /** Sheets have been moved, taken out or turned: the overlays go with them. */
  app.on('pages', ({ map, turned }) => {
    if (!app.doc) return;
    /** A page of w × h turned clockwise: the points as they were → as they are. */
    const spin = (w, hh) => { let m = [1, 0, 0, 1, 0, 0]; for (let q = 0; q < ((turned.quarters % 4) + 4) % 4; q++, [w, hh] = [hh, w]) m = times([0, 1, -1, 0, hh, 0], m); return m; }, across = turned && turned.quarters % 2;
    for (const l of [...layers(), ...(just && !layers().includes(just) ? [just] : [])]) {
      const pages = {}, next = {}, had = Object.keys(l.pages || {}).length;
      halt(l);          // it was worked out for the sheet as it was: it starts again
      for (const [i, page] of Object.entries(l.next || {})) { const to = map(Number(i)), from = l.key === 'self' ? map(page) : page; if (to >= 0 && from >= 0) next[to] = from; }
      for (const [i, at] of Object.entries(l.pages || {})) {
        const to = map(Number(i)), page = l.key === 'self' ? map(at.page) : at.page;
        if (to < 0 || page < 0) continue;
        const { turn, s, dx, dy, ...rest } = at;
        if (turned && Number(i) === turned.page) pages[to] = { ...rest, page, m: times(spin(at.W, at.H), matrix(at)), ...(across ? { W: at.H, H: at.W } : {}) };
        else if (turned && l.key === 'self' && at.page === turned.page) pages[to] = { ...rest, page, m: times(matrix(at), invert(spin(at.w, at.h))), ...(across ? { w: at.h, h: at.w } : {}) };
        else pages[to] = { ...at, page };
      }
      l.pages = pages;
      if (Object.keys(next).length) l.next = next; else delete l.next;
      if (had && !Object.keys(pages).length) l.left = true;
    }
    if (layers().length) kept();
    all(p => p.forget('self'));
  });
  /**
   * The overlays of a drawing (`over`) for other pages than they were laid on: those of a newer copy, a new revision, a backup. `was` gives the old pages, `now` are
   * the new ones. Null if there are none; else { over, changed, gone } (overlay-keep.js), with `unsure` if the sheets could not be compared.
   */
  async function along(over, was, now, { passwords = [], hints = null } = {}) {
    if (!over || !Array.isArray(over.layers)) return null;
    if (!over.layers.length) return { over: { ...over }, changed: [], gone: 0 };
    try {
      const L = app.PDFLib, old = new Uint8Array(await was()), alike = old.length === now.length && old.every((v, i) => v === now[i]);
      if (alike && !hints) return { over: { ...over, layers: over.layers.map(plain) }, changed: [], gone: 0 };
      return await follow(L, over, await loadDoc(L, old, passwords[0]), await loadDoc(L, now, passwords[1]), { hints, pause: () => new Promise(r => setTimeout(r)) });
    } catch (e) { console.warn('the sheets could not be compared', e); return { over: doubt(over), changed: [], gone: 0, unsure: true }; }
  }
  /** Files are on their way in that no stored drawing names yet: they are held. Gives what ends that. */
  async function expect(keys) { for (const key of keys) coming.add(key); await tend(); return () => { for (const key of keys) coming.delete(key); tend(); }; }
  const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  /** What `along` has found, for the message about the drawing that is in view now: { text, act }, or null if all lies as it did. */
  function tell(got) {
    if (!got) return null;
    const { doc } = app, { changed: list, gone, unsure } = got, n = list.length, text = [
      unsure ? 'Its sheets could not be compared: check the places of its overlays.' : '',
      n ? `${n > 3 ? `${n} sheets` : listed(list.map(app.sheets.nameOf))} ${n === 1 ? 'has' : 'have'} changed: line up the overlay there again.` : '',
      gone ? `${gone === 1 ? 'A sheet' : `${gone} sheets`} with an overlay ${gone === 1 ? 'is' : 'are'} not in it any more.` : ''].filter(Boolean).join(' ');
    return text ? { text, act: n && !(n === 1 && list[0] === app.doc.pageIndex) ? { label: 'Show', run: () => { if (app.split.to(doc, 'to see it')) app.goPage(list[0]); } } : null } : null;
  }
  /** The pictures of this half, and what is compared there, are of another drawing than it has now, or of other pages: they go. `anew`: whether or not that is so. */
  function renewIn(v, anew = false) {
    const s = setOf(v), { doc } = v, other = anew || s.doc !== doc;
    if (!other && s.pdf === (doc && doc.pdf)) return;
    Object.assign(s, { doc, pdf: doc && doc.pdf, mine: null, told: false });
    if (other) s.pics.leave();
  }
  /** `both`: in the half beside as well, if it shows the same drawing. */
  function renew(other = false, both = false) {
    if (hand.now) hand.stop(true);
    renewIn(app.view, other);
    if (both) for (const v of app.views) if (!v.act && v.doc === app.doc) { renewIn(v, true); if (v.viewer.comparing) v.viewer.setCompare(null); }
    if (other) closeOthers();
    for (const l of layers()) { delete l.lost; delete l.busy; delete l.fitting; }
    app.viewer.setCompare(null);
    compareNow(); pics.dress(); paint();
    app.emit('overlay');
  }
  /**
   * An older Redline that still runs in another window takes sheets out and turns them, and leaves the overlays where they lay. What is stored says how many sheets
   * there were (`of`) and how large each was: if that is not so any more, a place is not certain either.
   */
  const recount = d => { const st = d && d.over, was = st && st.of; if (!was) return; delete st.of; if (was !== d.pageCount) for (const l of st.layers) for (const at of Object.values(l.pages || {})) at.check = at.check || 'maybe'; };
  const resize = () => { const s = app.doc.pageInfo; for (const l of layers()) { const at = placeOf(l); if (s && at && !at.check && at.W && (Math.abs(at.W - s.w) > 1 || Math.abs(at.H - s.h) > 1)) at.check = 'maybe'; } };
  app.on('doc', d => {
    const s = setOf(app.view), other = d !== s.doc;
    if (other || s.pdf !== d.pdf) { recount(d); putAway(); renew(other); tend(); } else { paint(); app.emit('overlay'); }          // the other half was taken in hand: all lies there as it did
    app.whenFree().then(goOn);
  });
  app.on('page', () => { if (hand.now && hand.now.page !== app.doc.pageIndex) hand.stop(true); resize(); for (const l of layers()) { halt(l); if (l.lost === 'page') delete l.lost; } compareNow(); pics.dress(); paint(); resume(); });          // what is being lined up on the other sheet stops, and says nothing here
  app.on('close', () => { if (hand.now) hand.stop(true); for (const v of app.views) { const s = setOf(v); s.pics.forget(); Object.assign(s, { doc: null, pdf: null, mine: null, told: false }); } closeOthers(); paint(); app.emit('overlay'); sweep().catch(() => {}); });
  app.on('look', () => { for (const v of app.views) setOf(v).pics.look(); paint(); });
  for (const e of ['tool', 'state']) app.on(e, () => { if (app.look.phone && bar.hidden !== (!cur() || off() || inTheWay())) paint(); });

  app.ui.addMore('revisions', {
    order: 10, icon: 'copy', title: 'Compare with another revision', text: 'Lay an older or newer PDF of this drawing over it to see what changed.', onclick: () => app.overlay.start({ mode: 'changes' }),
    onmenu: () => (app.overlay.on && inChanges() ? setMode(null) : app.overlay.start({ mode: 'changes' })), checked: () => app.overlay.on && inChanges(), menu: 'document', menuTitle: 'What changed', part: 3, menuOrder: 20,
  });
  // The phone has no strip with a button for it, so it gets a line. The PC has Overlay in its menu View (menus.js), where a second one would only confuse.
  let line = false;
  const phoneLine = () => { if (!app.look.phone || line) return; line = true; app.ui.addMore('revisions', { order: 32, menu: 'view', part: 3, icon: 'overlay', title: 'Show the overlay', text: 'It is on this drawing, and hidden.', when: () => app.look.phone && layers().length > 0 && off(), onclick: () => { app.ui.closeSheet(); toggleAll(); } }); };
  phoneLine(); app.on('look', phoneLine);

  app.overlay = {
    toggleAll, start, drawn, sweep,
    /** This half goes: so does all that is kept for it (main.js). */
    leave(v) { if (sets.has(v)) { sets.get(v).pics.forget(); sets.delete(v); drawing.delete(v); } },
    /** app.doc.over is another one than before (a backup has come in). */
    renew() { renew(true, true); tend(); pics.draw(); resume(); },
    /** Undo or Redo has come to one of the steps put down here: done. Gives the step that takes it back. */
    step(op) { const [back, text] = act(op); if (text) app.ui.toast(text); return back; },
    along, tell, merge,
    /** These files are on their way into the store with something that names them: nobody clears them up until what this gives is called. */
    expect, forSave, toFile, fromFile, lacking,
    get on() { return !off() && layers().some(l => l.on); },
    // For the tests, and for the backup.
    add, put, fitOn, setMode, remove, build, hand, pics, layers, placeOf, matrixOf: l => matrix(placeOf(l)), pdfOf, state,
    idle: () => new Promise(r => { const t = () => (busy ? setTimeout(t, 40) : r()); t(); }),
  };
  sweep().catch(() => {});
}
