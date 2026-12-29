// Two sheets side by side (one above the other in a window that is higher than wide): the plan beside its schedule, two levels,
// two revisions. Of the same drawing or of two. PC and iPad; a window as narrow as a phone puts it away and brings it back.
//
// One half is in hand. Everything in the app works on that one: app.doc, app.viewer and #stage are always its own, so hardly any other
// module knows of the second. What stands in the other half is a sheet with its markups, drawn by a viewer of its own (app.views, main.js), that
// can be moved and zoomed. A press in it takes it in hand: #stage, with the note that is typed, the bars and all who listen to
// it, changes places with the frame of the other half; the two pictures stay where they are, so nothing is drawn again and nothing flashes. The same
// press then goes on to #stage, so it draws or picks there at once.
//
//   app.split.on    act: 0 | 1, the half in hand    together: false | 'same' | 'stand'    other: { doc, page, viewer } | null    event 'split'
//   beside({ page | id })    take(i)    swap()    close(i)    end()    copyOver()    keepTogether(false | 'same' | 'stand')
//   holds(id)        does the half that is not in hand show this drawing?
//   docOf(pdf)       the drawing of that half, if this is its PDF
//   to(doc)          this drawing in hand, for what a message offers some time later: true if it is, or if its half can be taken now. By its id: it may have been opened anew.
//   to(doc, 'to see it')     If not, the message is what to do for it: "Go back to Example.pdf to see it"
//   at(x, y)         the half at this place of the window is taken in hand, for what is dropped there
// The others are for main.js, viewer.js and those who show which half is which. Kept is prefs.split: { on, at, act, together, halves: [{ id, page }] }, and
// nothing in a drawing or a PDF.
import { icon } from './icons.js';
import { el } from './render-svg.js';
import { clamp } from './geometry.js';
import { DOT, intoOf } from './tabs.js';
import * as store from './store.js';

// Two very dense sheets at a time may be more than Safari lets a page have: then it closes it. So on touch the half that is not in hand is a picture as soon as
// both are heavy: it is not read again until it is taken, and zoomed in on it is coarse. Test 1 of SPEC 12.2 decides: two such sheets on the real
// iPad, zoomed for some minutes, with this on and off. If Safari keeps the page with it off as well, this can be false, and both halves are as on the PC.
export const STILL_ON_TOUCH = true;
export const HEAVY = 250;     // MB of drawing steps (viewer.weighs): a sheet above it is a heavy one, as in viewer.room

const LEAST = 0.2;            // of the room, for the smaller half
const TAP = 8, SHORT = 300;   // a finger that stays within this many pixels and is lifted within this many ms
const byId = id => document.getElementById(id);

/**
 * What tells two names apart, first: [{ own: 'rev C', common: '2024-117 Ground floor lighting' }, { own: 'rev D', common: … }] for "2024-117 Ground floor
 * lighting rev C.pdf" and the same with a D. Word by word, in the order they stand in. A letter or a number says little by itself: the word before it goes with it.
 * `own` is empty if a name has nothing the other has not; `common` if they have nothing in common.
 */
export function apart(a, b) {
  const words = s => [...s.replace(/\.pdf$/i, '').trim().matchAll(/([^\s_\-.,]+)([\s_\-.,]*)/g)].map(m => ({ w: m[1], then: m[2] }));
  const A = words(a), B = words(b), same = (x, y) => x.w.toLowerCase() === y.w.toLowerCase();
  // The longest row of words that both have in this order.
  const len = Array.from({ length: A.length + 1 }, () => new Array(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) len[i][j] = same(A[i], B[j]) ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const own = [new Set(), new Set()];
  let i = 0, j = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && same(A[i], B[j])) { i++; j++; }
    else if (j >= B.length || (i < A.length && len[i + 1][j] >= len[i][j + 1])) own[0].add(i++);
    else own[1].add(j++);
  }
  return [A, B].map((all, n) => {
    const mine = own[n];
    for (const k of [...mine]) if (k && !mine.has(k - 1) && /^(\d+|.{1,2})$/.test(all[k].w) && /^\p{L}/u.test(all[k - 1].w)) mine.add(k - 1);
    /** Those of the words, as they stand in the name; a gap where some were left out. */
    const say = pick => all.reduce((s, x, k) => (pick(k) ? `${s && !pick(k - 1) ? `${s.replace(/[\s_\-.,]+$/, '')} ` : s}${x.w}${x.then}` : s), '').replace(/[\s_\-.,]+$/, '').replace(/_/g, ' ');
    return { own: say(k => mine.has(k)), common: say(k => k >= 0 && !mine.has(k)) };
  });
}

/** `sides`: what main.js has for this alone. */
export function initSplit(app, { newView, takeHand, dropView, bring, goTo, putCopies }) {
  const root = byId('app'), h = (...x) => app.ui.h(...x), coarse = window.matchMedia('(pointer: coarse)');
  let link = null;            // moving together: { a, x, y, stand } from a point of the first sheet to one of the second
  let frame = null, other = null, heads = null, bar = null, still = null;          // all there is besides #stage; the frame of the half that is not in hand; the headings; the bar between; the line that says it is a picture
  let at = 0.5;               // how much of the room the first half has
  const on = () => app.views.length > 1, hand = () => app.view, idle = () => app.views.find(v => !v.act), act = () => Math.max(0, app.views.indexOf(app.view));
  const two = () => on() && idle().id !== app.doc.id;          // two drawings

  // ---- the parts of the page --------------------------------------------------
  // None of them is there before two sheets are asked for. #stage stays where it is in the page: in the same cell of the grid lies #sheets with the rest
  // round it, and both work out the same sizes from the same numbers (split.css).
  /** On the half that is not in hand the markups and what was filled in on a form lie in a drawing of their own. */
  function plate() { const e = { still: el('svg', { class: 'still' }), answers: el('g') }; e.still.append(e.answers); return e; }
  function blank() {
    const canvas = c => Object.assign(document.createElement('canvas'), { className: c });
    const e = { stage: other, layer: h('div', { class: 'layer loading' }), base: canvas('base'), detail: canvas('detail'), over: h('div', { class: 'over' }), ...plate(), marks: el('g', { class: 'marks' }) };
    e.still.append(e.marks);
    e.layer.append(e.base, e.detail, e.over, e.still);
    e.svg = e.still;
    return e;
  }
  function build() {
    // The sheets change frames; what a finger is on must not go away under it, so it is on a pane that stays (`glass`).
    const glass = h('div', { class: 'glass' });
    still = h('p', { class: 'still-note', hidden: true });
    other = h('div', { id: 'other' }, glass, still);
    listen(glass);
    heads = [0, 1].map(i => h('div', { class: 'half-head', 'data-half': i, role: 'group' }));
    bar = h('div', { id: 'split-bar', role: 'separator', tabindex: '0', 'aria-label': 'Divider between the two sheets', 'aria-valuemin': LEAST * 100, 'aria-valuemax': (1 - LEAST) * 100 });
    dragBar();
    frame = h('div', { id: 'sheets' }, heads[0], bar, heads[1], other);
    app.menu.attach(frame, e => (e.target.closest('.half-link') ? linkRows() : null));
    new ResizeObserver(() => { if (on()) resized(); }).observe(other);
    addEventListener('resize', () => { if (on()) dots(); });
  }
  /** Zoomed in the browser, or taken to another screen, the dots are of another size. */
  const dots = () => root.style.setProperty('--dot', `${1 / (window.devicePixelRatio || 1)}px`);
  /** Which half stands where. After this the frames are in their places, but the pictures may still be in the wrong ones. */
  function arrange() {
    root.dataset.split = app.look.tall ? 'down' : 'across';
    root.dataset.half = act();
    root.style.setProperty('--first', at); dots();
    bar.setAttribute('aria-orientation', app.look.tall ? 'horizontal' : 'vertical');
    bar.setAttribute('aria-valuenow', Math.round(at * 100));
  }
  // The space of the half that is not in hand has changed: as layout.js does it for the stage.
  let spot = null;
  const where = () => { const r = other.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  function resized() {
    const was = spot, r = spot = where();
    if (was && was.x === r.x && was.y === r.y && was.w === r.w && was.h === r.h) return;
    idle().viewer.resized(was ? { dx: r.x - was.x, dy: r.y - was.y } : {});
  }
  /** The frames have changed places, not the sheets. */
  function placed() { app.layout.moved(); spot = where(); }

  // ---- making it, and going back to one ------------------------------------------
  /** A second half beside the one in hand, with nothing in it yet. `first`: it stands at the left, or on top. */
  function make(first) {
    if (!frame) build();
    const mine = hand();
    for (const k of ['layer', 'base', 'detail', 'over', 'marks']) mine.el[k].classList.add(k);          // they have only their ids so far, and those go from half to half
    if (!mine.el.still) Object.assign(mine.el, plate());
    app.el.stage.after(frame);
    const v = newView(blank());
    Object.assign(v, { id: app.doc.id, sheet: app.doc.pageIndex, info: app.doc.pageInfo });
    v.viewer.setDark(app.darkSheet.on);
    if (first) app.views.unshift(v); else app.views.push(v);
    arrange();
    // The sheet that is there stays where it is on the screen, unless the new one comes to stand there.
    if (first) { app.layout.moved(); app.viewer.resized(); } else app.layout.settle();
    spot = where();
    // Room is made before the other sheet is read, not after: it is the peak that makes an iPad close the page.
    v.viewer.setDocument(app.doc.pdf);
    for (const o of app.views) roomOf(o.viewer);
  }
  let first = false, fresh = false;          // on which side the next one is made; whether what is shown there has still to come: that is told when it is up
  /** Whoever shows something new on the other side has that in hand from here on, empty. False on a phone. */
  function ready() {
    if (!app.doc || app.look.phone) return false;
    if (!on()) make(first);
    take(1 - act(), { now: true, bare: true });
    fresh = true;
    photosIn();
    return true;
  }
  /** What to put beside this sheet if nobody says: the one that was looked at before it, or the next. */
  let seen = { doc: null, now: -1, before: -1 };
  const likely = () => (seen.doc === app.doc && seen.before >= 0 && seen.before < app.doc.pageCount ? seen.before : Math.min(app.doc.pageIndex + 1, app.doc.pageCount - 1));
  /** Show a sheet of this drawing, or another drawing that is on this device, on the other side. That side is in hand then. */
  async function beside({ page = null, id = null } = {}) {
    if (!app.doc || app.look.phone) return;
    if (page !== null || id) shutSheets();
    if (id && id !== app.doc.id) { app.passing.stays(id); return void (await app.openStored(id, { over: true, stay: true })); }
    const doc = app.doc, want = page ?? likely();
    await bring(doc, want);
  }
  /** On the iPad the list of sheets takes 300 of 1180 px. Once a sheet has been picked for a half both of them have the room. */
  function shutSheets() { if (app.look.pad && app.ui.panel === 'sheets' && !app.ui.boxOpen()) app.ui.togglePanel('sheets'); }

  /** One sheet again: the half `keep` stays. */
  function end(keep = act()) {
    if (!on()) return;
    fingers.clear();
    if (keep !== act()) take(keep, { now: true });
    const gone = idle(), cursor = document.activeElement, back = frame.contains(cursor) && cursor.matches(':focus-visible');          // closed with the keyboard: what the cursor was on goes, so it goes to the button that makes two again
    link = null;
    dropView(gone);
    for (const c of [gone.el.base, gone.el.detail]) c.width = c.height = 0;
    gone.el.layer.remove();
    hand().el.still.remove();
    frame.remove();
    delete root.dataset.split; delete root.dataset.half;
    root.style.removeProperty('--first'); root.style.removeProperty('--dot');
    roomOf(app.viewer);
    app.layout.settle();
    if (back) byId('btn-split').focus();
    tell();
  }
  /** Something happens to this drawing that no half may be in the way of: it is closed, or handed to another window. True if it was in the half beside. */
  function part(id) {
    if (!on()) return false;
    if (idle().id === id) { end(); return true; }
    if (app.doc.id === id) { end(1 - act()); return true; }
    return false;
  }

  // ---- which half is in hand --------------------------------------------------------
  // A photo that is still on its way onto a pin belongs to the drawing in hand. pins.js gives a promise for that, and whether one is settled is only
  // known when it says so: so it is asked in good time, and the press that takes the other half finds the answer.
  let settled = null;
  const photosIn = () => { const p = app.pins.kept(); if (p !== settled) p.then(() => { settled = p; }); return p === settled; };
  /** May the other half be taken in hand now? Not while something is made, opened or saved: it would go on with another drawing. Save reads its file for some time before the window says so. */
  const free = () => !app.opening() && byId('busy').hidden && !app.ui.boxOpen() && (!two() || (photosIn() && !app.files.saving));
  let taking = false;
  /** Take half `i` in hand. `now`: whoever calls has seen to it that nothing is in the way. `bare`: it shows something else there next. */
  function take(i, { now = false, bare = false } = {}) {
    const to = app.views[i];
    if (!on() || !to || to.act || (!now && !free())) return false;
    fingers.clear();
    taking = true;
    try { takeHand(to, () => { arrange(); placed(); }, { bare }); } finally { taking = false; }
    if (bare) return true;
    tidy();
    if (!to.viewer.weighs) to.viewer.settle(0);          // it was a picture: read again, if it is looked at closer than that goes
    tell();
    app.ui.refresh();
    return true;
  }
  /** The two change places on the screen. */
  function swap() {
    if (!on()) return;
    if (app.editing) app.commitEdit();
    fingers.clear();
    app.views.reverse();
    if (link) link = back(link);
    at = 1 - at;
    arrange();
    placed();
    tell();
  }

  // ---- a press, a wheel or fingers in the half that is not in hand -----------------------
  const again = (e, type = 'pointerdown') => new PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, pointerId: e.pointerId, pointerType: e.pointerType,
    isPrimary: e.isPrimary, button: e.button, buttons: e.buttons, pressure: e.pressure, width: e.width, height: e.height, tiltX: e.tiltX, tiltY: e.tiltY,
    ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey,
  });
  // A bar that belongs to this drawing comes up with it, maybe right under the finger. It was not there to be pressed: of the press that took this half no click is for it.
  const none = e => { if (e.target.closest && e.target.closest('.stage-ui')) { e.preventDefault(); e.stopPropagation(); } }, heard = () => removeEventListener('click', none, true);
  const noClick = () => { addEventListener('click', none, { capture: true, once: true }); addEventListener('pointerdown', heard, { capture: true, once: true }); };
  const fingers = new Map();       // those that move the sheet without taking it in hand. They let go of it when the sides change: it is another sheet that lies under them then
  function listen(glass) {
    const down = fingers;
    let hold = null, sent = null;          // `sent`: the press that went on to #stage
    // #stage holds on to that press, so what comes after it goes there by itself. A browser that sends it to where the finger went down all the same must not
    // leave the tool waiting for ever for the end of the drag: then it is passed on from here.
    const follows = e => { if (e.pointerId !== sent || (e.type === 'pointermove' && !e.buttons)) return false; if (e.type !== 'pointermove') sent = null; app.el.stage.dispatchEvent(again(e, e.type)); return true; };
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === sent && e.target !== glass) sent = null; }, true);          // it did go there
    const middle = () => { const p = [...down.values()], r = other.getBoundingClientRect(); return { x: p.reduce((t, q) => t + q.x, 0) / p.length - r.left, y: p.reduce((t, q) => t + q.y, 0) / p.length - r.top, d: p.length > 1 ? Math.max(10, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) : 1 }; };
    const grip = () => { const v = idle().viewer.view, m = middle(); hold = { px: (m.x - v.tx) / v.scale, py: (m.y - v.ty) / v.scale, d: m.d, scale: v.scale }; };

    glass.addEventListener('pointerdown', e => {
      const { pointerType: by } = e, { tools } = app;
      if (e.pointerId === sent) sent = null;
      if (!on() || e.button > 2 || (tools.busy && !(by === 'pen' ? tools.palms : down.size))) return;           // a hand is at work on the sheet beside. A palm that lies there is none for the Pencil
      e.preventDefault();
      if (by === 'touch' && tools.penNear) return;
      // With a Pencil about, fingers move the paper and a palm lies anywhere: only a short tap of a finger changes sides.
      if (by === 'touch' && app.penSeen && !app.prefs.fingerDraws) {
        down.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, at: performance.now(), far: down.size > 0 });
        for (const p of down.values()) p.far = p.far || down.size > 1;
        try { glass.setPointerCapture(e.pointerId); } catch { /* gone */ }
        grip();
        return;
      }
      if (!take(1 - act()) || e.button === 2) return;          // with the right button its menu comes by itself
      sent = e.pointerId;
      const under = document.elementFromPoint(e.clientX, e.clientY), { stage } = app.el;
      (under && stage.contains(under) ? under : stage).dispatchEvent(again(e));
      noClick();
    });
    glass.addEventListener('pointermove', e => {
      if (follows(e)) return;
      if (down.size && app.tools.penNear) down.clear();          // it writes on the sheet beside, and this is the palm of that hand
      const p = down.get(e.pointerId);
      if (!p || !on()) return;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > TAP) p.far = true;
      if (!p.far) return;
      const m = middle(), scale = hold.scale * (m.d / hold.d);
      byHand(v => v.setView({ scale, tx: m.x - hold.px * scale, ty: m.y - hold.py * scale }, { settle: true }));
    });
    for (const t of ['pointerup', 'pointercancel']) glass.addEventListener(t, e => {
      if (follows(e)) return;
      const p = down.get(e.pointerId);
      if (!p) return;
      down.delete(e.pointerId);
      if (down.size) { if (on()) grip(); return; }
      if (on() && t === 'pointerup' && !p.far && !app.tools.penNear && performance.now() - p.at < SHORT && take(1 - act())) noClick();
    });
    glass.addEventListener('wheel', e => { e.preventDefault(); if (on()) byHand(v => app.tools.wheelOn(v, other, e)); }, { passive: false });
    glass.addEventListener('contextmenu', e => e.preventDefault());
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) glass.addEventListener(t, e => e.preventDefault());
  }

  // ---- moving together ---------------------------------------------------------------
  // `link` takes a point of the first sheet to its place on the second: x2 = a * x1 + x. Seen as large, so scale2 = scale1 / a.
  const back = l => ({ ...l, a: 1 / l.a, x: -l.x / l.a, y: -l.y / l.a });
  const linkFrom = i => (i ? back(link) : link);           // from half i to the other one
  let following = false, byGlass = false, lastMove = 0;
  function byHand(fn) { byGlass = true; try { fn(idle().viewer); } finally { byGlass = false; } }
  /** Where half `i` has to stand to show the same as the other one does. */
  function same(i) {
    const src = app.views[1 - i].viewer, dst = app.views[i].viewer, l = linkFrom(1 - i), s = src.frame, d = dst.frame, v = src.view;
    const x = ((s.w / 2 - v.tx) / v.scale) * l.a + l.x, y = ((s.h / 2 - v.ty) / v.scale) * l.a + l.y, scale = v.scale / l.a;
    return { scale, tx: d.w / 2 - x * scale, ty: d.h / 2 - y * scale };
  }
  function follow(i) {
    if (!link || following || !on() || app.views.some(v => !v.viewer.page)) return;
    following = true;
    try { app.views[i].viewer.setView(same(i), { settle: true }); } finally { following = false; }
  }
  app.on('view', () => { if (!on() || taking) return; lastMove = performance.now(); follow(1 - act()); });
  /** Corner on corner; on sheets of another size, as far across as down. */
  function alike(s, t) { const a = Math.min(t.w / s.w, t.h / s.h); return { a: Math.abs(a - 1) < 0.01 ? 1 : a, x: 0, y: 0, stand: false }; }
  /** 'same': the same place of both sheets, measured from their corners. 'stand': the way the two stand to each other now. */
  function keepTogether(kind) {
    if (!on()) return;
    const [p, q] = app.views.map(v => v.viewer);
    if (!kind) link = null;
    else if (kind === 'stand') {
      const a = p.view.scale / q.view.scale, mid = v => ({ x: (v.frame.w / 2 - v.view.tx) / v.view.scale, y: (v.frame.h / 2 - v.view.ty) / v.view.scale }), u = mid(p), w = mid(q);
      link = { a, x: w.x - u.x * a, y: w.y - u.y * a, stand: true };
    } else link = alike(p.size, q.size);
    follow(1 - act());
    tell();
  }
  /** Where a sheet that has just been turned to is to stand. */
  function place(v, size) {
    if (!link || !on()) return null;
    const i = app.views.indexOf(v), o = app.views[1 - i];
    if (i < 0 || !o.viewer.page || o.viewer.turning) return null;
    if (!link.stand) link = i ? alike(o.viewer.size, size) : alike(size, o.viewer.size);
    return same(i);
  }
  /** Two drawings that move together are leafed through together: to the sheet of the same number, or as many pages on. */
  let step = 0;
  function turnToo(page) {
    const o = idle(), d = o.doc;
    if (taking || !link || !d || d === app.doc) return;
    const { number } = app.sheets.label(page), found = number ? app.sheets.find(number, d) : -1;
    const to = found >= 0 && app.sheets.label(found, d).number === number ? found : page + step;
    if (to !== o.sheet && to >= 0 && to < d.pageCount) goTo(o, to);
  }
  const ahead = () => (two() ? idle().sheet - app.doc.pageIndex : 0);

  // ---- memory -----------------------------------------------------------------------------
  // As with one sheet: the steps of one, however heavy, and HEAVY for everything besides it. So of two heavy sheets only the one that was read last
  // keeps its steps; of the other the picture stays, and it is read again if it is zoomed further than that goes. Room is made before a sheet is
  // read: it is the peak that makes an iPad close the app.
  const ONE = { pages: 2, mb: HEAVY, pictures: 3 };
  /** What a viewer may keep besides the sheet it shows: the half that is not in hand nothing. */
  function roomOf(v) {
    if (!on()) return Object.assign(v.room, ONE);
    const o = app.views.find(x => x.viewer !== v).viewer;
    if (v !== app.viewer) return Object.assign(v.room, { pages: 0, pictures: 0 });
    return Object.assign(v.room, ONE, { mb: o.page === v.page ? HEAVY : Math.max(0, HEAVY - Math.min(o.weighs, v.weighs)) });
  }
  function tidy() {
    if (!on()) return;
    const o = idle().viewer, v = app.viewer;
    if (!o.working && o.weighs !== Infinity) o.rest(o.page === v.page || Math.min(o.weighs, v.weighs) <= HEAVY);          // one that is being drawn: asked again when that is done (calm)
    for (const x of [o, v]) roomOf(x);
  }
  const waiting = new Map();          // a viewer that waits for the other one to be done → what lets it go on
  /** A sheet is about to be read, `mb` heavy the last time. Two heavy ones are not read at the same time, and the one that is there goes first. */
  function reading(v, viewer, mb) {
    const o = on() && app.views.find(x => x !== v);
    if (!o || mb <= HEAVY || o.viewer.page === viewer.page || viewer.weight(viewer.page) > 0) return null;
    const make = () => { if (o.viewer.weighs > HEAVY) o.viewer.rest(false); };
    if (!o.viewer.working || waiting.has(o.viewer)) { make(); return null; }
    return new Promise(go => { waiting.set(viewer, go); }).then(make);
  }
  let calming = 0;
  function calm() {
    if (!on()) { for (const go of waiting.values()) go(); waiting.clear(); return; }
    for (const [viewer, go] of [...waiting]) if (!app.views.some(x => x.viewer !== viewer && x.viewer.working && !waiting.has(x.viewer))) { waiting.delete(viewer); go(); }
    clearTimeout(calming);
    calming = setTimeout(tidy);
  }
  const heavy = v => !(v.known <= HEAVY);
  /** For createViewer, what the one says that the other has to know. With one sheet all of it is for nothing, and costs nothing. */
  const hooks = v => ({
    shared: page => app.views.some(o => o !== v && o.viewer.page === page),          // also asked of one that is being put away, when there is only one left
    reading: (viewer, mb) => (on() ? reading(v, viewer, mb) : null),
    /** The half in hand is drawn first. Where both sheets are heavy, reading this one costs the other its steps: not before the hand is still. */
    wait: viewer => on() && !v.act && (app.viewer.working || (!viewer.weighs && app.viewer.weighs > HEAVY && performance.now() - lastMove < 1000)),
    again: viewer => (!on() || v.act ? 'yes' : STILL_ON_TOUCH && coarse.matches && heavy(viewer) && heavy(app.viewer) ? 'no' : 'need'),
    coarse: is => { v.coarse = is; if (still) sayStill(); },
    /** Of two heavy sheets one is read again when it is zoomed after the other. Till then its picture is blurred, and its heading says that a better one is on its way. */
    rereads: is => { clearTimeout(v.soon); if (is) v.soon = setTimeout(() => { v.rereads = true; sayRereads(); }, 700); else if (v.rereads) { v.rereads = false; sayRereads(); } },
    place: size => (on() ? place(v, size) : null),
    calm,
  });
  function sayRereads() { if (heads) app.views.forEach((v, i) => { const is = on() && !!v.rereads; heads[i].classList.toggle('rereads', is); if (is) heads[i].setAttribute('aria-busy', 'true'); else heads[i].removeAttribute('aria-busy'); }); }
  function sayStill() { still.textContent = `Still picture. ${app.look.pc ? 'Click' : 'Tap'} to work on it.`; still.hidden = !on() || !idle().coarse; }

  // ---- the headings and the bar between --------------------------------------------------------
  const button = (pic, name, onclick, more = {}) => h('button', { class: 'tb icon', 'aria-label': name, title: name, html: icon(pic), onclick, ...more });
  function paint() {
    if (!on() || !app.doc) return;
    const names = app.look.tall ? ['Top sheet', 'Bottom sheet'] : ['Left sheet', 'Right sheet'], both = two(), docs = app.views.map(v => v.doc);
    if (docs.some(d => !d)) return;
    let files = both ? apart(docs[0].name, docs[1].name) : null;
    if (both && !files[0].own && !files[1].own) { const when = id => (app.tabs.list.find(t => t.id === id) || {}).when || ''; files = files.map((f, i) => ({ own: when(docs[i].id), common: f.common })); }          // two files of one name: when each was opened
    app.views.forEach((v, i) => {
      const doc = docs[i], l = app.sheets.label(v.page, doc), head = heads[i], kind = both && doc.dirty ? intoOf(doc) : '';
      const says = JSON.stringify([l, v.act, both && files[i], i === 0 && (link ? link.stand + 1 : 0), names[i], app.look.name, kind]);
      if (head.dataset.says === says) return;
      head.dataset.says = says;
      head.classList.toggle('now', v.act);
      head.setAttribute('aria-label', names[i]);
      const label = [l.number, l.name || (l.number ? '' : `Page ${v.page + 1}`)].filter(Boolean).join(' '), file = both ? files[i] : null;
      const pick = h('button', {
        type: 'button', class: 'half-name', title: 'Choose the sheet for this side', 'aria-current': v.act ? 'true' : null, onclick: () => choose(i),
        'aria-label': `${names[i]}: ${label}, ${l.of}${both ? `, ${doc.name.replace(/\.pdf$/i, '')}` : ''}${kind ? `, ${DOT[kind][1]}` : ''}`,
      },
      file ? h('span', { class: 'half-file', title: doc.name },
        kind || file.own ? h('span', { class: 'half-first' }, kind ? h('i', { class: 'tab-dot', title: DOT[kind][0] }) : null, file.own ? h('b', { class: file.common ? 'half-own' : 'half-own all' }, file.own) : null) : null,
        file.common ? h('span', { class: file.own ? 'half-common' : 'half-common only' }, `${file.own ? ' · ' : ''}${file.common}`) : null) : null,
      l.number ? h('b', { class: 'num' }, l.number) : null, h('span', { class: 'half-title' }, l.number ? l.name : label), h('span', { class: 'q' }, l.of));
      const more = i ? [] : [
        button('link', 'Move together', () => keepTogether(link ? false : 'same'), { 'aria-pressed': String(!!link), class: 'tb icon half-link' }),
        button('swap', 'Swap sides', swap),
      ];
      const held = head.contains(document.activeElement) ? [...head.children].indexOf(document.activeElement) : -1;
      head.replaceChildren(pick, ...more, button('close', 'Close this side', () => end(1 - i)));
      if (held >= 0 && head.children[held]) head.children[held].focus({ preventScroll: true });
    });
    sayStill();
    sayRereads();
  }
  const linkRows = () => [
    { title: 'Move together: same place on both sheets', checked: () => !!link && !link.stand, onclick: () => keepTogether(link && !link.stand ? false : 'same') },
    { title: 'Move together: keep them as they are now', checked: () => !!link && link.stand, onclick: () => keepTogether(link && link.stand ? false : 'stand') },
  ];
  /** The name in a heading: that side in hand, with the list of its sheets. */
  function choose(i) {
    const there = app.ui.panel === 'sheets', was = act(), keyed = heads[i].contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (i !== was && !take(i)) return;
    const done = !there || was === i ? app.ui.togglePanel('sheets') : null;
    if (keyed) Promise.resolve(done).then(() => { if (app.ui.panel === 'sheets') app.ui.intoPanel(true); });          // with the keys one goes on in the list, which is far away for the Tab key
  }
  function dragBar() {
    let held = false;
    const set = to => { at = clamp(to, LEAST, 1 - LEAST); arrange(); keep(); };
    bar.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); held = true; bar.classList.add('held'); try { bar.setPointerCapture(e.pointerId); } catch { /* gone */ } });
    bar.addEventListener('pointermove', e => {
      if (!held) return;
      // As far as the sheets go: the headings and the bar itself are not shared out.
      const r = frame.getBoundingClientRect(), b = bar.getBoundingClientRect(), H = heads[0].offsetHeight;
      set(app.look.tall ? (e.clientY - r.top - H - b.height / 2) / (r.height - 2 * H - b.height) : (e.clientX - r.left - b.width / 2) / (r.width - b.width));
    });
    for (const t of ['pointerup', 'pointercancel']) bar.addEventListener(t, () => { held = false; bar.classList.remove('held'); });
    bar.addEventListener('dblclick', () => set(0.5));
    bar.addEventListener('keydown', e => {
      const by = { ArrowLeft: -0.02, ArrowUp: -0.02, ArrowRight: 0.02, ArrowDown: 0.02 }[e.key];
      if ((!by && e.key !== 'Enter') || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault(); e.stopPropagation();
      set(by ? at + by : 0.5);
    });
  }

  // ---- markups from one to the other ---------------------------------------------------------------
  /** What is picked, once more on the sheet beside, at the same place; where the two move together, at the place that goes with it. That side is in hand then, with the copy picked. */
  async function copyOver() {
    const list = app.picked();
    if (!on() || !list.length) return;
    const why = app.notHere('copy it', 'copy them');
    if (why) return app.ui.toast(why);
    const to = idle(), boxes = list.map(m => app.shapesOf(m).bbox), x0 = Math.min(...boxes.map(b => b.x)), y0 = Math.min(...boxes.map(b => b.y)), x1 = Math.max(...boxes.map(b => b.x + b.w)), y1 = Math.max(...boxes.map(b => b.y + b.h));
    while (to.viewer.turning) { await to.going; if (!on() || to.act || app.picked().map(m => m.id).join() !== list.map(m => m.id).join()) return; }          // that sheet is not there yet: its size and its scale are not known
    const l = link ? linkFrom(act()) : { a: 1, x: 0, y: 0 }, copies = JSON.parse(JSON.stringify(list)), moved = two();
    if (take(app.views.indexOf(to))) putCopies(copies, { x: ((x0 + x1) / 2) * l.a + l.x, y: ((y0 + y1) / 2) * l.a + l.y }, moved);
  }

  // ---- kept for the next start -----------------------------------------------------------------------
  let saving = 0;
  /** `on` is false only when somebody went back to one sheet: a narrow window and a page that Safari closed are no choice. */
  const pref = () => (app.prefs.split = { on: false, at: 0.5, act: 1, together: false, halves: [], ...(app.prefs.split || {}) });
  function keep() {
    clearTimeout(saving);
    saving = setTimeout(() => {
      if (on() && app.views.every(v => v.doc)) Object.assign(pref(), { on: true, at, act: act(), together: link ? (link.stand ? 'stand' : 'same') : false, halves: app.views.map(v => ({ id: v.doc.id, page: v.page })) });
      app.savePrefs();
    }, 300);
  }
  function tell() {
    if (on()) { step = ahead(); photosIn(); paint(); } else if (app.prefs.split) app.prefs.split.on = false;
    keep();
    app.emit('split');
  }
  let bringing = false;
  /** After the start, or when a window that was as narrow as a phone is wide again: the other half as it was. */
  async function restore() {
    const { on: wanted, act: held, together, halves, at: where } = pref();
    if (!wanted || !halves[1 - held] || on() || bringing || !app.doc || app.look.phone) return;
    // The other drawing came into view while there was room for one only, or was taken as the page went: that side is the one in hand.
    const mine = halves[1 - held].id === app.doc.id && halves[held].id !== app.doc.id ? 1 - held : held, was = halves[1 - mine];
    bringing = true;
    try {
      if (was.id !== app.doc.id && !(app.prefs.tabs || []).includes(was.id)) { app.prefs.split.on = false; return app.savePrefs(); }          // its tab was closed: its side with it
      if (was.id !== app.doc.id && (!(await store.getDoc(was.id).catch(() => null)) || (await app.windows.own(was.id, { ask: false })) !== true)) { app.prefs.split.on = false; return app.savePrefs(); }
      at = clamp(Number(where) || 0.5, LEAST, 1 - LEAST);
      first = mine === 1;
      if (was.id === app.doc.id) await bring(app.doc, was.page); else await app.openStored(was.id, { over: true, stay: true });
      if (!on()) return;
      if (app.doc.id === was.id && was.page !== app.doc.pageIndex) await app.goPage(was.page);
      take(mine, { now: true });
      if (together === 'same') keepTogether('same');
    } finally { first = false; bringing = false; }
  }
  /** The last drawing is up. If the page was closed for taking too much, nothing that may be heavy starts by itself (alive.js): it is asked. */
  async function begin(crashed) {
    if (!app.prefs.split || !app.prefs.split.on || !app.doc) return;          // nothing is noted for somebody who never had two
    if (!crashed) return void (await restore());
    if (app.look.phone) return;
    asking = true;
    const n = await app.ui.choose('Two sheets again?', `Redline stopped while two sheets were open. They may be too much for this ${app.look.pc ? 'PC' : 'iPad'} together.`, ['One sheet', 'Two sheets again']);
    asking = false;
    if (n === 1) await restore(); else if (n === 0) { app.prefs.split.on = false; app.savePrefs(); }
  }
  let asking = false;

  // ---- what the rest of the app tells or asks ---------------------------------------------------------
  app.on('page', page => {
    if (seen.doc !== app.doc) seen = { doc: app.doc, now: page, before: -1 }; else if (page !== seen.now) seen = { doc: app.doc, now: page, before: seen.now };
    if (!on() || taking) return;
    turnToo(page);
    tidy();
    if (fresh) { fresh = false; tell(); } else { paint(); keep(); }
  });
  for (const e of ['sheets', 'state', 'tabs']) app.on(e, paint);
  app.on('change', () => { if (on()) photosIn(); });
  app.on('look', () => {
    if (app.look.phone) {
      if (!on()) return;
      clearTimeout(saving);
      const was = { on: true, at, act: act(), together: link ? (link.stand ? 'stand' : 'same') : false, halves: app.views.map(v => ({ id: v.doc.id, page: v.page })) };
      end();
      Object.assign(pref(), was);
    } else if (on()) { arrange(); paint(); } else if (app.prefs.split && app.prefs.split.on && !asking) restore();
  });

  app.split = {
    ready: true, get title() { return app.look.tall ? 'Two sheets' : 'Two sheets side by side'; },          // one is above the other where the window is upright
    beside, take: i => take(i), swap, end: () => end(), copyOver, keepTogether, close: i => end(1 - i),
    get on() { return on(); }, get act() { return act(); }, get together() { return link ? (link.stand ? 'stand' : 'same') : false; },
    /** The half that is not in hand, or null. */
    get other() { const v = on() && idle(); return v ? { doc: v.doc, page: v.sheet, viewer: v.viewer } : null; },
    holds: id => on() && idle().id === id,
    to: (doc, why = '') => (!!app.doc && (doc.id === app.doc.id || (on() && idle().id === doc.id && take(1 - act())))) || (why && app.ui.toast(`Go back to ${doc.name} ${why}`), false),
    docOf: pdf => (on() && idle().doc && idle().doc.pdf === pdf ? idle().doc : null),
    at(x, y) { const t = on() && document.elementFromPoint(x, y); if (t && (other.contains(t) || heads[1 - act()].contains(t))) take(1 - act()); },

    // For main.js.
    hooks, open: ready, part, begin, shutSheets, takeOver: () => take(1 - act(), { now: true }),
    /** This one, which is not in hand, was moved. */
    moved(v) { if (on() && byGlass && v === idle()) { lastMove = performance.now(); follow(act()); } },
    /** The sheet asked for in the half that is not in hand is there. */
    turned() { step = ahead(); tidy(); paint(); keep(); app.emit('split'); },
  };
}

/** The rows of the menus and what a right-click or a held finger offers, where the frame has not got them already. After the interface has been built. */
export function initSplitMenus(app) {
  const { split } = app, there = () => split.on;
  const row = (menuOrder, title, onclick, more = {}) => app.ui.addMore('drawing', { only: 'pc', title, menu: 'view', part: 3, menuOrder, there, onclick, ...more });
  const linkRows = () => [['Move together: same place on both sheets', 'same'], ['Move together: keep them as they are now', 'stand']].map(([title, kind]) => ({ title, checked: () => split.together === kind, onclick: () => split.keepTogether(split.together === kind ? false : kind) }));
  row(6, 'Go to the other side', () => split.take(1 - split.act), { key: 'Ctrl+1' });
  row(7, 'Swap sides', () => split.swap(), { icon: 'swap' });
  row(8, 'Move together', null, { icon: 'link', checked: () => !!split.together, sub: linkRows });
  app.ui.addMore('drawing', { only: 'pc', title: 'Copy to the other side', icon: 'carry', menu: 'edit', part: 2, menuOrder: 25, there, when: () => app.picked().length > 0, onclick: () => split.copyOver() });
  app.on('props', ({ m, actions, act }) => { if (split.on && (m || app.picked().length)) actions.push(act('carry', 'Copy to the other side', () => split.copyOver())); });
}
