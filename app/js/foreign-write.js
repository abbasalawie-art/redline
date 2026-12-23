// Saving a PDF that came with markups of its own (see foreign.js for how they are read).
// No DOM in here: it runs the same in the browser and in Node tests.
//
// Whatever was not touched stays exactly as it is in the file. What was only moved is moved in its own terms, so Revu's
// drawing of it survives. What was changed is written anew by the exporter under the same object number: replies, groups
// and pop-ups that point at it go on doing so. What was deleted goes, with its replies.
import { reader, refId, refOf, isoOf } from './foreign.js';

const FLAT = ['Rect', 'L', 'Vertices', 'QuadPoints', 'CL'];             // x y x y …
const LISTS = ['InkList', 'CLEx', 'BsiCLAux', 'Cutouts'];              // lists of those
const INDEXED = ['Curves', 'CutoutsCurves'];                           // groups of five, the first of each a corner's number
const OURS = ['RedlineData', 'RedlinePart'];
const KEEP = ['NM', 'Popup', 'Attachments', 'BSIActions'];             // carried over when a markup is written anew
const NOT_DRAWN = new Set(['Link', 'Widget', 'Popup']);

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
const bare = ({ review, group, pic, page, ...m }) => m;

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
 *   finish(m, ref, pageRef, ours)   once a markup is in the file: replies and its review status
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
      const ref = annots.get(i);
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
  function drop(id) {
    const a = all.get(id);
    if (!a || gone.has(id)) return;
    gone.add(id);
    unlist(a);
    const pop = a.r.ref('Popup'), ap = a.r.sub('AP');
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
    const d = movedBy(e.was, m);
    if (!d) {
      const old = new Map();
      for (const k of KEEP) if (a.r.raw(k)) old.set(k, a.r.raw(k));
      const ap = a.r.sub('AP');
      if (ap) for (const k of ['N', 'D', 'R']) if (ap.ref(k)) loose.add(refId(ap.ref(k)));
      for (const x of also) { for (const t of answers.get(refId(x.ref)) || []) t.d.set(N('IRT'), a.ref); drop(refId(x.ref)); }
      if (flat) { for (const t of threadOf([e.ref])) drop(refId(t.ref)); unlist(a); gone.add(e.ref); }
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
  if (loose.size) {
    const used = new Set(), anew = new Set([...plan.values()].map(p => p.ref));
    for (const [id, a] of all) { if (gone.has(id) || anew.has(a.ref)) continue; const ap = a.r.sub('AP'); if (ap) for (const k of ['N', 'D', 'R']) if (ap.ref(k)) used.add(refId(ap.ref(k))); }
    for (const id of loose) if (!used.has(id)) ctx.delete(refOf(PDFLib, id));
  }

  /** Once a markup is in the file: its replies point at it, and its review status is there for Revu to see. */
  function finish(m, ref, page, ours) {
    const e = (registry || {})[m.id], roots = e && e.own ? e.replies || [] : e ? [e.ref, ...(e.also || [])] : [];
    if (e && e.own) for (const r of roots) { const a = all.get(r); if (a) a.d.set(N('IRT'), ref); }
    const thread = [...(e && e.own ? roots.map(r => all.get(r)).filter(Boolean) : []), ...threadOf(roots)];
    const when = a => isoOf(a.r.text('M') || a.r.text('CreationDate'));
    const said = thread.filter(a => a.r.has('State') && (a.r.text('StateModel') || a.r.name('StateModel')) !== 'Marked').sort((x, y) => (when(x) < when(y) ? -1 : when(x) > when(y) ? 1 : x.order - y.order)).pop();
    const now = (m.review && m.review.state) || 'None', then = said ? said.r.text('State') || said.r.name('State') : 'None';
    if (now === then || m.type === 'pin') return;
    const own = ctx.lookup(ref), R = own instanceof PDFDict ? reader(PDFLib, ctx, own).nums('Rect') : null;
    if (!R || R.length !== 4) return;
    const x = Math.min(R[0], R[2]), y = Math.min(R[1], R[3]), at = m.review && m.review.at ? pdfDateOf(m.review.at) || date : date;
    const d = ctx.obj({
      Type: 'Annot', Subtype: 'Text', P: page.ref, F: 30, C: [1, 1, 0], Name: 'Note', Rect: [x, y, x + 18, y + 20], IRT: said ? said.ref : ref,
      Subj: PDFString.of(`Set to ${now.replace(/[^\w -]/g, '')}`), CreationDate: PDFString.of(at), M: PDFString.of(at), T: PDFHexString.fromText((m.review && m.review.by) || author),
      NM: PDFString.of(name16()), StateModel: PDFString.of('Review'), State: PDFString.of(now.replace(/[^\w -]/g, '')),
    });
    if (ours) d.set(N('RedlinePart'), PDFHexString.fromText(m.id));     // on Redline's own markups it comes out again with them
    page.node.addAnnot(ctx.register(d));
  }

  /** Draw these, if they are still in the file, onto their pages and take them off the list, the lowest first. Links and form fields stay. */
  function flatten(ids) {
    for (const [id, a] of ids.filter(x => all.has(x)).map(x => [x, all.get(x)]).sort((x, y) => x[1].order - y[1].order)) {
      if (gone.has(id) || NOT_DRAWN.has(a.r.name('Subtype')) || a.r.text('T') === 'AutoCAD SHX Text') continue;
      const reply = a.to && !a.grouped && a.r.name('Subtype') === 'Text', F = a.r.num('F', 0);
      if (reply) { drop(id); continue; }
      if (F & 34) continue;                                  // hidden: it stays hidden
      const apRef = a.r.sub('AP') && a.r.sub('AP').ref('N'), form = apRef && ctx.lookup(apRef), R = a.r.nums('Rect');
      if (!(form instanceof PDFRawStream) || !R || R.length !== 4) continue;
      const f = reader(PDFLib, ctx, form.dict), B = f.nums('BBox'), m = f.nums('Matrix') || [1, 0, 0, 1, 0, 0];
      if (!B || B.length !== 4 || m.length !== 6) continue;
      const pts = [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
      const r = [Math.min(R[0], R[2]), Math.min(R[1], R[3]), Math.max(R[0], R[2]), Math.max(R[1], R[3])];
      const sx = x1 - x0 > 1e-6 ? (r[2] - r[0]) / (x1 - x0) : 1, sy = y1 - y0 > 1e-6 ? (r[3] - r[1]) / (y1 - y0) : 1;
      const oc = a.r.ref('OC');
      if (oc && !form.dict.has(N('OC'))) form.dict.set(N('OC'), oc);         // it stays on its layer
      a.page.node.normalize();
      const name = a.page.node.newXObject('Rv', apRef);
      a.page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(sx, 0, 0, sy, r[0] - x0 * sx, r[1] - y0 * sy), PDFLib.drawObject(name), PDFLib.popGraphicsState());
      unlist(a);
      gone.add(id);
    }
  }

  return { plan, leads, finish, flatten, all };
}

const name16 = () => Array.from({ length: 16 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');

/** An ISO time the way PDFs write it. */
export function pdfDateOf(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n, l = 2) => String(n).padStart(l, '0'), off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${off < 0 ? '-' : '+'}${p(Math.floor(a / 60))}'${p(a % 60)}'`;
}
