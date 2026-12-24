// Overlay: pages of other PDFs laid over the drawing, each in a colour of its own on clear paper, or what changed between the two.
//   app.overlay.toggleAll()    start({ mode })    on: boolean    event 'overlay'
//   app.overlay.drawn(what, area)    the viewer has just put up a sheet, or a part of it: what lies over it follows (viewer.js, `hooks.drawn`)
//
// Which PDF lies how on which sheet is kept with the drawing, in app.doc.over: { v: 1, pale, off, mode, cur, layers: [{ id, name, key, color,
// fade, on, under, mpps, pages: { sheet: place } }] }, the first on top. A place is { page, w, h, turn, s, dx, dy } or { page, w, h, m }, with
// `sure`, `by` and `votes` for the words beside it. The PDFs themselves are in the files store under "over.<sum>"; the key 'self' is
// another sheet of the same set. The pictures are made in overlay-draw.js, the maths is in overlay-fit.js, lining up by hand in
// overlay-hand.js, the page in an exported PDF in overlay-pdf.js.
import { icon } from './icons.js';
import { COLORS } from './tooldefs.js';
import { wordsFrom, wordsInCommon } from './carry.js';
import { FORMS_ON_TOP } from './viewer.js';
import { lineUpPages, pictureOf, matrixOf, times, invert } from './overlay-fit.js';
import { createPictures } from './overlay-draw.js';
import { createHand } from './overlay-hand.js';
import { readScales } from './scales.js';
import { newId } from './tools.js';
import * as store from './store.js';
import { loadDoc } from './pdf-export.js';

const MOST = 4, INKS = ['#ce5400', '#0891b2', '#db2777', '#16a34a'], NEW = { fade: 0.8, on: true, under: true };
const BIG = 60e6;            // a file larger than this is not read a second time only for its scale

export function initOverlay(app) {
  const { h } = app.ui, bar = document.getElementById('overbar'), stage = app.el.stage;
  const pdfs = new Map(), locks = new Map();          // key of a file → promise of its pdf.js document; what opened it
  const coming = new Set();                            // files that are on their way in, or that Undo may still want back
  const reads = new WeakMap();
  let mine = null, busy = 0;

  const state = () => { const o = app.doc && app.doc.over; return o && Array.isArray(o.layers) ? o : null; };
  const layers = () => (state() ? state().layers : []);
  const cur = () => { const st = state(); return st ? st.layers.find(l => l.id === st.cur) || st.layers[0] || null : null; };
  const placeOf = (l, page = app.doc.pageIndex) => (l.pages && l.pages[page]) || null;
  const off = () => !state() || !!state().off;
  const on = l => !off() && l.on;
  const inChanges = () => !!state() && state().mode === 'changes';
  const short = name => name.replace(/\.pdf$/i, '');
  const nameOf = l => (l.key === 'self' && placeOf(l) ? app.sheets.nameOf(placeOf(l).page) : short(l.name));
  const matrix = at => matrixOf(at, at.w, at.h);

  // ---- files ------------------------------------------------------------------------
  const open = async (key, bytes) => { const lock = {}, pdf = await app.loadPdfjs(bytes, lock); if (lock.password) locks.set(key, lock.password); return pdf; };
  function pdfOf(l) {
    if (l.key === 'self') return Promise.resolve(app.doc.pdf);
    if (!pdfs.has(l.key)) {
      const p = store.loadFile(l.key).then(buf => { if (!buf) throw new Error('gone'); return open(l.key, new Uint8Array(buf)); });
      pdfs.set(l.key, p);
      p.catch(() => { if (pdfs.get(l.key) === p) pdfs.delete(l.key); });
    }
    return pdfs.get(l.key);
  }
  /** Close the PDFs that the drawing in view does not use. */
  function closeOthers() {
    const used = new Set(layers().map(l => l.key));
    for (const [key, p] of [...pdfs]) if (!used.has(key) && !coming.has(key)) { pdfs.delete(key); p.then(app.closePdf, () => {}); }
  }
  /** Files under "over." that no drawing uses any more. */
  async function sweep() {
    const docs = await store.listDocs(), used = new Set([...docs.flatMap(d => ((d.over && d.over.layers) || []).map(l => l.key)), ...layers().map(l => l.key), ...coming]);
    for (const key of await store.fileKeys()) if (String(key).startsWith('over.') && !used.has(key)) await store.removeDoc(key);
  }
  /** It has come, or it will not: if no layer has it, it goes again. */
  function settled(key) {
    coming.delete(key);
    closeOthers();
    if (!layers().some(l => l.key === key)) app.saveNow().then(sweep).catch(() => {});
  }
  /** What lining up needs to know about a page. */
  async function read(pdf, i) {
    if (!reads.has(pdf)) reads.set(pdf, new Map());
    const had = reads.get(pdf);
    if (!had.has(i)) had.set(i, (async () => {
      const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), text = await page.getTextContent().catch(() => ({ items: [] }));
      return { page, w: vp.width, h: vp.height, words: wordsFrom(text.items, await app.annotsOf(i, pdf), vp.transform) };
    })());
    return had.get(i);
  }

  const pics = createPictures(app, document.getElementById('over'), { layers, on, placeOf, pdfOf, lost, working });

  // Two dense sheets can be more than a tablet has: the browser then ends the app without a word, and would do so again each time the drawing
  // is opened. So it is noted while an overlay is being drawn; if the note is still there at the next start, the overlay stays put away at first.
  const NOTE = 'redline.overlay';
  let died = null;
  try { died = localStorage.getItem(NOTE); localStorage.removeItem(NOTE); } catch { /* private mode */ }
  function working(is) { try { if (is && app.doc && !document.hidden) localStorage.setItem(NOTE, app.doc.id); else localStorage.removeItem(NOTE); } catch { /* private mode */ } }
  for (const e of ['pagehide', 'visibilitychange']) (e === 'pagehide' ? window : document).addEventListener(e, () => working(false));
  function putAway() {
    if (!died || !app.doc || app.doc.id !== died) return;
    died = null;
    if (!layers().length || off()) return;
    state().off = true; app.saveSoon();
    app.ui.toast('The overlay is hidden. Redline stopped while drawing it.', { label: 'Show', run: toggleAll });
  }
  /** Its picture could not be drawn: the bar says why. */
  function lost(l, e) { l.lost = e && e.message === 'gone' ? 'gone' : e && e.message === 'no page' ? 'page' : 'shut'; paint(); }

  // ---- a new layer ----------------------------------------------------------------------
  const pick = h('input', { type: 'file', id: 'over-file', accept: 'application/pdf,.pdf', hidden: true });
  document.body.append(pick);
  let wanted = {};          // for the file that is being chosen: { mode, instead }
  const choose = how => { wanted = how; pick.click(); };
  pick.addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f && app.doc) await add(f.name, new Uint8Array(await f.arrayBuffer()), wanted); });

  /** The list to choose from: what has a tab, another sheet of this set, what is on this device, any file. In `mode` 'changes' it is a comparison. */
  async function start({ mode = 'overlay' } = {}) {
    if (!app.doc) return;
    const st = state(), changes = mode === 'changes';
    if (hand.now) hand.stop(true);
    if (changes && layers().length && (st.off || !inChanges())) { st.off = false; return setMode('changes'); }
    if (layers().length >= MOST) return app.ui.toast('Four overlays are the most at once');
    const doc = app.doc, tabs = app.tabs.list.filter(t => !t.current), ids = new Set([doc.id, ...tabs.map(t => t.id)]), box = h('div', { class: 'over-list' });
    const row = (title, text, onclick) => h('button', { class: 'choice', onclick }, h('b', {}, title), text ? h('span', {}, text) : null), of = d => (d && d.pageCount ? `${d.pageCount} ${d.pageCount === 1 ? 'page' : 'pages'}` : '');
    const fetch = (id, name) => async () => { const b = await store.loadFile(id).catch(() => null); if (b) return add(name, new Uint8Array(b), { mode }); app.ui.toast('That drawing is no longer on this device'); };
    const list = d => row(d.name, of(d), fetch(d.id, d.name));
    const fill = docs => {
      const rest = docs.filter(d => !ids.has(d.id)), about = new Map(docs.map(d => [d.id, d])), more = rest.slice(8), every = h('div', {}, rest.slice(0, 8).map(list));
      if (more.length) every.append(h('button', { class: 'btn over-all', onclick: e => { e.currentTarget.replaceWith(...more.map(list)); } }, `Show all ${rest.length}`));
      box.replaceChildren(...[
        tabs.length || doc.pageCount > 1 ? h('h3', { class: 'sheet-group' }, 'Open now') : null,
        ...tabs.map(t => row(t.name, of(about.get(t.id)), fetch(t.id, t.name))),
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
  const quiet = async () => { const doc = app.doc; for (let t = 0; t < 60000 && app.doc === doc && !app.viewer.comparing && (app.viewer.shown !== doc.pageIndex || app.el.layer.classList.contains('loading')); t += 60) await new Promise(r => setTimeout(r, 60)); };
  /** One page that stands out needs no question. */
  const clear = best => !!best.length && best[0].n >= 5 && !(best[1] && best[1].n > best[0].n * 0.7);

  /** Another PDF, from its bytes. `instead`: a layer whose own PDF has gone gets this one. */
  async function add(name, bytes, { mode = 'overlay', instead = null } = {}) {
    app.ui.closeSheet();
    const doc = app.doc, key = `over.${app.sumOf(bytes)}`, still = () => app.doc === doc;
    app.ui.busy('Opening the overlay…');
    coming.add(key);
    let asks = false;          // the pages are up to choose from
    try {
      const pdf = await open(key, bytes);
      if (!still()) return app.closePdf(pdf);
      if (pdfs.has(key)) app.closePdf(pdf); else pdfs.set(key, Promise.resolve(pdf));
      if (!(await store.fileKeys()).includes(key)) await store.saveFile(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      const src = { name, key, pdf: await pdfs.get(key), mpps: await scalesOf(bytes, locks.get(key)), mode };
      if (!still()) return;
      if (instead) {
        Object.assign(instead, { name, key, mpps: src.mpps }); delete instead.lost;
        changed(); await pics.draw(instead);
        return;
      }
      let page = 0;
      if (src.pdf.numPages > 1) {
        await quiet();
        const best = await likeliest(src.pdf);
        if (!still()) return;
        if (!clear(best)) { app.ui.busy(null); asks = true; return choosePage(src, best.map(b => b.i)); }
        page = best[0].i;
      }
      app.ui.busy(null);
      await put(src, page);
    } catch (e) {
      console.warn('overlay', e);
      if (/quota/i.test(`${e && e.name}`)) app.ui.alert('There is no room left on this device', 'Remove drawings you no longer need from Files and try again.');
      else if (/Password|destroyed/i.test(`${e && e.name} ${e && e.message}`)) app.ui.toast('It was not opened');
      else app.ui.alert('That file would not open', 'It may not be a PDF, or it may be damaged.');
    } finally { app.ui.busy(null); if (!asks) settled(key); }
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
    const grid = h('div', { class: 'page-grid' }), queue = [];
    let open = true, going = false, took = false, task = null;
    const pump = async () => {
      if (going) return;
      going = true;
      while (queue.length && open) {
        const { i, c } = queue.shift();
        try {
          const p = await src.pdf.getPage(i + 1), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(260 / v.width, 200 / v.height) });
          c.width = vp.width; c.height = vp.height;
          if (src.key === 'self' && app.viewer.copySmall(p, c)) continue;
          try { task = p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, recordImages: true }); await task.promise; await app.darkSheet.small(c, p); } finally { task = null; app.viewer.letGo(p); }
        } catch { /* no picture */ }
      }
      going = false;
    };
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); queue.push({ i: Number(e.target.dataset.i), c: e.target }); } pump(); }, { rootMargin: '200px' });
    list.forEach((i, n) => { const c = h('canvas', { width: 4, height: 3, 'data-i': i }); grid.append(h('button', { class: 'page-tile', onclick: async () => { took = true; app.ui.closeSheet(); await then(i); if (coming.has(src.key)) settled(src.key); } }, c, h('span', {}, src.key === 'self' ? app.sheets.nameOf(i) : `Page ${i + 1}`, n < top.length ? h('span', { class: 'badge' }, '  · likely') : null))); io.observe(c); });
    app.ui.openSheet(src.key === 'self' ? 'Which sheet of this set?' : `Which page of ${short(src.name)}?`, h('div', {}, order ? h('p', { class: 'muted' }, top.length ? 'No single page fits this sheet clearly. The most likely ones come first.' : 'No page of it fits this sheet clearly.') : null, grid), { wide: true, onClose: () => { open = false; io.disconnect(); if (task) task.cancel(); if (!took && coming.has(src.key)) settled(src.key); } });
  }

  async function put(src, page) {
    const doc = app.doc, st = state() || (doc.over = { v: 1, pale: 1, layers: [] }), used = new Set(st.layers.map(l => l.color));
    const l = { id: newId(), name: src.key === 'self' ? app.sheets.nameOf(page) : src.name, key: src.key, color: INKS.find(c => !used.has(c)) || INKS[0], ...NEW, mpps: src.mpps || null, pages: {} };
    st.layers.unshift(l);
    st.cur = l.id; st.off = false; st.mode = src.mode === 'changes' ? 'changes' : null;
    if (app.compare.on) app.compare.stop();
    await fitOn(l, page);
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
  /** The layers that are being lined up by themselves, and which run it is. Taken out, the run stops at its next breath and leaves the overlay where it lies. */
  const runs = new Map();
  /** Lay page `page` of a layer on the sheet in view: at once in the middle, then where words and lines say. */
  async function fitOn(l, page) {
    const doc = app.doc, at = doc.pageIndex, run = {}, still = () => app.doc === doc && doc.pageIndex === at && layers().includes(l) && runs.get(l) === run;
    let own = null;
    runs.set(l, run);
    const say = text => { if (still()) { l.busy = text; status(); } };
    busy++; l.busy = 'Opening…'; delete l.lost; changed();
    try {
      const pdf = await pdfOf(l), o = await read(pdf, page), m = await read(doc.pdf, at);
      if (!still()) return;
      const had = l.pages[at], a = mppOf(l, page), b = mainMpp(), s = a && b ? a / b : Math.max(m.w, m.h) / Math.max(o.w, o.h), size = { page, w: o.w, h: o.h, W: m.w, H: m.h };
      if (!had || had.page !== page) l.pages[at] = { ...size, turn: 0, s, dx: (m.w - o.w * s) / 2, dy: (m.h - o.h * s) / 2, sure: 0, by: 'stopped' };          // so it is called if nobody waits for the end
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
      if (f.sure || !had || had.page !== page) l.pages[at] = { ...size, turn: f.turn, s: f.s, dx: f.dx, dy: f.dy, sure: f.sure, by: f.by, votes: f.votes };
      else app.ui.toast('It could not be lined up by itself. It stays where it was.');
      pics.moved(l, { glide: true });
      app.saveSoon();
    } catch (e) {
      if (still()) lost(l, e);
    } finally {
      if (own) own.canvas.width = own.canvas.height = 0;
      busy--;
      if (runs.get(l) === run || !runs.has(l)) { runs.delete(l); delete l.busy; delete l.fitting; }
      app.viewer.letGo((await read(doc.pdf, at).catch(() => ({}))).page);
      if (app.doc === doc) changed();
    }
    if (app.doc === doc && doc.pageIndex === at && layers().includes(l) && !hand.now) await pics.draw(l);
  }
  /** Nobody waits for it any more: it stays where it lies. Shown at once, though the run may take a moment to notice. */
  function stopFit(l) { if (!runs.delete(l)) return false; delete l.busy; delete l.fitting; changed(); return true; }
  app.keys.onEsc(65, () => { const l = cur(); return !!l && !!l.fitting && stopFit(l); });
  /** Which sheet of the overlay belongs on the one in view, and where. */
  async function nextPage(l) {
    const pdf = await pdfOf(l).catch(e => { lost(l, e); });
    if (!pdf) return;
    if (pdf.numPages === 1) return fitOn(l, 0);
    const doc = app.doc, at = doc.pageIndex;
    app.ui.busy('Looking for the sheet that fits…');
    const best = await likeliest(pdf, l.key === 'self' ? at : -1).finally(() => app.ui.busy(null));
    if (app.doc !== doc || doc.pageIndex !== at) return;
    if (!clear(best)) return choosePage({ name: l.name, key: l.key, pdf }, best.map(b => b.i), i => fitOn(l, i));
    return fitOn(l, best[0].i);
  }
  const hand = createHand(app, pics, {
    placeOf, paint: () => paint(),
    placeAt: ({ l, page, was }, m, met) => { l.pages[page] = { page: was.page, w: was.w, h: was.h, W: was.W, H: was.H, m: m.slice(), sure: 2, by: 'hand', ...(met === undefined ? {} : { met }) }; app.saveSoon(); },
    begin(l) { const st = state(); runs.delete(l); delete l.busy; delete l.fitting; st.cur = l.id; st.off = false; l.on = true; changed(); if (!pics.ready(l)) pics.draw(l); },
    end({ l, doc, page, was, back }, keep) {
      if (!keep && back.length) l.pages[page] = was;
      if (app.doc !== doc) return;
      pics.moved(l); changed(); pics.draw(l);
    },
    sizes: l => { const at = placeOf(l), a = mppOf(l, at.page), b = mainMpp(); return [a && b ? a / b : 0, app.viewer.size.w / at.w, app.viewer.size.h / at.w]; },
    guest,
    async sheets({ l }, stale) {
      const at = placeOf(l).page, pdf = await pdfOf(l), over = await read(pdf, at), main = await read(app.doc.pdf, app.doc.pageIndex), lines = await linesOf(l, at, stale);
      return { over: { ...over, pic: pics.picOf(l), lines: lines && lines.over }, main: { ...main, pic: pics.mainPic(), lines: lines && lines.main }, options: app.viewer.options(pdf), mainOptions: asShown(app.doc.pdf) };
    },
  });

  // ---- what changed ------------------------------------------------------------------------------
  /** Somebody else lays a PDF over the sheet (carry.js, compare.js): his is the one to see. */
  const taken = () => { mine = null; const st = state(); if (st) st.mode = null; changed(); };
  /** Grey for what both have, a colour for what only one has: the comparison of the viewer, with the place of the current overlay. Again only if something about it is other than before. */
  async function compareNow() {
    const l = cur(), want = !!l && inChanges() && on(l) && !hand.now && !l.fitting && !l.lost;
    if (!want) { if (mine) { mine = null; app.viewer.setCompare(null); } return; }
    const what = JSON.stringify([l.id, l.key, l.pages]), doc = app.doc;
    if (mine === what) return;
    let pdf;
    try { pdf = await pdfOf(l); } catch (e) { return lost(l, e); }
    if (app.doc !== doc || cur() !== l || !inChanges() || mine === what) return;
    mine = what;
    app.viewer.setCompare(pdf, i => { const at = placeOf(l, i); return at && at.page < pdf.numPages ? { page: at.page, m: matrix(at), ...pics.forCompare(l, at) } : null; }, taken);
    pics.dress();
  }
  function setMode(mode) { const st = state(); if (!st) return; if (hand.now) hand.stop(true); st.mode = mode === 'changes' ? mode : null; if (mode === 'changes') cur().on = true; changed(); if (mode !== 'changes') pics.draw(); }

  /** Something about the overlays is different: what is on the sheet, the bar and the button in the strip follow, and it is kept. */
  function changed() { if (app.doc) app.saveSoon(); compareNow(); pics.dress(); paint(); app.emit('overlay'); }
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
  const verdict = l => {
    const at = placeOf(l);
    return l.busy ? ['', l.busy] : l.lost === 'gone' ? ['bad', 'Its PDF is no longer on this device'] : l.lost === 'page' ? ['bad', 'That page is no longer in its PDF'] : l.lost ? ['bad', 'Its PDF would not open'] : !at ? ['', 'Not on this sheet'] : at.by === 'hand' ? (at.met ? ['good', 'Matched by hand'] : at.met === false ? ['warn', app.look.phone ? 'By hand. The lines do not meet.' : 'Placed by hand. The lines do not meet.'] : ['', 'Placed by hand'])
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
    const list = layers(), changes = inChanges(), at = placeOf(l), [kind, text] = verdict(l), name = nameOf(l);
    const chips = list.length < 2 ? null : h('div', { class: 'over-chips', role: 'group', 'aria-label': 'Overlays' }, list.map(x => h('button', {
      class: x.on ? 'over-chip' : 'over-chip dim', 'data-key': x.id, 'aria-pressed': String(x === l), 'aria-label': `${nameOf(x)}${x.on ? '' : ', hidden'}`, title: nameOf(x), onclick: () => { state().cur = x.id; changed(); },
    }, sw(x.color), h('b', {}, nameOf(x)))));
    const eye = only(l.on ? 'eye' : 'eyeoff', 'Show the overlay', () => { l.on = !l.on; changed(); if (l.on) pics.draw(l); }, { 'aria-pressed': String(l.on), title: l.on ? 'Hide this overlay' : 'Show this overlay' });
    const colour = h('button', { class: 'tb icon over-colour', 'data-key': 'Colour', 'aria-label': `Colour: ${colourName(l.color)}`, title: `Colour: ${colourName(l.color)}`, onclick: e => app.ui.openPop(e.currentTarget, h('div', { class: 'over-pop' }, colours(l))) }, sw(l.color));
    const who = h('div', { class: 'over-who' }, h('b', { title: name }, name), h('span', { class: `over-said ${kind}`, role: 'status' }, h('i', { class: 'dot' }), h('span', {}, text)));
    const fade = h('input', { type: 'range', 'data-key': 'Fade', min: 0, max: 100, step: 1, value: Math.round(l.fade * 100), 'aria-label': 'How strong the overlay is' });
    const fill = () => { fade.style.setProperty('--n', fade.value / 100); fade.setAttribute('aria-valuetext', `${fade.value} percent`); };
    fade.addEventListener('input', () => { l.fade = fade.value / 100; fill(); pics.fade(l); app.saveSoon(); });
    fill();
    const how = changes ? h('div', { class: 'over-key' }, h('span', {}, sw('var(--here)'), 'Only in this drawing'), h('span', {}, sw('var(--there)'), 'Only in the overlay'))
      : h('label', { class: 'over-fade', style: `--c:${l.color || 'var(--ink-2)'}` }, h('span', { class: 'lbl' }, 'Fade'), fade);
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, [[false, 'Overlay'], [true, 'What changed']].map(([v, t]) => h('button', { 'data-key': t, 'aria-pressed': String(v === changes), onclick: () => { if (v !== changes) setMode(v ? 'changes' : null); } }, t)));
    // What to do next stands where Line up stands: nothing can be lined up that is not there.
    const first = l.lost === 'gone' ? btn('files', 'Choose the PDF again', () => choose({ instead: l })) : l.lost === 'shut' ? btn('redo', 'Try again', () => { delete l.lost; changed(); pics.draw(l); }) : l.lost === 'page' ? btn('points', 'Choose the page', () => anotherPage(l))
      : !at ? btn('points', 'Lay it on this sheet', () => nextPage(l)) : btn('points', 'Line up', e => lineUpPop(l, e.currentTarget), { 'aria-haspopup': 'true' });
    first.classList.add('over-first');
    if (l.busy && !l.fitting) first.disabled = true;          // while it is being lined up the hand can take over
    else if (!l.fitting && (l.lost || !at || (!at.sure && at.by !== 'hand') || at.met === false)) first.classList.add('primary');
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
      row('Match points', 'Tap a corner on each. One pair moves it, two set size and turn as well.', () => hand.start(l, 'points')),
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
    pale.addEventListener('input', () => { st.pale = pale.value / 100; fill(); pics.dress(); app.saveSoon(); });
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

  function remove(l) {
    const doc = app.doc, st = state(), i = st.layers.indexOf(l), was = { cur: st.cur, mode: st.mode };
    if (hand.now) hand.stop(true);
    st.layers.splice(i, 1);
    if (st.cur === l.id) st.cur = st.layers.length ? st.layers[Math.min(i, st.layers.length - 1)].id : null;
    if (!st.layers.length) Object.assign(st, { off: false, mode: null });          // what is left says that there was one: a backup does not bring it back
    changed();
    coming.add(l.key);
    app.ui.toast(`${nameOf(l)} is off the drawing`, { label: 'Undo', run: () => {
      if (app.doc !== doc) return;
      const now = state() || (doc.over = st);
      now.layers.splice(Math.min(i, now.layers.length), 0, l);
      Object.assign(now, was);
      changed(); pics.draw();
    }, gone: () => settled(l.key) });
  }

  // ---- in the PDF --------------------------------------------------------------------------------------
  /** The sheets that have something laid over them, for the export: { index, layers }, the lowest first. */
  const laid = () => Array.from({ length: app.doc ? app.doc.pageCount : 0 }, (_, index) => ({ index, layers: layers().filter(l => l.on && !l.lost && placeOf(l, index)).reverse() })).filter(s => s.layers.length);
  /** The drawing with its markups, and behind each sheet that has overlays the same sheet with them. */
  async function build() {
    const { addOverlayPages } = await import('./overlay-pdf.js'), L = app.PDFLib, pdf = await loadDoc(L, await app.buildPdf({ flatten: false })), srcs = new Map(), sheets = laid();
    for (const l of new Set(sheets.flatMap(s => s.layers))) if (!srcs.has(l.key)) {
      const buf = l.key === 'self' ? null : await store.loadFile(l.key);
      srcs.set(l.key, l.key === 'self' ? pdf.getPages() : buf ? (await loadDoc(L, new Uint8Array(buf), locks.get(l.key))).getPages() : []);
    }
    const { left, to } = addOverlayPages(L, pdf, sheets.map(s => ({ index: s.index, pale: state().pale ?? 1, layers: s.layers.filter(l => srcs.get(l.key)[placeOf(l, s.index).page]).map(l => { const at = placeOf(l, s.index); return { id: l.id, page: srcs.get(l.key)[at.page], m: matrix(at), colour: l.color, fade: l.fade, name: `Overlay: ${short(l.name)}` }; }) })));
    await app.sheets.carryLabels(pdf, to);          // a sheet keeps its number
    return { bytes: await pdf.save(), left };
  }
  async function exportWith() {
    if (!app.doc.writable) return app.ui.exportSheet();
    const n = laid().length;
    app.ui.busy('Building PDF…');
    try {
      const { bytes } = await build();
      app.ui.deliver(bytes, app.exportName('with overlay'), 'application/pdf', `${n === 1 ? 'The sheet with its overlay is the page after it.' : `Each of the ${n} sheets with an overlay has it on the page after it.`} Every overlay is a layer that Revu can switch off.`);
    } catch (e) { console.error(e); app.ui.alert('Export did not work', String((e && e.message) || e)); } finally { app.ui.busy(null); }
  }
  app.ui.addExport({ order: 5, build: () => (laid().length ? h('p', { class: 'muted over-out' }, 'The overlay is not in the file.') : null) });
  app.ui.addExport({ order: 25, build: () => (laid().length ? h('button', { class: 'choice', onclick: exportWith }, h('b', {}, 'With the overlay'), h('span', {}, 'A page more behind each sheet that has one, as a layer to switch on and off.')) : null) });

  // ---- drawings and sheets come and go ------------------------------------------------------------------------------
  /** Sheets have been moved, taken out or turned: the overlays go with them. */
  app.on('pages', ({ map, turned }) => {
    /** A page of w × h turned clockwise: the points as they were → as they are. */
    const spin = (w, hh) => { let m = [1, 0, 0, 1, 0, 0]; for (let q = 0; q < ((turned.quarters % 4) + 4) % 4; q++, [w, hh] = [hh, w]) m = times([0, 1, -1, 0, hh, 0], m); return m; }, across = turned && turned.quarters % 2;
    for (const l of layers()) {
      const pages = {};
      for (const [i, at] of Object.entries(l.pages || {})) {
        const to = map(Number(i)), page = l.key === 'self' ? map(at.page) : at.page;
        if (to < 0 || page < 0) continue;
        const { turn, s, dx, dy, ...rest } = at;
        if (turned && Number(i) === turned.page) pages[to] = { ...rest, page, m: times(spin(at.W, at.H), matrix(at)), ...(across ? { W: at.H, H: at.W } : {}) };
        else if (turned && l.key === 'self' && at.page === turned.page) pages[to] = { ...rest, page, m: times(matrix(at), invert(spin(at.w, at.h))), ...(across ? { w: at.h, h: at.w } : {}) };
        else pages[to] = { ...at, page };
      }
      l.pages = pages;
    }
    pics.forget('self');
  });
  let doc = null;
  function renew(other = false) {
    if (hand.now) hand.stop(true);
    mine = null;
    if (other) { pics.leave(); closeOthers(); }
    for (const l of layers()) { delete l.lost; delete l.busy; delete l.fitting; }
    app.viewer.setCompare(null);
    compareNow(); pics.dress(); paint();
    app.emit('overlay');
  }
  app.on('doc', d => { const other = d !== doc; doc = d; putAway(); renew(other); });
  app.on('page', () => { if (hand.now && hand.now.page !== app.doc.pageIndex) hand.stop(true); for (const l of layers()) if (l.lost === 'page') delete l.lost; compareNow(); pics.dress(); paint(); });
  app.on('close', () => { if (hand.now) hand.stop(true); doc = null; mine = null; pics.forget(); closeOthers(); paint(); app.emit('overlay'); });
  app.on('look', () => { pics.look(); paint(); });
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
    toggleAll, start, drawn: pics.drawn, sweep,
    /** app.doc.over is another one than before (a backup has come in). */
    renew() { renew(true); pics.draw(); },
    get on() { return !off() && layers().some(l => l.on); },
    // For the tests, and for the backup.
    add, put, fitOn, setMode, remove, build, hand, pics, layers, placeOf, matrixOf: l => matrix(placeOf(l)), pdfOf, state,
    idle: () => new Promise(r => { const t = () => (busy ? setTimeout(t, 40) : r()); t(); }),
  };
  sweep().catch(() => {});
}
