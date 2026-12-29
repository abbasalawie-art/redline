// Markups made in Revu (or any other PDF program), editable here.
//
// They are read into Redline records when the PDF is opened (foreign.js), while the originals stay in the file. As long
// as a record is unchanged, the original goes on being drawn as part of the page and is exported untouched. The first
// change hides the original on screen and Redline's own version takes its place; undoing it brings the original back.
//
// app.doc.revu = { id: { ref: '123R', also: ['124R'], page, at, was, notes } }
//   ref    the annotation in the PDF; `also` holds its companions (the cloud of a Cloud+)
//   at     its place among those of its page, the lowest first
//   was    the record as it was read, for telling whether anything has changed, and for putting it back
//   notes  the replies and statuses made on it: [{ ref, by, at, made, text, state, model, to }]. What is said here since is on the markup (talk.js)
// and for one of Redline's own markups that somebody replied to in Revu: { own: true, page, notes, replies: ['130R'] }
import { readForeign, refId } from './foreign.js';
import { loadDoc } from './pdf-export.js';
import { movedBy } from './foreign-write.js';
import { translate } from './shapes.js';
import { pathBounds } from './geometry.js';

/**
 * A record as text, the same whatever order its keys are in. Left out is what never calls for a new drawing of it: its
 * review status, what was said about it, the group it is in, and the picture Redline made of it for moving.
 */
const APART = new Set(['review', 'talk', 'group', 'pic']);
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

  // For each open drawing by itself: with two sheets side by side two of them are drawn at the same time.
  const states = new WeakMap();        // PDF → { hidden: annotation ref → page, lifted: ids that are unchanged, but drawn here: what lies under them is drawn here, and would cover them }
  const NOTHING = { hidden: new Map(), lifted: new Set() };
  const state = () => { const pdf = app.doc && app.doc.pdf; if (!pdf) return NOTHING; if (!states.has(pdf)) states.set(pdf, { hidden: new Map(), lifted: new Set() }); return states.get(pdf); };
  const isLifted = m => state().lifted.has(m.id);
  const meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  /** Where something is drawn of a markup without a fill, piece by piece: a cloud does not run into what it only goes round. */
  const piecesOf = m => app.shapesOf(m).parts.flatMap(p => p.items.flatMap(it => {
    if (!it.d) return [p.bbox];
    let from = null, start = null;
    return it.d.flatMap(c => {
      const to = c.length > 2 ? c.slice(-2) : start, e = it.w / 2;
      const b = c[0] !== 'M' && pathBounds([['M', ...from], ['L', ...to], c]);
      if (c[0] === 'M') start = to;
      from = to;
      return b ? [{ x: b.x0 - e, y: b.y0 - e, w: b.x1 - b.x0 + 2 * e, h: b.y1 - b.y0 + 2 * e }] : [];
    });
  }));
  function lift() {
    const lifted = state().lifted = new Set();
    if (!app.doc || !entries()) return;
    const under = new Map(), boxes = new Map(), pieces = new Map();         // page → what is drawn here so far; how large each of those is, and where it is drawn, once it is asked
    const boxOf = m => { if (!boxes.has(m)) boxes.set(m, app.shapesOf(m).bbox); return boxes.get(m); };
    const runsInto = (m, box) => { if (!pieces.has(m)) pieces.set(m, piecesOf(m)); return pieces.get(m).some(p => meet(p, box)); };
    const left = new Map();        // page → those that stay in its picture so far
    for (const m of app.markups) {
      const ghost = isGhost(m) && app.editing !== m.id, below = under.get(m.page) || [];      // while its words are being changed it is drawn here
      const covers = !!(m.fill || m.boxFill || m.type === 'stamp' || m.type === 'ext' || m.type === 'pin' || m.type === 'legend');
      // Two that cover nothing look the same either way round.
      const over = b => (covers || b.covers) && meet(boxOf(b.m), boxOf(m)) && (b.covers || runsInto(b.m, boxOf(m)));
      const at = (entryOf(m) || {}).at, stay = left.get(m.page) || { list: [], top: -1 };
      // It stays in the picture of the page, unless one it was put on top of lies over it there.
      if (ghost && !below.some(over) && !(stay.top > at && stay.list.some(b => b.at > at && over(b)))) {
        stay.list.push({ m, covers, at }); stay.top = Math.max(stay.top, at); left.set(m.page, stay);
        continue;
      }
      if (ghost) lifted.add(m.id);          // a stamp gets its picture from ext-pics.js, once it is known which way up the page is
      under.set(m.page, below); below.push({ m, covers });
    }
  }

  /** Hide the originals that have been changed or deleted, show the ones that are back as they were. */
  function sync(draw = true) {
    const doc = app.doc, r = entries(), want = new Map();
    if (!doc) return;
    lift();
    const st = state(), { lifted, hidden } = st;
    if (r) {
      const byId = new Map(app.markups.map(m => [m.id, m]));
      for (const [id, e] of Object.entries(r)) {
        if (e.own) continue;
        const m = byId.get(id);
        if (m && isGhost(m) && !lifted.has(id) && app.editing !== id) continue;
        for (const ref of [e.ref, ...(e.also || [])]) want.set(ref, e.page);
      }
    }
    const store = doc.pdf.annotationStorage, pages = new Set();
    for (const [ref, page] of want) if (!hidden.has(ref)) { store.setValue(ref, NO_VIEW); pages.add(page); }
    for (const [ref, page] of hidden) if (!want.has(ref)) { store.remove(ref); pages.add(page); }
    st.hidden = want;
    // The sheets that are up are drawn again, the others when they are shown.
    const done = new Set();
    if (pages.size && draw) for (const v of app.views) if (v.doc === doc) {
      const { shown } = v.viewer;
      if (pages.has(v.page) || pages.has(shown)) { v.viewer.refresh({ anew: done.has(shown) ? 'too' : true }); done.add(shown); } else v.viewer.outdated();
    }
    if (draw) app.extPics.want(app.markups.filter(isLifted));        // a stamp that is drawn here from now on needs its picture
  }
  app.on('doc', () => {
    Object.values(entries() || {}).forEach((e, i) => { if (!e.own) e.at ??= i; });      // kept from before `at` was noted: they were read in this order
    sync(false);
  });
  let later = 0;
  app.on('doc', () => { clearTimeout(later); later = setTimeout(adopt, 1200); });
  app.on('close', () => clearTimeout(later));
  app.on('change', () => sync());

  /** Extra settings for drawing a page of this PDF. */
  const quiet = new WeakSet();         // PDFs with a reply that pdf.js would draw
  const renderOptions = pdf => ((states.has(pdf) && states.get(pdf).hidden.size) || quiet.has(pdf) ? { annotationMode: FROM_STORAGE } : {});
  /**
   * A reply is read with its markup, never seen on the sheet: Revu does not draw it, and does not mark it as hidden in the
   * file either, so pdf.js would put its yellow note there. (In a group it is one of the markups, and is drawn.)
   */
  const isReply = a => a.subtype === 'Text' && !!a.inReplyTo && a.replyType !== 'Group' && !((a.annotationFlags || 0) & (2 | 32));
  /** In that mode pdf.js would draw the form fields too: Redline draws those itself, so they are hidden with the rest. */
  async function prepare(pdf, i) {
    const annots = await app.annotsOf(i, pdf);
    for (const a of annots) if (isReply(a)) { quiet.add(pdf); pdf.annotationStorage.setValue(a.id, NO_VIEW); }
    if (!states.has(pdf) || !(states.get(pdf).hidden.size || quiet.has(pdf))) return;
    for (const a of annots) if (a.subtype === 'Widget') pdf.annotationStorage.setValue(a.id, NO_VIEW);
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
    const byId = new Map(markups.map(m => [m.id, m])), out = { ...registry }, dealt = new Set(), old = new Map(), gone = new Map();
    for (const [id, e] of Object.entries(registry)) {
      if (e.own) { if (only(e.page)) for (const r of e.replies || []) dealt.add(r); continue; }     // replies to Redline's own, which are not in this PDF
      if (!only(e.page)) continue;
      const m = byId.get(id), d = m && (canon(m) === canon(e.was || {}) ? [0, 0] : m.type !== 'ext' && movedBy(e.was, m));
      // Moved and nothing else: it stays Revu's own drawing, which turns with the sheet. Read it again and move it as far.
      if (d) { old.set(e.ref, m); gone.set(e.ref, d); delete out[id]; } else for (const r of [e.ref, ...(e.also || [])]) dealt.add(r);
    }
    const untouched = new Set([...old.values()].map(m => m.id)), rest = markups.filter(m => !untouched.has(m.id));
    const got = readForeign(app.PDFLib, pdf, pdf.getPages(), { only, skip: ref => dealt.has(ref), taken: new Set([...rest.map(m => m.id), ...Object.keys(out)]) });
    for (const m of got.markups) {
      const e = got.registry[m.id], was = old.get(e.ref);
      if (!was) continue;
      const d = gone.get(e.ref) || [0, 0];
      if (d[0] || d[1]) translate(m, d[0], d[1]);
      if (was.review) m.review = was.review; else delete m.review;
      if (was.talk) m.talk = was.talk;
      if (was.group) m.group = was.group; else delete m.group;
    }
    // What was read again takes the place it had in the list (what lies over what); what is new goes on top.
    const anew = new Map(got.markups.map(m => [got.registry[m.id].ref, m])), refs = new Map([...old].map(([ref, m]) => [m.id, ref])), list = [];
    for (const m of markups) { const ref = refs.get(m.id); if (!ref) list.push(m); else if (anew.has(ref)) { list.push(anew.get(ref)); anew.delete(ref); } }
    // The places of all of them are taken again: when the others were read, markups of Redline's own may still have lain between them.
    const place = new Map();
    for (const p of pdf.getPages()) try { for (const ref of p.node.Annots().asArray()) place.set(refId(ref), place.size); } catch { /* none on this page */ }
    Object.assign(out, got.registry);
    for (const e of Object.values(out)) if (place.has(e.ref)) e.at = place.get(e.ref);
    return { markups: [...list, ...anew.values()], registry: out, added: got.markups.length };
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
        const add = s => { const step = JSON.parse(s); step.markups = [...got.markups, ...step.markups]; return JSON.stringify(step); };
        app.undoStack = app.undoStack.map(add); app.redoStack = app.redoStack.map(add);
        app.markups = [...got.markups, ...app.markups];
        app.emit('change'); app.renderAll(); app.ui.refresh();
        app.ui.toast(`${got.markups.length} ${got.markups.length === 1 ? 'markup' : 'markups'} from Revu can now be edited here`); }
      app.saveNow();
    } catch (e) { console.warn('markups not read', e && e.message); if (still()) doc.revu = {}; }
  }

  app.revu = { isGhost, isLifted, entryOf, renderOptions, prepare, remap, reread, adopt, sync, get hidden() { return state().hidden.size; } };
}
