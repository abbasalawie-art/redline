// Touch, Pencil and mouse handling: what a drag or a tap does in each tool.
import { layoutText, translate, dragHandle, TEXT_TYPES, MEASURE_TYPES, fitSketch, roundMm, madeNow } from './shapes.js';
import { normRect, simplify, clamp, polyArea, polyLength, ptsBounds } from './geometry.js';
import { MAX_SCALE } from './viewer.js';

const clone = o => JSON.parse(JSON.stringify(o));
const KEEP_DRAWING = new Set(['pen', 'hl', 'stamp', 'count']);      // these never drop back to Select, and nor does the pin unless it was asked for
const MARQUEE = new Set(['snip', 'retype']);               // drag a box that is not itself a markup
const FOLLOW = new Set(['stamp', 'sig', 'pin']);           // the markup rides under the finger until it is let go
const OPEN = new Set(['path', 'polyline']);                // tapped-out shapes that do not close
const ONE_CLICK = new Set(['text', 'pin', 'callout']);     // one click makes the whole markup
const STRAIGHT = new Set(['dim', 'line', 'arrow']);        // a line from one point to another
const TWO = new Set([...STRAIGHT, 'rect', 'ellipse']);     // two points: a drag, or a click at each
const BLUE = '#2563eb';

/** Is the point inside the loop? */
function inLoop(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** Is a box (all but its outer edge) inside? `test(x, y)` says whether a point is. Forgiving of a loosely drawn loop. */
function mostlyIn(b, test) {
  const ix = b.w * 0.15, iy = b.h * 0.15;
  return [[b.x + b.w / 2, b.y + b.h / 2], [b.x + ix, b.y + iy], [b.x + b.w - ix, b.y + iy], [b.x + b.w - ix, b.y + b.h - iy], [b.x + ix, b.y + b.h - iy]].every(([x, y]) => test(x, y));
}
/** Where the line a to b crosses a circle, as fractions of the way along, in order. */
function crossings(a, b, c, R) {
  const dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - c.x, fy = a[1] - c.y;
  const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - R * R;
  if (A < 1e-12) return [];
  const disc = B * B - 4 * A * C;
  if (disc <= 1e-12) return [];
  const s = Math.sqrt(disc);
  return [(-B - s) / (2 * A), (-B + s) / (2 * A)].filter(t => t > 0 && t < 1);
}
/** Rub a circle out of a stroke. Gives the pieces that are left, or null if the circle missed it. */
export function eraseStroke(pts, c, R) {
  const out = [], inside = p => Math.hypot(p[0] - c.x, p[1] - c.y) < R;
  let cur = [], touched = false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], ain = inside(a);
    if (ain) { touched = true; if (cur.length >= 2) out.push(cur); cur = []; } else cur.push(a);
    if (i === pts.length - 1) break;
    const b = pts[i + 1];
    let drawing = !ain;
    for (const t of crossings(a, b, c, R)) {
      const p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      if (drawing) { cur.push(p); if (cur.length >= 2) out.push(cur); cur = []; touched = true; } else cur = [p];
      drawing = !drawing;
    }
  }
  if (cur.length >= 2) out.push(cur);
  return touched ? out : null;
}

export const newId = () => Array.from({ length: 16 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');

export function initTools(app) {
  const stage = app.el.stage;
  const pointers = new Map();       // pointerId → { x, y, type }
  let g = null;                     // the gesture in progress
  let pendingNote = null;           // id of a cloud waiting for its note position
  let pointed = null;               // a callout made by one click, whose note has not been given a place
  // A shape being set down point by point: { tool, m, pts, on, closed, two }. `on` is the kind of snap each point stands on.
  // `two`: done with the second point. `late`: its first point was set before the lines of the drawing had been read.
  let poly = null;
  let counting = null;              // id of the count that taps are adding to
  let penDown = false, lastPen = -Infinity;

  const view = () => app.viewer.view;
  const pagePt = e => app.viewer.toPage(e.clientX, e.clientY);
  const onPage = p => {
    const s = app.viewer.size;
    return { x: clamp(p.x, 0, s.w), y: clamp(p.y, 0, s.h) };
  };
  const touches = () => [...pointers.values()].filter(p => p.type === 'touch');
  /** Tools where each tap adds a corner. */
  const tapsPoints = t => t === 'path' || t === 'area' || t === 'polyline' || t === 'polygon' || (t === 'cloud' && app.optionsOf('cloud').shape === 'poly');
  const coalesced = e => { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; return evs.length ? evs : [e]; };
  const hereMarkups = () => app.markups.filter(m => m.page === app.doc.pageIndex);
  /** Those of them that a loop or a box takes: what is faded lies there for the eye alone. */
  const inReach = () => hereMarkups().filter(app.inReach);
  const r2 = n => Math.round(n * 100) / 100, r3 = n => Math.round(n * 1000) / 1000;
  const xy = p => ({ x: p.x, y: p.y });
  const measures = m => !!m && MEASURE_TYPES.has(m.type);

  // ---- straight and level -------------------------------------------------
  const snapOn = () => app.prefs.snap !== false;
  /** A line from a to b that is within a few degrees of level or upright is made exactly so. */
  function snapLine(a, b) {
    if (!snapOn()) return b;
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y), tol = Math.tan((4 * Math.PI) / 180);
    if (dx && dy <= dx * tol) return { x: b.x, y: a.y };
    if (dy && dx <= dy * tol) return { x: a.x, y: b.y };
    return b;
  }

  /** With Shift held, as in Revu: from a the nearest of level, upright and 45 degrees, whatever is drawn nearby. */
  function straight(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, way = Math.abs(Math.round(Math.atan2(dy, dx) / (Math.PI / 4))) % 4, d = r3((Math.abs(dx) + Math.abs(dy)) / 2);
    return way === 0 ? { x: b.x, y: a.y } : way === 2 ? { x: a.x, y: b.y } : { x: a.x + Math.sign(dx) * d, y: a.y + Math.sign(dy) * d };
  }

  // ---- the point in hand --------------------------------------------------
  /**
   * Where the point being placed goes: onto the drawing if something is near (snap.js), otherwise level or upright from
   * `from` if it is nearly so. `p`: where the pointer has it, if that is not simply under it. `skip`: the markup whose end it
   * is. Gives { x, y, q, kind }: the snap it stands on and its kind, or null. A thousandth of a point is kept, 0.04 mm at 1:100.
   * Shift held means straight, and nothing is snapped to.
   */
  function aim(e, { p = onPage(pagePt(e)), from = null, level = true, skip = null, extra = null } = {}) {
    if (e.shiftKey && from) { app.snap.find(p, { pointerType: e.pointerType, altKey: true }, { from, skip }); return { ...straight(from, p), q: null, kind: null }; }
    if (!skip && !app.snap.takes(app.tool)) return { ...(from && level ? snapLine(from, p) : p), q: null, kind: null };
    const q = app.snap.find(p, e, { from, skip, extra });
    if (q) return { x: r3(q.x), y: r3(q.y), q, kind: q.id };
    return { ...(from && level && !(app.snap.on && app.snap.free(e)) ? snapLine(from, p) : p), q: null, kind: null };
  }
  /** The last move of the pointer, to go over it again when something else changes what it means: a key, the zoom, the lines being ready. */
  let seen = null;
  const copyOf = e => ({ pointerType: e.pointerType, pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, buttons: e.buttons || 0, altKey: false, shiftKey: !!e.shiftKey, target: e.target || stage });
  function again() {
    if (seen && app.doc && (!g || g.aiming || g.kind === 'draw' || g.kind === 'handle')) move(seen);
  }
  /** The lines of the drawing have been read: a first point set down before that goes onto them now. */
  function linesReady() {
    const late = (poly && poly.pts.length === 1 && poly.late) || (g && g.late), q = late && app.snap.find(late.p, late.e);
    if (q) {
      if (g && g.late) { g.start = { x: r3(q.x), y: r3(q.y) }; g.on = q.id; if (g.m.p1) g.m.p1 = xy(g.start); }
      else { poly.pts[0] = [r3(q.x), r3(q.y)]; poly.on[0] = q.id; drawPoly(); }
    }
    if (poly) poly.late = null;
    if (g) g.late = null;
    again();
  }
  const lateFor = (e, a) => (!a.q && app.snap.state === 'reading' && !app.snap.free(e) ? { p: onPage(pagePt(e)), e: copyOf(e) } : null);

  const DONE = { click: ' Enter or Done when finished, Esc to stop.', tap: ' Done when finished.' };
  /** The prompt for the next point: from the second one on, and while a finger slides to one. */
  function prompt(sliding = false) {
    const t = poly ? poly.tool : app.tool, box = t === 'rect' || t === 'ellipse' || t === 'sketch', first = !poly && !(g && g.kind === 'draw' && !g.carry);
    if (sliding) {
      const to = t === 'sketch' && first ? 'where it goes' : box ? (first ? 'the first corner' : 'the opposite corner') : TWO.has(t) || first ? `the ${first ? 'first' : 'second'} ${tapsPoints(t) && !OPEN.has(t) ? 'corner' : 'point'}` : `the next ${OPEN.has(t) ? 'point' : 'corner'}`;
      return app.ui.hint(`Slide to ${to}, then lift`);
    }
    if (!poly) return app.ui.hint(null);
    const pc = app.look.pc, press = pc ? 'Click' : 'Tap';
    if (poly.two) return app.ui.hint(`${press} ${box ? 'the opposite corner' : 'the second point'}${pc ? `. ${app.snap.on ? 'Tab for the next snap, ' : ''}Esc to stop.` : ', or hold and slide to it'}`);
    app.ui.hint(`${press} ${poly.closed ? 'each corner' : t === 'path' ? 'along the run' : 'each point'}.${pc ? DONE.click : DONE.tap}`);
  }

  const centreOf = m => (m.type === 'pin' ? m.p : { x: m.rect.x + m.rect.w / 2, y: m.rect.y + m.rect.h / 2 });
  /** A symbol or pin that is nearly in line with another one clicks into line. Returns the point and the guide lines to show. */
  function alignTo(p, skipId) {
    const guides = [];
    if (!snapOn()) return { p, guides };
    const tol = 7 / view().scale;
    let bx = null, by = null;
    for (const o of app.markups) {
      if (o.page !== app.doc.pageIndex || o.id === skipId || app.away(o) || (o.type !== 'stamp' && o.type !== 'pin')) continue;
      const c = centreOf(o), dx = Math.abs(c.x - p.x), dy = Math.abs(c.y - p.y);
      if (dx < tol && (!bx || dx < bx.d)) bx = { d: dx, c };
      if (dy < tol && (!by || dy < by.d)) by = { d: dy, c };
    }
    const q = { x: bx ? bx.c.x : p.x, y: by ? by.c.y : p.y };
    if (bx) guides.push([bx.c, q]);
    if (by) guides.push([by.c, q]);
    return { p: q, guides };
  }
  const guideMarkups = guides => guides.map(([a, b]) => ({ id: 'guide', type: 'arrow', k: 1, head: 'none', color: '#2563eb', width: 1 / view().scale, opacity: 0.9, p1: a, p2: b }));

  /** The symbols a row drag would place: `row` of them, evenly spaced from where the drag began to where it is now. */
  function rowOf(gest) {
    const { m, start, rowEnd, row } = gest, out = [];
    for (let i = 0; i < row; i++) {
      const t = i / (row - 1), cx = start.x + (rowEnd.x - start.x) * t, cy = start.y + (rowEnd.y - start.y) * t;
      out.push({ ...clone(m), id: `row${i}`, rect: { ...m.rect, x: cx - m.rect.w / 2, y: cy - m.rect.h / 2 } });
    }
    return out;
  }

  // ---- gestures -----------------------------------------------------------

  function abortGesture() {
    clearTimeout(holdTimer);
    if (!g) return;
    if (g.kind === 'draw' || g.kind === 'move' || g.kind === 'lasso' || g.kind === 'box' || g.kind === 'erase' || g.kind === 'alike') app.clearDraft();
    if ((g.kind === 'move' || g.kind === 'handle') && g.moved) {
      const list = g.list || [g.m], origs = g.origs || [g.orig];
      list.forEach((m, i) => { Object.assign(m, clone(origs[i])); app.renderOne(m); });
      app.dropUndo();
      app.renderSelection();
    }
    if (g.kind === 'erase' && g.hit) app.changed();
    const placing = g.aiming || (g.kind === 'draw' && app.snap.takes(g.tool));
    if (placing || g.kind === 'handle') app.snap.hold(false);
    g = null;
    if (placing) { prompt(); drawPoly(); }          // what has been set down stays, with its own prompt
  }

  function startPinch() {
    const [a, b] = touches();
    const r = stage.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    const v = view();
    g = {
      kind: 'pinch', d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), scale0: v.scale,
      px: (mx - v.tx) / v.scale, py: (my - v.ty) / v.scale,
    };
  }

  function updatePinch() {
    const [a, b] = touches();
    if (!a || !b) return;
    const r = stage.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    const fit = app.viewer.fitScale;
    const scale = clamp(g.scale0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0, fit * 0.5, Math.max(MAX_SCALE, fit * 4));
    app.viewer.setView({ scale, tx: mx - g.px * scale, ty: my - g.py * scale });
  }

  function startSelect(e, panOnly) {
    const t = e.target;
    const h = !panOnly && t.closest && t.closest('[data-handle]');
    const m0 = app.selected();
    if (h && m0) {
      const start = pagePt(e), dx = Number(h.dataset.x) - start.x, dy = Number(h.dataset.y) - start.y;
      g = { kind: 'handle', id: h.dataset.handle, m: m0, orig: clone(m0), moved: false, sx: e.clientX, sy: e.clientY, start, dx, dy, end: app.snap.takesEnd(m0, h.dataset.handle) ? endOf(m0, h.dataset.handle) : null };
      return;
    }
    const hit = !panOnly && t.closest && t.closest('[data-id]');
    const m = hit && app.getMarkup(hit.dataset.id);
    if (m) {
      // With Shift or Ctrl held, a tap adds the markup to what is picked or takes it out.
      if (e.shiftKey || e.ctrlKey || e.metaKey) { app.toggleSelect(m.id); g = { kind: 'none' }; return; }
      const wasSel = app.sel === m.id;
      // Someone else's markup, still as they made it: a tap picks it, but a drag that starts on it moves the page.
      if (!app.picked().includes(m) && app.revu.isGhost(m)) return startPan(e, { pick: m.id });
      if (!app.picked().includes(m)) app.layout.still(e, () => app.select(m.id));
      startMove(e, m, t.dataset.role || 'body', wasSel);
      return;
    }
    if (!panOnly && e.shiftKey && e.pointerType === 'mouse') {
      // Shift and drag on empty space: a box that picks what is inside it.
      g = { kind: 'box', start: onPage(pagePt(e)), rect: null, sx: e.clientX, sy: e.clientY };
      return;
    }
    const field = !panOnly && t.closest && t.closest('[data-field]');
    const link = !panOnly && t.closest && t.closest('[data-link]');
    startPan(e, { deselect: !panOnly, field: field ? field.dataset.field : null, link: link ? link.dataset.link : null });
  }

  /** Drag to move the page. What a plain tap does instead: pick a markup, fill in a form field, follow a link, or let go. */
  function startPan(e, tap) {
    g = { kind: 'pan', sx: e.clientX, sy: e.clientY, held: pagePt(e), moved: false, ...tap };
  }

  /** Start dragging everything that is picked on this sheet. `m` is the one under the finger. */
  function startMove(e, m, role, wasSel) {
    const picked = app.picked(), list = picked.filter(x => x.page === app.doc.pageIndex);
    g = { kind: 'move', m, list, many: picked.length > 1, origs: list.map(clone), role, start: pagePt(e), sx: e.clientX, sy: e.clientY, moved: false, wasSel };
  }

  // ---- lasso --------------------------------------------------------------
  const selectDraft = extra => ({ id: 'pick', k: 1, color: BLUE, width: 1.5 / view().scale, opacity: 1, fill: BLUE, fillOpacity: 0.1, dash: 'dash', ...extra });
  function startLasso(e) {
    const hit = e.target.closest && e.target.closest('[data-id]');
    const m = hit && app.getMarkup(hit.dataset.id);
    // A drag that starts on something already picked moves the lot. Anywhere else it draws a loop.
    if (m && app.picked().includes(m)) return startMove(e, m, 'body', false);
    const p = onPage(pagePt(e));
    g = { kind: 'lasso', pts: [[p.x, p.y]], hit: m ? m.id : null, sx: e.clientX, sy: e.clientY };
  }
  /** Backspace on the way: the last stretch of the loop goes, and it carries on from there to the pointer. */
  function lassoBack() {
    const { pts } = g, far = 40 / view().scale;
    for (let d = 0; pts.length > 1 && d < far;) { const a = pts.pop(), b = pts[pts.length - 1]; d += Math.hypot(a[0] - b[0], a[1] - b[1]); }
    if (pts.length >= 3) app.renderDraft(selectDraft({ type: 'polygon', pts })); else app.clearDraft();
  }
  function finishLasso(done) {
    app.clearDraft();
    const b = ptsBounds(done.pts);
    if (Math.max(b.w, b.h) * view().scale < 10) {
      // A tap: add that markup to what is picked, or take it out. On empty space, start again.
      if (done.hit) app.toggleSelect(done.hit); else app.select(null);
      return;
    }
    const found = inReach().filter(m => mostlyIn(app.shapesOf(m).bbox, (x, y) => inLoop(x, y, done.pts)));
    if (!found.length) return app.ui.toast('Nothing inside that loop');
    app.selectMany([...app.picked(), ...found].map(m => m.id));
  }

  // ---- eraser -------------------------------------------------------------
  const eraserRadius = () => (12 * (app.prefs.tools.eraser.size || 1)) / view().scale;
  function eraserDraft(p) {
    const r = eraserRadius();
    app.renderDraft({ id: 'eraser', type: 'ellipse', k: 1, color: '#111111', width: 1 / view().scale, opacity: 0.8, fill: '#ffffff', fillOpacity: 0.6, rect: { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r } });
  }
  /** Rub out whatever pen and highlighter strokes the eraser passes over between its last position and this one. */
  function eraseTo(e) {
    const r = eraserRadius();
    let theirs = false;
    for (const ev of coalesced(e)) {
      const to = pagePt(ev), from = g.last || to;
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (r * 0.7)));
      for (let i = 1; i <= steps; i++) {
        const c = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
        for (const m of hereMarkups()) {
          if ((m.type !== 'pen' && m.type !== 'hl') || app.away(m)) continue;
          const strokes = [m.pts, ...(m.more || [])], cut = strokes.map(s => eraseStroke(s, c, r + m.width / 2));
          if (!cut.some(Boolean)) continue;
          // Somebody else has written to this one. In the middle of a rub is no time to ask, so it stays.
          // Nor is it for one with words on it that are typed and not sent: no piece of it would have them.
          const talked = app.repliedTo(m);
          if (talked || app.drafts.on(m)) { if (!g.told) { g.told = true; app.ui.toast(`This stroke has ${talked ? 'a reply' : 'an unfinished reply'}. Pick it and delete it.`); } continue; }
          const left = strokes.flatMap((s, j) => cut[j] || [s]);
          theirs = theirs || app.revu.isGhost(m);
          if (!g.hit) { g.hit = true; app.pushUndo(); }
          // What is left of the stroke becomes strokes of its own, as old as it was. Crumbs smaller than the line is wide are dropped.
          const keep = left.filter(q => polyLength(q, false) > m.width * 0.6).map((q, i) => ({ ...clone(m), more: undefined, id: newId(), pts: q.map(v => [r2(v[0]), r2(v[1])]), ...(i && m.talk ? { talk: undefined } : null) }));          // what one wrote to it oneself stays with its first piece, and is there once
          app.markups.splice(app.markups.indexOf(m), 1, ...keep);
          const above = app.dropOne(m.id);
          for (const k of keep) app.renderOne(k, { above });
        }
      }
      g.last = to;
    }
    // Originals are in the picture of the page: take them out of there now, and draw here what lay over them. Once a move: it can hit very many.
    const lifted = () => hereMarkups().filter(app.revu.isLifted);
    if (theirs) { const had = lifted(); app.revu.sync(); for (const m of new Set([...had, ...lifted()])) app.renderOne(m); }
    eraserDraft(g.last);
  }

  /**
   * A text box in what was dragged open: as in Revu it lies there and is as wide as that. Its height goes with the words, and
   * where there is no room for a word its width does too.
   */
  function textIn(m, r) {
    const { size, pad, lh } = layoutText(m, app.font);
    m.box = { ax: r3(r.x), ay: r3(r.y + pad + lh / 2), align: 'l', w: r.w >= 2 * size + 2 * pad ? r3(r.w) : null };
  }

  /** A new markup of this tool, as far as it does not depend on where it is. A line is an arrow with no head. */
  const fresh = tool => ({ id: newId(), made: madeNow(), page: app.doc.pageIndex, type: tool === 'line' ? 'arrow' : tool, ...app.newStyle(tool), ...(tool === 'line' ? { head: 'none' } : {}) });
  /** That markup from a to b. */
  const span = (m, a, b) => (m.type === 'rect' || m.type === 'ellipse' ? { ...m, rect: normRect(a, b) } : { ...m, p1: xy(a), p2: xy(b) });
  /** While it is drawn a measurement takes the scale of the view it lies in, as it will when it is done. */
  function scaled(m) {
    const mpp = measures(m) && m.type !== 'sketch' && !app.theirScale(m) && app.scaleFor(m);
    if (mpp) m.mpp = mpp;
    return m;
  }

  /** The pin that is there, under a press with the Pin tool. A small one can be met beside its picture too, as far as a finger or a mouse is inexact. */
  function pinUnder(e, p) {
    const s = view().scale, room = (e.pointerType === 'mouse' ? 4 : 11) / s;
    const off = m => Math.hypot(m.p.x - p.x, m.p.y - p.y), pins = app.markups.filter(m => m.type === 'pin' && m.page === app.doc.pageIndex && !app.away(m)).reverse();
    // The one that is on top there; else the nearest, since far out two of them stand closer together than a finger is exact.
    return pins.find(m => off(m) <= 9 * m.k * (m.size || 1)) || pins.filter(m => off(m) <= room).sort((a, b) => off(a) - off(b))[0];
  }

  function startDraw(e, tool) {
    const a = app.snap.takes(tool) ? aim(e) : null, p = a ? xy(a) : onPage(pagePt(e));
    const page = app.doc.pageIndex, k = app.doc.pageInfo.k;
    let m, free = false;
    if (tool === 'stamp') {
      m = app.kit.newStamp(p);
      if (!m) { g = { kind: 'none' }; app.kit.open(); return; }
    } else if (tool === 'sig') {
      m = app.kit.newSignature(p);
      if (!m) { g = { kind: 'none' }; app.kit.signaturePad(); return; }
    } else if (tool === 'pin') {
      const d = app.prefs.tools.pin;
      m = { id: newId(), made: madeNow(), page, type: 'pin', k, n: app.nextPin(), p, color: d.color, size: d.size ?? 1, opacity: d.opacity ?? 1, note: '', photo: null, ...app.defects.forNew() };
    } else if (MARQUEE.has(tool)) {
      m = { id: 'marquee', page, type: 'rect', k, color: '#2563eb', width: 1.5 / view().scale, opacity: 1, fill: '#2563eb', fillOpacity: 0.12, rect: { x: p.x, y: p.y, w: 0, h: 0 } };
    } else {
      const base = fresh(tool);
      if (STRAIGHT.has(tool)) m = span(base, p, p);
      else if (tool === 'callout') m = { ...base, tip: p, box: { ax: p.x, ay: p.y, align: 'l', w: null }, text: '' };
      else if (tool === 'text') m = { ...base, box: { ax: p.x, ay: p.y, align: 'l', w: null }, text: '' };
      else if (tool === 'pen' || tool === 'hl') m = { ...base, pts: [[p.x, p.y]] };
      else if (tool === 'cloud' && app.optionsOf('cloud').shape === 'free') { m = { ...base, pts: [[p.x, p.y]] }; free = true; }
      else if (tool === 'sketch') {
        const mpp = app.scaleAt(page, [[p.x, p.y]]);
        if (!mpp) {
          g = { kind: 'none' };
          if (app.scales.ofPage(page)) return app.ui.toast('This spot is outside the scaled views. Tap inside one of them.');
          app.scales.open({ box: true });
          return app.ui.toast('Set the drawing scale first');
        }
        m = { ...base, mpp, mm: { ...app.optionsOf('sketch').mm }, rot: 0, rect: { x: p.x, y: p.y, w: 0, h: 0 } };
        fitSketch(m);                                                      // a tap places the size last chosen
      } else m = { ...base, rect: { x: p.x, y: p.y, w: 0, h: 0 } };        // cloud, cloudplus, rect, ellipse
      if (MEASURE_TYPES.has(m.type)) m.mpp = app.scaleAt(page, [[p.x, p.y]]) || m.mpp;
    }
    app.select(null);
    g = { kind: 'draw', tool, m, start: p, on: a && a.kind, late: a && lateFor(e, a), sx: e.clientX, sy: e.clientY, free, row: tool === 'stamp' ? Math.max(1, app.prefs.tools.stamp.row || 1) : 1, rowEnd: null, guides: null };
    if (tool === 'stamp' || tool === 'pin') {
      // Even a plain tap clicks into line with the symbols already there.
      g.over = tool === 'pin' ? pinUnder(e, p) : null;
      const al = g.over ? { p: g.over.p, guides: [] } : alignTo(p, null);
      if (tool === 'pin') m.p = al.p; else m.rect = { ...m.rect, x: al.p.x - m.rect.w / 2, y: al.p.y - m.rect.h / 2 };
      g.guides = al.guides;
    }
    if (g.guides && g.guides.length) app.renderDrafts([m, ...guideMarkups(g.guides)]);
    else if (m.pts || FOLLOW.has(tool) || tool === 'sketch') app.renderDraft(free ? { ...m, type: 'pen' } : m);
  }

  function updateDraw(e) {
    if (app.snap.takes(g.tool)) return updateSpan(e);
    const m = g.m, p = onPage(pagePt(e));
    if (m.pts) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of evs.length ? evs : [e]) {
        const q = onPage(pagePt(ev)), last = m.pts[m.pts.length - 1];
        if (Math.hypot(q.x - last[0], q.y - last[1]) * view().scale >= 0.7) m.pts.push([q.x, q.y]);
      }
    } else if (m.type === 'pin') {
      const al = alignTo(p, null);
      m.p = al.p; g.guides = al.guides;
    } else if (m.type === 'stamp' && g.row > 1 && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) >= 12) {
      // Dragging with Row on: the symbol repeats from where the drag began to here.
      g.rowEnd = snapLine(g.start, p);
      return app.renderDrafts(rowOf(g));
    } else if (m.type === 'stamp' || m.type === 'sig') {
      g.rowEnd = null;
      const al = m.type === 'stamp' ? alignTo(p, null) : { p, guides: [] };
      m.rect = { ...m.rect, x: al.p.x - m.rect.w / 2, y: al.p.y - m.rect.h / 2 };
      g.guides = al.guides;
    } else if (m.type === 'callout') {
      noteAt(m, p);
    } else if (m.type === 'text') {
      // Until it has clearly moved it is a click.
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 10) { m.box = { ax: g.start.x, ay: g.start.y, align: 'l', w: null }; return app.clearDraft(); }
      const r = normRect(g.start, p);
      textIn(m, r);
      return app.renderDraft(selectDraft({ type: 'rect', rect: r }));
    } else {
      m.rect = normRect(g.start, p);
    }
    if (g.guides && g.guides.length) app.renderDrafts([m, ...guideMarkups(g.guides)]);
    else app.renderDraft(g.free ? { ...m, type: 'pen' } : m);
  }

  /** The second point of a line, a box or a size: caught by the drawing, with what it measures so far. */
  function updateSpan(e) {
    const { m, start } = g, touch = e.pointerType === 'touch', far = Math.hypot(e.clientX - g.sx, e.clientY - g.sy);
    // Until it has clearly moved it may be a click, or a finger that is being held still.
    if (!g.moved && far < (m.type === 'sketch' ? 10 : touch ? 8 : 4)) return;
    if (!g.moved) { g.moved = true; clearTimeout(holdTimer); if (touch) prompt(true); }
    const a = aim(e, STRAIGHT.has(g.tool) ? { from: start } : {}), ends = [{ ...start, kind: g.on }, { x: a.x, y: a.y, kind: a.kind }];
    if (g.carry) { m.rect = { ...m.rect, x: a.x - m.rect.w / 2, y: a.y - m.rect.h / 2 }; ends.length = 0; }
    else if (m.type === 'sketch') {
      // Dragged out from a corner: the true size follows the finger in steps of 10 mm, or is what it stands on.
      const size = v => (a.q ? Math.max(1, Math.round(Math.abs(v) * m.mpp * 1000)) : roundMm(Math.abs(v) * m.mpp * 1000));
      m.mm = { w: size(a.x - start.x), h: size(a.y - start.y) };
      const w = m.mm.w / 1000 / m.mpp, h = m.mm.h / 1000 / m.mpp;
      m.rect = { x: a.x < start.x ? start.x - w : start.x, y: a.y < start.y ? start.y - h : start.y, w, h };
    } else Object.assign(m, span(m, start, a));
    app.renderDraft(scaled(m), { bare: measures(m) });
    app.snap.show(e, { at: a, q: a.q, m: measures(m) ? m : null, ends: ends.length ? ends : null, lens: touch });
  }

  /** `at`: asked for at a point of the sheet, from the menu. `once`: and the tool was only taken for it. */
  function finishDraw(e, { at = false, once = false } = {}) {
    const m = g.m, tool = g.tool, s = view().scale;
    const dragPx = Math.hypot(e.clientX - g.sx, e.clientY - g.sy);
    app.clearDraft();
    // The Pin tool stays in the hand. Pressed on a pin that is there, it is that one that is meant: another on top of it would hide it.
    if (g.over && !at && dragPx < 8) return app.pins.open(g.over);
    // A click, or a drag that ended on the point it began on: the line follows until the next click, as in AutoCAD.
    if (TWO.has(tool) && (dragPx < 10 || (m.p1 && Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y) * s < 2))) return begin(e, { ...g.start, kind: g.on }, g.late);

    if (tool === 'stamp' && g.rowEnd) {
      const list = rowOf(g).map(c => ({ ...c, id: newId() }));
      app.pushUndo();
      app.markups.push(...list);
      app.changed();
      return app.ui.toast(`${list.length} placed in a row`);
    }
    if (tool === 'snip') {
      if (m.rect.w * s < 12 || m.rect.h * s < 12) return app.ui.toast('Drag a box around what you want as a sticker');
      return app.kit.snip(m.rect);
    }
    if (tool === 'retype') {
      if (dragPx < 10) return app.retype.at(g.start);
      if (m.rect.w * s < 12 || m.rect.h * s < 8) return app.ui.toast('Tap text to retype it, or drag a box to cover something');
      return app.retype.cover(m.rect);
    }
    if (m.rect && !FOLLOW.has(tool) && tool !== 'sketch' && (m.rect.w * s < 10 || m.rect.h * s < 10)) return app.ui.toast('Drag a box to draw');
    if (tool === 'callout' && dragPx < 14) {
      // Just a tap: put the note up and to the right of the point.
      m.box = { ax: m.tip.x + 45 * m.k, ay: m.tip.y - 40 * m.k, align: 'l', w: null };
      pointed = m.id;
    }
    if (g.free) {
      // A loop drawn by hand becomes a cloud that follows it.
      const pts = simplify(m.pts, Math.max(4 * m.k, 6 / s));
      if (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 12 * m.k) pts.pop();
      if (pts.length < 3 || polyArea(pts) * s * s < 400) return app.ui.toast('Draw a loop around the area');
      m.pts = pts.map(q => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
    } else if (m.pts) {
      if (m.pts.length < 2) m.pts.push([m.pts[0][0] + 0.1, m.pts[0][1]]);
      m.pts = simplify(m.pts, 0.6 / s).map(q => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
    }
    app.rescale([m]);
    app.pushUndo();
    app.markups.push(m);
    if (tool === 'cloudplus') {
      pendingNote = m.id;
      app.changed();
      app.ui.hint(app.look.pc ? 'Click where the note goes.' : 'Tap where the note goes.');
      return;
    }
    const stays = tool === 'pin' && !once ? app.prefs.tools.pin.stay !== false : app.lock || KEEP_DRAWING.has(tool);          // the padlock of the Pin tool is its `stay`
    if (!stays) app.setTool('select');
    app.changed();
    if (TEXT_TYPES.has(m.type)) { app.select(m.id); app.startEdit(m, true); }
    else if (m.type === 'pin') { if (app.tool === 'select') app.select(m.id); app.pins.open(m, true); }
    else if (app.tool === 'select') app.select(m.id);
  }

  /** The note of a callout at p, with its line on the side of what it points at. */
  function noteAt(m, p) {
    const dx = p.x - m.tip.x, dy = p.y - m.tip.y;
    m.box.ax = p.x; m.box.ay = p.y;
    m.box.align = Math.abs(dx) < Math.abs(dy) * 0.4 ? 'c' : dx < 0 ? 'r' : 'l';
  }
  /**
   * In Revu the first click of a callout says what it is about and the second where the note goes. True if this press was that second click:
   * nothing is typed yet, so it is not there to end the typing, and what is typed next would take tools.
   */
  function notePlaced(e) {
    const m = e.pointerType === 'mouse' && e.button === 0 && pointed === app.editing && app.getMarkup(pointed);
    if (!m || m.text) { pointed = null; return false; }
    const p = onPage(pagePt(e));
    if (Math.hypot(p.x - m.tip.x, p.y - m.tip.y) * view().scale < 14) return true;          // a double click: the note stays beside the point
    pointed = null;
    noteAt(m, p);
    app.renderOne(m); app.renderSelection(); app.editorReposition();
    return true;
  }

  function placeNote(e) {
    const m = app.getMarkup(pendingNote);
    pendingNote = null;
    app.ui.hint(null);
    if (!m) return;
    const p = onPage(pagePt(e)), r = m.rect;
    m.box = { ax: p.x, ay: p.y, align: p.x < r.x ? 'r' : p.x > r.x + r.w ? 'l' : 'c', w: null };
    m.text = '';
    if (!app.lock) app.setTool('select');
    app.changed();
    app.select(m.id);
    app.startEdit(m, true);
  }

  // ---- shapes tapped out point by point -----------------------------------

  /** What to show while the shape is still being tapped out. */
  function polyDraft(extra) {
    const m = poly.m, k = m.k, pts = extra ? [...poly.pts, extra] : poly.pts;
    if (poly.two && pts.length === 2) return span(m, { x: pts[0][0], y: pts[0][1] }, { x: pts[1][0], y: pts[1][1] });
    if (pts.length === 1) {
      const r = 2.5 * k;
      return { id: 'd', type: 'ellipse', k, color: m.color, width: m.width, opacity: 1, fill: m.color, fillOpacity: 1, rect: { x: pts[0][0] - r, y: pts[0][1] - r, w: 2 * r, h: 2 * r } };
    }
    if (poly.tool === 'cloud') {
      if (pts.length >= 3) return { ...m, pts };
      return { id: 'd', type: 'arrow', k, color: m.color, width: m.width, opacity: 1, head: 'none', p1: { x: pts[0][0], y: pts[0][1] }, p2: { x: pts[1][0], y: pts[1][1] } };
    }
    if (poly.tool === 'area' && pts.length < 3) return { ...m, type: 'path', pts };
    if (poly.tool === 'polygon' && pts.length < 3) return { ...m, type: 'polyline', pts };
    return { ...m, pts };
  }
  /** Draw it as it is, or with the point in hand (`extra`); then its figure is on the plate. Gives what was drawn. */
  function drawPoly(extra) {
    if (!poly) return null;
    const d = scaled(polyDraft(extra));
    app.renderDraft(d, { bare: !!extra && measures(d) });
    return d;
  }
  /** Set down the first point of a shape: { x, y, kind }. */
  function begin(e, a, late = lateFor(e, a)) {
    const tool = app.tool, two = TWO.has(tool), pts = [[a.x, a.y]], m = fresh(tool);
    if (!two) m.pts = pts;
    if (MEASURE_TYPES.has(tool)) m.mpp = app.scaleAt(m.page, pts) || m.mpp;
    poly = { tool, two, closed: !two && !OPEN.has(tool), m, pts, on: [a.kind || null], late, at: pressAt(e) };
    app.select(null);
    // On touch there is no Esc: the bar takes a first point back.
    document.getElementById('polybar').classList.toggle('two', two);
    app.ui.polyBar(!two || !app.look.pc);
    prompt();
    app.ui.refresh();
    pointDown(e, a);
  }
  /** A point has been set down. The mouse is still over it; a finger is gone, and is told what it hit. */
  function pointDown(e, a) {
    app.snap.placed();
    drawPoly();
    if (!app.snap.takes(app.tool)) return;
    if (e.pointerType === 'touch') app.snap.show(e, { at: a, q: a.q, linger: 1200 });
    else { seen = copyOf(e); again(); }
  }
  const pressAt = e => ({ ...pagePt(e), t: performance.now() });

  function endPoly() {
    poly = null;
    app.snap.clear();
    app.clearDraft();
    app.ui.polyBar(false);
    app.ui.hint(null);
  }

  function finishPoly() {
    if (!poly) return;
    const { closed, two, pts } = poly, m = two ? polyDraft() : poly.m;
    const enough = pts.length >= (closed ? 3 : 2);
    endPoly();
    if (!enough) return app.ui.toast(closed ? 'That needs at least three corners' : 'That needs at least two points');
    if (!two) m.pts = pts.map(q => [r3(q[0]), r3(q[1])]);         // a thousandth, so that what stands on the drawing stays on it
    app.rescale([m]);
    app.pushUndo();
    app.markups.push(m);
    if (!app.lock) app.setTool('select');
    app.changed();
    if (app.tool === 'select') app.select(m.id);
  }

  const lastOf = () => { const l = poly.pts[poly.pts.length - 1]; return { x: l[0], y: l[1] }; };
  /** Where the next point goes. A closed shape can be closed on its first corner. */
  function aimNext(e) {
    if (!poly) return aim(e);
    if (poly.two && !STRAIGHT.has(poly.tool)) return aim(e);
    return aim(e, { from: lastOf(), extra: poly.closed && poly.pts.length >= 3 ? [poly.pts[0]] : null });
  }
  /** The pointer is on its way to the next point, over the drawing or held down on it. */
  function hoverAim(e) {
    const a = aimNext(e), was = poly && { ...lastOf(), kind: poly.on[poly.on.length - 1] }, d = drawPoly([a.x, a.y]);
    if (app.snap.takes(app.tool)) app.snap.show(e, { at: a, q: a.q, m: measures(d) ? d : null, ends: was && [was, { x: a.x, y: a.y, kind: a.kind }], lens: e.pointerType === 'touch' });
  }

  function addPolyPoint(e) {
    const s = view().scale, a = aimNext(e), press = pressAt(e);
    if (!poly) return begin(e, a);
    // Caught by another point it is a new one, however near. A second click at once on the same spot ends the shape, whatever it catches.
    const pts = poly.pts, near = q => Math.hypot(q[0] - a.x, q[1] - a.y) * s < (a.q ? 1 : 16), twice = Math.hypot(poly.at.x - press.x, poly.at.y - press.y) * s < 8 && press.t - poly.at.t < 500;
    if (poly.closed && pts.length >= 3 && near(pts[0])) return finishPoly();
    if (twice || near(pts[pts.length - 1])) { if (!poly.two && pts.length >= (poly.closed ? 3 : 2)) finishPoly(); else pointDown(e, a); return; }
    pts.push([a.x, a.y]); poly.on.push(a.kind); poly.at = press;
    if (poly.two) return finishPoly();
    prompt();
    pointDown(e, a);
  }

  /** The count tool: each tap leaves a tick, and the ticks of one go add up to one count. */
  function addCount(e) {
    const p = onPage(pagePt(e)), d = app.optionsOf('count');
    let m = counting ? app.getMarkup(counting) : null;
    if (m && (m.type !== 'count' || m.page !== app.doc.pageIndex)) m = null;
    app.pushUndo();
    if (m) m.pts.push([r2(p.x), r2(p.y)]);
    else {
      m = { id: newId(), made: madeNow(), page: app.doc.pageIndex, type: 'count', k: d.k || app.doc.pageInfo.k, color: d.color, size: d.size ?? 1, opacity: d.opacity ?? 1, label: d.label || '', ...(d.also || {}), pts: [[r2(p.x), r2(p.y)]] };
      app.markups.push(m);
      counting = m.id;
    }
    app.changed();
  }

  function polyUndo() {
    if (!poly) return;
    poly.pts.pop(); poly.on.pop(); poly.at.t = 0;
    if (poly.pts.length) { drawPoly(); app.snap.placed(); again(); } else endPoly();
    app.ui.refresh();
  }
  /** Undo or Backspace half-way through a shape takes back its last point, or a stretch of the loop of the lasso. False if there is none: then it is for what was drawn before. */
  function takeBack() { if (g && g.kind === 'lasso') { lassoBack(); return true; } if (!poly) return false; polyUndo(); return true; }

  /** Leave nothing half-made behind: an unplaced note, or a shape still being tapped out. */
  function cancelPending({ discard = false } = {}) {
    if (poly) { if (discard || poly.two) endPoly(); else finishPoly(); }        // one end of a line is no line
    if (!pendingNote) return;
    const m = app.getMarkup(pendingNote);
    pendingNote = null;
    app.ui.hint(null);
    if (m && !m.box) { m.type = 'cloud'; app.changed(); }
  }

  // ---- pointer events -----------------------------------------------------

  /** The Pencil is down, or was a moment ago: what a finger does now is a palm. */
  const penNear = () => penDown || performance.now() - lastPen < 350;

  function down(e) {
    if (!app.doc || e.target.closest('#editor, .stage-ui')) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    // Palm rejection: while the Pencil is down (or was a moment ago), ignore fingers.
    if (e.pointerType === 'touch' && penNear()) return;
    e.preventDefault();
    // Whoever presses on the drawing goes on there: a button that was pressed before, or the field of a panel, does not keep
    // the keys. (With the line above the browser leaves the cursor where it was.)
    if (!app.editing && document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    try { stage.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }

    if (e.pointerType === 'pen') {
      penDown = true; lastPen = performance.now();
      if (!app.penSeen) { app.penSeen = true; if (!app.prefs.fingerDraws) app.ui.toast('Pencil draws. Fingers move the page.'); }
      // The Pencil wins over any finger or palm already on the glass.
      for (const [id, p] of pointers) if (p.type === 'touch') pointers.delete(id);
      abortGesture();
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

    if (app.editing) { if (!notePlaced(e)) app.commitEdit(); g = { kind: 'none' }; return; }
    pointed = null;
    if (touches().length >= 2) { abortGesture(); startPinch(); return; }
    if (pointers.size > 1 || g) return;
    if (app.viewer.turning) { g = { kind: 'none' }; return; }          // the sheet asked for is not there yet: whatever is put down now would lie on it as if on the one before

    if (e.pointerType === 'mouse' && e.button === 1) { startSelect(e, true); return; }
    if (pendingNote) { g = { kind: 'note', sx: e.clientX, sy: e.clientY }; return; }
    const fingerPans = e.pointerType === 'touch' && app.penSeen && !app.prefs.fingerDraws;
    if (app.tool === 'select') startSelect(e, false);
    else if (app.tool === 'alike') g = { kind: 'alike', sx: e.clientX, sy: e.clientY, held: pagePt(e), start: onPage(pagePt(e)), pans: fingerPans || app.alike.showing, rect: null, moved: false };
    else if (fingerPans) startSelect(e, true);
    else if (app.tool === 'lasso') startLasso(e);
    else if (app.tool === 'eraser') { g = { kind: 'erase', sx: e.clientX, sy: e.clientY, hit: false, last: null }; eraseTo(e); }
    else if (app.tool === 'count' || tapsPoints(app.tool) || poly) g = { kind: app.tool === 'count' ? 'counttap' : 'polytap', sx: e.clientX, sy: e.clientY, held: pagePt(e), moved: false };
    else startDraw(e, app.tool);
    if (app.snap.takes(app.tool)) { app.snap.placed(); holdToAim(e); }
  }

  // A finger or the Pencil held still for a moment aims: slide to the point, lift to place it. For a finger the magnifier opens.
  // Without the wait a slide draws from where it began, and with the shapes of many points it still moves the sheet.
  let holdTimer = 0;
  function holdToAim(e) {
    clearTimeout(holdTimer);
    if (e.pointerType === 'mouse' || !g || (g.kind !== 'draw' && g.kind !== 'polytap')) return;
    const mine = g, at = copyOf(e);
    holdTimer = setTimeout(() => {
      const p = pointers.get(e.pointerId);
      if (g !== mine || g.moved || !p) return;
      if (g.kind === 'draw' && g.tool === 'sketch') { g.carry = true; g.moved = true; } else g = { kind: 'polytap', aiming: true, sx: g.sx, sy: g.sy, held: g.held, moved: false };
      if (e.pointerType === 'touch') prompt(true);
      seen = { ...at, clientX: p.x, clientY: p.y };
      again();
    }, 250);
  }

  function move(e) {
    const p = pointers.get(e.pointerId);
    if (!p) {
      // Over the drawing with nothing held down, a mouse or a Pencil just above the glass: show what the next point would catch,
      // and where the line to it would go.
      if (!app.doc || g || e.pointerType === 'touch' || e.buttons !== 0) return;
      if (poly || app.snap.takes(app.tool)) {
        if (e.target.closest('.stage-ui')) return leave();
        seen = copyOf(e);
        hoverAim(e);
      } else if (app.tool === 'eraser' && e.pointerType === 'mouse') eraserDraft(pagePt(e));             // how big it is
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    if (e.pointerType === 'pen') lastPen = performance.now();
    if (!g) return;
    if (g.aiming || g.kind === 'draw' || g.kind === 'handle') seen = copyOf(e);
    const dxs = e.clientX - g.sx, dys = e.clientY - g.sy;
    // The second point of a line can be slid to as well.
    if (g.kind === 'polytap' && !g.aiming && poly && poly.two && Math.hypot(dxs, dys) >= 8) { g.aiming = true; clearTimeout(holdTimer); if (e.pointerType === 'touch') prompt(true); }
    if (g.aiming) return hoverAim(e);
    switch (g.kind) {
      case 'pinch': updatePinch(); break;
      case 'alike':
        if (!g.pans) {
          if (!g.moved && Math.hypot(dxs, dys) < 8) return;
          g.moved = true;
          g.rect = normRect(g.start, onPage(pagePt(e)));
          app.renderDraft(selectDraft({ type: 'rect', rect: g.rect }));
          break;
        }
        // falls through
      case 'pan':
      case 'polytap':
      case 'counttap':
        if (!g.moved && Math.hypot(dxs, dys) < (g.kind === 'pan' ? 4 : 8)) return;
        g.moved = true;
        {
          // By the point of the page that was taken hold of, not by how far the pointer went: the room may change on the way.
          const r = stage.getBoundingClientRect(), s = view().scale;
          app.viewer.setView({ tx: e.clientX - r.left - g.held.x * s, ty: e.clientY - r.top - g.held.y * s });
        }
        break;
      case 'move': {
        if (!g.moved && Math.hypot(dxs, dys) < 6) return;
        if (!g.moved) { g.moved = true; app.pushUndo(); }
        const q = pagePt(e), one = !g.many;
        g.list.forEach((m, i) => { Object.assign(m, clone(g.origs[i])); translate(m, q.x - g.start.x, q.y - g.start.y, one && g.role === 'box' ? 'box' : null); });
        if (one && (g.m.type === 'stamp' || g.m.type === 'pin')) {
          // Click into line with the other symbols on the page.
          const c = centreOf(g.m), al = alignTo(c, g.m.id);
          translate(g.m, al.p.x - c.x, al.p.y - c.y);
          if (al.guides.length) app.renderDrafts(guideMarkups(al.guides)); else app.clearDraft();
        }
        for (const m of g.list) app.renderOne(m);
        app.renderSelection();
        break;
      }
      case 'lasso': {
        for (const ev of coalesced(e)) {
          const q = onPage(pagePt(ev)), l = g.pts[g.pts.length - 1];
          if (Math.hypot(q.x - l[0], q.y - l[1]) * view().scale >= 3) g.pts.push([q.x, q.y]);
        }
        if (g.pts.length >= 3) app.renderDraft(selectDraft({ type: 'polygon', pts: g.pts }));
        break;
      }
      case 'box':
        g.rect = normRect(g.start, onPage(pagePt(e)));
        app.renderDraft(selectDraft({ type: 'rect', rect: g.rect }));
        break;
      case 'erase': eraseTo(e); break;
      case 'handle': {
        if (!g.moved && Math.hypot(dxs, dys) < 3) return;
        if (!g.moved) { g.moved = true; app.pushUndo(); }
        Object.assign(g.m, clone(g.orig));
        const tb = g.orig.box ? layoutText(g.orig, app.font) : null;
        if (g.orig.type === 'stamp' && g.id !== 'rot') {
          // Grow or shrink about the centre, by how far the finger has moved from where it took hold.
          const r = g.orig.rect, c = { x: r.x + r.w / 2, y: r.y + r.h / 2 }, q = pagePt(e);
          const f = Math.max(0.05, Math.hypot(q.x - c.x, q.y - c.y) / Math.max(1e-6, Math.hypot(g.start.x - c.x, g.start.y - c.y)));
          const w = Math.max(3, r.w * f), hh = Math.max(3, r.h * f);
          g.m.rect = { x: c.x - w / 2, y: c.y - hh / 2, w, h: hh };
        } else {
          const p = pagePt(e), to = g.id === 'rot' ? p : onPage({ x: p.x + g.dx, y: p.y + g.dy });
          if (g.end) { dragEnd(e, to, tb); break; }
          dragHandle(g.m, g.id, to, tb);
        }
        app.renderOne(g.m);
        app.renderSelection();
        break;
      }
      case 'draw': updateDraw(e); break;
    }
  }

  /** What an end hangs on: the point at the other side of its line (`from`), and whether the line is to be level or upright. */
  function endOf(m, id) {
    if (id === 'p1' || id === 'p2') return { from: xy(id === 'p1' ? m.p2 : m.p1), level: true };
    if (id[0] === 'v' && m.pts) { const i = Number(id.slice(1)), q = m.pts[i ? i - 1 : 1]; return { from: q ? { x: q[0], y: q[1] } : null, level: false }; }
    const c = m.type === 'sketch' && app.shapesOf(m).handles.find(h => h.id === { nw: 'se', se: 'nw', ne: 'sw', sw: 'ne' }[id]);
    return { from: null, other: c ? xy(c) : null, level: false };
  }
  /** An end or a corner that is dragged is caught as a new one would be, but not by its own markup. */
  function dragEnd(e, p, tb) {
    const { m, id, end } = g, { from, level } = end, there = from || end.other;
    if (!end.asked) { end.asked = true; app.snap.hold(true); }
    if (there && !end.on) end.on = app.snap.standing(there, m.id);          // asked again until the lines are there
    const a = aim(e, { p, from, level, skip: m.id });
    dragHandle(m, id, xy(a), tb, { fine: !!a.q });
    app.renderOne(scaled(m), { bare: measures(m) });
    app.renderSelection();
    app.snap.show(e, { at: a, q: a.q, m: measures(m) ? m : null, ends: there && [{ ...there, kind: end.on }, { x: a.x, y: a.y, kind: a.kind }], lens: e.pointerType === 'touch' });
  }

  function up(e) {
    if (e.pointerType === 'pen') { penDown = false; lastPen = performance.now(); }
    if (!pointers.delete(e.pointerId)) return;
    try { stage.releasePointerCapture(e.pointerId); } catch { /* fine */ }
    if (!g) return;
    if (g.kind === 'pinch') {
      if (touches().length < 2) { g = pointers.size ? { kind: 'none' } : null; app.viewer.settle(); }
      return;
    }
    if (pointers.size) return;
    const done = g;
    g = null;
    clearTimeout(holdTimer);
    seen = e.pointerType === 'mouse' && app.snap.takes(app.tool) ? copyOf(e) : null;
    if (done.aiming) return addPolyPoint(e);
    if (done.kind === 'draw' && done.moved) app.snap.clear();
    switch (done.kind) {
      case 'pan':
        if (!done.moved && done.pick) app.layout.still(e, () => app.select(done.pick));
        else if (!done.moved && done.field) app.forms.tap(done.field);
        else if (!done.moved && done.link && !app.picked().length) app.links.tap(done.link);
        else if (!done.moved && done.deselect) {
          const had = app.picked().length;
          app.select(null);
          if (!had) app.links.tapAt(e);                   // a finger that just missed a small link
        }
        app.viewer.settle();
        break;
      case 'polytap':
        if (done.moved) app.viewer.settle(); else addPolyPoint(e);
        break;
      case 'counttap':
        if (done.moved) app.viewer.settle(); else addCount(e);
        break;
      case 'alike':
        app.clearDraft();
        if (done.moved && done.pans) app.viewer.settle();
        else if (done.moved && Math.max(done.rect.w, done.rect.h) * view().scale > 14) app.alike.box(done.rect);
        else if (done.moved) app.alike.tap(done.start);                 // a finger that slid a little meant what it came down on
        else { const p = pagePt(e), q = onPage(p); if (!app.alike.showing || (p.x === q.x && p.y === q.y)) app.alike.tap(q); }          // a press beside the paper adds no mark at its edge
        break;
      case 'move':
        app.clearDraft();
        if (done.moved) { app.rescale(done.list); app.changed(); }              // it may now sit in a view at another scale
        else if (app.tool === 'lasso') app.toggleSelect(done.m.id);            // a tap with the lasso takes it out again
        else if (done.many) app.select(done.m.id);                       // a tap on one of several picks just that one
        else if (done.wasSel && TEXT_TYPES.has(done.m.type) && done.role === 'box') app.startEdit(done.m);
        else if (done.wasSel && done.m.type === 'pin') app.pins.open(done.m);
        break;
      case 'handle':
        if (done.end) app.snap.hold(false);
        if (done.moved) { app.rescale([app.getMarkup(done.m.id) || done.m]); app.changed(); }
        break;
      case 'draw': g = done; finishDraw(e); g = null; if (!poly && done.moved && app.snap.takes(app.tool)) prompt(); break;
      case 'lasso': finishLasso(done); break;
      case 'box': {
        app.clearDraft();
        const r = done.rect;
        if (!r || Math.max(r.w, r.h) * view().scale < 8) break;
        const found = inReach().filter(m => mostlyIn(app.shapesOf(m).bbox, (x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h));
        app.selectMany([...app.picked(), ...found].map(m => m.id));
        break;
      }
      case 'erase':
        app.clearDraft();
        if (done.hit) app.changed();
        break;
      case 'note':
        if (Math.hypot(e.clientX - done.sx, e.clientY - done.sy) < 12) placeNote(e);
        break;
    }
  }

  function cancel(e) {
    if (e.pointerType === 'pen') penDown = false;
    if (!pointers.delete(e.pointerId)) return;
    if (g && g.kind === 'pinch') { if (touches().length < 2) { g = pointers.size ? { kind: 'none' } : null; app.viewer.settle(); } return; }
    abortGesture();
    if (pointers.size) g = { kind: 'none' };
  }

  function wheel(e) {
    if (!app.doc || e.target.closest('.stage-ui')) return;
    e.preventDefault();
    wheelOn(app.viewer, stage, e);
  }
  /** `frame`: what the sheet of this viewer stands in. */
  function wheelOn(viewer, frame, e) {
    const r = frame.getBoundingClientRect();
    if (e.shiftKey) { const v = viewer.view; viewer.setView({ tx: v.tx - e.deltaY, ty: v.ty }, { settle: true }); return; }
    // A pinch on a trackpad arrives as ctrl + wheel, in small steps. One notch of a real wheel with Ctrl held is a large one, and zooms no further than without Ctrl.
    const by = e.ctrlKey ? clamp(e.deltaY * 0.012, -0.22, 0.22) : e.deltaY * 0.0022;
    viewer.zoomAt(Math.exp(-by), e.clientX - r.left, e.clientY - r.top);
  }

  /**
   * Take a tool and do what a click with it at this point of the page does: a text or a callout opens for typing, a pin is
   * placed and asks for its note, a length, a run or an area has its first point there, on the snap that is near it. A tool that
   * needs more than a click (Cloud+) is only taken; its prompt says what comes next.
   */
  function startAt(tool, p) {
    if (!app.doc || !app.doc.pageInfo || app.viewer.turning) return;
    abortGesture();
    const once = app.tool !== tool;
    app.setTool(tool);
    const points = app.snap.takes(tool) && tool !== 'sketch';
    if (!points && !ONE_CLICK.has(tool)) return;
    const at = app.viewer.toStage(p.x, p.y), r = stage.getBoundingClientRect();
    const e = { clientX: r.left + at.x, clientY: r.top + at.y, pointerType: points && !app.look.pc ? 'touch' : 'mouse' };
    if (points) return begin(e, aim(e));
    startDraw(e, tool);
    if (g && g.kind === 'draw') finishDraw(e, { at: true, once });
    g = null;
  }

  // Is it a mouse? The handles take less room then (render-svg.js). Under a finger that comes down nothing is drawn anew: the press would be lost.
  let ring = false;                 // the handles were drawn for a mouse, and a finger has come
  app.mouse = app.look.pc;
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons && !app.mouse) { app.mouse = true; app.renderSelection(); } }, true);
  stage.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && app.mouse) { app.mouse = false; ring = true; } }, true);
  stage.addEventListener('pointerup', () => { if (ring) { ring = false; Promise.resolve().then(() => app.renderSelection()); } }, true);
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', cancel);
  /** The pointer has gone off the drawing, or onto something that lies over it: what is set down stays, what it aimed at goes. */
  function leave() {
    if (seen) app.snap.clear();
    seen = null;
    if (poly) drawPoly();
  }
  stage.addEventListener('pointerleave', e => { if (g || e.pointerType === 'touch') return; if (app.tool === 'eraser') app.clearDraft(); else leave(); });
  stage.addEventListener('wheel', wheel, { passive: false });
  stage.addEventListener('contextmenu', e => { if (!e.target.closest('textarea, input')) e.preventDefault(); });          // in a text there is Paste
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) stage.addEventListener(t, e => e.preventDefault());

  app.tools = {
    startAt, cancelPending, abort: abortGesture, polyDone: () => { if (!poly || !poly.two) finishPoly(); }, polyUndo, takeBack, again, linesReady,
    resetCount: () => { counting = null; }, continueCount: id => { counting = id; },
    get counting() { const m = counting ? app.getMarkup(counting) : null; return m && m.type === 'count' ? m : null; },
    get pending() { return pendingNote; }, get tapping() { return !!poly; },
    /** Something is held down on the drawing: a shape being drawn, a markup or a handle being moved. `abort` lets it go as if it had not begun. */
    /** Is anything pressed on the drawing? `palms`: nothing but fingers, which give way to the Pencil. */
    get busy() { return pointers.size > 0; }, get palms() { return pointers.size > 0 && [...pointers.values()].every(p => p.type === 'touch'); }, get penNear() { return penNear(); }, wheelOn,
    get dragging() { return !!g && g.kind !== 'none' && g.kind !== 'pinch'; },
  };
}
