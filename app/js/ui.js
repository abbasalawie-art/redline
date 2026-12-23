// Puts the parts around the drawing together, and holds what all of them use: boxes, small pop-ups, messages, the lines of
// More. Each part draws one region: the rail (rail.js), the options bar (props.js), the boxes (dialogs.js), the start page
// (home.js), the Pages sheet (pagessheet.js). They find what is here in app.ui, and add their own functions to it.
import { icon } from './icons.js';
import { PROMPT } from './tooldefs.js';
import { initRail } from './rail.js';
import { initProps } from './props.js';
import { initDialogs } from './dialogs.js';
import { initHome } from './home.js';
import { initPagesSheet } from './pagessheet.js';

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
  const coarse = window.matchMedia('(pointer: coarse)');
  // layout.js will know these two better, from the room there is for the app itself; until it runs, the window has to do.
  const onPhone = () => (app.look ? app.look.phone : window.innerWidth <= 720 || window.innerHeight <= 500);
  const onTouch = () => (app.look ? !app.look.pc : coarse.matches);
  function firstPrompt() {
    const t = app.tool, p = (t === 'cloud' && PROMPT[`cloud:${app.optionsOf('cloud').shape}`]) || PROMPT[t];
    // On a phone the drawing needs the room, and Select explains itself.
    return !p || (t === 'select' && onPhone()) ? '' : onTouch() ? p.tap : p.click;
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
  /** Offer a panel. `open` puts it up with openSheet(..., { panel: name }); called again it brings it forward, it never closes it. */
  function registerPanel(name, { title, short = title, icon: pic, order = PANELS.indexOf(name), open }) { panelOf(name); panels.set(name, { name, title, short, icon: pic, order, open }); }
  /** The panel that is open, or null. */
  const panelNow = () => (shown && shown.panel) || (waiting && waiting.panel) || (standing && standing.panel) || null;
  const boxOpen = () => !!shown && !shown.docked;
  function tell() { const now = panelNow(); if (now !== told) { told = now; app.emit('panel', now); } }
  /** Which panel is open is remembered only when the person opens or closes one beside the drawing, never when the app does. */
  function keepPanel(name) { if ((app.prefs.panel || null) !== name) { app.prefs.panel = name; app.savePrefs(); } }

  function put(what) {
    shown = what;
    sheet.append(what.card);
    sheet.dataset.dock = what.docked ? 'side' : 'box';
    sheet.hidden = false;
  }
  const scrollers = card => [card, card.querySelector('.sheet-body')].filter(Boolean);
  function park() {
    waiting = Object.assign(shown, { top: scrollers(shown.card).map(e => e.scrollTop) });
    shown = null;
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
      scrollers(back.card).forEach((e, i) => { e.scrollTop = back.top[i]; });
    }
    if (was.onClose) was.onClose();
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
    if (boxOpen()) leave();
    if (shown) { if (panel) leave(); else park(); }         // a panel takes the place of the one before it, a box goes over it
    const head = (docked && def && def.title) || title;
    put({
      card: h('div', { class: wide ? 'sheet-card wide' : 'sheet-card', role: docked ? 'complementary' : 'dialog', 'aria-label': head },
        h('div', { class: 'sheet-head' }, h('h2', {}, head), h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close'), onclick: putAway })),
        h('div', { class: 'sheet-body' }, body)),
      panel, docked, onClose,
    });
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
  function paintBar() {
    const d = app.doc;
    document.body.dataset.doc = d ? '1' : '0';
    if ($('doc-name').textContent !== (d ? d.name : '')) { $('doc-name').textContent = d ? d.name : ''; fitName(); }
    $('page-label').textContent = d ? app.sheets.label(d.pageIndex) : '';
    $('btn-prev').disabled = !d || d.pageIndex === 0;
    $('btn-next').disabled = !d || d.pageIndex >= d.pageCount - 1;
    $('btn-undo').disabled = !app.undoStack.length;
    $('btn-redo').disabled = !app.redoStack.length;
    // Save shows only where the browser can write files (a PC). A dot marks changes that are not in the file yet.
    const saveBtn = $('btn-save'), canSave = !!(app.files && app.files.canPick);
    saveBtn.hidden = !canSave;
    saveBtn.disabled = !d;
    saveBtn.classList.toggle('unsaved', !!(d && d.dirty));
    saveBtn.title = d && d.handle ? `Save to ${d.name} (Ctrl+S)` : 'Save (Ctrl+S)';
  }

  // ---- the parts ----------------------------------------------------------
  app.ui = {
    refresh, toast, hint, busy, alert, choose, openPop, closePop, polyBar, addMore, moreEntries, icon, h,
    openSheet, closeSheet, boxOpen, registerPanel, togglePanel, panelStands, get panel() { return panelNow(); },
    /** The panels there are, in the order of the strip. */
    get panels() { return [...panels.values()].sort((a, b) => a.order - b.order); },
    /** Is there room to dock this panel beside the drawing? layout.js answers; until it does, every panel is a box. */
    docks: () => false,
  };
  app.on('state', paintBar);
  initRail(app);
  initProps(app);
  app.on('state', paintHint);
  app.on('look', paintHint);
  coarse.addEventListener('change', paintHint);
  initDialogs(app);
  initHome(app);
  initPagesSheet(app);
  const { showHome, pagesSheet, exportSheet, settingsSheet, moreSheet } = app.ui;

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
  $('btn-files').addEventListener('click', () => { if (app.editing) app.commitEdit(); showHome(true); });
  $('btn-prev').addEventListener('click', () => app.goPage(app.doc.pageIndex - 1));
  $('btn-next').addEventListener('click', () => app.goPage(app.doc.pageIndex + 1));
  $('btn-pages').addEventListener('click', pagesSheet);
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
