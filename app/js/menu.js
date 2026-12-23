// The one pop-up list (#menu): what a right-click or holding a finger brings up, and what drops down from a word or a button.
//   app.menu.open(rows, { x, y } | element)    app.menu.close()    app.menu.attach(element, e => rows | null)
// A row is '-' (a rule) or { title, icon, key, onclick, checked, off, sub }: `checked` puts a tick in front (or room for one, if
// false), `off` greys it, `sub` gives the rows of a list of its own. title, checked and off may be functions.
import { icon } from './icons.js';

const HOLD = 500, STILL = 8;            // a finger held this long, moving less than this many pixels
const EDGE = 8;                         // kept free between a list and the edge of the window
const value = v => (typeof v === 'function' ? v() : v);

export function initMenu(app) {
  const { h } = app.ui, root = document.getElementById('menu');
  let lists = [];                       // the list that is open, then the ones opened from its rows: [{ el, from }]
  let before = null;                    // what had the cursor when it opened

  // ---- drawing --------------------------------------------------------------
  /** Rules only between rows: not first, not last, not two in a row, whatever was left out. */
  function tidy(rows) {
    const out = [];
    for (const r of rows || []) if (r && (r !== '-' || (out.length && out[out.length - 1] !== '-'))) out.push(r);
    if (out[out.length - 1] === '-') out.pop();
    return out;
  }
  function makeList(rows, name) {
    const ticks = rows.some(r => r !== '-' && r.checked !== undefined);
    const el = h('div', { class: ticks ? 'menu-rows ticks' : 'menu-rows', role: 'menu', tabindex: '-1', 'aria-label': name });
    for (const r of rows) {
      if (r === '-') { el.append(h('div', { class: 'menu-rule', role: 'separator' })); continue; }
      const off = !!value(r.off), on = r.checked === undefined ? null : !!value(r.checked);
      const b = h('button', {
        class: 'menu-row', type: 'button', tabindex: '-1', role: on === null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': on === null ? null : String(on),
        'aria-disabled': off ? 'true' : null, 'aria-haspopup': r.sub ? 'menu' : null, 'aria-expanded': r.sub ? 'false' : null, onclick: () => take(b, r, off),
      }, ticks ? h('span', { class: 'menu-tick', html: on ? icon('check', 16) : '' }) : null,
      h('span', { class: 'menu-pic', html: r.icon ? icon(r.icon, 18) : '' }), h('span', { class: 'menu-title' }, value(r.title)),
      r.key ? h('span', { class: 'menu-key' }, r.key) : null, r.sub ? h('span', { class: 'menu-more', html: icon('next', 14) }) : null);
      // With a mouse the row under it is the one the keys go on from, and its own list opens by itself.
      b.addEventListener('pointerenter', e => {
        if (e.pointerType !== 'mouse') return;
        b.focus({ preventScroll: true });
        if (r.sub && !off) unfold(b, r); else keepOnly(el);
      });
      b.unfold = r.sub && !off ? () => unfold(b, r) : null;
      el.append(b);
    }
    return el;
  }
  /** Beside a row, or below (or above) what it belongs to: wherever it is all in the window. */
  function place(el, box, beside) {
    const W = window.innerWidth, H = window.innerHeight;
    el.style.maxHeight = `${H - 2 * EDGE}px`;
    const w = el.offsetWidth, tall = el.offsetHeight;
    let x = beside ? box.right - 3 : box.left, y = beside ? box.top - 5 : box.bottom;
    if (x + w > W - EDGE) x = beside ? box.left - w + 3 : box.right - w;
    if (beside && x < EDGE) { x = box.left + 24; y = box.bottom - 2; }                 // no room on either side: on top, a little in
    if (!beside && y + tall > H - EDGE && box.top - tall >= EDGE) y = box.top - tall;
    el.style.left = `${Math.round(Math.max(EDGE, Math.min(W - w - EDGE, x)))}px`;
    el.style.top = `${Math.round(Math.max(EDGE, Math.min(H - tall - EDGE, y)))}px`;
  }

  // ---- opening and closing ----------------------------------------------------
  function open(rows, at) {
    close();
    const list = tidy(rows);
    if (!list.length) return;
    app.ui.closePop();
    before = document.activeElement;
    const byElement = at instanceof Element, box = byElement ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
    const el = makeList(list, (byElement && at.getAttribute('aria-label')) || 'Menu');
    root.append(el);
    root.hidden = false;
    lists = [{ el, from: null }];
    place(el, box, false);
    el.focus({ preventScroll: true });
  }
  function close({ back = false } = {}) {
    if (!lists.length) return;
    const had = root.contains(document.activeElement);
    lists = [];
    root.hidden = true; root.textContent = '';
    if (back && had && before && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
    before = null;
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
    place(el, b.getBoundingClientRect(), true);
  }
  function take(b, r, off) {
    if (off) return;
    if (r.sub) return unfold(b, r);
    close({ back: true });
    if (r.onclick) r.onclick();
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
    const active = document.activeElement, b = active && active.closest && root.contains(active) ? active.closest('.menu-row') : null;
    const { el, from } = lists.find(l => b && l.el === b.parentNode) || lists[lists.length - 1], rows = rowsOf(el), i = rows.indexOf(b);
    const go = to => { if (to) to.focus(); };
    if (e.key === 'ArrowDown') go(rows[(i + 1) % rows.length]);
    else if (e.key === 'ArrowUp') go(rows[i < 0 ? rows.length - 1 : (i - 1 + rows.length) % rows.length]);
    else if (e.key === 'Home') go(rows[0]);
    else if (e.key === 'End') go(rows[rows.length - 1]);
    else if (e.key === 'ArrowRight') { if (b && b.unfold) { b.unfold(); go(rowsOf(lists[lists.length - 1].el)[0]); } }
    else if (e.key === 'ArrowLeft') { if (from) { keepOnly(from.parentNode); go(from); } }
    else if (e.key === 'Enter' || e.key === ' ') { if (b && b.unfold) { b.unfold(); go(rowsOf(lists[lists.length - 1].el)[0]); } else if (b) b.click(); }
    else if (e.key === 'Tab') close({ back: true });
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // A letter goes to the next row that starts with it.
      const k = e.key.toLowerCase(), after = [...rows.slice(i + 1), ...rows.slice(0, i + 1)];
      go(after.find(r => r.querySelector('.menu-title').textContent.trim().toLowerCase().startsWith(k)));
    } else return;
    e.preventDefault();
  }, true);

  // ---- right-click, and holding a finger still -----------------------------------
  const attached = [];                  // [{ element, rows }]
  let hold = null;                      // a finger that is down and has not moved: { id, x, y, timer }
  let eat = false;                      // the click that comes after a hold is not a press on what lies there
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
  function attach(element, rows) { attached.push({ element, rows }); }

  window.addEventListener('pointerdown', e => {
    eat = false;
    letGo();                            // a second finger: that is a pinch, not a hold
    if (lists.length && !root.contains(e.target)) {
      close();
      // A press beside the menu only puts it away. On the drawing it would leave a markup, or let go of what is picked.
      if (app.el.stage.contains(e.target)) { e.stopPropagation(); e.preventDefault(); }
    }
    if (e.pointerType === 'mouse' || !e.isPrimary || typing(e.target) || !asked(e.target).length) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(() => { hold = null; eat = ask(e, true); }, HOLD) };
  }, true);
  window.addEventListener('pointermove', e => { if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) >= STILL) letGo(); }, true);
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, e => { if (hold && e.pointerId === hold.id) letGo(); }, true);
  window.addEventListener('click', e => { if (eat && !root.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } eat = false; }, true);
  window.addEventListener('contextmenu', e => {
    if (root.contains(e.target)) return e.preventDefault();
    if (typing(e.target) || !asked(e.target).length) return;
    // Android sends this for a held finger as well; that one is handled above.
    if (e.pointerType === 'touch' || e.pointerType === 'pen' && lists.length) return e.preventDefault();
    if (ask(e, false)) e.preventDefault();
  });
  window.addEventListener('resize', () => close());
  app.on('doc', () => close());
  app.on('close', () => close());

  app.menu = { open, close: () => close(), attach, get isOpen() { return lists.length > 0; } };
}
