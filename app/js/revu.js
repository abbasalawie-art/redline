// Markups made in Revu (or any other PDF program), editable here.
//
// They are read into Redline records when the PDF is opened (foreign.js), while the originals stay in the file. As long
// as a record is unchanged, the original goes on being drawn as part of the page and is exported untouched. The first
// change hides the original on screen and Redline's own version takes its place; undoing it brings the original back.
//
// app.doc.revu = { id: { ref: '123R', also: ['124R'], page, was, notes } }
//   ref    the annotation in the PDF; `also` holds its companions (the cloud of a Cloud+)
//   was    the record as it was read, for telling whether anything has changed, and for putting it back
//   notes  the replies and statuses made on it: [{ by, at, text, state, model }]
// and for one of Redline's own markups that somebody replied to in Revu: { own: true, page, notes, replies: ['130R'] }
import { readForeign } from './foreign.js';
import { loadDoc } from './pdf-export.js';

/**
 * A record as text, the same whatever order its keys are in. Left out is what never calls for a new drawing of it: its
 * review status, the group it is in, and the picture Redline made of it for moving.
 */
const APART = new Set(['review', 'group', 'pic']);
export function canon(v, top = true) {
  if (Array.isArray(v)) return `[${v.map(x => canon(x, false)).join()}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter(k => v[k] !== undefined && !(top && APART.has(k))).sort().map(k => `${k}:${canon(v[k], false)}`).join()}}`;
  return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v);
}

const NO_VIEW = { noView: true };
const FROM_STORAGE = 3;       // pdf.js AnnotationMode.ENABLE_STORAGE: looks at each annotation's noView

export function initRevu(app) {
  const entries = () => (app.doc && app.doc.revu) || null;
  const entryOf = m => { const r = entries(); return (r && r[m.id]) || null; };
  /** Made elsewhere and not changed here: the picture of the page already shows it. */
  const isGhost = m => { const e = entryOf(m); return !!e && !e.own && pureOf(e) === canon(m); };
  const pures = new WeakMap();
  const pureOf = e => { if (e.pure !== undefined) return e.pure; if (!pures.has(e)) pures.set(e, canon(e.was || {})); return pures.get(e); };

  let hidden = new Map();     // annotation ref → page, for the drawing in view

  /** Hide the originals that have been changed or deleted, show the ones that are back as they were. */
  function sync(draw = true) {
    const doc = app.doc, r = entries(), want = new Map();
    if (!doc) { hidden = want; return; }
    if (r) {
      const byId = new Map(app.markups.map(m => [m.id, m]));
      for (const [id, e] of Object.entries(r)) {
        if (e.own) continue;
        const m = byId.get(id);
        if (m && isGhost(m)) continue;
        for (const ref of [e.ref, ...(e.also || [])]) want.set(ref, e.page);
      }
    }
    const store = doc.pdf.annotationStorage;
    let here = false;
    for (const [ref, page] of want) if (!hidden.has(ref)) { store.setValue(ref, NO_VIEW); here = here || page === doc.pageIndex; }
    for (const [ref, page] of hidden) if (!want.has(ref)) { store.remove(ref); here = here || page === doc.pageIndex; }
    hidden = want;
    if (here && draw) app.viewer.refresh();
  }
  app.on('doc', () => { hidden = new Map(); sync(false); });
  let later = 0;
  app.on('doc', () => { clearTimeout(later); later = setTimeout(adopt, 1200); });
  app.on('close', () => { hidden = new Map(); clearTimeout(later); });
  app.on('change', () => sync());

  /** Extra settings for drawing a page of this PDF. */
  const renderOptions = pdf => (hidden.size && app.doc && pdf === app.doc.pdf ? { annotationMode: FROM_STORAGE } : {});
  /** In that mode pdf.js would draw the form fields too: Redline draws those itself, so they are hidden with the rest. */
  async function prepare(pdf, i) {
    if (!hidden.size || !app.doc || pdf !== app.doc.pdf) return;
    for (const a of await app.annotsOf(i, pdf)) if (a.subtype === 'Widget') pdf.annotationStorage.setValue(a.id, NO_VIEW);
  }

  /**
   * After pages were turned, moved or removed: the same list for the new pages. `map(page)` gives the new number or -1;
   * `edit(record)` is what was done to the markups on the way, and is done to the notes of how they were as well.
   */
  function remap(map, edit = null) {
    const out = {};
    for (const [id, e] of Object.entries(entries() || {})) {
      const page = map(e.page);
      if (page < 0) continue;
      const c = { ...e, page };
      if (e.was) { c.was = JSON.parse(JSON.stringify(e.was)); if (edit) edit(c.was); c.was.page = page; }
      out[id] = c;
    }
    return out;
  }

  /**
   * Read the markups on some pages of an edited PDF (`pdf` is pdf-lib's) again: pages that were added, or turned, where
   * lettering now runs another way. Gives the new lists; what was changed or deleted here stays changed or deleted.
   */
  function reread(pdf, only, markups, registry) {
    const byId = new Map(markups.map(m => [m.id, m])), out = { ...registry }, dealt = new Set(), old = new Map();
    for (const [id, e] of Object.entries(registry)) {
      if (e.own || !only(e.page)) continue;
      const m = byId.get(id);
      if (m && canon(m) === canon(e.was || {})) { old.set(e.ref, m); delete out[id]; } else for (const r of [e.ref, ...(e.also || [])]) dealt.add(r);
    }
    const untouched = new Set([...old.values()].map(m => m.id)), rest = markups.filter(m => !untouched.has(m.id));
    const got = readForeign(app.PDFLib, pdf, pdf.getPages(), { only, skip: ref => dealt.has(ref), taken: new Set(rest.map(m => m.id)) });
    for (const m of got.markups) {
      const e = got.registry[m.id], was = old.get(e.ref);
      if (!was) continue;
      if (was.review) m.review = was.review; else delete m.review;
      if (was.group) m.group = was.group; else delete m.group;
    }
    return { markups: [...got.markups, ...rest], registry: Object.assign(out, got.registry), added: got.markups.length };
  }

  /** Drawings kept on this device from before Redline could do this: read their markups now, without getting in the way. */
  async function adopt() {
    const doc = app.doc;
    if (!doc || doc.revu || !doc.writable) return;
    const bytes = doc.bytes, still = () => app.doc === doc && doc.bytes === bytes && !doc.revu;
    try {
      const pdf = await loadDoc(app.PDFLib, bytes, doc.password);
      if (!still()) return;
      const got = readForeign(app.PDFLib, pdf, pdf.getPages(), { taken: new Set(app.markups.map(m => m.id)) });
      doc.revu = got.registry;
      if (got.markups.length) { 
        // As if they had been there from the start: undoing something does not take them away again.
        const add = s => JSON.stringify([...got.markups, ...JSON.parse(s)]);
        app.undoStack = app.undoStack.map(add); app.redoStack = app.redoStack.map(add);
        app.markups = [...got.markups, ...app.markups];
        app.emit('change'); app.renderAll(); app.ui.refresh();
        app.ui.toast(`${got.markups.length} ${got.markups.length === 1 ? 'markup' : 'markups'} from Revu can now be edited here`); }
      app.saveNow();
    } catch (e) { console.warn('markups not read', e && e.message); if (still()) doc.revu = {}; }
  }

  app.revu = { isGhost, entryOf, renderOptions, prepare, remap, reread, adopt, sync, get hidden() { return hidden.size; } };
}
