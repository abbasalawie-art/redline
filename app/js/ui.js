// Puts the parts around the drawing together, and holds what all of them use: boxes, small pop-ups, messages, the lines of
// More. Which region stands where is for layout.js and css/frame.css; each part draws one of them: the tools (rail.js), the
// properties (props.js), the boxes (dialogs.js), the start page (home.js), the Sheets panel (pagessheet.js). They find what is here in app.ui, and add their own functions to it.
import { icon } from './icons.js';
import { PROMPT } from './tooldefs.js';
import { initRail } from './rail.js';
import { initProps } from './props.js';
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
  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // The prompt: the next step, never the last one. With nothing to say it is the first step of the tool in hand.
  let said = '';
  function firstPrompt() {
    const t = app.tool, p = (t === 'cloud' && PROMPT[`cloud:${app.optionsOf('cloud').shape}`]) || PROMPT[t];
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
  function closePop() { pop.hidden = true; pop.textContent = ''; }
  function openPop(anchor, content) {
    pop.textContent = '';
    pop.append(content);
    pop.hidden = false;
    pop.style.maxHeight = '';
    const a = anchor.getBoundingClientRect(), w = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, a.left + a.width / 2 - w / 2));
    let top = a.top - ph - 10;
    if (top < 8 && a.bottom + 10 + ph <= window.innerHeight - 8) top = a.bottom + 10;
    pop.style.maxHeight = `${window.innerHeight - 16}px`;
    pop.style.overflowY = 'auto';
    top = Math.max(8, top);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }
  document.addEventListener('pointerdown', e => {
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('.prop')) closePop();
  }, true);

  // ---- boxes and panels -----------------------------------------------------
  // #sheet shows one of two things. A box stands in the middle over a veil and waits for an answer. A panel (Sheets, Layers,
  // Symbols ...) stands beside the drawing where there is room and stays there while one works; where there is none, it is a
  // box like any other. A box that opens while a panel is docked makes the panel wait in #waiting, and gives it back.
  const PANELS = ['files', 'sheets', 'layers', 'symbols', 'props', 'measure', 'find'];
  const panels = new Map();
  let shown = null;           // what is in #sheet: { card, panel, docked, onClose }
  let waiting = null;         // the docked panel under an open box, with where it was scrolled to
  let standing = null;        // a panel in an element of its own, not in #sheet: { panel, close } (Layers)
  let told = null;            // the panel the last 'panel' event was about

  /** What was registered for a panel. A wrong name is a mistake in the program, so it is not passed over. */
  function panelOf(name) {
    if (!PANELS.includes(name)) throw new Error(`There is no panel called "${name}"`);
    return panels.get(name) || null;
  }
  /**
   * Offer a panel. `open` puts it up with openSheet(..., { panel: name }); called again it brings it forward, it never closes
   * it. It gets { again: true } when nobody asked just now: after a restart, or to show the drawing that has come up. Then it
   * takes no cursor and asks nothing.
   */
  function registerPanel(name, { title, short = title, icon: pic, order = PANELS.indexOf(name), open }) { panelOf(name); panels.set(name, { name, title, short, icon: pic, order, open }); }
  /** The panel that is open, or null. */
  const panelNow = () => (shown && shown.panel) || (waiting && waiting.panel) || (standing && standing.panel) || null;
  const boxOpen = () => !!shown && !shown.docked;
  function tell() { const now = panelNow(); if (now !== told) { told = now; app.emit('panel', now); } }
  /** Which panel is open is remembered only when the person opens or closes one beside the drawing, never when the app does. */
  function keepPanel(name) { if ((app.prefs.panel || null) !== name) { app.prefs.panel = name; app.savePrefs(); } }

  /** The grid has a column for the panel for as long as one is docked, under a box as well (frame.css). */
  function column() {
    const p = (shown && shown.docked && shown.panel) || (waiting && waiting.panel);
    if (p) $('app').dataset.panel = p; else delete $('app').dataset.panel;
  }
  function put(what) {
    shown = what;
    sheet.append(what.card);
    sheet.dataset.dock = what.docked ? 'side' : 'box';
    sheet.hidden = false;
    column();
    if (what.docked && app.look.pc) sheet.append(panelEdge());
  }
  function putUnder(what) {
    waiting = Object.assign(what, { top: [] });
    $('waiting').append(what.card);
    $('waiting').hidden = false;
    column();
  }
  const scrollers = card => [card, ...card.querySelectorAll('.sheet-body, .lay-body')];
  function park() {
    waiting = Object.assign(shown, { top: scrollers(shown.card).map(e => e.scrollTop) });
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
    }
    column();
    if (was.onClose) was.onClose();
    if (back && back.old && shown === back) refill();
  }

  /** The edge of the docked panel on the PC: drag it, or go there with Tab and use the arrow keys. */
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
      if (onClose) onClose();
    } else if (shown && shown.panel === name) leave();
    else if (standing && standing.panel === name) standing.close();
    tell();
  }

  /** The look is another one, so a panel stands otherwise: beside the drawing, or not. The one that was docked comes back with the room. */
  function restand() {
    const was = panelNow(), name = app.look.phone ? null : was || app.prefs.panel;
    if (was) drop(was);
    if (name && !boxOpen()) reopen(name);
  }
  /** Put a panel up that the person did not ask for just now: one that cannot come (Sheets with no drawing) stays away quietly. */
  function reopen(name) {
    const def = PANELS.includes(name) && panels.get(name);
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
  /** `onClose` runs once when it goes away, however it goes. */
  function openSheet(title, body, { wide = false, onClose = null, panel = null } = {}) {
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
      panel, docked, onClose,
    });
    if (top) scrollers(shown.card).forEach((e, i) => { e.scrollTop = top[i]; });
    tell();
  }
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
  // `text` may be a function; `when` hides the line while it returns false. The same entry can be a row in a menu of the PC:
  //   menu        'file', 'edit', 'view', 'document', 'markup', 'measure' or 'help'
  //   menuTitle   its name there, if that is another; onmenu: what it does there, if that is another thing
  //   part        1 to 9: which part of the menu, with a rule between them; menuOrder: its place in that part
  //   key         the key that does the same; checked: a function, whether to tick it; sub: a function giving rows
  //   only        'pc': a row of the menus alone, not a line here
  const more = { drawing: [], revisions: [], files: [] };
  function addMore(group, line) { more[group].push(Object.assign(line, { group })); more[group].sort((x, y) => (x.order ?? 50) - (y.order ?? 50)); }
  /** Every entry, in order, each with its `group`. The entries themselves, not copies: some work out their title when it is read. */
  const moreEntries = () => Object.values(more).flat();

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
  function paintBar() {
    const d = app.doc;
    document.body.dataset.doc = d ? '1' : '0';
    if ($('doc-name').textContent !== (d ? d.name : '')) { $('doc-name').textContent = d ? d.name : ''; fitName(); }
    paintLabel(d && app.sheets.label(d.pageIndex));
    $('btn-prev').hidden = $('btn-next').hidden = !!d && d.pageCount < 2 && app.look.phone;
    $('btn-prev').disabled = !d || d.pageIndex === 0;
    $('btn-next').disabled = !d || d.pageIndex >= d.pageCount - 1;
    $('btn-undo').disabled = !app.undoStack.length;
    $('btn-redo').disabled = !app.redoStack.length;
    // Save shows only where the browser can write files (a PC). A dot marks changes that are not in the file yet.
    const saveBtn = $('btn-save'), canSave = !!(app.files && app.files.canPick);
    saveBtn.hidden = !canSave;
    saveBtn.disabled = !d;
    saveBtn.classList.toggle('unsaved', !!(d && d.dirty));
    saveBtn.title = d && d.handle ? `Save to ${d.name}   Ctrl+S` : 'Save   Ctrl+S';
  }

  // ---- the parts ----------------------------------------------------------
  app.ui = {
    refresh, toast, hint, busy, alert, choose, openPop, closePop, polyBar, addMore, moreEntries, icon, h,
    openSheet, closeSheet, boxOpen, registerPanel, togglePanel, panelStands, get panel() { return panelNow(); },
    /** The panels there are, in the order of the strip. */
    get panels() { return [...panels.values()].sort((a, b) => a.order - b.order); },
    /** Is there room to dock this panel beside the drawing? */
    docks: () => !app.look.phone,
    /** Take a panel away because the program has to, wherever it is. The person's choice of what is open stays. */
    dropPanel: drop,
  };
  app.on('state', paintBar);
  initRail(app);
  initProps(app);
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
    menu: 'view', menuTitle: 'Find', onmenu: () => app.ui.togglePanel('find'), checked: () => app.ui.panel === 'find', part: 2, menuOrder: 70, key: 'Ctrl+F',
  });
  addMore('drawing', {
    order: 30, icon: 'scale', title: 'Drawing scale', text: () => `For measuring. This page: ${app.scales.label(app.doc.pageIndex)}.`, onclick: () => app.ui.scaleSheet(),
    menu: 'measure', part: 2, menuOrder: 10,
  });
  addMore('revisions', {
    order: 10, icon: 'copy', title: 'Compare with another revision', text: 'Lay an older or newer PDF of this drawing over it to see what changed.', onclick: () => app.compare.start(),
    menu: 'document', menuTitle: 'What changed', part: 3, menuOrder: 20,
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
  $('btn-prev').addEventListener('click', () => app.goPage(app.doc.pageIndex - 1));
  $('btn-next').addEventListener('click', () => app.goPage(app.doc.pageIndex + 1));
  $('btn-pages').addEventListener('click', () => app.ui.togglePanel('sheets'));
  $('btn-undo').addEventListener('click', () => app.undo());
  $('btn-redo').addEventListener('click', () => app.redo());
  $('btn-list').addEventListener('click', () => app.report.open());
  $('btn-more').addEventListener('click', moreSheet);
  $('btn-export').addEventListener('click', exportSheet);
  $('btn-save').addEventListener('click', () => app.files.save());
  // Two letters of a file name say nothing: on a narrow phone it is left out (the Files list has it), unless all of it fits.
  const fitName = () => { const n = $('doc-name'); n.classList.toggle('tight', n.clientWidth < 84 && n.scrollWidth > n.clientWidth); };
  new ResizeObserver(fitName).observe($('doc-name'));
  $('btn-fit').addEventListener('click', () => app.viewer.fit());
}
