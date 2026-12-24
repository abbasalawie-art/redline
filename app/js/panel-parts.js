// What several panels are made of: the buttons in their heading, the field to search with, a part that folds out, and going
// through a list with the arrow keys.
import { icon } from './icons.js';

/** Put buttons into the heading of the box or panel that `inside` stands in, before the cross. They are there until it is opened anew. */
export function headTools(inside, ...buttons) {
  const card = inside.closest('.sheet-card'), cross = card && card.querySelector('.sheet-head > [aria-label="Close"]');
  if (cross) cross.before(...buttons.filter(Boolean));
}

/** A button for the heading: a picture, and what it does as its name. */
export function headButton(h, pic, name, onclick, more = {}) {
  return h('button', { class: 'tb icon', 'aria-label': name, title: name, html: icon(pic), onclick, ...more });
}

/** The field to search with: a magnifying glass in front, and what stands beside the field after it. */
export const findField = (h, input, ...beside) => h('div', { class: 'find-row' }, h('div', { class: 'find-in', html: icon('search') }, input), beside);

/**
 * Up, Down, Home and End go through the buttons of a list, Left and Right too where they stand side by side. True if the key was for that.
 * Only what can be seen counts: those a search has left out are passed over.
 */
export function walk(e, items) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
  const here = document.activeElement, i = items.indexOf(here);
  if (i < 0) return false;
  const at = items.map(x => x.getBoundingClientRect()), me = at[i];
  // The nearest one in that direction: in a list the next, in a grid the one above or below.
  const next = dir => {
    let best = -1, far = Infinity;
    at.forEach((r, k) => {
      const down = (r.top - me.top) * dir;
      if (k === i || !r.width || down < 2) return;
      const d = down + Math.abs(r.left - me.left) / 4;
      if (d < far) { far = d; best = k; }
    });
    return best;
  };
  const seen = items.map((_, k) => k).filter(k => at[k].width);
  const to = { ArrowDown: () => next(1), ArrowUp: () => next(-1), ArrowRight: () => seen[seen.indexOf(i) + 1], ArrowLeft: () => seen[seen.indexOf(i) - 1], Home: () => seen[0], End: () => seen[seen.length - 1] }[e.key];
  if (!to) return false;
  const k = to();
  e.preventDefault(); e.stopPropagation();
  if (k >= 0 && items[k]) { items[k].focus({ preventScroll: true }); items[k].scrollIntoView({ block: 'nearest' }); }
  return true;
}

/** Run something at most once a frame, however often it is asked for. */
export function onceAFrame(fn) {
  let asked = 0;
  return () => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; fn(); }); };
}

/**
 * Draw a part of the window anew, but never while a button in it is being pressed: it would be gone before it is let go, and the press
 * with it. `boxes`: the part itself, and what else a press may be in that must not be lost, #pop for one. The draw then waits until the
 * press is over, or has turned out to be none, and of several only the last is done. A button whose list is open stays as well: pressed
 * again it puts the list away, and the cursor comes back to it.
 */
export function unlessPressed(boxes, draw) {
  if ((pressed && boxes.some(b => b.contains(pressed))) || (!menu.hidden && boxes.some(b => b.querySelector('[aria-haspopup="menu"][aria-expanded="true"]')))) return void due.set(boxes[0], [boxes, draw]);
  due.delete(boxes[0]);
  draw();
}
const page = globalThis.document, menu = page && page.getElementById('menu');          // the tests in Node have neither
const due = new Map();                  // the part → [boxes, how it is drawn]
let pressed = null, byKey = false, soon = 0;
function letGo() {
  clearTimeout(soon); soon = 0; pressed = null;
  const all = [...due.values()];
  due.clear();
  for (const [boxes, draw] of all) unlessPressed(boxes, draw);
}
const letGoIn = ms => { clearTimeout(soon); soon = setTimeout(letGo, ms); };
const goesDown = (what, key = false) => { clearTimeout(soon); soon = 0; pressed = what; byKey = key; if (!what && due.size) letGoIn(0); };
const under = (e, what = 'button, a, label, input, select, textarea') => (e.target.closest ? e.target.closest(what) : null);
const on = (type, fn) => { if (page) window.addEventListener(type, fn, true); };
// What the press does comes with the click, and the cursor leaves the field that was typed in before that: after a mouse within the
// same breath, after a finger or a pencil a moment later, when the browser makes up a press of the mouse for them.
on('pointerdown', e => { if (!e.button) goesDown(under(e)); });
on('mousedown', e => { if (!e.button) goesDown(under(e)); });
on('pointerup', e => { if (pressed) letGoIn(e.pointerType === 'mouse' ? 0 : 400); });
on('mouseup', () => { if (pressed) letGoIn(0); });
on('pointercancel', () => { if (pressed) letGo(); });
on('pointermove', e => { if (pressed && !byKey && !soon && e.pointerType === 'mouse' && !e.buttons) letGoIn(0); });          // let go outside the window
on('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { if (under(e, 'button')) goesDown(under(e, 'button'), true); } });
on('keyup', () => { if (pressed && byKey) letGoIn(0); });
on('click', () => { if (pressed || due.size) { pressed = null; letGoIn(0); } });          // from here on it draws as ever
on('blur', e => { if (e.target === window && pressed) letGo(); });
if (menu) new MutationObserver(() => { if (menu.hidden && !pressed && due.size) letGo(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });

/** "3 markups", "1 markup". */
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "24 Dec 2026", as dates are written on this device; nothing if it is not one. With `time` also the hour. */
export function dayOf(at, time = false) {
  const d = new Date(at ?? NaN), day = { day: 'numeric', month: 'short', year: 'numeric' };
  if (Number.isNaN(d.getTime())) return '';
  return time ? d.toLocaleString(undefined, { ...day, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, day);
}
