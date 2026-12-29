// The one pop-up list (#menu): what a right-click or holding a finger brings up, and what drops down from a word or a button.
//   app.menu.open(rows, { x, y } | element, { beside, first })    app.menu.close()    app.menu.attach(element, e => rows | null)
// A row is '-' (a rule) or { title, icon, key, n, onclick, checked, off, sub, tip }: `checked` puts a tick in front (or room for one,
// if false), `off` greys it, `sub` gives the rows of a list of its own, `key` is the key that does the same (PC), `n` a number: how many
// there are of it. title, checked and off may be functions.
// `beside` is for a word in a line of menus: beside(1) and beside(-1) open the next one and the one before. `first`: the cursor
// goes to the first row at once. It does as well where the button was pressed with a key.
import { icon } from './icons.js';
import { comboOf } from './keys.js';

const HOLD = 500, STILL = 8;            // a finger held this long, moving less than this many pixels
const EDGE = 8;                         // kept free between a list and the edge of the window
const LINGER = 280;                     // the way to a list at the side leads over other rows: it stays open for this long
const value = v => (typeof v === 'function' ? v() : v);

export function initMenu(app) {
  const { h } = app.ui, root = document.getElementById('menu');
  let lists = [];                       // the list that is open, then the ones opened from its rows: [{ el, from }]
  let before = null;                    // what had the cursor when it opened
  let from = null, side = null;         // the button it dropped down from, and what opens the one beside it
  let soon = 0;                         // with a mouse: the change of list that is coming

  // ---- drawing --------------------------------------------------------------
  /** Rules only between rows: not first, not last, not two in a row, whatever was left out. */
  function tidy(rows) {
    const out = [];
    for (const r of rows || []) if (r && (r !== '-' || (out.length && out[out.length - 1] !== '-'))) out.push(r);
    if (out[out.length - 1] === '-') out.pop();
    return out;
  }
  /**
   * The keys went on, and the list with them: the row that comes to lie under a mouse nobody moves does not take over from the one the
   * keys are on. `lies`: true once a key was pressed, then where the mouse lies, until it is moved.
   */
  let lies = null;
  function rests({ clientX: x, clientY: y }) {
    if (lies === true) lies = [x, y];
    if (lies && (lies[0] !== x || lies[1] !== y)) lies = null;
    return !!lies;
  }
  function makeList(rows, name) {
    const ticks = rows.some(r => r !== '-' && r.checked !== undefined), pics = rows.some(r => r !== '-' && r.icon);          // no room for what no row has
    const el = h('div', { class: ticks ? 'menu-rows ticks' : 'menu-rows', role: 'menu', tabindex: '-1', 'aria-label': name });
    el.addEventListener('pointerenter', () => clearTimeout(soon));
    el.addEventListener('scroll', () => ends(el), { passive: true });
    for (const r of rows) {
      if (r === '-') { el.append(h('div', { class: 'menu-rule', role: 'separator' })); continue; }
      const off = !!value(r.off), on = r.checked === undefined ? null : !!value(r.checked);
      const b = h('button', {
        class: 'menu-row', type: 'button', tabindex: '-1', role: on === null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': on === null ? null : String(on),
        'aria-disabled': off ? 'true' : null, 'aria-haspopup': r.sub ? 'menu' : null, 'aria-expanded': r.sub ? 'false' : null, title: r.tip || null, onclick: () => take(b, r, off),
      }, ticks ? h('span', { class: 'menu-tick', html: on ? icon('check', 16) : '' }) : null,
      pics ? h('span', { class: 'menu-pic', html: r.icon ? icon(r.icon, 16) : '' }) : null, h('span', { class: 'menu-title' }, value(r.title)),
      r.key ? h('span', { class: 'menu-key' }, r.key) : r.n !== undefined ? h('span', { class: 'menu-key menu-n' }, String(r.n)) : null, r.sub ? h('span', { class: 'menu-more', html: icon('next', 14) }) : null);
      // With a mouse the row under it is the one the keys go on from, and its own list opens by itself.
      const over = () => {
        b.focus({ preventScroll: true });
        const open = lists[lists.findIndex(l => l.el === el) + 1], go = () => { if (!b.isConnected) return; if (r.sub && !off) unfold(b, r); else keepOnly(el); };
        clearTimeout(soon);
        if (!open) go(); else if (open.from !== b) soon = setTimeout(go, LINGER);
      };
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !rests(e)) over(); });
      b.addEventListener('pointermove', e => { if (lies && e.pointerType === 'mouse' && !rests(e)) over(); });
      b.unfold = r.sub && !off ? () => unfold(b, r) : null;
      el.append(b);
    }
    return el;
  }
  /**
   * 'beside' a row, 'below' (or above) the button it drops down from, or 'at' a point: wherever it is all in the window. What
   * drops down never covers its button: where it is too long for either side it scrolls.
   */
  /** Does it go on at the head, at the foot? A list that is cut off between two rows looks as if that were all of it. */
  function ends(el) { el.classList.toggle('up', el.scrollTop > 1); el.classList.toggle('down', el.scrollTop + el.clientHeight < el.scrollHeight - 1); }
  function place(el, box, how) {
    const W = window.innerWidth, H = window.innerHeight, beside = how === 'beside';
    el.style.maxHeight = `${how === 'below' ? Math.max(H - EDGE - box.bottom, box.top - EDGE) : H - 2 * EDGE}px`;
    const w = el.offsetWidth, tall = el.offsetHeight;
    let x = beside ? box.right - 3 : box.left, y = beside ? box.top - 5 : box.bottom;
    if (x + w > W - EDGE) x = beside ? box.left - w + 3 : box.right - w;
    if (beside && x < EDGE) { x = box.left + 24; y = box.bottom - 2; }                 // no room on either side: on top, a little in
    if (!beside && y + tall > H - EDGE && box.top - tall >= EDGE) y = box.top - tall;
    el.style.left = `${Math.round(Math.max(EDGE, Math.min(W - w - EDGE, x)))}px`;
    el.style.top = `${Math.round(Math.max(EDGE, Math.min(H - tall - EDGE, y)))}px`;
    ends(el);
  }

  // ---- opening and closing ----------------------------------------------------
  function open(rows, at, { beside = null, first = false } = {}) {
    const was = lists.length ? before : null;               // one after another: the cursor goes back to where it was before the first
    close();
    const list = tidy(rows);
    if (!list.length) return;
    app.ui.closePop();
    const byElement = at instanceof Element, box = byElement ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
    const keyed = byElement && at === document.activeElement && at.matches(':focus-visible');
    before = first && byElement ? at : was || document.activeElement;
    from = byElement && at.hasAttribute('aria-haspopup') ? at : null;
    side = beside;
    if (from) from.setAttribute('aria-expanded', 'true');
    const el = makeList(list, (byElement && (at.getAttribute('aria-label') || at.textContent.trim())) || 'Menu');
    root.append(el);
    root.hidden = false;
    lists = [{ el, from: null }];
    place(el, box, byElement ? 'below' : 'at');
    ((first || keyed) && rowsOf(el)[0] || el).focus({ preventScroll: true });
  }
  function close({ back = false } = {}) {
    if (!lists.length) return;
    const had = root.contains(document.activeElement), to = before;
    clearTimeout(soon);
    if (from) from.setAttribute('aria-expanded', 'false');
    lists = []; before = from = side = null;
    root.hidden = true; root.textContent = '';
    lies = null;
    if (back && had && to && to.isConnected && to !== document.body) to.focus({ preventScroll: true });
  }
  /** Close the lists that were opened from the rows of this one. */
  function keepOnly(el) {
    const i = lists.findIndex(l => l.el === el);
    if (i < 0) return;
    for (const l of lists.splice(i + 1)) { l.from.setAttribute('aria-expanded', 'false'); l.el.remove(); }
  }
  function unfold(b, r) {
    if (lists.some(l => l.from === b)) return;
    keepOnly(b.parentNode);
    const rows = tidy(r.sub());
    if (!rows.length) return;
    const el = makeList(rows, value(r.title));
    root.append(el);
    lists.push({ el, from: b });
    b.setAttribute('aria-expanded', 'true');
    place(el, b.getBoundingClientRect(), 'beside');
  }
  let keyed = false;                    // the row is taken with Enter or the space bar
  function take(b, r, off) {
    if (off) return;
    if (r.sub) return unfold(b, r);
    // Chosen from the line of menus, one goes on with the drawing: the cursor on a word there would take the arrow keys.
    close({ back: !side });
    const byKey = keyed, was = app.ui.panel, done = r.onclick && r.onclick();
    // A panel that was opened with the keys is gone on in with the keys: Tab leads to what is in it, Esc back to the drawing.
    if (byKey && r.onclick) Promise.resolve(done).then(() => { if (app.ui.panel !== was) app.ui.intoPanel(); });
  }

  // ---- keys -------------------------------------------------------------------
  const rowsOf = el => [...el.querySelectorAll('.menu-row:not([aria-disabled])')];
  app.keys.onEsc(10, () => {
    if (!lists.length) return false;
    const last = lists[lists.length - 1];
    if (lists.length > 1) { last.from.focus({ preventScroll: true }); keepOnly(lists[lists.length - 2].el); } else close({ back: true });
    return true;
  });
  window.addEventListener('keydown', e => {
    if (!lists.length || e.key === 'Escape') return;            // Esc goes on to keys.js, which asks above
    e.stopPropagation();                                       // whatever it is, it is not for the drawing
    eat = false;
    const active = document.activeElement, b = active && active.closest && root.contains(active) ? active.closest('.menu-row') : null;
    const { el, from: row } = lists.find(l => b && l.el === b.parentNode) || lists[lists.length - 1], rows = rowsOf(el), i = rows.indexOf(b);
    const go = to => { if (to) { lies = true; to.focus(); } };
    if (e.key === 'ArrowDown') go(rows[(i + 1) % rows.length]);
    else if (e.key === 'ArrowUp') go(rows[i < 0 ? rows.length - 1 : (i - 1 + rows.length) % rows.length]);
    else if (e.key === 'Home') go(rows[0]);
    else if (e.key === 'End') go(rows[rows.length - 1]);
    else if (e.key === 'ArrowRight') { if (b && b.unfold) { b.unfold(); go(rowsOf(lists[lists.length - 1].el)[0]); } else if (side) side(1); }
    else if (e.key === 'ArrowLeft') { if (row) { keepOnly(row.parentNode); go(row); } else if (side) side(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { if (b && b.unfold) { b.unfold(); go(rowsOf(lists[lists.length - 1].el)[0]); } else if (b) { keyed = true; try { b.click(); } finally { keyed = false; } } }
    else if (e.key === 'Tab') close({ back: true });
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // A letter goes to the next row that starts with it.
      const k = e.key.toLowerCase(), after = [...rows.slice(i + 1), ...rows.slice(0, i + 1)];
      go(after.find(r => r.querySelector('.menu-title').textContent.trim().toLowerCase().startsWith(k)));
    } else if (!app.keys.does(comboOf(e))) return;             // a key of Redline's waits until the menu has gone, and the browser is not to take it for one of its own
    e.preventDefault();
  }, true);

  // ---- right-click, and holding a finger still -----------------------------------
  const attached = [];                  // [{ element, rows }]
  let hold = null;                      // a finger that is down and has not moved: { id, x, y, timer }
  let eat = false, eaten = 0;           // the click that comes after a hold is not a press on what lies there, be it a row that has come up under the finger
  const typing = t => !!(t.closest && t.closest('input, textarea, select'));
  /** Those asked about a press here, the one closest to it first. */
  const asked = t => attached.filter(a => a.element.contains(t)).sort((a, b) => (a.element.contains(b.element) ? 1 : -1));
  /** Open what the element that was pressed has to offer. False if nobody has anything. */
  function ask(e, held) {
    for (const a of asked(e.target)) {
      const rows = tidy(a.rows(e));
      if (!rows.length) continue;
      if (held && app.el.stage.contains(e.target)) app.tools.abort();           // the finger was about to move the page, or the markup
      open(rows, { x: e.clientX, y: e.clientY });
      return true;
    }
    return false;
  }
  const letGo = () => { if (hold) clearTimeout(hold.timer); hold = null; };
  /** One element has one answer: a later one takes its place. */
  function attach(element, rows) { const old = attached.find(a => a.element === element); if (old) old.rows = rows; else attached.push({ element, rows }); }

  window.addEventListener('pointerdown', e => {
    eat = false; clearTimeout(eaten);
    letGo();                            // a second finger: that is a pinch, not a hold
    if (lists.length && !root.contains(e.target)) {
      const again = from && from.contains(e.target);
      close();
      if (again) { eat = true; return; }                       // the button it dropped down from puts it away again: its click is not to open it anew
      // A press beside the menu only puts it away. On the drawing it would leave a markup, or let go of what is picked.
      if (app.el.stage.contains(e.target) || (e.target.closest && e.target.closest('#other'))) { e.stopPropagation(); e.preventDefault(); }          // nor take the other half in hand
    }
    if (e.pointerType === 'mouse' || !e.isPrimary || typing(e.target) || !asked(e.target).length) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(() => { hold = null; eat = ask(e, true); }, HOLD) };
  }, true);
  window.addEventListener('pointermove', e => { if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) >= STILL) letGo(); }, true);
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, e => {
    if (hold && e.pointerId === hold.id) letGo();
    if (eat) eaten = setTimeout(() => { eat = false; }, 400);               // not every device sends one: the next is meant
  }, true);
  window.addEventListener('click', e => { if (eat) { e.stopPropagation(); e.preventDefault(); } eat = false; }, true);
  window.addEventListener('contextmenu', e => {
    if (root.contains(e.target)) return e.preventDefault();
    if (typing(e.target) || !asked(e.target).length) return;
    // Android sends this for a held finger as well; that one is handled above.
    if (e.pointerType === 'touch' || e.pointerType === 'pen' && lists.length) return e.preventDefault();
    if (ask(e, false)) e.preventDefault();
  });
  window.addEventListener('resize', () => close());
  window.addEventListener('blur', () => close());                                       // another window: it does not wait there half done
  window.addEventListener('wheel', e => { if (lists.length && !root.contains(e.target)) close(); }, { capture: true, passive: true });    // the sheet would move away under it
  app.on('doc', () => close());
  app.on('close', () => close());

  app.menu = { open, close: () => close(), attach, get isOpen() { return lists.length > 0; }, get from() { return from; } };
}
