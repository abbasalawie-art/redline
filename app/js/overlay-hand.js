// Lining an overlay up by hand: dragging it, or tapping the same corner on both drawings.
//
// A sheet of glass over the stage takes the pointer: one finger (or the mouse) moves the overlay or picks points, two fingers and the
// wheel move the view as always. Every step is written down where the overlay lies (overlay.js), so nothing is lost if the drawing is left.
import { matrixOf, invert, apply, byPoints } from './overlay-fit.js';

const SAY = { from: 'Tap a corner on the overlay', to: 'Now tap the same corner on your drawing', from2: 'Good. Tap a second corner far away on the overlay, or press Done', to2: 'And the same corner on your drawing' };
const LENS = 148, ZOOM = 2.6;

/**
 * `pics`: createPictures. `placeAt(hand, m)` writes down where it lies, `begin(l)` and `end(hand, keep)` are told of the start and the end,
 * `sizes(l)` gives likely sizes, `settle(hand, size)` finds by the lines close by where it belongs, `paint` draws the bar.
 */
export function createHand(app, pics, { placeOf, placeAt, begin, end, sizes, settle, paint }) {
  const { h } = app.ui, stage = app.el.stage, marks = h('div', { id: 'over-marks' }), lens = h('canvas', { id: 'over-loupe', hidden: true }), glass = h('div', { id: 'over-glass', hidden: true }, marks, lens);
  stage.append(glass);
  const fingers = new Map();
  let hand = null, drag = null, pinch = null;

  const step = () => (!hand || hand.mode !== 'points' ? null : hand.half ? (hand.pairs.length ? 'to2' : 'to') : hand.pairs.length ? 'from2' : 'from');
  /** The next step in words, and what there is to know beside it. */
  function words() {
    const s = step();
    if (s) return [SAY[s], ''];
    return ['Drag to move the overlay', hand.said || (app.look.pc ? 'It clicks in when the lines meet. Arrow keys nudge it, the wheel zooms.' : 'It clicks in when the lines meet. Two fingers move the page.')];
  }

  function start(l, mode = 'move') {
    if (app.editing) app.commitEdit();
    if (app.tool !== 'select') app.setTool('select');
    app.select(null);
    const at = placeOf(l);
    hand = { l, doc: app.doc, page: app.doc.pageIndex, mode, was: { ...at }, m: matrixOf(at, at.w, at.h), pairs: [], half: null, back: [], said: '', look: {} };
    glass.hidden = false; stage.classList.add('laying');
    begin(l); marksNow();
  }
  /** Done, or Cancel: then it lies where it lay before. */
  function stop(keep) {
    if (!hand) return;
    const was = hand;
    clearTimeout(was.timer);
    hand = drag = pinch = null; fingers.clear();
    glass.hidden = lens.hidden = true; marks.textContent = ''; stage.classList.remove('laying', 'pointing');
    end(was, keep);
  }
  /** It lies differently: shown at once by moving its pictures, drawn anew when the hand rests. */
  function lay(m) {
    const { l } = hand;
    hand.m = m;
    placeAt(hand, m);
    pics.moved(l);
    clearTimeout(hand.timer);
    hand.timer = setTimeout(() => pics.draw(l), 120);
  }
  const state = () => ({ m: hand.m, pairs: hand.pairs.slice(), half: hand.half, mode: hand.mode, said: hand.said });
  function undo() {
    const b = hand && hand.back.pop();
    if (!b) return;
    Object.assign(hand, b);
    lay(b.m); paint(); marksNow();
  }
  function setMode(mode) { Object.assign(hand, { mode, pairs: [], half: null, said: '' }); paint(); marksNow(); }

  function marksNow() {
    marks.textContent = '';
    stage.classList.toggle('pointing', !!hand && hand.mode === 'points');
    if (!hand || hand.mode !== 'points') return;
    const put = (p, cls, n) => { const q = app.viewer.toStage(p.x, p.y); marks.append(h('span', { class: `over-mark ${cls}`, style: `left:${q.x}px;top:${q.y}px;--c:${hand.l.color || 'var(--ink)'}` }, String(n))); };
    hand.pairs.forEach((p, i) => put(p.to, 'set', i + 1));
    if (hand.half) put(apply(hand.m, hand.half), 'half', hand.pairs.length + 1);
  }
  /** On this drawing a point snaps as it does when drawing; on the overlay it is where it is tapped. */
  const snapped = (p, e) => { const s = hand.half && app.snap.on && app.snap.find ? app.snap.find(p, e, {}) : null; return s ? { x: s.x, y: s.y } : p; };
  function tap(p) {
    hand.back.push(state());
    if (!hand.half) hand.half = apply(invert(hand.m), p);                            // kept in the overlay's own points
    else {
      if (hand.pairs.length === 2) hand.pairs = [];
      const pairs = [...hand.pairs, { from: hand.half, to: p }], f = byPoints(pairs, hand.m, { sizes: sizes(hand.l) });
      hand.half = null;
      if (!f) { hand.back.pop(); app.ui.toast('Those two points are too close together'); } else {
        hand.pairs = pairs;
        lay(f.m);
        if (pairs.length === 2) { hand.mode = 'move'; hand.pairs = []; hand.said = 'Size, turn and place are set. Drag it if it needs a touch more.'; clickIn(true); }
      }
    }
    paint(); marksNow();
  }
  /** Put down roughly by hand: it clicks in when the lines close by say clearly where. */
  async function clickIn(size = false) {
    const mine = hand, { m } = hand, f = await settle(mine, size).catch(() => null);
    if (hand !== mine || mine.m !== m || drag || !f || f.moved < 0.05) return;
    mine.back.push(state());
    lay(f.m);
    mine.said = 'Clicked in: the lines meet. Undo puts it back where you let go.';
    paint();
  }

  /** A finger covers what it points at: a magnifier beside it. What is to be tapped now is strong in it, the other drawing pale. */
  function showLens(e) {
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, v = app.viewer.view, { w, h: hh } = app.viewer.size, d = Math.min(window.devicePixelRatio || 1, 3), S = LENS * d, half = LENS / 2 / ZOOM, W = w * v.scale, H = hh * v.scale;
    if (lens.width !== S) lens.width = lens.height = S;
    const g = lens.getContext('2d'), under = getComputedStyle(app.el.layer).backgroundColor, m = hand.m, at = placeOf(hand.l), over = pics.canvases(hand.l);
    const part = (c, el) => g.drawImage(c, v.tx + (parseFloat(el.style.left) / 100) * W, v.ty + (parseFloat(el.style.top) / 100) * H, (parseFloat(el.style.width) / 100) * W, (parseFloat(el.style.height) / 100) * H);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = under; g.fillRect(0, 0, S, S);
    const z = ZOOM * d, view = [z, 0, 0, z, -(x - half) * z, -(y - half) * z];
    g.setTransform(...view);
    if (app.el.base.width) g.drawImage(app.el.base, v.tx, v.ty, W, H);
    if (app.el.detail.style.display === 'block') part(app.el.detail, app.el.detail);
    if (!hand.half) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.65; g.fillRect(0, 0, S, S); g.setTransform(...view); }
    g.globalAlpha = hand.half ? 0.3 : 1;
    if (over.sharp) part(over.detail, over.detail);
    else { g.transform(v.scale, 0, 0, v.scale, v.tx, v.ty); g.transform(...m); g.drawImage(over.base, 0, 0, at.w, at.h); }
    g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1;
    for (const [colour, width] of [['rgba(255, 255, 255, .8)', 3.6], ['#14201c', 1.6]]) { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); for (const [a, b, c, e2] of [[0, -22, 0, -5], [0, 5, 0, 22], [-22, 0, -5, 0], [5, 0, 22, 0]]) { g.moveTo(LENS / 2 + a, LENS / 2 + b); g.lineTo(LENS / 2 + c, LENS / 2 + e2); } g.stroke(); }
    lens.hidden = false;
    lens.style.left = `${Math.max(4, Math.min(r.width - LENS - 4, x - LENS / 2))}px`; lens.style.top = `${y > LENS + 60 ? y - LENS - 50 : y + 60}px`;
  }

  glass.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;               // the wheel button moves the view, as always
    e.stopPropagation(); e.preventDefault();
    try { glass.setPointerCapture(e.pointerId); } catch { /* fine */ }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) {
      if (drag) { pics.shift(hand.l, 0, 0); drag = null; }
      lens.hidden = true;
      const [a, b] = [...fingers.values()], v = app.viewer.view, r = stage.getBoundingClientRect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top, scale: v.scale, tx: v.tx, ty: v.ty };
    } else if (fingers.size === 1) { drag = { x: e.clientX, y: e.clientY, p: app.viewer.toPage(e.clientX, e.clientY), touch: e.pointerType !== 'mouse', moved: false }; if (hand.mode === 'points' && drag.touch) showLens(e); }
  });
  glass.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) return;
    e.stopPropagation();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size >= 2) {
      const [a, b] = [...fingers.values()], r = stage.getBoundingClientRect(), k = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.d), x = (a.x + b.x) / 2 - r.left, y = (a.y + b.y) / 2 - r.top, s = pinch.scale * k;
      app.viewer.setView({ scale: s, tx: x - ((pinch.x - pinch.tx) / pinch.scale) * s, ty: y - ((pinch.y - pinch.ty) / pinch.scale) * s });
      return;
    }
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
    if (hand.mode === 'move' && drag.moved) { const q = app.viewer.toPage(e.clientX, e.clientY); pics.shift(hand.l, q.x - drag.p.x, q.y - drag.p.y); } else if (hand.mode === 'points' && drag.touch) showLens(e);
  });
  const lift = e => {
    if (!fingers.delete(e.pointerId)) return;
    e.stopPropagation();
    if (pinch) { if (fingers.size < 2) { pinch = null; drag = null; app.viewer.settle(); } return; }
    const d = drag;
    drag = null; lens.hidden = true;
    if (!d || !hand) return;
    if (e.type === 'pointercancel') { pics.shift(hand.l, 0, 0); return; }
    const q = app.viewer.toPage(e.clientX, e.clientY);
    if (hand.mode === 'points') return tap(snapped(q, e));
    if (!d.moved) return;
    hand.back.push(state());
    const m = hand.m.slice(); m[4] += q.x - d.p.x; m[5] += q.y - d.p.y;
    hand.said = '';
    lay(m); paint(); clickIn();
  };
  glass.addEventListener('pointerup', lift);
  glass.addEventListener('pointercancel', lift);
  // Before the keys of the drawing itself: the arrows would move a markup, Enter would finish a shape.
  document.addEventListener('keydown', e => {
    if (!hand || app.ui.boxOpen() || !document.getElementById('pop').hidden || e.target.closest('input, textarea, select')) return;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (by) {
      const k = (e.shiftKey ? 10 : 1) / app.viewer.view.scale, m = hand.m.slice();
      if (!e.repeat) hand.back.push(state());
      m[4] += by[0] * k; m[5] += by[1] * k; hand.said = '';
      lay(m); marksNow();
      if (!e.repeat) paint();
    } else if (e.key === 'Enter' && !e.target.closest('button')) stop(true);
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') undo();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  app.keys.onEsc(30, () => { if (!hand) return false; stop(false); return true; });
  app.on('view', () => { if (hand) marksNow(); });

  return { start, stop, undo, setMode, tap, words, step, get now() { return hand; } };
}
