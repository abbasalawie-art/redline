// Markups made in Revu (or any other PDF program), editable here.
//
// They are read into Redline records when the PDF is opened (foreign.js), while the originals stay in the file. As long
// as a record is unchanged, the original goes on being drawn as part of the page and is exported untouched. The first
// change hides the original on screen and Redline's own version takes its place; undoing it brings the original back.
//
// app.doc.revu = { id: { ref: '123R', also: ['124R'], page, pure } }
//   ref    the annotation in the PDF; `also` holds its companions (the cloud of a Cloud+)
//   pure   the record as it was read, for telling whether anything has changed

/** A record as text, the same whatever order its keys are in. Its review status is kept apart: that never replaces the original. */
export function canon(v, top = true) {
  if (Array.isArray(v)) return `[${v.map(x => canon(x, false)).join()}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter(k => v[k] !== undefined && !(top && k === 'review')).sort().map(k => `${k}:${canon(v[k], false)}`).join()}}`;
  return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v);
}

const NO_VIEW = { noView: true };
const FROM_STORAGE = 3;       // pdf.js AnnotationMode.ENABLE_STORAGE: looks at each annotation's noView

export function initRevu(app) {
  const entries = () => (app.doc && app.doc.revu) || null;
  const entryOf = m => { const r = entries(); return (r && r[m.id]) || null; };
  /** Made elsewhere and not changed here: the picture of the page already shows it. */
  const isGhost = m => { const e = entryOf(m); return !!e && e.pure === canon(m); };

  let hidden = new Map();     // annotation ref → page, for the drawing in view

  /** Hide the originals that have been changed or deleted, show the ones that are back as they were. */
  function sync(draw = true) {
    const doc = app.doc, r = entries(), want = new Map();
    if (!doc) { hidden = want; return; }
    if (r) {
      const byId = new Map(app.markups.map(m => [m.id, m]));
      for (const [id, e] of Object.entries(r)) {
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
  app.on('close', () => { hidden = new Map(); });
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
   * `was` and `now` are the markups before and after, so that one nobody touched still counts as untouched.
   */
  function remap(map, was, now) {
    const r = entries();
    if (!r) return null;
    const before = new Map(was.map(m => [m.id, m])), after = new Map(now.map(m => [m.id, m])), out = {};
    for (const [id, e] of Object.entries(r)) {
      const page = map(e.page);
      if (page < 0) continue;
      const a = before.get(id), b = after.get(id);
      out[id] = { ...e, page, pure: a && b && isGhost(a) ? canon(b) : e.pure === undefined ? '' : e.pure };
    }
    return out;
  }

  app.revu = { isGhost, entryOf, renderOptions, prepare, remap, sync, get hidden() { return hidden.size; } };
}
