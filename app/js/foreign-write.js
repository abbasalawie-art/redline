// Saving a PDF that came with markups of its own (see foreign.js for how they are read).
// No DOM in here: it runs the same in the browser and in Node tests.
//
// Whatever was not touched stays exactly as it is in the file. What was only moved is moved in its own terms, so Revu's
// drawing of it survives. What was changed is written anew by the exporter under the same object number: replies, groups
// and pop-ups that point at it go on doing so. What was deleted goes, with its replies.
import { reader, refId, refOf, isoOf } from './foreign.js';
import { name16 } from './talk.js';

const FLAT = ['Rect', 'L', 'Vertices', 'QuadPoints', 'CL'];             // x y x y …
const LISTS = ['InkList', 'CLEx', 'BsiCLAux', 'Cutouts'];              // lists of those
const INDEXED = ['Curves', 'CutoutsCurves'];                           // groups of five, the first of each a corner's number
const OURS = ['RedlineData', 'RedlinePart'];
const KEEP = ['NM', 'Popup', 'Attachments', 'BSIActions'];             // carried over when a markup is written anew
const NOT_DRAWN = new Set(['Link', 'Widget', 'Popup']);
const WORDS = ['T', 'Contents', 'RC', 'Subj', 'Popup', 'BSIColumnData', 'Attachments', 'BSIActions', ...OURS];          // who made a markup, and what is said in it

/** The first point of a record: how far this one went is how far a moved markup went. */
const anchorOf = m => (m.rect ? [m.rect.x, m.rect.y] : m.p1 ? [m.p1.x, m.p1.y] : m.pts ? m.pts[0] : m.box ? [m.box.ax, m.box.ay] : m.tip ? [m.tip.x, m.tip.y] : [0, 0]);

/** The same thing twice, but for `d` in every x and y? (`at` says whether a number is an x, a y or neither.) */
function alike(a, b, d, at = null) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a + (at === 'x' ? d[0] : at === 'y' ? d[1] : 0) - b) < (at ? 0.02 : 1e-4 * Math.max(1, Math.abs(a)));
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    const point = a.length === 2 && typeof a[0] === 'number';
    return a.every((v, i) => alike(v, b[i], d, point ? 'xy'[i] : null));
  }
  if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object') return false;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if ((a[k] !== undefined || b[k] !== undefined) && !alike(a[k], b[k], d, k === 'x' || k === 'ax' ? 'x' : k === 'y' || k === 'ay' ? 'y' : null)) return false;
    return true;
  }
  return a === b;
}
// What does not call for a new drawing of it is left out of the comparison.
const bare = ({ review, talk, group, pic, page, ...m }) => m;

/** How far a markup was moved, [0, 0] if not at all, or null if anything else about it changed. */
export function movedBy(was, now) {
  if (!was || was.type !== now.type) return null;
  const a = anchorOf(was), b = anchorOf(now), d = [b[0] - a[0], b[1] - a[1]];
  if (now.type === 'ext') return d;                    // these can only be moved
  return alike(bare(was), bare(now), d) ? (Math.hypot(...d) < 0.005 ? [0, 0] : d) : null;
}

/**
 * Sorts out a drawing's own markups before Redline's are added. Returns
 *   plan     id → 'keep' (it stays, nothing to write) or { ref, old } (write it anew under this number)
 *   leads    group → the reference the rest of the group points at
 *   finish(m, ref, pageRef, ours)   once a markup is in the file: its replies, what was said here since (talk.js) and its review status
 *   flatten(ids)   make these part of the pages
 *   all         everything on the pages, from the lowest to the topmost: number → { page, … }
 */
export function keepOriginals(PDFLib, doc, registry, markups, { author, date, matrixOf, flat = false }) {
  const { PDFName, PDFDict, PDFRef, PDFArray, PDFString, PDFHexString, PDFNumber, PDFRawStream } = PDFLib, ctx = doc.context, N = PDFName.of;
  const pages = doc.getPages(), all = new Map(), answers = new Map(), byId = new Map(markups.map(m => [m.id, m]));
  let order = 0;
  for (const page of pages) {
    let annots;
    try { annots = page.node.Annots(); } catch { continue; }
    for (let i = 0; annots && i < annots.size(); i++) {
      let ref = annots.get(i);
      if (flat && ref instanceof PDFDict) { ref = ctx.register(ref); annots.set(i, ref); }          // one that stands in the list itself is drawn as well
      if (!(ref instanceof PDFRef)) continue;
      let d;
      try { d = ctx.lookup(ref); } catch { continue; }
      if (d instanceof PDFDict && !all.has(refId(ref))) all.set(refId(ref), { ref, d, page, r: reader(PDFLib, ctx, d), order: order++ });
    }
  }
  for (const a of all.values()) {
    const to = a.r.ref('IRT');
    a.grouped = !!to && a.r.name('RT') === 'Group';
    a.to = to ? refId(to) : null;
    if (to && !a.grouped) { if (!answers.has(a.to)) answers.set(a.to, []); answers.get(a.to).push(a); }
  }
  /** Every reply and status under these, in the order they were made. */
  const threadOf = roots => {
    const out = [], seen = new Set(roots);
    for (let q = [...roots]; q.length;) for (const a of answers.get(q.shift()) || []) if (!seen.has(refId(a.ref))) { seen.add(refId(a.ref)); out.push(a); q.push(refId(a.ref)); }
    return out;
  };

  // ---- taking things out ----
  const loose = new Set(), gone = new Set();
  /** `drawn`: its picture is part of the page now. */
  function drop(id, drawn = false) {
    const a = all.get(id);
    if (!a || gone.has(id)) return;
    gone.add(id);
    unlist(a);
    const pop = a.r.ref('Popup'), ap = !drawn && a.r.sub('AP');
    if (ap) for (const k of ['N', 'D', 'R']) if (ap.ref(k)) loose.add(refId(ap.ref(k)));
    if (pop) { drop(refId(pop)); ctx.delete(pop); }
    ctx.delete(a.ref);
  }
  function unlist(a) {
    const annots = a.page.node.Annots();
    for (let i = annots.size() - 1; i >= 0; i--) if (annots.get(i) === a.ref) annots.remove(i);
  }

  // ---- moving ----
  const flatNumbers = (v, dx, dy) => {
    const out = [];
    for (let i = 0; i < v.size(); i++) { const n = ctx.lookup(v.get(i)); out.push(n instanceof PDFNumber ? PDFNumber.of(Math.round((n.asNumber() + (i % 2 ? dy : dx)) * 1e4) / 1e4) : v.get(i)); }
    return ctx.obj(out);
  };
  const indexed = (v, dx, dy) => {
    const out = [];
    for (let i = 0; i < v.size(); i++) {
      const n = ctx.lookup(v.get(i));
      if (n instanceof PDFArray) out.push(indexed(n, dx, dy));
      else out.push(n instanceof PDFNumber && i % 5 ? PDFNumber.of(Math.round((n.asNumber() + (i % 5 % 2 ? dx : dy)) * 1e4) / 1e4) : v.get(i));
    }
    return ctx.obj(out);
  };
  function shift(a, dx, dy, whole = true) {
    // New lists every time: the old ones may be shared with another markup.
    for (const k of whole ? FLAT : ['Rect']) { const v = a.r.get(k); if (v instanceof PDFArray) a.d.set(N(k), flatNumbers(v, dx, dy)); }
    if (!whole) return;
    for (const k of LISTS) {
      const v = a.r.get(k);
      if (!(v instanceof PDFArray)) continue;
      const out = [];
      for (let i = 0; i < v.size(); i++) { const l = ctx.lookup(v.get(i)); out.push(l instanceof PDFArray ? flatNumbers(l, dx, dy) : v.get(i)); }
      a.d.set(N(k), ctx.obj(out));
    }
    for (const k of INDEXED) { const v = a.r.get(k); if (v instanceof PDFArray) a.d.set(N(k), indexed(v, dx, dy)); }
    a.d.set(N('M'), PDFString.of(date));
    for (const k of OURS) a.d.delete(N(k));               // our own note of what it was no longer holds
  }

  // ---- what became of each ----
  const plan = new Map(), leads = new Map(), state = new Map(), groups = new Map();
  for (const [id, e] of Object.entries(registry || {})) {
    const m = byId.get(id);
    if (e.own) { if (!m) for (const r of e.replies || []) { for (const a of threadOf([r])) drop(refId(a.ref)); drop(r); } continue; }
    const a = all.get(e.ref), also = (e.also || []).map(r => all.get(r)).filter(Boolean);
    if (!a) continue;                                       // no longer in the file: ours is written as a new one
    if (!m) {
      for (const t of threadOf([e.ref, ...(e.also || [])])) drop(refId(t.ref));
      for (const x of [a, ...also]) drop(refId(x.ref));
      continue;
    }
    const d = flat && m.type !== 'ext' && !pictureOf(a) ? null : movedBy(e.was, m);          // one without a picture is drawn by whoever shows it: on the page it is drawn here
    if (!d) {
      const old = new Map();
      for (const k of KEEP) if (a.r.raw(k)) old.set(k, a.r.raw(k));
      const ap = a.r.sub('AP');
      if (ap) for (const k of ['N', 'D', 'R']) if (ap.ref(k)) loose.add(refId(ap.ref(k)));
      for (const x of also) { for (const t of answers.get(refId(x.ref)) || []) t.d.set(N('IRT'), a.ref); drop(refId(x.ref)); }
      if (flat) { for (const t of threadOf([e.ref])) drop(refId(t.ref)); drop(e.ref); }
      plan.set(id, { ref: a.ref, old });
    } else {
      if (d[0] || d[1]) {
        const M = matrixOf(m.page), dx = M[0] * d[0] + M[2] * d[1], dy = M[1] * d[0] + M[3] * d[1];
        for (const x of [a, ...also]) shift(x, dx, dy);
        const near = threadOf([e.ref, ...(e.also || [])]);
        for (const x of [a, ...also]) { const p = x.r.ref('Popup'); if (p && all.has(refId(p))) near.push(all.get(refId(p))); }
        for (const x of near) shift(x, dx, dy, false);
      }
      plan.set(id, 'keep');
    }
    state.set(id, { a, m, was: e.was || {}, kept: plan.get(id) === 'keep' });
    if (m.group) { if (!groups.has(m.group)) groups.set(m.group, []); groups.get(m.group).push(id); }
  }

  // ---- groups: one of them stands for the group, the others point at it ----
  for (const [g, ids] of groups) {
    const list = ids.map(id => state.get(id));
    leads.set(g, (list.find(s => !s.a.grouped) || list[0]).a.ref);
  }
  const single = d => { d.delete(N('IRT')); d.delete(N('RT')); d.delete(N('GroupNesting')); };
  for (const { a, m, was, kept } of state.values()) {
    if (!kept) continue;
    const lost = a.grouped && (gone.has(a.to) || !all.has(a.to)), lead = m.group && leads.get(m.group);
    if (!lost && m.group === was.group) { if (lead === a.ref && was.group && [...all.values()].some(x => x.grouped && x.to === refId(a.ref) && gone.has(refId(x.ref)))) a.d.delete(N('GroupNesting')); continue; }
    single(a.d);
    if (lead && lead !== a.ref && a.r.name('IT') !== 'PolygonCount') { a.d.set(N('IRT'), lead); a.d.set(N('RT'), N('Group')); }
  }
  // Members Redline does not deal with (locked ones, say) that pointed at something now deleted stand on their own again.
  for (const a of all.values()) if (a.grouped && (gone.has(a.to) || !all.has(a.to)) && !gone.has(refId(a.ref)) && !flat && refId(a.d.get(N('IRT')) || PDFRef.of(0)) === a.to) single(a.d);

  // ---- what only the removed ones used ----
  function sweep() {
    if (!loose.size) return;
    const used = new Set(), anew = new Set([...plan.values()].map(p => p.ref));
    for (const [id, a] of all) { if (gone.has(id) || anew.has(a.ref)) continue; const ap = a.r.sub('AP'); if (ap) for (const k of ['N', 'D', 'R']) if (ap.ref(k)) used.add(refId(ap.ref(k))); }
    for (const id of loose) if (!used.has(id)) ctx.delete(refOf(PDFLib, id));
    loose.clear();
  }
  sweep();

  // ---- what was said here ----
  let noteIcon = null;
  /** The yellow note Revu gives every reply, one for all of them. It is hidden on the page, there as here. */
  const icon = () => noteIcon || (noteIcon = ctx.register(ctx.stream('q 1 1 0 rg 0 G 0.6 w 0.5 0.5 17 19 re B 4 14.5 m 14 14.5 l 4 10.5 m 14 10.5 l 4 6.5 m 10 6.5 l S Q', { Type: 'XObject', Subtype: 'Form', FormType: 1, BBox: [0, 0, 18, 20], Resources: {} })));
  const wordsOf = text => PDFHexString.fromText(String(text).replace(/\r?\n/g, '\r'));       // lines end the way they do in Revu
  const lineOf = text => (/^[\w .,:+/&-]*$/.test(text) ? PDFString.of(text) : PDFHexString.fromText(text));      // readable in the file where that is safe
  const cornerOf = ref => { const d = ctx.lookup(ref), R = d instanceof PDFDict ? reader(PDFLib, ctx, d).nums('Rect') : null; return R && R.length === 4 ? [Math.min(R[0], R[2]), Math.min(R[1], R[3])] : null; };
  /**
   * What was said about a markup here: new replies, and one's own in the file that have other words now or were taken back. `thread`: what is said
   * about it in the file. A number that is not one of its replies is of another file, or of something else in this one: it is left alone.
   */
  function answer(m, ref, page, thread) {
    const there = new Map(thread.filter(a => a.r.name('Subtype') === 'Text' && !a.r.has('State')).map(a => [refId(a.ref), a]));
    const since = (m.talk || []).filter(t => t && t.ref && there.has(t.ref) && !gone.has(t.ref)), back = new Set(since.filter(t => t.gone).map(t => t.ref));
    // What others answered to one that is taken back stays, on whatever that one answered: past all of those that go.
    for (const id of back) {
      let up = there.get(id);
      const seen = new Set();
      while (up && back.has(refId(up.ref)) && !seen.has(up)) { seen.add(up); up = up.d.get(N('IRT')) === ref ? null : all.get(up.to); }
      for (const b of answers.get(id) || []) if (!back.has(refId(b.ref))) b.d.set(N('IRT'), up ? up.ref : ref);
    }
    for (const id of back) drop(id);
    if (back.size) sweep();
    for (const t of since) {
      if (t.gone || !t.text) continue;
      const { d } = there.get(t.ref);
      d.set(N('Contents'), wordsOf(t.text));
      if (!d.has(N('CreationDate')) && d.has(N('M'))) d.set(N('CreationDate'), d.get(N('M')));          // some programs write only the one time: it is the reply's place in the conversation
      d.set(N('M'), PDFString.of(pdfDateOf(t.at) || date));
      d.delete(N('RC'));                                    // the old words once more, with their lettering
    }
    const said = (m.talk || []).filter(t => t && t.id && !t.ref && t.text);
    if (!said.length) return;
    const [x, y] = cornerOf(ref) || [0, 0], r = reader(PDFLib, ctx, ctx.lookup(ref)), about = r.text('Subj') || r.name('Subtype');
    for (const t of said) {
      const at = PDFString.of(pdfDateOf(t.at) || date);
      page.node.addAnnot(ctx.register(ctx.obj({
        Type: 'Annot', Subtype: 'Text', Subj: lineOf(`Re: ${about}`), P: page.ref, F: 30, C: [1, 1, 0], CreationDate: at, M: t.edited ? PDFString.of(pdfDateOf(t.edited) || date) : at, T: PDFHexString.fromText(t.by || author),
        Name: 'Note', NM: lineOf(t.id), Contents: wordsOf(t.text), IRT: ref, Rect: [x, y, x + 18, y + 20], AP: { N: icon() },
      })));
    }
  }

  /** Once a markup is in the file: its replies point at it, what was said here is with them, and its review status is there for Revu to see. */
  function finish(m, ref, page, ours) {
    const e = (registry || {})[m.id], roots = e && e.own ? e.replies || [] : e ? [e.ref, ...(e.also || [])] : [];
    if (e && e.own) for (const r of roots) { const a = all.get(r); if (a) a.d.set(N('IRT'), ref); }
    const thread = [...(e && e.own ? roots.map(r => all.get(r)).filter(Boolean) : []), ...threadOf(roots)];
    answer(m, ref, page, thread);
    const when = a => isoOf(a.r.text('M') || a.r.text('CreationDate'));
    const given = thread.filter(a => a.r.has('State') && (a.r.text('StateModel') || a.r.name('StateModel')) !== 'Marked').sort((x, y) => (when(x) < when(y) ? -1 : when(x) > when(y) ? 1 : x.order - y.order)).pop();
    const now = (m.review && m.review.state) || 'None', then = given ? given.r.text('State') || given.r.name('State') : 'None';
    if (now === then || m.type === 'pin') return;
    const corner = cornerOf(ref);
    if (!corner) return;
    const [x, y] = corner, at = m.review && m.review.at ? pdfDateOf(m.review.at) || date : date;
    const d = ctx.obj({
      Type: 'Annot', Subtype: 'Text', P: page.ref, F: 30, C: [1, 1, 0], Name: 'Note', Rect: [x, y, x + 18, y + 20], IRT: given ? given.ref : ref,
      Subj: PDFString.of(`Set to ${now.replace(/[^\w -]/g, '')}`), CreationDate: PDFString.of(at), M: PDFString.of(at), T: PDFHexString.fromText((m.review && m.review.by) || author),
      NM: PDFString.of(name16()), StateModel: PDFString.of('Review'), State: PDFString.of(now.replace(/[^\w -]/g, '')),
    });
    if (ours) d.set(N('RedlinePart'), PDFHexString.fromText(m.id));     // on Redline's own markups it comes out again with them
    page.node.addAnnot(ctx.register(d));
  }

  /** The picture an annotation brings along of itself, or null. */
  function pictureOf(a) { const ref = a.r.sub('AP') && a.r.sub('AP').ref('N'), form = ref && ctx.lookup(ref); return form instanceof PDFRawStream ? form : null; }
  /**
   * Draw these, if they are still in the file, onto their pages, the lowest first. Links and form fields stay. The markups themselves are deleted,
   * not only taken off the page: who made them and what was said would still be in the file for any other program that looks. What is hidden goes too.
   */
  function flatten(ids) {
    for (const [id, a] of ids.filter(x => all.has(x)).map(x => [x, all.get(x)]).sort((x, y) => x[1].order - y[1].order)) {
      if (gone.has(id) || NOT_DRAWN.has(a.r.name('Subtype')) || a.r.text('T') === 'AutoCAD SHX Text') continue;
      const reply = a.to && !a.grouped && a.r.name('Subtype') === 'Text', F = a.r.num('F', 0);
      if (reply || F & 2 || (F & 36) === 32) { drop(id); continue; }
      const form = pictureOf(a), apRef = form && a.r.sub('AP').ref('N'), R = a.r.nums('Rect');
      const f = form && reader(PDFLib, ctx, form.dict), B = f && f.nums('BBox'), m = (f && f.nums('Matrix')) || [1, 0, 0, 1, 0, 0];
      // Only for printing, or nothing to draw: it stays what it is, without its words.
      if (F & 32 || !R || R.length !== 4 || !B || B.length !== 4 || m.length !== 6) { hush(a); continue; }
      const pts = [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
      const r = [Math.min(R[0], R[2]), Math.min(R[1], R[3]), Math.max(R[0], R[2]), Math.max(R[1], R[3])];
      const sx = x1 - x0 > 1e-6 ? (r[2] - r[0]) / (x1 - x0) : 1, sy = y1 - y0 > 1e-6 ? (r[3] - r[1]) / (y1 - y0) : 1;
      const oc = a.r.ref('OC');
      if (oc && !form.dict.has(N('OC'))) form.dict.set(N('OC'), oc);         // it stays on its layer
      a.page.node.normalize();
      const name = a.page.node.newXObject('Rv', apRef);
      a.page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(sx, 0, 0, sy, r[0] - x0 * sx, r[1] - y0 * sy), PDFLib.drawObject(name), PDFLib.popGraphicsState());
      drop(id, true);
    }
  }
  function hush(a) {
    const pop = a.r.ref('Popup');
    if (pop) { drop(refId(pop)); ctx.delete(pop); }
    for (const k of WORDS) a.d.delete(N(k));
  }

  return { plan, leads, finish, flatten, all };
}

/** An ISO time the way PDFs write it. */
export function pdfDateOf(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n, l = 2) => String(n).padStart(l, '0'), off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${off < 0 ? '-' : '+'}${p(Math.floor(a / 60))}'${p(a % 60)}'`;
}
