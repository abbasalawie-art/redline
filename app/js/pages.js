// Page tools: turn, move, add, merge, pull out and delete pages of the open drawing.
import { lostLayers } from './ocg.js';
import { icon } from './icons.js';
import { rotateQuarter, turnOpen, toMiddle, MEASURE_TYPES } from './shapes.js';
import { newId } from './tools.js';
import { loadDoc, importPdf, saveDoc, listFields, reached, tidy } from './pdf-export.js';
import { readScales, scalesFrom } from './scales.js';
import { refId } from './foreign.js';
import { assetKeys } from './store.js';
import { followRefs } from './talk.js';
import { draftsOf, notSent } from './drafts.js';

export { reached, tidy };

const clone = o => JSON.parse(JSON.stringify(o));
/** The places of a count on page `page` that nobody has looked at yet, by the numbers the pages have afterwards. */
const openAt = (a, page, map) => (Array.isArray(a.open) ? a.open : []).map(o => ({ ...o, page: map((o && o.page) ?? page) })).filter(o => o.page >= 0);
/** The first count of a search also says what is open on sheets where nothing was counted, and which were not searched. If its sheet goes, the next one of that name says it. */
function handOn(gone, stay, map) {
  for (const m of gone) {
    const next = m.alike && stay.find(c => c.alike && c.label === m.label); if (!next) continue;
    const missed = [...new Set([...(m.alike.missed || []), ...(next.alike.missed || [])])];
    next.alike = { ...next.alike, open: [...openAt(m.alike, m.page, map), ...(next.alike.open || [])], ...(missed.length ? { missed } : null) };
  }
}

/** "2-5, 8" → [1, 2, 3, 4, 7] (zero-based, in order, no repeats), or null if it makes no sense. */
export function parseRange(text, count) {
  const out = new Set();
  for (const part of String(text).split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b > count || a > b) return null;
    for (let i = a; i <= b; i++) out.add(i - 1);
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
}

/**
 * Where links and bookmarks of a PDF lead. rawOf(d): what a link or a bookmark says of it, if it is a place in this file. goes(raw): { ref, how }, the
 * page and how to show it, or null; a place may have a name, and the names stand in one of two lists.
 */
export function destinations(PDFLib, pdf) {
  const { PDFName, PDFArray, PDFDict, PDFString, PDFHexString, PDFRef } = PDFLib, N = PDFName.of, ctx = pdf.context, named = new Map();
  const text = o => (o instanceof PDFString || o instanceof PDFHexString || o instanceof PDFName ? o.decodeText() : null);
  const old = pdf.catalog.lookup(N('Dests')), names = pdf.catalog.lookup(N('Names'));
  if (old instanceof PDFDict) for (const [k, v] of old.entries()) named.set(k.decodeText(), v);
  const walk = (node, deep) => {
    if (!(node instanceof PDFDict) || deep > 30) return;
    const list = node.lookup(N('Names')), kids = node.lookup(N('Kids'));
    if (list instanceof PDFArray) for (let i = 0; i + 1 < list.size(); i += 2) named.set(text(list.lookup(i)), list.get(i + 1));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i), deep + 1);
  };
  if (names instanceof PDFDict) walk(names.lookup(N('Dests')), 0);
  const goes = raw => {
    let d = ctx.lookup(raw);
    if (text(d) != null) d = ctx.lookup(named.get(text(d)));
    if (d instanceof PDFDict) d = d.lookup(N('D'));
    const ref = d instanceof PDFArray && d.size() ? d.get(0) : null;
    return ref instanceof PDFRef ? { ref, how: d.asArray().slice(1) } : null;
  };
  const rawOf = d => { const act = d.lookup(N('A')); return d.get(N('Dest')) || (act instanceof PDFDict && act.lookup(N('S')) === N('GoTo') ? act.get(N('D')) : null) || null; };
  return { goes, rawOf };
}

/** Sheets are gone: with them go the links, the bookmarks and the names of places that led there. Left in, each would keep its sheet in the file, for nobody to see but there. */
function cutLoose(PDFLib, pdf, dead) {
  const { PDFName, PDFArray, PDFDict, PDFNumber } = PDFLib, N = PDFName.of, ctx = pdf.context, { goes, rawOf } = destinations(PDFLib, pdf);
  const lost = raw => { const to = raw && goes(raw); return !!to && dead.has(String(to.ref)); }, dict = v => (v instanceof PDFDict ? v : null);
  for (const p of pdf.getPages()) {
    const list = p.node.Annots();
    for (let k = list ? list.size() - 1 : -1; k >= 0; k--) { const a = dict(list.lookup(k)); if (a && a.lookup(N('Subtype')) === N('Link') && lost(rawOf(a))) list.remove(k); }
  }
  // Bookmarks: one that leads nowhere goes, unless there are others under it that lead somewhere.
  const seen = new Set(), under = (node, deep) => {
    const kept = [];
    for (let ref = node.get(N('First')), d; deep < 40 && (d = dict(ctx.lookup(ref))) && !seen.has(d); ref = d.get(N('Next'))) {
      seen.add(d);
      const had = d.has(N('First')), left = under(d, deep + 1), gone = lost(rawOf(d));
      if (gone) for (const k of ['Dest', 'A', 'SE']) d.delete(N(k));
      if (!gone || left) kept.push({ ref, d });
      if (had && !left) for (const k of ['First', 'Last', 'Count']) d.delete(N(k));
    }
    kept.forEach(({ d }, i) => { for (const [k, x] of [['Prev', kept[i - 1]], ['Next', kept[i + 1]]]) if (x) d.set(N(k), x.ref); else d.delete(N(k)); });
    if (!kept.length) return 0;
    const count = node.lookup(N('Count')), closed = count instanceof PDFNumber && count.asNumber() < 0;
    const open = kept.reduce((n, { d }) => { const c = d.lookup(N('Count')); return n + 1 + (c instanceof PDFNumber ? Math.max(0, c.asNumber()) : 0); }, 0);
    node.set(N('First'), kept[0].ref); node.set(N('Last'), kept[kept.length - 1].ref); node.set(N('Count'), PDFNumber.of(closed ? -open : open));
    return kept.length;
  };
  const root = dict(pdf.catalog.lookup(N('Outlines')));
  if (root && root.has(N('First')) && !under(root, 0)) pdf.catalog.delete(N('Outlines'));
  const prune = (node, deep) => {
    const list = node.lookup(N('Names')), kids = node.lookup(N('Kids'));
    if (list instanceof PDFArray) for (let i = list.size() - 2; i >= 0; i -= 2) if (lost(list.get(i + 1))) { list.remove(i + 1); list.remove(i); }
    if (kids instanceof PDFArray && deep < 30) for (let i = 0; i < kids.size(); i++) { const d = dict(kids.lookup(i)); if (d) prune(d, deep + 1); }
  };
  const names = dict(pdf.catalog.lookup(N('Names'))), places = names && dict(names.lookup(N('Dests'))), old = dict(pdf.catalog.lookup(N('Dests')));
  if (places) prune(places, 0);
  if (old) for (const [k, v] of old.entries()) if (lost(v)) old.delete(k);
  const first = pdf.catalog.get(N('OpenAction')), act = dict(ctx.lookup(first));
  if (first && lost(act ? act.get(N('D')) : first)) pdf.catalog.delete(N('OpenAction'));
}

/**
 * Links between the pages of a PDF whose pages are about to be copied into another one. Takes each one off its page (copied
 * as it is, it would bring a second copy of the sheet it leads to) and gives back what puts them on the new pages.
 */
export function liftLinks(PDFLib, src) {
  const { PDFName, PDFDict } = PDFLib, N = PDFName.of;
  const at = new Map(src.getPages().map((p, i) => [String(p.ref), i])), { goes: to, rawOf } = destinations(PDFLib, src);
  const goes = raw => { const d = to(raw), page = d ? at.get(String(d.ref)) : undefined; return page === undefined ? null : { page, how: d.how }; };
  const found = [];
  src.getPages().forEach((p, i) => {
    const list = p.node.Annots();
    for (let k = 0; list && k < list.size(); k++) {
      const a = list.lookup(k);
      if (!(a instanceof PDFDict) || a.lookup(N('Subtype')) !== N('Link')) continue;
      const raw = rawOf(a);
      if (!raw) continue;
      const to = goes(raw);
      a.delete(N('Dest')); a.delete(N('A'));
      if (to) found.push({ i, k, ...to });
    }
  });
  return pages => {
    for (const { i, k, page, how } of found) {
      const list = pages[i].node.Annots(), a = list && list.lookup(k);
      if (a instanceof PDFDict) a.set(N('Dest'), pages[i].doc.context.obj([pages[page].ref, ...how]));
    }
  };
}

/** The form on pages that came from another PDF: its fields join the ones here, with the lettering they are set in. `used`: names not to give them. */
function joinForm(PDFLib, pdf, src, pages, used) {
  const { PDFName, PDFDict } = PDFLib, N = PDFName.of, sub = (o, k) => { const v = o && o.lookup(N(k)); return v instanceof PDFDict ? v : null; };
  const fields = listFields(PDFLib, pdf, pages, used), theirs = sub(src.catalog, 'AcroForm');
  if (!fields.length || !theirs) return;
  const da = theirs.lookup(N('DA')), fonts = sub(sub(theirs, 'DR'), 'Font'), copier = PDFLib.PDFObjectCopier.for(src.context, pdf.context);
  if (da) for (const d of fields) if (!d.has(N('DA'))) d.set(N('DA'), da);
  if (!fonts) return;
  let to = pdf.catalog.getOrCreateAcroForm().dict;
  for (const k of ['DR', 'Font']) { if (!sub(to, k)) to.set(N(k), pdf.context.obj({})); to = sub(to, k); }
  for (const [k, v] of fonts.entries()) if (!to.has(k)) to.set(k, copier.copy(v));
}

/**
 * Take pages out for good, `drop` are their places. Form fields that were only on them go too: the PDF's list of its fields would keep them, with what
 * was answered. So do links and bookmarks that led to them. What nothing leads to any more is still in the file until tidy().
 */
export function dropPages(PDFLib, pdf, drop) {
  const { PDFName, PDFDict, PDFArray, PDFNumber } = PDFLib, N = PDFName.of, ctx = pdf.context, gone = new Set(), left = new Set();
  pdf.getPages().forEach((p, i) => { const annots = p.node.Annots(); for (const r of annots ? annots.asArray() : []) (drop.includes(i) ? gone : left).add(r); });
  for (const r of left) gone.delete(r);                   // some programs copy a sheet and let both have the same fields
  // The buttons of one question stay together while one of them is on a page: its choices are named by their order, and the answer may be one that went.
  const question = d => { const f = d.lookup(N('Ff')); return d.lookup(N('FT')) === N('Btn') && f instanceof PDFNumber && (f.asNumber() & 32768) > 0; };
  const prune = (list, deep) => {
    for (let k = list instanceof PDFArray && deep < 30 ? list.size() - 1 : -1; k >= 0; k--) {
      const d = ctx.lookup(list.get(k)), kids = d instanceof PDFDict ? d.lookup(N('Kids')) : null, has = kids instanceof PDFArray && kids.size() > 0, on = pages => kids.asArray().some(r => pages.has(r));
      if (has && question(d) && on(gone)) { if (!on(left)) list.remove(k); continue; }
      if (has) prune(kids, deep + 1);
      if (has ? !kids.size() : gone.has(list.get(k))) list.remove(k);
    }
  };
  const form = pdf.catalog.lookup(N('AcroForm'));
  if (form instanceof PDFDict) prune(form.lookup(N('Fields')), 0);
  const dead = new Set();
  for (let i = pdf.getPageCount() - 1; i >= 0; i--) if (drop.includes(i)) { dead.add(String(pdf.getPage(i).ref)); pdf.removePage(i); }
  if (dead.size) cutLoose(PDFLib, pdf, dead);
}

export function initPages(app) {
  const { h } = app.ui, { PDFLib } = app, $ = id => document.getElementById(id);
  let reopen = () => {};
  const openDoc = () => loadDoc(PDFLib, app.doc.bytes, app.doc.password);

  // One at a time: each begins with the pages and the markups as the one before leaves them. No other drawing comes into view before it is done (main.js).
  let running = null, mine = null;          // mine: the drawing it began on
  function run(label, fn) {
    if (!running && app.opening()) return Promise.resolve();          // a sheet of the one that is going: not of the one that comes
    if (!running) running = change(label, fn).finally(() => { running = null; });
    return running;
  }
  async function change(label, fn) {
    if (app.editing) app.commitEdit();
    mine = app.doc;
    app.ui.busy(label);
    try { await fn(); reopen(); }
    catch (e) { console.error(e); app.ui.busy(null); app.ui.alert('That did not work', 'The pages of this PDF could not be changed.'); }
    finally { app.ui.busy(null); }
  }

  /**
   * Save the edited PDF and carry markups and per-page scales over to the new page numbers. `fresh(page)` picks the pages
   * whose own markups have to be read again; `more` are markups that come with new pages; `turned` is { page, quarters }.
   */
  async function commit(pdf, map, at, edit, { fresh = null, more = [], own = {}, order = null, scales = {}, tied = new Map(), turned = null, locked = [] } = {}) {
    let markups = []; const gone = [];
    for (const m of app.markups) {
      const p = map(m.page);
      if (p < 0) { gone.push(m); continue; }
      const c = clone(m);
      if (edit) edit(c);
      c.page = p;
      if (c.alike && c.alike.open) c.alike = { ...c.alike, open: openAt(c.alike, m.page, map) };
      markups.push(c);
    }
    handOn(gone, markups, map);
    // What was said about markups that are locked: it goes with their sheet.
    const said = (app.doc.lockedTalk || []).flatMap(t => { const c = clone(t), page = map(t.page); if (page < 0) return []; if (edit) edit(c); return [{ ...c, page }]; }).concat(locked);
    // A sheet's own scale, and what was answered about it, go with the sheet.
    const moved = o => { const out = {}; for (const [k, v] of Object.entries(o || {})) { const p = map(Number(k)); if (p >= 0) out[p] = v; } return out; };
    const scale = { ...app.doc.scale, pages: { ...moved(app.doc.scale.pages), ...scales }, settled: moved(app.doc.scale.settled) };
    // The scales written into the drawing are read again: turning a page moves its views, and new pages bring their own.
    let vps = null;
    try { vps = readScales(PDFLib, pdf).map(v => v || []); } catch (e) { console.warn('scales not read', e && e.message); }
    await app.sheets.carryLabels(pdf, map);               // a sheet keeps its number when it moves
    let revu = Object.assign(app.revu.remap(map, edit), own);
    markups.push(...more);
    if (fresh) { const r = app.revu.reread(pdf, fresh, markups, revu); markups = r.markups; revu = r.registry; }
    for (const m of markups) { const e = revu[m.id]; if (e && !e.own && tied.has(e.ref)) m.group = tied.get(e.ref); }
    if (order) {                                          // on pages that were added: what lies over what, as in their own file
      const n = m => order.get(revu[m.id] && !revu[m.id].own ? revu[m.id].ref : m.id) ?? 1e9, added = m => m.page >= at;
      markups = [...markups.filter(m => !added(m)), ...markups.filter(added).sort((a, b) => a.page - b.page || n(a) - n(b))];
    }
    tidy(PDFLib, pdf);
    const bytes = await saveDoc(pdf);
    if (app.doc !== mine) return;          // it should not come to that; the pages of one are never stored as those of another
    await app.replaceBytes(bytes, markups, at, { vps, revu, lost: lostLayers(PDFLib, pdf), map, turned, scale, lockedTalk: said.length || app.doc.lockedTalk ? said : null });
  }

  // Each of these is for the sheet in view, or for sheet `i`; the sheet in view stays in view.
  const inView = () => app.doc.pageIndex;
  /** What a sheet is called in a question: "E102 (page 3)", or "page 3". */
  const called = i => { const { number } = app.sheets.label(i); return number ? `${number} (page ${i + 1})` : `page ${i + 1}`; };

  /** Turn a page clockwise by `quarters` quarter turns (3 = one turn anticlockwise). */
  const turn = (quarters = 1, i = inView()) => run('Turning…', async () => {
    const { w, h: ph } = await app.viewer.pageInfo(i, app.doc.pdf);          // not app.doc.pageInfo: a sheet that is just being turned to has still the size of the one before
    const pdf = await openDoc(), page = pdf.getPage(i);
    page.setRotation(PDFLib.degrees((page.getRotation().angle + 90 * quarters) % 360));
    await commit(pdf, p => p, inView(), m => {
      if (m.page !== i) { for (let q = 0; q < quarters; q++) turnOpen(m, i, q % 2 ? w : ph); return; }
      const lw = m.type === 'legend' ? app.shapesOf(m).bbox.w : 0, mid = m.box ? toMiddle(m, app.shapesOf(m).textBox) : null;
      for (let q = 0, pw = w, hh = ph; q < quarters; q++, [pw, hh] = [hh, pw]) {
        rotateQuarter(m, pw, hh, mid);
        if (m.at) m.at.x = Math.max(4, m.at.x - lw);        // a legend stays level: hang it from what is now its right-hand corner
      }
    }, { fresh: p => p === i, turned: { page: i, quarters } });
  });

  const move = (d, i = inView()) => run('Moving…', async () => {
    const j = i + d;
    if (j < 0 || j >= app.doc.pageCount) return;
    const pdf = await openDoc(), page = pdf.getPage(i);
    pdf.removePage(i);
    pdf.context.assign(page.ref, page.node);        // removePage throws the page object away; this is the same page going back in
    pdf.insertPage(j, page);
    const map = p => (p === i ? j : p === j ? i : p);
    await commit(pdf, map, map(inView()));
  });

  const blank = () => run('Adding…', async () => {
    const i = app.doc.pageIndex;
    const pdf = await openDoc(), cur = pdf.getPage(i);
    const page = pdf.insertPage(i + 1, [cur.getWidth(), cur.getHeight()]);
    page.setRotation(cur.getRotation());
    await commit(pdf, p => (p > i ? p + 1 : p), i + 1);
  });

  const remove = (i = inView()) => {
    const d = app.doc;
    if (d.pageCount < 2) return app.ui.toast('A PDF needs at least one page');
    const on = app.markups.filter(m => m.page === i), n = on.length, words = draftsOf({ drafts: d.drafts, markups: on });
    const also = [on.some(app.repliedTo) ? `what others replied to ${n === 1 ? 'it' : 'them'}` : '', words.length ? notSent(words.length) : ''].filter(Boolean).join(' and ');
    if (!window.confirm(`Delete ${called(i)}${n ? ` and its ${n} ${n === 1 ? 'markup' : 'markups'}${also ? `, with ${also}` : ''}` : ''}? This cannot be undone.`)) return;
    run('Deleting…', async () => {
      const pdf = await openDoc();
      dropPages(PDFLib, pdf, [i]);
      const map = p => (p === i ? -1 : p > i ? p - 1 : p), seen = map(inView());
      await commit(pdf, map, seen < 0 ? Math.min(i, d.pageCount - 2) : seen);
      if (app.doc && app.doc.id === d.id) for (const w of words) app.drafts.drop(w.key);          // there is no way back to them
    });
  };

  $('file-merge').addEventListener('change', e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || !app.doc) return;
    run('Adding pages…', () => app.assets.bringing(async () => {
      const first = app.doc.pageCount;
      const pdf = await openDoc();
      // Redline's own markups in the other PDF come along as markups; the ones from Revu are read once their pages are in.
      const bytes = new Uint8Array(await f.arrayBuffer()), imp = await importPdf(PDFLib, bytes, undefined, new Set(await assetKeys().catch(() => [])));
      for (const a of imp.assets) await app.assets.put(a);
      app.me.credit(imp.markups, imp.by);
      // An id is also taken by a markup out of Revu that was deleted here: the list of those goes on saying what is to go on its sheet.
      const src = await loadDoc(PDFLib, imp.baseBytes), taken = new Set([...app.markups.map(m => m.id), ...Object.keys(app.doc.revu || {})]), groups = new Map();
      const relink = liftLinks(PDFLib, src), copies = await pdf.copyPages(src, src.getPageIndices());
      const refs = new Map();                      // annotation in the other PDF → the same one here
      copies.forEach((p, i) => {
        pdf.addPage(p);
        const a = src.getPage(i).node.Annots(), b = p.node.Annots();
        for (let k = 0; a && b && k < Math.min(a.size(), b.size()); k++) refs.set(refId(a.get(k)), refId(b.get(k)));
      });
      relink(copies);
      try { joinForm(PDFLib, pdf, src, copies, Object.keys(app.doc.form).map(k => k.split('.')[0])); } catch (e) { console.warn('form fields not joined', e && e.message); }
      const own = {}, order = new Map();
      for (const [id, n] of (imp.foreign && imp.foreign.order) || []) { const e = imp.foreign.registry[id]; if (e && !e.own) order.set(refs.get(e.ref), n); }
      // A scale for every page is for the sheets that were here: the new ones bring their own, or are asked about.
      const theirs = imp.scale || scalesFrom(imp.markups.filter(m => MEASURE_TYPES.has(m.type) && m.mpp && !m.ownScale), imp.vps), scales = {};
      for (let i = 0; i < copies.length; i++) { const v = theirs.pages[i] ?? theirs.def; if (v || app.doc.scale.def != null) scales[first + i] = v || 0; }
      const more = imp.markups.map(m => {
        const c = { ...clone(m), page: m.page + first };
        if (taken.has(c.id)) c.id = newId();
        const e = imp.foreign && imp.foreign.registry[m.id];
        if (imp.foreign && imp.foreign.order) order.set(c.id, imp.foreign.order.get(m.id));
        if (e && e.own) own[c.id] = { ...e, page: e.page + first, replies: e.replies.map(r => refs.get(r)).filter(Boolean), ...(e.notes ? { notes: followRefs(e.notes, refs) } : null) };
        if (c.talk) c.talk = followRefs(c.talk, refs, true);
        if (c.alike && c.alike.open) c.alike = { ...c.alike, open: c.alike.open.map(o => ({ ...o, page: (o.page ?? m.page) + first })) };
        // A group is one of its own here, and so are the stamps that were put on every sheet of that file.
        const its = id => { if (!groups.has(id)) groups.set(id, newId()); return groups.get(id); };
        if (c.group) c.group = its(c.group);
        if (c.rs && c.rs.set) c.rs = { ...c.rs, set: its(c.rs.set) };
        return c;
      });
      const tied = new Map();                      // Revu's that are grouped with one of Redline's: annotation → that group
      for (const m of (imp.foreign && imp.foreign.markups) || []) if (m.group && groups.has(m.group)) tied.set(refs.get(imp.foreign.registry[m.id].ref), groups.get(m.group));
      await commit(pdf, p => p, first, null, { fresh: p => p >= first, more, own, order, scales, tied, locked: followRefs(imp.lockedTalk, refs).map(t => ({ ...t, page: t.page + first, notes: followRefs(t.notes, refs) })) });
      app.ui.toast(`${src.getPageCount()} ${src.getPageCount() === 1 ? 'page' : 'pages'} added at the end${imp.over ? '. The overlay in that file was left out' : ''}`);
    }));
  });

  const extract = async (i = inView()) => {
    const d = app.doc;
    const text = window.prompt(`Which pages to pull out into a new PDF? (1 to ${d.pageCount}, e.g. 2-5, 8)`, String(i + 1));
    if (text == null) return;
    const keep = parseRange(text, d.pageCount);
    if (!keep) return app.ui.toast('Type page numbers like 2-5, 8');
    const at = p => keep.indexOf(p), page = id => (app.getMarkup(id) || { page: -1 }).page;
    if (app.drafts.list().some(x => at(page(x.id)) >= 0) && !(await app.drafts.settle('export'))) return;
    if (app.doc !== d) return;
    run('Building PDF…', async () => {
      const markups = app.markups.filter(m => at(m.page) >= 0).map(m => (m.alike ? { ...m, alike: { ...m.alike, open: openAt(m.alike, m.page, at) } } : m));
      handOn(app.markups.filter(m => at(m.page) < 0), markups, at);
      const pdf = await loadDoc(PDFLib, await app.buildPdf({ photoPages: false, markups }));
      dropPages(PDFLib, pdf, pdf.getPageIndices().filter(i => !keep.includes(i)));
      await app.sheets.carryLabels(pdf, i => keep.indexOf(i));
      // Files that hang on the whole drawing go along, and are not to be seen on any of these sheets: whoever sends them on is told.
      const files = [...((await d.pdf.getAttachments().catch(() => null)) || new Map()).values()].map(f => f.filename || 'a file');
      tidy(PDFLib, pdf);
      const bytes = await saveDoc(pdf);
      reopen = () => {};
      const told = !files.length ? '' : `${files.length === 1 ? 'A file' : `${files.length} files`} attached to the drawing ${files.length === 1 ? 'is' : 'are'} in it too: ${files.slice(0, 3).join(', ')}${files.length > 3 ? ' …' : ''}.`;
      app.ui.deliver(bytes, app.exportName('pages'), 'application/pdf', `${keep.length === 1 ? '1 page, with its' : `${keep.length} pages, with their`} markups still editable.${told && ` ${told}`}`, null, told);
    });
  };

  /** What can be done with sheet `i`, as the rows of a menu. `again` runs when the pages have been changed. */
  const toolsFor = (i, again = () => {}) => {
    const n = app.doc.pageCount, then = fn => () => { reopen = again; return fn(); };
    return [
      { title: 'Turn', icon: 'turn', onclick: then(() => turn(1, i)) },
      { title: 'Earlier', icon: 'left', off: i === 0, onclick: then(() => move(-1, i)) },
      { title: 'Later', icon: 'right', off: i >= n - 1, onclick: then(() => move(1, i)) },
      { title: 'Pull out', icon: 'extract', onclick: then(() => extract(i)) },
      '-',
      { title: 'Delete', icon: 'trash', off: n < 2, danger: true, onclick: then(() => remove(i)) },
    ];
  };
  /** The same for the sheet in view, as buttons that stay: for the top of the Sheets panel. */
  function toolbar(again) {
    const d = app.doc, i = d.pageIndex, { number, of } = app.sheets.label(i);
    return h('div', { class: 'page-tools', role: 'group', 'aria-label': 'Tools for this sheet' },
      h('div', { class: 'muted' }, number ? h('span', { class: 'num' }, number) : null, `${number ? ' ' : 'Page '}${of}${d.writable ? '' : ', this PDF cannot be changed'}`),
      d.writable ? h('div', { class: 'row tight' }, toolsFor(i, again).filter(r => r !== '-').map(r => h('button', { class: `btn slim${r.danger ? ' danger' : ''}`, disabled: r.off, onclick: r.onclick, html: `${icon(r.icon, 20)}<span>${r.title}</span>` }))) : null);
  }

  // All for the sheet in view; Delete also for another one. `again`: what has to be told afterwards, and from the keyboard that is nothing.
  const then = again => { reopen = typeof again === 'function' ? again : () => {}; };
  app.pagesTool = {
    toolbar, toolsFor, idle: () => running || Promise.resolve(),
    turn: (quarters = 1) => { then(); return turn(quarters); },
    blank: again => { then(again); return blank(); },
    addPdf: again => { then(again); $('file-merge').click(); },
    extract: () => { then(); return extract(); },
    remove: (i, again) => { then(again); return remove(Number.isInteger(i) ? i : inView()); },
  };
}
