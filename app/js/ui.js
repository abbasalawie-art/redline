// Puts the parts around the drawing together, and holds what all of them use: boxes, small pop-ups, messages, the lines of
// More. Which region stands where is for layout.js and css/frame.css; each part draws one of them: the tools (rail.js), the
// properties (props.js, and the panel with the rest of them propspanel.js), the boxes (dialogs.js), the start page (home.js), the
// Sheets panel (pagessheet.js). They find what is here in app.ui, and add their own functions to it.
import { icon } from './icons.js';
import { PROMPT } from './tooldefs.js';
import { initRail } from './rail.js';
import { initProps } from './props.js';
import { initPropsPanel } from './propspanel.js';
import { initDialogs } from './dialogs.js';
import { initHome } from './home.js';
import { initPagesSheet } from './pagessheet.js';
import { initTheme } from './theme.js';

export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid);
  return e;
}

export function initUI(app) {
  const $ = id => document.getElementById(id);
  const pop = $('pop'), sheet = $('sheet');
  for (const s of document.querySelectorAll('[data-icon]')) s.outerHTML = icon(s.dataset.icon);

  // ---- messages -----------------------------------------------------------
  let toastTimer = 0, over = null;          // `over`: told once that the message has gone
  /** `act`: a button in it, { label, go } (0.7 calls it `run`), and `gone()` for when it can no longer be pressed. The stage under it gets nothing of the press. */
  function toast(msg, act = null) {
    const t = $('toast'), away = () => { t.hidden = true; boxChanges.disconnect(); const f = over; over = null; if (f) f(); };
    away();
    t.textContent = msg; t.hidden = false;
    // What the button does may have something to say itself: that is another message, and stays.
    if (act) { const b = h('button', { onpointerdown: e => e.stopPropagation(), onclick: () => { (act.go || act.run)(); if (b.isConnected) away(); } }, act.label); t.append(b); over = act.gone || null; }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(away, act ? 6000 : 2600);
    boxChanges.observe(sheet, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    overFoot();
  }
  // A box on the phone goes down to the edge, and a tall one elsewhere nearly so: its buttons are where a message comes up. The message stands above the lowest
  // row of them, and above whatever else of a button would be under it. If the box has no such place it stands over the box, and over one that is as high as the window above the lowest row only. The box may change, come or go while the message is there.
  function overFoot() {
    const t = $('toast');
    if (t.hidden) return;
    t.style.removeProperty('--over-foot');
    if (!boxOpen()) return;
    const m = t.getBoundingClientRect(), v = sheet.querySelector('.sheet-body').getBoundingClientRect(), gap = 8, end = Math.min(m.bottom, v.bottom - gap);
    if (m.top >= v.bottom && !sheet.classList.contains('keyboard')) return;          // below the box
    const rows = [...sheet.querySelectorAll('.sheet-body :is(.btn, .link)')].map(b => b.getBoundingClientRect()).filter(b => b.width && b.bottom > v.top && b.top < v.bottom).sort((a, b) => b.bottom - a.bottom);
    let bottom = end, foot = end;
    for (const b of rows) {
      const lowest = b.bottom > rows[0].top;
      if (b.top >= bottom + gap || b.bottom <= bottom - m.height - gap || !(lowest || (b.left < m.right && b.right > m.left))) continue;
      bottom = b.top - gap;
      if (lowest) foot = bottom;
    }
    const over = shown.card.getBoundingClientRect().top - gap;
    if (bottom - m.height < v.top) bottom = over - m.height > 60 ? over : foot;          // 60: under the top line of the phone
    t.style.setProperty('--over-foot', `${Math.round(parseFloat(getComputedStyle(t).bottom) + m.bottom - bottom)}px`);
  }
  const boxChanges = new MutationObserver(overFoot);
  sheet.addEventListener('scroll', overFoot, { capture: true, passive: true });

  // The prompt: the next step, never the last one. With nothing to say it is the first step of the tool in hand.
  let said = '';
  function firstPrompt() {
    const t = app.tool, p = (t === 'cloud' && PROMPT[`cloud:${app.optionsOf('cloud').shape}`]) || (t === 'pin' && app.optionsOf('pin').stay === false && PROMPT['pin:once']) || PROMPT[t];
    // On a phone the drawing needs the room, and Select explains itself.
    return !p || (t === 'select' && app.look.phone) ? '' : app.look.pc ? p.click : p.tap;
  }
  function paintHint() {
    const e = $('hint'), text = app.doc ? said || firstPrompt() : '';
    if (e.textContent !== text) e.textContent = text;
    e.hidden = !text;
  }
  /** Say what comes next. With null: go back to the first prompt of the tool in hand. */
  function hint(msg) { said = msg || ''; paintHint(); }
  function busy(msg) { $('busy').hidden = !msg; $('busy-text').textContent = msg || ''; }

  // Shown while a shape is being tapped out corner by corner.
  const polybar = h('div', { id: 'polybar', class: 'stage-ui', hidden: true },
    h('button', { class: 'btn', onclick: () => app.tools.polyUndo() }, 'Undo point'),
    h('button', { class: 'btn primary', onclick: () => app.tools.polyDone() }, 'Done'));
  app.el.stage.append(polybar);
  function polyBar(show) { polybar.hidden = !show; }

  // ---- popover ------------------------------------------------------------
  // It belongs to the button it was opened from: that puts it away again, a press beside both does, and redraw() below when
  // the button has gone. Nothing else: a drawing that has just been saved is no reason to.
  let popFrom = null, inPop = false;          // inPop: the cursor went into it, and nowhere else since
  document.addEventListener('focusin', e => { inPop = pop.contains(e.target); });
  function closePop() {
    if (pop.hidden) return;
    const from = popFrom, back = inPop && (pop.contains(document.activeElement) || document.activeElement === document.body);
    pop.hidden = true; pop.textContent = '';
    popFrom = null; inPop = false;
    delete pop.dataset.key;
    if (back && from && from.isConnected) from.focus({ preventScroll: true });
  }
  const popIn = e => !pop.hidden && !!popFrom && e.contains(popFrom);

  function openPop(anchor, content) {
    app.menu.close();
    // Where the button is has to be asked first: it may stand in the pop-up that is open. That one's button stays the owner.
    const a = anchor.getBoundingClientRect(), button = anchor instanceof Element ? anchor : null, key = !!button && button === document.activeElement && button.matches(':focus-visible');
    if (!button || !pop.contains(button)) popFrom = button;
    pop.textContent = '';
    pop.append(content);
    pop.hidden = false;
    pop.style.maxHeight = '';
    const w = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, a.left + a.width / 2 - w / 2));
    let top = a.top - ph - 10;
    if (top < 8 && a.bottom + 10 + ph <= window.innerHeight - 8) top = a.bottom + 10;
    pop.style.maxHeight = `${window.innerHeight - 16}px`;
    pop.style.overflowY = 'auto';
    top = Math.max(8, top);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    // Opened with a key: the cursor is on what is chosen now.
    const on = key && pop.querySelector('[aria-pressed="true"]'), first = key && ((on && (on.matches('button') ? on : on.previousElementSibling)) || pop.querySelector('button, input, select, textarea'));          // a day out of the calendar: its field lies over what says so
    if (first) first.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', e => {
    if (!pop.hidden && !pop.contains(e.target) && !(popFrom && popFrom.contains(e.target))) closePop();
  }, true);

  /** What a button is called, whatever its value is: so the same one is found again among new ones. */
  const nameOf = b => b.dataset.key || ((b.querySelector('.lbl') || {}).textContent || b.getAttribute('aria-label') || b.textContent).split(':')[0].trim();
  const abouts = new WeakMap();
  /**
   * Draw a part of the window anew. The button that had the cursor has it again afterwards, and a pop-up stays with the button
   * it was opened from, for as long as the part is `about` the same things (the tool, what is picked) as the last time.
   */
  function redraw(box, draw, about = []) {
    const was = abouts.get(box), all = () => [...box.querySelectorAll('button, input, select')];
    const again = b => { const n = nameOf(b); return all().find(x => nameOf(x) === n); };
    abouts.set(box, about);
    if (popIn(box) && !(was && was.length === about.length && was.every((x, i) => x === about[i]))) closePop();
    const from = popIn(box) ? popFrom : null, held = box.contains(document.activeElement) && document.activeElement !== box ? document.activeElement : null, byKey = !!held && held.matches(':focus-visible');
    draw();
    if (from && !from.isConnected) { const b = again(from); if (b) popFrom = b; else closePop(); }
    if (!held || held.isConnected) return;
    // Gone with what it did (Delete, Group): with the keys one goes on at the beginning, not from nowhere.
    const b = again(held), to = b && !b.disabled ? b : byKey ? all().find(x => !x.disabled && x.getClientRects().length) : null;
    if (to) to.focus({ preventScroll: true });
  }

  // ---- boxes and panels -----------------------------------------------------
  // #sheet shows one of two things. A box stands in the middle over a veil and waits for an answer. A panel (Sheets, Layers,
  // Symbols ...) stands beside the drawing where there is room and stays there while one works; where there is none, it is a
  // box like any other. A box that opens while a panel is docked makes the panel wait in #waiting, and gives it back.
  const PANELS = ['files', 'sheets', 'layers', 'symbols', 'props', 'measure', 'defects', 'find', 'replies', 'alike'];
  const panels = new Map();
  let shown = null;           // what is in #sheet: { card, panel, docked, onClose }
  let waiting = null;         // the docked panel under an open box, with where it was scrolled to
  let standing = null;        // a panel in an element of its own, not in #sheet: { panel, close } (Layers)
  let told = null;            // the panel the last 'panel' event was about

  const isThere = x => !x.there || !!x.there();
  /** What was registered for a panel. A wrong name is a mistake in the program, so it is not passed over. */
  function panelOf(name) {
    if (!PANELS.includes(name)) throw new Error(`There is no panel called "${name}"`);
    const p = panels.get(name);
    return p && isThere(p) ? p : null;
  }
  /**
   * Offer a panel. `open` puts it up with openSheet(..., { panel: name }); called again it brings it forward, it never closes
   * it. It gets { again: true } when nobody asked just now: after a restart, or to show the drawing that has come up. Then it
   * takes no cursor and asks nothing. `strip: false`: it has no button of its own, a tool or a menu opens it. `there`: while it
   * gives false there is no such panel, nowhere.
   */
  function registerPanel(name, { title, short = title, icon: pic, order = PANELS.indexOf(name), strip = true, there = null, open }) { panelOf(name); panels.set(name, { name, title, short, icon: pic, order, strip, there, open }); }
  /** The panel that is open, or null. */
  const panelNow = () => (shown && shown.panel) || (waiting && waiting.panel) || (standing && standing.panel) || null;
  const boxOpen = () => !!shown && !shown.docked;
  /** The page itself says which (data-up), for the styles: asked with :has() it would be found out again at every step of a drag. */
  function tell() { const now = panelNow(); if (now !== told) { told = now; if (now) document.documentElement.dataset.up = now; else delete document.documentElement.dataset.up; app.emit('panel', now); } }
  /** Which panel is open is remembered only when the person opens or closes one beside the drawing, never when the app does. */
  function keepPanel(name) { if ((app.prefs.panel || null) !== name) { app.prefs.panel = name; app.savePrefs(); } }

  /** The grid has a column for the panel for as long as one is docked, under a box as well (frame.css). */
  function column() {
    const p = (shown && shown.docked && shown.panel) || (waiting && waiting.panel);
    if (p) $('app').dataset.panel = p; else delete $('app').dataset.panel;
  }

  // What has the cursor. Behind the veil of a box, and under the start page, nothing can be reached: not with the mouse, and not
  // with the Tab key or a screen reader either (`inert`). What comes up in front has the cursor from the start; when it goes,
  // the cursor is back where it was. A panel beside the drawing takes nothing and gives nothing.
  const home = $('home'), before = { box: null, start: null };          // what had the cursor before each of the two came up
  let behind = new Set(), front = null, wasStart = false;
  const lost = () => { const e = document.activeElement; return !e || e === document.body || !!e.closest('[inert]') || !e.getClientRects().length; };
  const take = e => { if (lost() && e && e !== document.body && e.isConnected && !e.closest('[inert]') && e.getClientRects().length) e.focus({ preventScroll: true }); };
  function guard() {
    const box = boxOpen() ? shown : null, start = !home.hidden, held = document.activeElement;
    if (box && !front) before.box = held;
    if (start && !wasStart) before.start = held;
    // A message is still seen and read out over a box. The line of menus of the PC stands above the start page and can be used.
    const parts = [...$('app').children].filter(e => e !== app.el.stage).concat([...app.el.stage.children].filter(e => e.id !== 'toast' && (box || e.id !== 'workbar')), $('waiting'));
    const now = new Set(box ? [home, ...parts.filter(e => e !== box.beside)] : start ? [sheet, ...parts.filter(e => e.id !== 'menus')] : []);
    for (const e of behind) if (!now.has(e)) e.inert = false;
    for (const e of now) e.inert = true;
    behind = now;
    const newBox = box && box.card !== front, newStart = start && !wasStart, boxGone = front && !box, startGone = wasStart && !start;
    front = box ? box.card : null; wasStart = start;
    if (boxGone) take(before.box);
    if (startGone && !box) take(before.start);
    const top = box ? box.card : start ? home : null;
    if (top && (newBox || (newStart && !box) ? !top.contains(document.activeElement) : lost())) { top.tabIndex = -1; top.focus({ preventScroll: true }); }
    if (boxGone) before.box = null;
    if (startGone) before.start = null;
  }

  function put(what) {
    shown = what;
    sheet.append(what.card);
    sheet.dataset.dock = what.docked ? 'side' : 'box';
    sheet.hidden = false;
    column();
    guard();
    if (what.docked) edge();
  }
  function putUnder(what) {
    waiting = Object.assign(what, { top: [] });
    $('waiting').append(what.card);
    $('waiting').hidden = false;
    column();
    guard();
  }
  const scrollers = card => [card, ...card.querySelectorAll('.sheet-body, .lay-body')];
  function park() {
    waiting = Object.assign(shown, { top: scrollers(shown.card).map(e => e.scrollTop), at: shown.card.contains(document.activeElement) ? document.activeElement : null });
    shown = null;
    sheet.textContent = '';
    $('waiting').append(waiting.card);
    $('waiting').hidden = false;
  }
  /** Take away what is in #sheet. Under a box the panel comes back as it was. */
  function leave() {
    const was = shown, back = was.docked ? null : waiting;
    shown = null;
    sheet.hidden = true; sheet.textContent = '';
    if (back) {
      waiting = null;
      $('waiting').hidden = true;
      put(back);
      scrollers(back.card).forEach((e, i) => { e.scrollTop = back.top[i] || 0; });
      take(back.at);
    }
    column();
    guard();
    if (was.onClose) was.onClose();
    if (back && back.old && shown === back) refill();
  }

  /** The edge of the docked panel on the PC: drag it, or go there with Tab and use the arrow keys. */
  function edge() {
    const e = $('panel-edge');
    if (app.look.pc && !e) sheet.append(panelEdge()); else if (!app.look.pc && e) e.remove();
  }
  function panelEdge() {
    const { PANEL_LEAST, PANEL_MOST } = app.layout, wide = () => Math.round(sheet.getBoundingClientRect().width);
    const e = h('div', { id: 'panel-edge', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Width of the panel', 'aria-valuemin': PANEL_LEAST, 'aria-valuemax': PANEL_MOST, 'aria-valuenow': wide() });
    const set = w => { app.prefs.panelW = Math.round(Math.max(PANEL_LEAST, Math.min(PANEL_MOST, w))); app.layout.arrange(); e.setAttribute('aria-valuenow', app.prefs.panelW); };
    let from = null;
    e.addEventListener('pointerdown', ev => { if (ev.button) return; ev.preventDefault(); from = { x: ev.clientX, w: wide() }; e.classList.add('held'); try { e.setPointerCapture(ev.pointerId); } catch { /* pointer already gone */ } });
    e.addEventListener('pointermove', ev => { if (from) set(from.w + ev.clientX - from.x); });
    for (const t of ['pointerup', 'pointercancel']) e.addEventListener(t, () => { if (!from) return; from = null; e.classList.remove('held'); app.savePrefs(); });
    e.addEventListener('keydown', ev => {
      const by = { ArrowLeft: -16, ArrowRight: 16 }[ev.key];
      if (by) { ev.preventDefault(); ev.stopPropagation(); set(wide() + by); app.savePrefs(); }
    });
    return e;
  }

  /** What the docked panel shows has changed under it (another drawing, another sheet): fill it again, once it is in front. */
  // Some panels read something first, and a question may have come up by then: a panel nobody asked for goes under it.
  const quiet = new Set();
  function openQuietly(def) {
    quiet.add(def.name);
    Promise.resolve(def.open({ again: true })).catch(err => console.warn('panel', err)).then(() => quiet.delete(def.name));
  }
  function refill() {
    const it = (shown && shown.docked && shown) || waiting, def = it && panels.get(it.panel);
    if (!def) return;
    if (it === waiting) { it.old = true; return; }
    openQuietly(def);
  }
  // The first drawing after the start brings back the panel that was open the last time. A moment later, when all have heard
  // of the drawing. Symbols are the same whatever is open.
  let restored = false;
  app.on('doc', () => queueMicrotask(() => {
    if (!restored && !panelNow() && app.prefs.panel) reopen(app.prefs.panel); else if (panelNow() !== 'symbols') refill();
    restored = true;
  }));
  app.on('page', () => { if (app.ui.panel === 'measure') refill(); });
  // No drawing is open any more: the start page takes the place of everything, and a panel would go on showing what is gone.
  // The next drawing brings back the one the person had opened.
  app.on('close', () => { const it = (shown && shown.docked && shown) || waiting; if (it) { if (it.panel === app.prefs.panel) restored = false; drop(it.panel); } });

  function drop(name) {
    if (waiting && waiting.panel === name) {
      const { onClose } = waiting;
      waiting = null; $('waiting').hidden = true; $('waiting').textContent = '';
      column();
      guard();
      if (onClose) onClose();
    } else if (shown && shown.panel === name) leave();
    else if (standing && standing.panel === name) standing.close();
    tell();
  }

  /**
   * The look is another one. Where there is no longer room beside the drawing the panel goes, and the one that was docked
   * comes back with the room, under a box that is open. Turned round, with the room as it was, nothing is touched: there may
   * be words half typed in it, or in a note on the drawing.
   */
  let roomFor = !app.look.phone;
  function restand() {
    if (shown && shown.docked) edge();
    if (roomFor === !app.look.phone) return;
    roomFor = !app.look.phone;
    const was = panelNow(), name = roomFor ? was || app.prefs.panel : null;
    if (was) drop(was);
    if (name) reopen(name);
  }
  /** Put a panel up that the person did not ask for just now: one that cannot come (Sheets with no drawing) stays away quietly. */
  function reopen(name) {
    const def = PANELS.includes(name) && panelOf(name);
    if (def && app.doc && app.ui.docks(name)) openQuietly(def);
    tell();
  }

  /**
   * Close the box that is open; with none open, the panel beside the drawing. Never both. `soft` leaves the panel alone:
   * for whatever is picked in a panel, and for code that only wants the drawing free.
   */
  function closeSheet({ soft = false } = {}) {
    if (boxOpen()) leave();
    else if (soft) return;
    else if (shown) leave();
    else if (standing) standing.close();
    tell();
  }
  /** `onClose` runs once when it goes away, however it goes. `beside`: a region the veil leaves free, which can be used on. */
  function openSheet(title, body, { wide = false, onClose = null, panel = null, beside = null } = {}) {
    const def = panel ? panelOf(panel) : null, docked = !!panel && app.ui.docks(panel);
    if (app.editing) app.commitEdit();
    closePop();
    app.menu.close();
    const under = docked && boxOpen() && quiet.has(panel);
    if (under) { if (waiting) drop(waiting.panel); } else if (boxOpen()) leave();
    // A panel takes the place of the one before it, or of itself as it was; a box goes over it.
    const same = !!panel && !!shown && shown.panel === panel, top = same ? scrollers(shown.card).map(e => e.scrollTop) : null;
    if (shown && !under) { if (panel) leave(); else park(); }
    const head = (docked && def && def.title) || title;
    (under ? putUnder : put)({
      card: h('div', { class: wide ? 'sheet-card wide' : 'sheet-card', role: docked ? 'complementary' : 'dialog', 'aria-label': head },
        h('div', { class: 'sheet-head' }, h('h2', {}, head), h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close'), onclick: putAway })),
        h('div', { class: 'sheet-body' }, body)),
      panel, docked, onClose, beside,
    });
    if (top) scrollers(shown.card).forEach((e, i) => { e.scrollTop = top[i]; });
    tell();
  }
  /** The cursor goes into the panel beside the drawing, unless something else has it and it is not `anyway`: for whoever works with the keys. Nothing in it is chosen yet. */
  function intoPanel(anyway = false) { if (shown && shown.docked && (anyway || lost())) { shown.card.tabIndex = -1; shown.card.focus({ preventScroll: true }); } }
  /** The cross. */
  function putAway() { const panel = shown && shown.docked; closeSheet(); if (panel) keepPanel(null); }

  /** Open a panel, or close it if it is the one that is open. The one way for a button, a key or a row of a menu. */
  function togglePanel(name) {
    const def = panelOf(name), docks = app.ui.docks(name);
    if (panelNow() === name) {
      if (boxOpen() && shown.panel !== name) return closeSheet({ soft: true });        // it was under a box: now it is in front
      if (shown) leave(); else standing.close();
      if (docks) keepPanel(null);
      return tell();
    }
    if (!def) return undefined;
    // Some have to read something first, and some say no: there is no Sheets without a drawing.
    return Promise.resolve(def.open()).then(() => { if (docks && panelNow() === name) keepPanel(name); });
  }
  /** Say that a panel stands in an element of its own, and how to close it; with null, that it has gone. */
  function panelStands(name, close = null) {
    panelOf(name);
    if (close) standing = { panel: name, close }; else if (standing && standing.panel === name) standing = null;
    tell();
  }

  // The tap that opens a sheet must not press it as well: on a touch screen its click arrives after the sheet is up.
  let pressedAt = null;
  window.addEventListener('pointerdown', e => { pressedAt = e.target; }, true);
  sheet.addEventListener('click', e => { if ((e.pointerType ? e.pointerType !== 'mouse' : e.detail > 0) && !sheet.contains(pressedAt)) { e.stopPropagation(); e.preventDefault(); } }, true);
  sheet.addEventListener('click', e => { if (e.target === sheet && boxOpen()) closeSheet(); });

  function alert(title, message) {
    openSheet(title, [h('p', {}, message), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: closeSheet }, 'OK'))]);
  }

  /** Ask a question with a button per answer. Gives the number of the answer, or -1 if the sheet was just closed. */
  function choose(title, message, answers) {
    return new Promise(resolve => {
      let done = false;
      const finish = i => { if (!done) { done = true; resolve(i); } };
      openSheet(title, [h('p', {}, message), h('div', { class: 'row' },
        answers.map((a, i) => h('button', { class: i === 0 ? 'btn primary' : 'btn', onclick: () => { finish(i); closeSheet(); } }, a)))], { onClose: () => finish(-1) });
    });
  }

  // ---- more ---------------------------------------------------------------
  // Features add their own lines with app.ui.addMore('drawing' | 'revisions' | 'files', { order, icon, title, text, onclick, when }).
  // `text` may be a function; `when` hides the line while it returns false. The same entry can be a row in a menu of the PC, where
  // `when` makes it grey; `there` takes it out of both while it returns false. For a row:
  //   menu        'file', 'edit', 'view', 'document', 'markup', 'measure' or 'help'
  //   menuTitle   its name there, if that is another; onmenu: what it does there, if that is another thing
  //   part        1 to 9: which part of the menu, with a rule between them; menuOrder: its place in that part
  //   key         the key that does the same; checked: a function, whether to tick it; sub: a function giving rows
  //   only        'pc': a row of the menus alone, not a line here
  const more = { drawing: [], revisions: [], files: [] };
  function addMore(group, line) { more[group].push(Object.assign(line, { group })); more[group].sort((x, y) => (x.order ?? 50) - (y.order ?? 50)); }
  /** Every entry there is now, in order, each with its `group`. The entries themselves, not copies: some work out their title when it is read. */
  const moreEntries = () => Object.values(more).flat().filter(isThere);

  // ---- redrawing ----------------------------------------------------------
  /** Something that shows somewhere may have changed. Each part of the window looks after itself. */
  function refresh() { app.emit('state'); }
  /** Which sheet this is: "E101 Ground floor 1 of 3", in parts, because on the phone they stand on two lines. */
  function paintLabel(l) {
    const text = l ? JSON.stringify(l) : '', e = $('page-label');
    if (e.dataset.says === text) return;
    e.dataset.says = text;
    e.replaceChildren(...(l ? [h('span', { class: 'sheet' }, l.number ? h('b', { class: 'num' }, l.number) : null, l.number && l.name ? ' ' : null, l.name ? h('span', { class: l.number ? 'sheet-name' : 'sheet-only' }, l.name) : null), ' ', h('span', { class: 'q' }, l.of)] : []));
    $('btn-pages').title = l ? [l.number, l.name].filter(Boolean).join(' ') : '';
  }
  const docName = $('doc-name');           // held on to: it stands in a tab, and the row of tabs may be drawn anew
  function paintBar() {
    const d = app.doc;
    document.body.dataset.doc = d ? '1' : '0';
    if (docName.textContent !== (d ? d.name : '')) { docName.textContent = d ? d.name : ''; fitName(); }
    paintLabel(d && app.sheets.label(d.pageIndex));
    $('btn-prev').hidden = $('btn-next').hidden = !!d && d.pageCount < 2 && app.look.phone;
    $('btn-prev').disabled = !d || d.pageIndex === 0;
    $('btn-next').disabled = !d || d.pageIndex >= d.pageCount - 1;
    $('btn-undo').disabled = !app.undoStack.length && !(app.tools && app.tools.tapping);
    $('btn-redo').disabled = !app.redoStack.length;
    // Save shows only where the browser can write files (a PC). A dot marks changes that are not in the file yet.
    const saveBtn = $('btn-save'), canSave = !!(app.files && app.files.canPick);
    saveBtn.hidden = !canSave;
    saveBtn.disabled = !d;
    saveBtn.classList.toggle('unsaved', !!(d && d.dirty));
    saveBtn.title = d && d.handle ? `Save to ${d.name}   Ctrl+S` : 'Save   Ctrl+S';
    const two = $('btn-split');
    two.hidden = !app.split.ready || app.look.phone;
    two.setAttribute('aria-pressed', String(!!app.split.on));
    if (!two.hidden) { two.setAttribute('aria-label', app.split.title); two.title = `${app.split.title}   Ctrl+2`; }
  }

  // ---- the parts ----------------------------------------------------------
  app.ui = {
    refresh, toast, hint, busy, alert, choose, openPop, closePop, popIn, redraw, polyBar, addMore, moreEntries, guard, icon, h,
    openSheet, closeSheet, boxOpen, registerPanel, togglePanel, intoPanel, panelStands, get panel() { return panelNow(); },
    /** The panels that have a button in the strip, in its order. */
    get panels() { return [...panels.values()].filter(p => p.strip && isThere(p)).sort((a, b) => a.order - b.order); },
    /** Is there room to dock this panel beside the drawing? */
    docks: () => !app.look.phone,
    /** Take a panel away because the program has to, wherever it is. The person's choice of what is open stays. */
    dropPanel: drop,
  };
  app.on('state', paintBar);
  app.on('split', paintBar);
  initRail(app);
  initProps(app);
  initPropsPanel(app);
  app.on('state', paintHint);
  app.on('look', () => { paintHint(); closePop(); app.menu.close(); refresh(); restand(); });
  initDialogs(app);
  initHome(app);
  initPagesSheet(app);
  initTheme(app);
  const { exportSheet, settingsSheet, moreSheet } = app.ui;

  addMore('drawing', {
    order: 10, icon: 'list', title: 'Markups and report', text: 'Everything marked on this drawing, symbol counts, and the site report.', onclick: () => app.report.open(),
    menu: 'markup', menuTitle: 'Markups table', onmenu: () => app.table.toggle(), checked: () => app.table.open, part: 5, menuOrder: 10, key: 'Alt+L',
  });
  addMore('drawing', {
    order: 20, icon: 'search', title: 'Find text', text: 'Search every page of the drawing for a word or a number.', onclick: () => app.search.open(),
    menu: 'view', menuTitle: 'Find', onmenu: () => app.ui.togglePanel('find'), checked: () => app.ui.panel === 'find', part: 2, menuOrder: 80, key: 'Ctrl+F',
  });
  addMore('drawing', {
    order: 30, icon: 'scale', title: 'Drawing scale', text: () => `For measuring. This page: ${app.scales.label(app.doc.pageIndex)}.`, onclick: () => app.ui.scaleSheet(),
    menu: 'measure', part: 2, menuOrder: 10,
  });
  addMore('files', {
    order: 10, icon: 'doc', title: 'Text to Word', text: 'Copy the words out of this PDF into a Word file. Layout and pictures are not kept.', onclick: () => app.search.textToWord(),
    menu: 'file', part: 2, menuOrder: 30,
  });
  addMore('files', {
    order: 20, icon: 'download', title: 'Back up or restore', text: 'Save every drawing, photo and symbol on this device as one file, or bring one back.', onclick: () => app.backup.open(),
    menu: 'file', part: 3, menuOrder: 10,
  });
  addMore('files', {
    order: 30, icon: 'edit', title: 'Keyboard shortcuts', text: 'The same keys as Revu. F1 shows this list at any time.', onclick: () => app.keys.help(),
    menu: 'help', part: 1, menuOrder: 10, key: 'F1',
  });
  addMore('files', {
    order: 40, icon: 'settings', title: 'Settings', text: 'Your name on markups, and Pencil and finger behaviour.', onclick: settingsSheet,
    menu: 'file', part: 4, menuOrder: 10, key: 'Ctrl+K',
  });

  // ---- wiring -------------------------------------------------------------
  $('btn-files').addEventListener('click', () => {
    if (app.editing) app.commitEdit();
    if (app.look.pc) app.files.openPicker(); else app.ui.togglePanel('files');
  });
  $('btn-split').addEventListener('click', () => (app.split.on ? app.split.end() : app.split.beside({})));
  $('btn-prev').addEventListener('click', () => app.goPage(app.doc.pageIndex - 1));
  $('btn-next').addEventListener('click', () => app.goPage(app.doc.pageIndex + 1));
  $('btn-pages').addEventListener('click', () => app.ui.togglePanel('sheets'));
  $('btn-undo').addEventListener('click', () => app.undo());
  $('btn-redo').addEventListener('click', () => app.redo());
  $('btn-list').addEventListener('click', () => (app.look.phone ? app.report.open() : app.table.toggle()));
  $('btn-more').addEventListener('click', moreSheet);
  $('btn-export').addEventListener('click', exportSheet);
  $('btn-save').addEventListener('click', () => app.files.save());
  // Two letters of a file name say nothing: on a narrow phone it is left out (the Files list has it), unless all of it fits.
  const fitName = () => docName.classList.toggle('tight', docName.clientWidth < 84 && docName.scrollWidth > docName.clientWidth);
  new ResizeObserver(fitName).observe(docName);
  $('btn-fit').addEventListener('click', () => app.viewer.fit());
}
