// Object snaps: a point being placed catches the ends, middles, crossings and centres of the lines in the PDF, and of the
// markups on it. snap-lines.js reads the lines and finds the points. This keeps them ready for the sheet in view, decides
// which one the pointer means, and draws what is seen of it: the mark, its name, the reading on the line being measured,
// and the magnifier over a finger. The gestures are in tools.js.
//
//   app.snap.kinds: [{ id, name, icon, on }]    setKind(id, on)    on    toggle(on?)    level    state    next()    event 'snap'
// The keys F3, F8 and Tab are rows of keys.js, which call toggle(), level and next(). Alt held (no snap) is listened for here.
// `state` is 'off' (switched off), 'reading', 'on' (ready, or nothing asked yet), 'none' (no lines on this sheet) or 'failed'.
//
// For tools.js:
//   takes(tool), takesEnd(m, handle)     whether its points are caught
//   find(p, e, how)                      the snap the pointer means, or null
//   show(e, what)                        where the point in hand goes and what is measured so far
//   standing(p, skip), clear(), placed(), hold(on), free(e)
// For overlay-hand.js, where two drawings are matched point by point:
//   match(how | null)                    from now on points are caught on this sheet, or on the drawing that lies over it
//   linesOf(page, how)                   the lines of any page
import { keptSteps, readLines, tidy, makeIndex, indexNow, rests, STOPPED, Lines, CEN, QUA, NEA, PER, END, USUAL } from './snap-lines.js';
import { el } from './render-svg.js';
import { measureOf } from './shapes.js';
import { polyCentre, ptsBounds, rotatedCorners, clamp } from './geometry.js';
import { times, invert, apply } from './overlay-fit.js';

// In the order they are shown. `bit` is the kind's place in prefs.osnap.kinds and its number in snap-lines.js; `mark` is drawn
// 16 px across, as AutoCAD has them.
const KINDS = [
  { id: 'end', name: 'Endpoint', icon: 's-end', bit: 1, mark: 'M-8-8H8V8H-8Z' }, { id: 'mid', name: 'Midpoint', icon: 's-mid', bit: 2, mark: 'M0-9L9 7H-9Z' },
  { id: 'int', name: 'Intersection', icon: 's-int', bit: 4, mark: 'M-7.5-7.5L7.5 7.5M7.5-7.5L-7.5 7.5' }, { id: 'cen', name: 'Centre', icon: 's-cen', bit: 8, mark: 'M8 0A8 8 0 1 1-8 0A8 8 0 1 1 8 0Z' },
  { id: 'qua', name: 'Quadrant', icon: 's-qua', bit: 16, mark: 'M0-9.5L9.5 0L0 9.5L-9.5 0Z' }, { id: 'per', name: 'Perpendicular', icon: 's-per', bit: 32, mark: 'M-8-8V8H8M-8 0H0V8' },
  { id: 'near', name: 'Nearest', icon: 's-near', bit: 64, mark: 'M-7.5-7.5H7.5L-7.5 7.5H7.5Z' },
];
const BY_BIT = Object.fromEntries(KINDS.map(k => [k.bit, k]));

const TOOLS = new Set(['dim', 'path', 'area', 'sketch', 'line', 'arrow', 'polyline', 'polygon', 'rect', 'ellipse']);
const REACH = { mouse: 12, pen: 14, touch: 26 };           // how near is near enough, in screen pixels
const MB_KEPT = 20;                                        // the lines of the last few sheets stay ready, up to this many megabytes besides the sheet in view
const LENS = 148, ZOOM = 2.6, EDGE = 12, FINGER = 24, ABOVE = 46, LAP = 10;      // the magnifier; the plate laps over its lower edge
const NONE = {}, NOTHING = { find: () => null, every: () => [] };

export function initSnap(app) {
  const { h, icon } = app.ui, stage = app.el.stage;
  const pref = app.prefs.osnap = { on: true, kinds: USUAL, ...(app.prefs.osnap || {}) };
  const view = () => app.viewer.view;
  const changed = () => { app.savePrefs(); app.emit('snap'); };

  // ---- the lines of the sheet in view -------------------------------------------------------------
  // Read only once a tool wants them, from the steps pdf.js drew the sheet by, in short stretches after it has been drawn.
  // Another sheet, or other layers: it is given up. Of the steps themselves nothing is held on to (viewer.js lets them go).
  let state = 'on';
  let here = null;                 // { pdf, page, layers, index }: the lines in use
  let job = null;                  // { pdf, page, layers }: what is being read
  const kept = [];                 // like `here`, the last used first
  const guests = [];               // the same of pages that lie over this one, or are compared with it
  const asked = [];                // { pdf, page, layers, asks, done }: pages being read. Two that want the same one share it
  let told = null;                 // the sheet a message was given for
  const now = () => { const d = app.doc; return d && d.pdf ? { pdf: d.pdf, page: d.pageIndex, layers: d.layers || NONE } : null; };
  const same = (a, b) => !!a && !!b && a.pdf === b.pdf && a.page === b.page && a.layers === b.layers;
  const lines = () => (here && same(here, now()) ? here.index : null);
  /** Is this the sheet on the other side? With two side by side the lines of both stay, so that nothing is read when the hand goes over. */
  const beside = k => { const o = app.split.other; return !!o && !!o.doc && o.doc.pdf === k.pdf && o.page === k.page && (o.doc.layers || NONE) === k.layers; };
  const weigh = () => kept.reduce((n, k) => n + k.index.bytes, 0) / 1e6;

  const WORDS = { none: 'A picture, no lines to snap to', failed: 'The lines of this sheet could not be read' };
  function say(s) {
    if (s !== state) { state = s; if (pref.on) app.emit('snap'); }
    // A phone has no status bar to say it in.
    if (WORDS[s] && app.look.phone && (match ? !match.over : TOOLS.has(app.tool)) && !same(told, now())) { told = now(); app.ui.toast(WORDS[s]); }
  }
  /** Whether there is anything to catch. A scan in a frame of a few lines is a picture all the same. */
  const worth = ({ lines: n, arcs, picture }) => (!(n + arcs) || (n + arcs < 40 && picture > 0.5) ? 'none' : 'on');
  /** A tool in hand that takes snaps, or an end that can be taken hold of. */
  const wanted = () => {
    if (!pref.on || !app.doc || !app.doc.pageInfo) return false;
    if (match) return true;
    if (TOOLS.has(app.tool)) return true;
    const m = app.tool === 'select' && app.selected();
    return !!m && takesEnd(m, m.p1 ? 'p1' : m.pts ? 'v0' : 'nw');
  };

  /** The steps the page was drawn by. pdf.js keeps them; only if this one keeps them elsewhere, or they have been let go, is the page read again. */
  async function stepsOf(page, stale, drawing, patience, viewer) {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let idle = 0; page._intentStates && idle < patience;) {
      if (stale()) throw STOPPED;
      const busy = drawing(), steps = !busy && keptSteps(page);
      if (steps) return steps;
      await wait(60);
      if (!busy) idle += 60;
    }
    if (stale()) throw STOPPED;
    try { return await page.getOperatorList({ annotationMode: 0 }); } finally { viewer.letGo(page); }
  }
  /** Notes that AutoCAD draws as lines carry a box each; what lies inside is lettering. */
  async function lettering(pdf, page, T) {
    const boxes = [];
    for (const a of await app.annotsOf(page, pdf)) {
      if (!a || a.subtype !== 'Square' || !a.titleObj || a.titleObj.str !== 'AutoCAD SHX Text' || !Array.isArray(a.rect)) continue;
      const [u0, v0, u1, v1] = a.rect, x0 = T[0] * u0 + T[2] * v0 + T[4], y0 = T[1] * u0 + T[3] * v0 + T[5], x1 = T[0] * u1 + T[2] * v1 + T[4], y1 = T[1] * u1 + T[3] * v1 + T[5];
      boxes.push({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
    }
    return boxes;
  }

  /** Let go of what is too much besides the first. One too heavy to stay does not push out the light ones behind it. */
  function trim() {
    let mb = 0;
    for (let i = 1, n = 1; i < kept.length;) {
      if (beside(kept[i])) { i++; continue; }
      const w = kept[i].index.bytes / 1e6;
      if (n <= app.viewer.room.pages && mb + w <= MB_KEPT) { mb += w; i++; n++; } else kept.splice(i, 1);
    }
  }
  function use(k) {
    const at = kept.indexOf(k);
    if (at) { if (at > 0) kept.splice(at, 1); kept.unshift(k); }
    trim();
    here = k; job = null;
    say(worth(k.index));
    if (match) match.ready(); else app.tools.linesReady();
  }
  /** Read a page: { pdf, page, layers, index }. `drawing`: is it being drawn just now? Then its steps are on their way. */
  async function read(want, stale, drawing, patience) {
    const { pdf, page, layers } = want, { viewer } = app, t0 = performance.now(), p = await pdf.getPage(page + 1), steps = await stepsOf(p, stale, drawing, patience, viewer), vp = p.getViewport({ scale: 1 });
    if (stale()) throw STOPPED;
    const oc = await (viewer.options(pdf).optionalContentConfigPromise || pdf.getOptionalContentConfig()), words = await lettering(pdf, page, vp.transform);
    if (stale()) throw STOPPED;
    const t1 = performance.now(), rest = rests(8, stale), found = await readLines({ steps, OPS: app.pdfjs.OPS, vp, shows: w => oc.isVisible(w), words, rest });
    const index = await makeIndex(await tidy(found, rest), rest), k = { pdf, page, layers, index };
    if (stale()) throw STOPPED;
    index.picture = found.picture;
    if (!same(want, now())) { guests.unshift(k); while (guests.length > 1 && (guests.length > 2 || guests.reduce((n, g) => n + g.index.bytes, 0) / 1e6 > MB_KEPT)) guests.pop(); return k; }
    api.took = { wait: t1 - t0, ms: performance.now() - t1, longest: rest.longest, pauses: rest.pauses, stat: found.stat };
    kept.unshift(k); trim();
    return k;
  }
  const had = want => kept.find(k => same(k, want)) || guests.find(k => same(k, want));
  /** The lines of a page, kept or read now. When nobody asks any more (`stale` of each) it is given up, and STOPPED is thrown. */
  function load({ pdf, page, layers }, stale, drawing = null, patience = 5000) {
    const { layer: sheet } = app.el;          // of the half in hand now, whichever is by the time it is asked
    drawing ||= () => sheet.classList.contains('loading');
    const want = { pdf, page, layers: layers || NONE }, k = had(want);
    if (k) return Promise.resolve(k);
    let r = asked.find(o => same(o, want));
    if (r) { r.asks.push(stale); return r.done; }
    r = { ...want, asks: [stale] };
    asked.push(r);
    r.done = read(want, () => r.asks.every(f => f()), drawing, patience).finally(() => asked.splice(asked.indexOf(r), 1));
    return r.done;
  }
  async function prepare() {
    if (!wanted()) return;
    const want = now(), k = had(want);
    if (k) { if (k !== here || state === 'reading') use(k); return; }
    if (same(job, want)) return;
    const mine = job = want, stale = () => job !== mine || !same(mine, now());
    here = null; say('reading');
    try {
      const got = await load(want, stale);
      if (stale()) throw STOPPED;
      use(got);
    } catch (e) {
      if (job !== mine) return;
      job = null;
      if (e === STOPPED) return say('on');
      console.warn('the lines of this sheet were not read', e);
      say('failed');
    }
  }

  // ---- the lines of a drawing that lies over it, while two are matched point by point ------------------
  let match = null;                // { over, guest, drawing, at, colour, again, ready }: see match() below
  let other = null, otherState = 'on';
  async function prepareOther() {
    if (!pref.on || !match || !match.guest || same(other, match.guest)) return;
    const mine = match.guest, stale = () => !match || !same(match.guest, mine) || !pref.on, tell = s => { otherState = s; app.emit('snap'); if (match.over && WORDS[s] && app.look.phone) app.ui.toast(WORDS[s]); };
    if (asked.some(r => same(r, mine))) return;
    other = null; otherState = 'reading';
    try { const got = await load(mine, stale, match.drawing, 600); if (stale()) return; other = got; tell(worth(got.index)); match.ready(); } catch (e) {
      if (e === STOPPED || stale()) return;
      console.warn('the lines of the overlay were not read', e);
      tell('failed');
    }
  }
  /** Lines as they lie on this sheet: `m` takes the points of their own page there. It answers like what makeIndex() gives. */
  function laidBy(ix, m) {
    const s = Math.hypot(m[0], m[1]), b = invert(m), turn = Math.atan2(m[1], m[0]), out = q => q && { ...q, ...apply(m, q), d: q.d * s }, there = o => ({ ...o, from: o.from ? apply(b, o.from) : null, scale: o.scale * s });
    return {
      find: (x, y, R, kinds, o) => { const p = apply(b, { x, y }); return out(ix.find(p.x, p.y, R / s, kinds, there(o))); },
      every: (x, y, R, kinds, o) => { const p = apply(b, { x, y }); return ix.every(p.x, p.y, R / s, kinds, there(o)).map(out); },
      along: () => null,
      within(x0, y0, x1, y1, line, bow) {
        const q = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => apply(b, { x, y })), xs = q.map(p => p.x), ys = q.map(p => p.y);
        ix.within(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (a, c, d, e) => { const p = apply(m, { x: a, y: c }), r = apply(m, { x: d, y: e }); line(p.x, p.y, r.x, r.y); }, (cx, cy, r, a0, sweep) => { const c = apply(m, { x: cx, y: cy }); bow(c.x, c.y, r * s, a0 + turn, sweep); });
      },
    };
  }
  /** What points are caught on just now. */
  const caught = (over = !!match && match.over) => (over ? (other && match ? laidBy(other.index, match.at()) : null) : lines());
  /** Go over the pointer again: something else has changed what it means. */
  const again = () => (match ? match.again() : app.tools.again());

  // ---- the markups on it ----------------------------------------------------------------------------
  let own = null;                  // { list, n, page, skip, index }
  /** Points and lines of the markups, but for the one being changed. A symbol, a pin and a count have a middle. */
  function markups(skip) {
    const list = app.markups, page = app.doc.pageIndex;
    if (own && own.list === list && own.n === list.length && own.page === page && own.skip === skip) return own.index;
    const { w, h: hh } = app.viewer.size, L = new Lines(w, hh);
    L.pts = [];
    const poly = (pts, closed) => { for (let i = closed ? 0 : 1; i < pts.length; i++) { const a = pts[i ? i - 1 : pts.length - 1], b = pts[i]; L.put(a[0], a[1], b[0], b[1], 7); } };
    for (const m of list) {
      if (m.page !== page || m.id === skip || (m.oc && !app.layers.isOn(m.oc))) continue;
      if (m.p1) L.put(m.p1.x, m.p1.y, m.p2.x, m.p2.y, 7);
      else if (m.type === 'path' || m.type === 'polyline') poly(m.pts, false);
      else if (m.type === 'area' || m.type === 'polygon') poly(m.pts, true);
      else if (m.type === 'count') for (const p of m.pts) L.pts.push(p[0], p[1], CEN);
      else if (m.type === 'pin') L.pts.push(m.p.x, m.p.y, CEN);
      else if (m.type === 'stamp' || m.type === 'rect' || m.type === 'ellipse' || m.type === 'sketch') {
        const r = m.rect, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        if ((m.type === 'ellipse' || m.shape === 'ellipse') && Math.abs(r.w - r.h) < 0.5) { L.putArc(cx, cy, r.w / 2, 0, Math.PI * 2); continue; }
        L.pts.push(cx, cy, CEN);
        const cs = rotatedCorners(r, m.rot || 0);
        if (m.type === 'ellipse' || m.shape === 'ellipse') cs.forEach((c, i) => { const d = cs[(i + 1) % 4]; L.pts.push((c.x + d.x) / 2, (c.y + d.y) / 2, QUA); });
        else if (m.type !== 'stamp') poly(cs.map(c => [c.x, c.y]), true);
      }
    }
    own = { list, n: list.length, page, skip, index: indexNow(L) };
    return own.index;
  }

  // ---- which point is meant ---------------------------------------------------------------------------
  let last = null;                 // the one that shows
  let tried = null;                // what find() was last asked, for Tab
  let held = null;                 // the one Tab went to: { q, x, y }, kept while the hand only shakes
  let alt = false;
  const free = e => !pref.on || alt || e.altKey;
  const reach = e => (REACH[e.pointerType] || REACH.mouse) / view().scale;
  const at = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;
  function named(q, from) {
    const k = BY_BIT[q.kind];
    // Where a level line meets a slanted one is no crossing of the drawing: say what it is.
    return { ...q, id: k.id, mark: k.mark, name: q.level && q.kind !== PER ? `${Math.abs(q.y - from.y) < 1e-6 ? 'Level' : 'Upright'}, to the line` : k.name, guide: q.level ? from : null };
  }
  /** Level or upright from the last point, up to a line of the drawing: the clear width between two walls. */
  function level(p, R, from) {
    const ix = caught();
    if (!from || !ix || !api.level) return null;
    const dx = Math.abs(p.x - from.x), dy = Math.abs(p.y - from.y);
    if (Math.min(dx, dy) > Math.max(dx, dy) * 0.07 && Math.min(dx, dy) >= R * 0.5) return null;
    const l = ix.along(from, p.x, p.y, R, pref.kinds);
    return l && Math.hypot(l.x - from.x, l.y - from.y) > R ? l : null;
  }
  /**
   * Where a point goes with the pointer at `p` (points of the sheet), or null when nothing is near. `from`: the point the line
   * comes from. `skip`: a markup not to catch. `extra`: more points [[x, y]] to catch, as ends.
   */
  function find(p, e, { from = null, skip = null, extra = null } = {}) {
    if (free(e) || !app.doc) { tried = held = last = null; return null; }
    const s = view().scale, R = reach(e), opt = { from, scale: s }, kinds = pref.kinds & ~NEA;
    tried = { p, R, opt, from, skip, extra, x: e.clientX, y: e.clientY };
    if (held && Math.hypot(held.x - e.clientX, held.y - e.clientY) < 10) return (last = held.q);
    held = null;
    const ix = caught(), mine = match && match.over ? NOTHING : markups(skip), a = ix && ix.find(p.x, p.y, R, kinds, opt), b = mine.find(p.x, p.y, R, kinds, opt);
    let q = a && b ? (b.d <= a.d + 2 / s ? b : a) : a || b;                               // between equals the person's own mark
    if (extra && pref.kinds & END) for (const [x, y] of extra) { const d = Math.hypot(x - p.x, y - p.y); if (d < R && (!q || d < q.d)) q = { x, y, kind: END, d }; }
    if (!q) q = level(p, R, from);
    if (!q && pref.kinds & NEA) q = [ix, mine].map(i => i && i.find(p.x, p.y, R, NEA, opt)).filter(Boolean).sort((c, d) => c.d - d.d)[0] || null;
    // Stay with a point until the pointer has clearly left it, so that the mark does not flutter between two.
    if (last && q && !at(last, q) && last.kind !== NEA && !last.level && last.skip === skip && Math.hypot(last.x - p.x, last.y - p.y) < Math.min(R, q.d + 0.18 * R)) return last;
    return (last = q && { ...named(q, from), skip });
  }
  /** Every snap within reach of what was last asked, the best first, one for each place. */
  function around({ p, R, opt, from, skip, extra }) {
    const ix = caught(), all = [ix, match && match.over ? null : markups(skip)].flatMap(ix => (ix ? ix.every(p.x, p.y, R, pref.kinds & ~NEA, opt) : [])), out = [], near = 1.5 / opt.scale;
    for (const [x, y] of extra || []) { const d = Math.hypot(x - p.x, y - p.y); if (d < R && pref.kinds & END) all.push({ x, y, kind: END, d, s: d / R }); }
    const l = level(p, R, from), n = pref.kinds & NEA && ix && ix.find(p.x, p.y, R, NEA, opt);
    if (l) all.push({ ...l, s: 2 });
    if (n) all.push({ ...n, s: 3 });
    for (const q of all.sort((a, b) => a.s - b.s)) if (!out.some(o => Math.abs(o.x - q.x) < near && Math.abs(o.y - q.y) < near)) out.push({ ...named(q, from), skip });
    return out;
  }

  /** An end or a corner that is caught when it is dragged: of the markups those tools make. */
  const takesEnd = (m, id) => TOOLS.has(m.type) && id !== 'rot';

  // ---- what is seen of it ----------------------------------------------------------------------------------
  const layer = el('g', { id: 'snapmark', 'pointer-events': 'none' });
  app.el.svg.append(layer);
  const tip = h('div', { id: 'snaptip', class: 'stage-ui', 'aria-hidden': 'true', hidden: true });
  const plate = h('div', { id: 'snapread', class: 'stage-ui', 'aria-hidden': 'true', hidden: true });
  const glass = h('canvas'), pages = el('svg', { class: 'lens-sheet' }), cross = el('svg', { class: 'lens-mark', viewBox: `0 0 ${LENS} ${LENS}` });
  const lens = h('div', { id: 'loupe', class: 'stage-ui', 'aria-hidden': 'true', hidden: true }, glass, pages, cross);
  const name = h('span'), figure = h('div', { class: 'v' }), under = h('div', { id: 'loupesay', class: 'stage-ui', 'aria-hidden': 'true', hidden: true }, name, figure);
  stage.append(tip, plate, lens, under);
  const inHand = el('g', { opacity: 0.9 });
  pages.append(el('use', { href: '#marks' }), inHand);

  const big = () => (app.look.pc ? 1 : 1.25);           // 16 px on the PC, 20 on touch
  const drawn = (q, where) => { const g = el('g', { class: 'snap-mark', 'data-kind': q.id, transform: where }); g.append(el('path', { d: q.mark, class: 'behind' }), el('path', { d: q.mark })); return g; };
  function markOn(q) {
    layer.textContent = '';
    if (!q) return;
    const s = view().scale;
    if (q.guide) layer.append(el('line', { x1: q.guide.x, y1: q.guide.y, x2: q.x, y2: q.y, class: 'snap-guide', 'stroke-width': 1.2 / s, 'stroke-dasharray': `${2 / s} ${4 / s}` }));
    layer.append(drawn(q, `translate(${q.x} ${q.y}) scale(${big() / s})`));
  }
  const room = () => ({ w: stage.clientWidth, h: stage.clientHeight });
  const put = (e, x, y) => { e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  /** The name, right of and below the point; on the other side where the drawing ends. Gives the box it takes up. */
  function nameAt(q) {
    if (!q) { tip.hidden = true; return null; }
    const a = app.viewer.toStage(q.x, q.y), r = room();
    if (tip.textContent !== q.name) tip.textContent = q.name;
    tip.hidden = false;
    const w = tip.offsetWidth, hh = tip.offsetHeight, x = a.x + 14 + w > r.w - 6 ? a.x - 14 - w : a.x + 14, y = a.y + 14 + hh > r.h - 6 ? a.y - 14 - hh : a.y + 14;
    put(tip, x, y);
    return { x, y, w, h: hh };
  }

  /** What is measured so far, and on which line of the drawing the plate goes. Null while there is nothing to read. */
  function reading(m, ends) {
    if (!m) return null;
    const text = measureOf(m).label;
    if (m.type === 'sketch') { const b = ptsBounds(rotatedCorners(m.rect, m.rot || 0).map(c => [c.x, c.y])); return b.w || b.h ? { text, ends, line: [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }] } : null; }
    if (m.type === 'area') return { text, ends, middle: polyCentre(m.pts) };
    if (!ends || Math.hypot(ends[0].x - ends[1].x, ends[0].y - ends[1].y) * view().scale < 3 && !(m.type === 'path' && m.pts.length > 2)) return null;
    let line = ends;
    if (m.p1 && m.off) { const l = Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y) || 1, nx = (m.p2.y - m.p1.y) / l * m.off, ny = -(m.p2.x - m.p1.x) / l * m.off; line = [m.p1, m.p2].map(p => ({ x: p.x + nx, y: p.y + ny })); }
    return { text, ends, line };
  }
  /** The figure, with the kind of snap each end stands on at its side. An end that is not on one has no mark. */
  function fill(e, read, m, size) {
    const [a, b] = (read.ends || []).slice().sort((p, q) => (Math.abs(p.x - q.x) * view().scale < 1 ? p.y - q.y : p.x - q.x)), key = [read.text, a && a.kind, b && b.kind, m.color, size].join('|');
    if (e.dataset.key === key) return;
    e.dataset.key = key;
    const pic = p => (p && p.kind ? h('i', { 'data-kind': p.kind, html: icon(KINDS.find(k => k.id === p.kind).icon, size) }) : null);
    e.replaceChildren(...[pic(a), h('b', {}, read.text), pic(b)].filter(Boolean));
    e.style.setProperty('--own', m.color);
  }
  /** The part of a line that can be seen, or all of it if none can. */
  function inView([a, b], r) {
    const dx = b.x - a.x, dy = b.y - a.y;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, a.x], [dx, r.w - a.x], [-dy, a.y], [dy, r.h - a.y]]) { if (!p) { if (q < 0) return [a, b]; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); }
    return t0 < t1 ? [{ x: a.x + t0 * dx, y: a.y + t0 * dy }, { x: a.x + t1 * dx, y: a.y + t1 * dy }] : [a, b];
  }
  /** The plate, on the middle of the line and 8 px off it, on the side where the figure of the finished length will be. */
  function plateOn(read, m, not) {
    fill(plate, read, m, app.look.pc ? 14 : 15);
    plate.hidden = false;
    const r = room(), w = plate.offsetWidth, hh = plate.offsetHeight, to = p => app.viewer.toStage(p.x, p.y), inside = (x, y) => [clamp(x, 8, Math.max(8, r.w - w - 8)), clamp(y, 8, Math.max(8, r.h - hh - 8))];
    const hits = ([x, y]) => !!not && x < not.x + not.w + 4 && x + w > not.x - 4 && y < not.y + not.h + 4 && y + hh > not.y - 4;
    if (read.middle) { const c = to(read.middle), p = inside(c.x - w / 2, c.y - hh / 2); return put(plate, ...(hits(p) ? inside(p[0], not.y - hh - 6) : p)); }
    const [a, b] = inView(read.line.map(to), r), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, up = b.x - a.x < 0 || (b.x === a.x && b.y > a.y) ? -1 : 1;
    const nx = (up * (b.y - a.y)) / l, ny = (-up * (b.x - a.x)) / l, off = 8 + Math.abs(nx) * w / 2 + Math.abs(ny) * hh / 2, on = k => inside((a.x + b.x) / 2 + k * nx * off - w / 2, (a.y + b.y) / 2 + k * ny * off - hh / 2);
    const one = on(1);
    put(plate, ...(hits(one) ? on(-1) : one));
  }

  // The magnifier. Its middle is where the point will go; it slides there from one snap to the next, so that the eye can follow.
  let mid = null, to = null, turning = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function magnify(e, a, q, read, m) {
    const r = stage.getBoundingClientRect(), fx = e.clientX - r.left, fy = e.clientY - r.top, low = 36 - LAP;
    if (lens.hidden) mid = null;
    to = { x: a.x, y: a.y, q };
    if (!mid || calm.matches) mid = { x: a.x, y: a.y };
    lens.hidden = under.hidden = false;
    name.hidden = !q; if (q) name.textContent = q.name;
    figure.hidden = !read; if (read) fill(figure, read, m, 15); else { figure.textContent = ''; delete figure.dataset.key; }
    under.classList.toggle('empty', !q && !read);
    // Above the finger, a little nearer to it towards the top; beside it where that is not enough.
    let x = fx - LENS / 2, y = fy - FINGER - ABOVE - low - LENS;
    if (y < EDGE - FINGER) { y = fy - LENS / 2; x = fx > r.width / 2 ? fx - FINGER - 32 - LENS : fx + FINGER + 32; }
    x = clamp(x, EDGE, Math.max(EDGE, r.width - EDGE - LENS)); y = clamp(y, EDGE, Math.max(EDGE, r.height - EDGE - LENS - low));
    put(lens, x, y);
    const w = under.offsetWidth;
    put(under, clamp(x + LENS / 2 - w / 2, EDGE, Math.max(EDGE, r.width - EDGE - w)), y + LENS - LAP);
    if (!turning) turn();
  }
  function turn() {
    turning = 0;
    if (lens.hidden || !to || !app.doc) return;
    const s = view().scale, dx = to.x - mid.x, dy = to.y - mid.y, still = Math.hypot(dx, dy) * s * ZOOM < 0.4;
    mid = still ? { x: to.x, y: to.y } : { x: mid.x + dx * 0.45, y: mid.y + dy * 0.45 };
    paintLens();
    if (!still) turning = requestAnimationFrame(turn);
  }
  /** How a picture on the drawing is laid on: its strength, and how it mixes with what is under it. */
  function laid(e) {
    let alpha = 1, mix = 'normal';
    for (let n = e; n && n !== app.el.layer; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') return null; alpha *= Number(c.opacity); if (c.mixBlendMode !== 'normal') mix = c.mixBlendMode; }
    return { alpha, mix };
  }
  /** From the pixels of a picture's own box to points of the sheet, through everything that turns, sizes or moves it (an overlay is laid by CSS). */
  function lies(pic) {
    let m = [1, 0, 0, 1, 0, 0];
    const u = app.viewer.size.w / (parseFloat(getComputedStyle(app.el.layer).width) || 1), px = v => parseFloat(v) || 0;
    for (let n = pic; n && n !== app.el.layer; n = n.parentElement) {
      const c = getComputedStyle(n), [ox, oy] = c.transformOrigin.split(' ').map(px), t = c.transform === 'none' ? null : c.transform.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
      if (t && t.length === 6) m = times([t[0], t[1], t[2], t[3], ox - t[0] * ox - t[2] * oy + t[4], oy - t[1] * ox - t[3] * oy + t[5]], m);
      m = times([1, 0, 0, 1, px(c.left), px(c.top)], m);
    }
    return times([u, 0, 0, u, 0, 0], m);
  }
  /** The part of it that is not cut away: the coarse picture of an overlay makes way where the sharp one lies. */
  function cutOf(style, w, h) {
    const [, how, list] = /^polygon\((?:(evenodd|nonzero),\s*)?(.*)\)$/.exec(style.clipPath) || [];
    if (!list) return null;
    const path = new Path2D(), at = (v, of) => (v.endsWith('%') ? (parseFloat(v) / 100) * of : parseFloat(v));
    list.split(',').forEach((q, i) => { const [x, y] = q.trim().split(/\s+/); path[i ? 'lineTo' : 'moveTo'](at(x, w), at(y, h)); });
    path.closePath();
    return [path, how || 'nonzero'];
  }
  function paintLens() {
    const s = view().scale, d = Math.min(window.devicePixelRatio || 1, 3), z = s * ZOOM, half = LENS / 2, X = x => (x - mid.x) * z + half, Y = y => (y - mid.y) * z + half;
    if (glass.width !== Math.round(LENS * d)) glass.width = glass.height = Math.round(LENS * d);
    const g = glass.getContext('2d'), ground = getComputedStyle(app.el.layer).backgroundColor;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = getComputedStyle(stage).backgroundColor; g.fillRect(0, 0, LENS, LENS);
    g.fillStyle = ground; g.fillRect(X(0), Y(0), app.viewer.size.w * z, app.viewer.size.h * z);
    // What lies on the stage: the sheet, the sharp part of it, another drawing over it.
    for (const pic of app.el.layer.querySelectorAll('canvas')) {
      const how = pic.width > 1 && laid(pic);
      if (!how) continue;
      // Two drawings are being matched: the one that a point is wanted on is strong, the other pale.
      const c = getComputedStyle(pic), w = parseFloat(c.width), hh = parseFloat(c.height), cut = cutOf(c, w, hh), pale = match && match.over !== !!pic.closest('#over') ? 0.3 : 1;
      g.save();
      g.setTransform(...times([d * z, 0, 0, d * z, d * X(0), d * Y(0)], lies(pic)));
      if (cut) g.clip(...cut);
      g.globalAlpha = how.alpha * pale; g.globalCompositeOperation = how.mix === 'normal' ? 'source-over' : how.mix;
      g.drawImage(pic, 0, 0, w, hh);
      g.restore();
    }
    // Enlarged, that picture is soft: the lines themselves go over it, sharp and thin.
    const ix = caught(), by = half / z;
    if (ix) {
      const [r1, g1, b1] = (ground.match(/[\d.]+/g) || [255, 255, 255]).map(Number);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.6; g.lineWidth = 1; g.strokeStyle = (match && match.over && match.colour) || (r1 + g1 + b1 > 380 ? '#14201c' : '#ffffff');
      g.beginPath();
      ix.within(mid.x - by, mid.y - by, mid.x + by, mid.y + by, (x1, y1, x2, y2) => { g.moveTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); }, (cx, cy, r, a0, sw) => { g.moveTo(X(cx + r * Math.cos(a0)), Y(cy + r * Math.sin(a0))); g.arc(X(cx), Y(cy), r * z, a0, a0 + sw); });
      g.stroke();
    }
    pages.setAttribute('viewBox', `${mid.x - by} ${mid.y - by} ${2 * by} ${2 * by}`);
    // What is being drawn, not as thick as it would be enlarged: the line of the drawing under it has to be seen.
    inHand.replaceChildren(...[...app.el.draft.childNodes].map(n => n.cloneNode(true)));
    for (const n of inHand.querySelectorAll('[stroke-width]')) n.setAttribute('stroke-width', n.getAttribute('stroke-width') / 2);
    const { q } = to;
    const d4 = `M${half} ${half - 40}V${half - 14}M${half} ${half + 14}V${half + 40}M${half - 40} ${half}H${half - 14}M${half + 14} ${half}H${half + 40}`;
    cross.replaceChildren(el('path', { d: d4, class: 'cross behind' }), el('path', { d: d4, class: 'cross' }),
      ...(q ? [drawn(q, `translate(${X(q.x)} ${Y(q.y)}) scale(1.25)`)] : [el('circle', { cx: half, cy: half, r: 1.8, class: 'dot' })]));
  }

  // The name of a snap that a finger has just tapped onto: it was under the fingertip, so it stays to be read for a moment.
  let fading = 0;
  /**
   * Show the point in hand at `at`, with the snap it stands on (`q`), and what is measured so far: `m`, the markup as it is
   * now, and `ends`, [{ x, y, kind }] of the line in hand. `lens`: in the magnifier. `linger`: after a tap, for this many ms.
   */
  function show(e, { at: a, q = null, m = null, ends = null, lens: glassy = false, linger = 0 }) {
    clearTimeout(fading);
    markOn(q);
    const read = reading(m, ends);
    if (glassy) { tip.hidden = plate.hidden = true; return magnify(e, a, q, read, m); }
    lens.hidden = under.hidden = true;
    const box = nameAt(q);
    if (read) plateOn(read, m, box); else plate.hidden = true;
    if (linger) fading = setTimeout(clear, linger);
  }
  function clear() {
    clearTimeout(fading);
    layer.textContent = '';
    tip.hidden = plate.hidden = lens.hidden = under.hidden = true;
    last = tried = held = null;
  }

  // ---- for the others ----------------------------------------------------------------------------------------------
  const half = () => app.tools.tapping || app.tools.dragging;
  const api = app.snap = {
    get kinds() { return KINDS.map(({ id, name: n, icon: i, bit }) => ({ id, name: n, icon: i, on: !!(pref.kinds & bit) })); },
    setKind(id, on) {
      const k = KINDS.find(x => x.id === id);
      if (!k) throw new Error(`There is no snap called "${id}"`);
      const kinds = on ? pref.kinds | k.bit : pref.kinds & ~k.bit;
      if (kinds !== pref.kinds) { pref.kinds = kinds; last = held = null; changed(); again(); }
    },
    get on() { return pref.on; },
    toggle(on = !pref.on) {
      if (!!on === pref.on) return;
      pref.on = !!on; last = held = null;
      if (!on) { job = null; state = here && same(here, now()) ? state : 'on'; }
      changed();
      prepare(); prepareOther();
      again();
    },
    /** Level and upright: a line that is nearly so is made exactly so. */
    get level() { return app.prefs.snap !== false; },
    set level(on) { if (!!on !== (app.prefs.snap !== false)) { app.prefs.snap = !!on; last = held = null; changed(); again(); } },
    get state() { return !pref.on ? 'off' : match && match.over ? otherState : state; },
    /**
     * The next snap near the cursor, while a point is being placed. False if there is none: then Tab is for the markups, which
     * puts the tool down. So half-way through a shape it is never false.
     */
    next() {
      const all = tried ? around(tried) : [];
      if (!all.some(q => !at(q, last))) return match ? !!tried : half();
      held = { q: all[(all.findIndex(q => at(q, last)) + 1) % all.length], x: tried.x, y: tried.y };
      again();
      return true;
    },
    /** The mouse, or a finger held down, is over the drawing with a tool in hand that takes snaps: a point is being set. */
    get aiming() { return !!tried && (!!match || TOOLS.has(app.tool)); },
    takes: t => TOOLS.has(t), takesEnd, find, show, clear, free,
    /** A point has been set down: the next one begins afresh. */
    placed() { held = last = null; },
    /** An end is being dragged (or let go): the handles are out of the way of the mark. */
    hold(on) { stage.classList.toggle('aiming', !!on); if (on) prepare(); else clear(); },
    /** The kind of snap a point stands on exactly, or null: for the end of a line that is not the one in hand. */
    standing(p, skip) {
      if (!pref.on) return null;
      for (const ix of [lines(), markups(skip)]) { const q = ix && ix.find(p.x, p.y, 0.02, pref.kinds & ~(PER | NEA), { scale: 1e4 }); if (q) return BY_BIT[q.kind].id; }
      return null;
    },
    /**
     * Two drawings are being matched point by point (overlay-hand.js), or no longer (null). From now on a point is caught on this sheet,
     * or with `over` on the drawing that lies over it: `guest`, its page { pdf, page, layers }; `drawing()`, is that being drawn just now;
     * `at()`, the matrix by which it lies here; `colour`, of its lines. `again()` is called when something else than the pointer changes
     * what it means, `ready()` when the lines of one of the two have been read.
     */
    match(how) {
      const was = api.state;
      match = how && { ...how, guest: how.guest && { ...how.guest, layers: how.guest.layers || NONE } }; last = held = null;
      if (how) { prepare(); prepareOther(); } else { clear(); other = null; otherState = 'on'; }
      if (api.state !== was) app.emit('snap');
    },
    get matching() { return !!match; },
    /** The snap nearest to a point that was set down before the lines of its drawing were there, or null. `over`: on the overlay. */
    nearTo(p, e, over) { const ix = pref.on && match && caught(over), q = ix && ix.find(p.x, p.y, reach(e), pref.kinds & ~NEA, { from: null, scale: view().scale }); return q ? { ...q, id: BY_BIT[q.kind].id } : null; },
    /** The lines of any page, { pdf, page, layers }, or of the sheet in view: null if there are none to speak of. `stale`: given up when it says so. */
    async linesOf(want, { stale = () => false, drawing } = {}) {
      const k = await load(want || now(), stale, ...(drawing ? [drawing, 600] : []));
      if (stale()) throw STOPPED;
      return worth(k.index) === 'on' ? k.index : null;
    },
    // For the tests, and for a look from the console.
    get index() { return lines(); }, get kept() { return { sheets: kept.length, mb: weigh() }; }, took: null,
  };

  // Alt held: no snap. Pressed alone it would open the menu of the browser.
  const setAlt = (e, on) => { if (alt === on || (on && !(tried || half() || match || TOOLS.has(app.tool)))) return; alt = on; e.preventDefault(); again(); };
  document.addEventListener('keydown', e => { if (e.key === 'Alt') { if (alt) e.preventDefault(); else setAlt(e, true); } });
  document.addEventListener('keyup', e => { if (e.key === 'Alt') setAlt(e, false); });
  window.addEventListener('blur', () => { alt = false; });

  let due = 0;
  app.on('tool', () => { clear(); prepare(); });
  app.on('page', () => { clear(); own = null; if (!lines()) { here = null; if (!same(job, now())) say('on'); } prepare(); });
  app.on('layers', () => { own = null; prepare(); });
  app.on('change', () => { own = null; });
  app.on('state', () => { if (app.tool === 'select') prepare(); });
  app.on('view', () => { if (due || (!last && tip.hidden && plate.hidden && lens.hidden && !app.tools.tapping)) return; due = requestAnimationFrame(() => { due = 0; again(); }); });
  app.on('doc', () => { clear(); own = here = job = null; guests.length = 0; for (let i = kept.length; i--;) if (!app.doc || (kept[i].pdf !== app.doc.pdf && !beside(kept[i]))) kept.splice(i, 1); });
  app.on('close', () => { clear(); own = here = job = told = null; kept.length = guests.length = 0; state = 'on'; });

  // ---- the settings ---------------------------------------------------------------------------------------------------
  app.ui.addSetting({ order: 30, build() {
    const tick = (id, on, label, set, pic = null) => {
      const i = h('input', { type: 'checkbox', id, checked: on });
      i.addEventListener('change', () => { set(i.checked); paint(); });
      return h('label', { class: 'switch', for: id }, i, pic ? h('i', { class: 'snap-pic', html: icon(pic, 20) }) : null, h('span', {}, label));
    };
    const seven = h('div', { class: 'snapkinds' }, api.kinds.map(k => tick(`set-snap-${k.id}`, k.on, k.name, on => api.setKind(k.id, on), k.icon)));
    const paint = () => { for (const l of seven.children) l.classList.toggle('off', !pref.on); };
    paint();
    return h('div', { role: 'group', 'aria-label': 'Snaps' },
      tick('set-snap-on', pref.on, 'Snap to the lines of the drawing and to markups', on => api.toggle(on)), seven,
      tick('set-snap', api.level, 'Level and upright: lines that are nearly so are made exactly so, and symbols click into line with each other', on => { api.level = on; }));
  } });
}
