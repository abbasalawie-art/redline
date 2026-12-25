// Lining an overlay up by hand: dragging it, or tapping the same corner on both drawings.
//
// A sheet of glass over the stage takes the pointer: one finger (or the mouse) moves the overlay or picks points, two fingers and the
// wheel move the view as always. Every step is written down where the overlay lies (overlay.js), so nothing is lost if the drawing is left.
//
// A point is caught as when drawing (snap.js): the first of a pair on the overlay, the second on this drawing. After each pair, and whenever it
// has been dragged, the lines close by say where it belongs and whether they meet there (overlay-fit.js). What they said is `met`: true, they
// do; false, they do not; undefined, not known. It is written down with the place, and the bar goes by it: nothing is called matched that is not.
import { matrixOf, invert, apply, byPoints, placeNear } from './overlay-fit.js';
import { rests } from './snap-lines.js';

const SAY = { from: 'Tap a corner on the overlay', to: 'Now tap the same corner on your drawing', from2: 'Good. Tap a second corner far away on the overlay, or press Done', to2: 'And the same corner on your drawing' };
const MET = 'Matched: the lines meet', POOR = 'The lines do not meet yet. Zoom in and match once more.', LOOKING = 'Checking whether the lines meet…';
const HALF_MM = 1.42;          // points: what is matched is out by no more than this anywhere on the sheet

/**
 * `pics`: createPictures. `placeAt(hand, m, met)` writes down where it lies, `begin(l)` and `end(hand, keep)` are told of the start and the end,
 * `sizes(l)` gives likely sizes, `guest(l)` its page { pdf, page, layers } and `sheets(hand, stale)` both sheets for placeNear, `paint` draws the bar.
 */
export function createHand(app, pics, { placeOf, placeAt, begin, end, sizes, guest, sheets, paint }) {
  const { h } = app.ui, stage = app.el.stage, marks = h('div', { id: 'over-marks' }), glass = h('div', { id: 'over-glass', hidden: true }, marks);
  stage.append(glass);
  const fingers = new Map();
  let hand = null, drag = null, pinch = null;
  let seen = null;               // the pointer as it is over the drawing, to go over it again when something else changes what it means

  /** With the mouse one clicks. */
  const how = t => (app.look.pc ? t.replace('Tap ', 'Click ').replace(/\btap /, 'click ').replace('tapped', 'clicked') : t);
  const step = () => (!hand || hand.mode !== 'points' ? null : hand.half ? (hand.pairs.length === 1 ? 'to2' : 'to') : hand.pairs.length === 1 ? 'from2' : 'from');
  /** The next step in words, and what there is to know beside it. */
  function words() {
    const s = step(), { met, miss, said, run, slow } = hand;
    if (run && (hand.leaving || (slow && hand.pairs.length !== 1))) return [LOOKING, ''];
    if (s === 'from2' && met) return [MET, how('Press Done, or tap a second corner to be sure.')];
    if (s === 'from' && hand.poor) return [POOR, ''];
    if (s) return [how(SAY[s]), [miss, s === 'from2' && met === false ? 'The lines do not meet yet.' : run && slow ? LOOKING : ''].filter(Boolean).join(' ')];
    if (hand.matched) return [MET, 'Press Done, or drag it for a touch more.'];
    return ['Drag to move the overlay', said || (app.look.pc ? 'It clicks in when the lines meet. Arrow keys nudge it, the wheel zooms.' : 'It clicks in when the lines meet. Two fingers move the page.')];
  }

  function start(l, mode = 'move') {
    if (app.editing) app.commitEdit();
    if (app.tool !== 'select') app.setTool('select');
    app.select(null);
    const at = placeOf(l);
    hand = { l, doc: app.doc, page: app.doc.pageIndex, mode, was: { ...at }, m: matrixOf(at, at.w, at.h), met: at.by === 'hand' && !at.check ? at.met : undefined, pairs: [], half: null, back: [], said: '', miss: '', look: {} };
    glass.hidden = false; stage.classList.add('laying');
    begin(l); marksNow();
    const mine = hand;
    guest(l).then(g => { if (hand === mine) { mine.guest = g; arm(); } }, () => {});
  }
  /** Done, or Cancel: then it lies where it lay before. */
  function stop(keep) {
    if (!hand) return;
    const was = hand;
    for (const t of [was.timer, was.due, was.told]) clearTimeout(t);
    hand = drag = pinch = seen = null; fingers.clear();
    glass.hidden = true; marks.textContent = ''; stage.classList.remove('laying', 'pointing');
    app.snap.match(null);
    was.look.gone = true;
    for (const k of Object.values(was.look)) if (k && k.over && k.over.getContext) k.over.width = k.over.height = 0;
    end(was, keep);
  }
  /** Done: what the lines have to say to it is waited for, but not for long. */
  async function done() {
    const mine = hand;
    if (!mine) return;
    if (mine.due) verify();
    if (mine.run) { mine.leaving = true; paint(); await Promise.race([mine.run.done, new Promise(r => setTimeout(r, 4000))]); }
    if (hand === mine) stop(true);
  }
  /** It lies differently: shown at once by moving its pictures, drawn anew when the hand rests. `met`: whether the lines meet there, if that is known. */
  function lay(m, met = undefined) {
    const { l } = hand;
    Object.assign(hand, { m, met, matched: false });
    placeAt(hand, m, met);
    pics.moved(l);
    clearTimeout(hand.timer);
    hand.timer = setTimeout(() => pics.draw(l), 120);
  }
  /** What is under way is given up: it lies differently now, or something else is wanted. */
  function halt() { clearTimeout(hand.due); clearTimeout(hand.told); hand.run = null; hand.due = 0; hand.slow = false; }
  const state = () => ({ m: hand.m, met: hand.met, matched: hand.matched, poor: hand.poor, loose: hand.loose, base: hand.base, pairs: hand.pairs.slice(), half: hand.half, mode: hand.mode, said: hand.said, miss: hand.miss });
  function undo() {
    const b = hand && hand.back.pop();
    if (!b) return;
    halt();
    lay(b.m, b.met);
    Object.assign(hand, b);
    paint(); marksNow(); arm();
  }
  function setMode(mode) { halt(); Object.assign(hand, { mode, pairs: [], half: null, said: '', miss: '', poor: false, matched: false }); paint(); marksNow(); arm(); }

  function marksNow() {
    marks.textContent = '';
    stage.classList.toggle('pointing', !!hand && hand.mode === 'points');
    if (!hand || hand.mode !== 'points') return;
    const put = (p, cls, n) => { const q = app.viewer.toStage(p.x, p.y); marks.append(h('span', { class: `over-mark ${cls}${p.on ? '' : ' loose'}`, style: `left:${q.x}px;top:${q.y}px;--c:${hand.l.color || 'var(--ink)'}` }, String(n))); };
    hand.pairs.forEach((p, i) => put(p.to, 'set', i + 1));
    if (hand.half) put({ ...apply(hand.m, hand.half), on: hand.half.on }, 'half', (hand.pairs.length % 2) + 1);
  }

  // ---- point by point ---------------------------------------------------------------
  /** From now on points are caught on the overlay, or on this drawing, whichever is next; with nothing to point at, on neither. */
  function arm() {
    if (!hand || hand.mode !== 'points') return app.snap.match(null);
    const { l } = hand;
    app.snap.match({ over: !hand.half, guest: hand.guest, drawing: () => !pics.ready(l) && !l.lost, at: () => hand.m, colour: l.color, again, ready });
  }
  /** Where a point set down now goes: { x, y, q }, `q` the snap it is caught by. */
  function aim(e) { const p = app.viewer.toPage(e.clientX, e.clientY), q = app.snap.find(p, e); return q ? { x: q.x, y: q.y, q } : { x: p.x, y: p.y, q: null }; }
  /** A finger covers what it points at: it looks through the magnifier. */
  function hover(e, lens = false) {
    seen = { pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY, altKey: false, lens };
    const a = aim(e);
    app.snap.show(e, { at: a, q: a.q, lens });
  }
  function again() { if (hand && seen && hand.mode === 'points') hover(seen, seen.lens); }
  function leave() { if (seen) { seen = null; app.snap.clear(); } }

  /** A point that has caught nothing says so: it is no better than the hand. */
  const missed = () => how({ off: 'Snaps are off. The point is just where you tapped.', reading: 'The lines are still being read.', none: 'No lines to catch here. The point is just where you tapped.', failed: 'No lines to catch here. The point is just where you tapped.' }[app.snap.state] || 'Nothing was caught. The point is just where you tapped.');
  /** The lines are there now: a point that was set down before that goes onto them. */
  function late(p, over, m = hand.m) {
    const q = p.late && app.snap.nearTo(over ? apply(m, p) : p, p.late, over);
    return q ? { ...(over ? apply(invert(m), q) : { x: q.x, y: q.y }), on: q.id } : p;
  }
  function ready() {
    if (!hand) return;
    if (hand.half && hand.half.late) { const p = late(hand.half, true); if (p !== hand.half) { hand.half = p; hand.miss = ''; paint(); marksNow(); } }
    again();
  }

  /** How far a point set down by hand can be out, in points of the sheet. */
  const slip = touch => Math.min(45, Math.max(5, (touch ? 20 : 12) / app.viewer.view.scale));
  function tap(a, e = {}) {
    halt();
    hand.back.push(state());
    const touch = e.pointerType === 'touch', q = a.q || null, on = { on: q ? q.id : null, late: !q && app.snap.state === 'reading' ? { pointerType: e.pointerType } : null };
    hand.miss = q ? '' : missed();
    if (!hand.half) {
      if (hand.pairs.length === 2) hand.pairs = [];
      Object.assign(hand, { half: { ...apply(invert(hand.m), a), ...on }, poor: false });          // kept in the overlay's own points
    } else {
      const from = hand.half, pairs = [...hand.pairs, { from, to: { x: a.x, y: a.y, ...on } }], near = slip(touch), was = apply(hand.m, from);
      // The lines have said already where it lies, and this pair says no other: then it stays.
      const same = hand.met && Math.hypot(was.x - a.x, was.y - a.y) < near, f = same ? { m: hand.m } : byPoints(pairs, hand.m, { sizes: sizes(hand.l) });
      hand.half = null;
      if (!f) { hand.back.pop(); hand.miss = ''; app.ui.toast('Those two points are too close together'); } else {
        if (pairs.length === 1) hand.base = hand.m;
        hand.pairs = pairs;
        if (!same) lay(f.m);
        const far = pairs.length === 2 ? Math.hypot(pairs[1].to.x - pairs[0].to.x, pairs[1].to.y - pairs[0].to.y) : 0;
        // How much size and turn may still be out: at first as much as a sheet printed to fit, or scanned askew, is.
        if (far) hand.loose = Math.min(0.035, Math.max(0.004, (2 * near) / far));
        check({ near, loose: hand.loose ?? 0.035 });
      }
    }
    paint(); marksNow(); arm();
  }

  // ---- what the lines say ---------------------------------------------------------------
  /**
   * Do the lines meet, and where would they? It goes there when they say so clearly. `near`, `loose`: how far place, size and turn may be out.
   * `dropped`: after it has been dragged. `verify`: only looked at, it stays where it is (the arrow keys place it to a hair, and that is what they are for).
   */
  function check({ near, loose, dropped = false, verify: only = false }) {
    const mine = hand, run = { done: null }, stale = () => hand !== mine || mine.run !== run;
    halt();
    mine.run = run;
    mine.told = setTimeout(() => { if (!stale()) { mine.slow = true; paint(); } }, 350);
    return (run.done = (async () => {
      let r = null;
      try {
        const both = await sheets(mine, stale);
        if (stale()) return;
        // Set down before the lines had been read: caught now.
        const pairs = dropped || only ? [] : mine.pairs.map(p => ({ from: late(p.from, true, mine.base), to: late(p.to, false) })), last = pairs.at(-1);
        if (pairs.some((p, i) => p.from !== mine.pairs[i].from || p.to !== mine.pairs[i].to)) { const f = byPoints(pairs, mine.base, { sizes: sizes(mine.l) }); if (f) { mine.pairs = pairs; if (last.to.on) mine.miss = ''; lay(f.m); marksNow(); } }
        const at = !last ? null : pairs.length === 2 ? { x: (pairs[0].to.x + last.to.x) / 2, y: (pairs[0].to.y + last.to.y) / 2 } : last.to;
        r = await placeNear(both.over, both.main, mine.m, { at, near, grow: loose, spin: loose, look: mine.look, options: both.options, mainOptions: both.mainOptions, stop: stale, rest: rests(8, stale) });
      } catch (e) { if (!stale()) console.warn('it could not be checked whether the lines meet', e); }
      if (stale()) return;
      halt();
      if (drag && drag.moved && mine.mode === 'move') return;          // it is on its way elsewhere
      say(r || { met: null }, { dropped, only });
    })());
  }
  function say(r, { dropped, only }) {
    const met = r.met === null ? undefined : r.met && (!only || r.moved < HALF_MM), had = hand.pairs.length, m = met && !only && r.moved > 0.02 ? r.m : hand.m;
    if (dropped && m !== hand.m) { hand.back.push(state()); hand.said = 'Clicked in: the lines meet. Undo puts it back where you let go.'; } else if (dropped || only) hand.said = met ? 'The lines meet.' : only && met === false ? 'The lines do not meet.' : '';
    lay(m, met);
    if (!dropped && !only && had === 2) {
      hand.pairs = []; hand.miss = '';
      if (met === false) hand.poor = true;
      else Object.assign(hand, { mode: 'move', matched: !!met, said: met ? '' : 'The lines do not say clearly whether it fits. Look closely before you press Done.' });
    }
    paint(); marksNow(); arm();
  }
  /** Put down roughly by hand: it clicks in when the lines close by say clearly where. */
  const clickIn = () => check({ near: (app.look.pc ? 8 : 14) / app.viewer.view.scale, loose: 0.003, dropped: true });
  const verify = () => check({ near: 3, loose: 0.002, verify: true });

  glass.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;               // the wheel button moves the view, as always
    e.stopPropagation(); e.preventDefault();
    try { glass.setPointerCapture(e.pointerId); } catch { /* fine */ }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      if (drag) { clearTimeout(drag.hold); pics.shift(hand.l, 0, 0); drag = null; }
      leave();
      const [a, b] = [...fingers.values()], v = app.viewer.view, r = stage.getBoundingClientRect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, scale: v.scale, tx: v.tx, ty: v.ty };
    } else if (fingers.size === 1) { drag = { x: e.clientX, y: e.clientY, p: app.viewer.toPage(e.clientX, e.clientY), touch: e.pointerType === 'touch', moved: false, last: e }; if (hand.mode === 'points') { if (drag.touch) { const d = drag; d.hold = setTimeout(() => { if (drag === d) hover(d.last, true); }, 250); } else hover(e); } }
  });
  glass.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) { if (hand && hand.mode === 'points' && e.pointerType !== 'touch' && !e.buttons) hover(e); return; }
    e.stopPropagation();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size >= 2) {
      const [a, b] = [...fingers.values()], r = stage.getBoundingClientRect(), k = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.d), x = (a.x + b.x) / 2 - r.left, y = (a.y + b.y) / 2 - r.top, s = pinch.scale * k;
      app.viewer.setView({ scale: s, tx: x - ((pinch.x - pinch.tx) / pinch.scale) * s, ty: y - ((pinch.y - pinch.ty) / pinch.scale) * s });
      return;
    }
    if (!drag) return;
    drag.last = e;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
    if (hand.mode === 'move' && drag.moved) { const q = app.viewer.toPage(e.clientX, e.clientY); pics.shift(hand.l, q.x - drag.p.x, q.y - drag.p.y); } else if (hand.mode === 'points' && (!drag.touch || drag.moved || (seen && seen.lens))) hover(e, drag.touch);
  });
  const lift = e => {
    if (!fingers.delete(e.pointerId)) return;
    e.stopPropagation();
    if (pinch) { if (fingers.size < 2) { pinch = null; drag = null; app.viewer.settle(); } return; }
    const d = drag;
    drag = null;
    if (!d || !hand) return;
    clearTimeout(d.hold);
    if (e.type === 'pointercancel') { leave(); pics.shift(hand.l, 0, 0); return; }
    if (hand.mode === 'points') {
      const a = aim(e);
      seen = null;
      tap(a, e);
      // Under a fingertip nothing is to be seen, so what was caught stays there a moment. The mouse goes on to the next point.
      if (d.touch) app.snap.show(e, { at: a, q: a.q, linger: 1200 }); else if (hand && hand.mode === 'points') hover(e);
      return;
    }
    if (!d.moved) return;
    halt();
    const q = app.viewer.toPage(e.clientX, e.clientY);
    hand.back.push(state());
    const m = hand.m.slice(); m[4] += q.x - d.p.x; m[5] += q.y - d.p.y;
    hand.said = '';
    lay(m); paint(); clickIn();
  };
  glass.addEventListener('pointerup', lift);
  glass.addEventListener('pointercancel', lift);
  glass.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !drag) leave(); });
  // Before the keys of the drawing itself: the arrows would move a markup, Enter would finish a shape.
  document.addEventListener('keydown', e => {
    if (!hand || app.ui.boxOpen() || !document.getElementById('pop').hidden || e.target.closest('input, textarea, select')) return;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (by) {
      const k = (e.shiftKey ? 10 : 1) / app.viewer.view.scale, m = hand.m.slice();
      if (!e.repeat) hand.back.push(state());
      m[4] += by[0] * k; m[5] += by[1] * k; hand.said = '';
      halt(); lay(m); marksNow();
      if (!e.repeat) paint();
      hand.due = setTimeout(verify, 500);
    } else if (e.key === 'Enter' && !e.target.closest('button')) done();
    else if (e.key === 'Tab') { if (!app.snap.aiming || e.shiftKey) return e.stopImmediatePropagation(); app.snap.next(); }          // through the snaps while pointing, otherwise through the buttons
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') undo();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  app.keys.onEsc(30, () => { if (!hand) return false; stop(false); return true; });
  app.on('view', () => { if (hand) marksNow(); });

  return { start, stop, done, undo, setMode, tap, words, step, get now() { return hand; } };
}
