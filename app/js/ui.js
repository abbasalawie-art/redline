// Puts the parts around the drawing together, and holds what all of them use: boxes, small pop-ups, messages, the lines of
// More. Each part draws one region: the rail (rail.js), the options bar (props.js), the boxes (dialogs.js), the start page
// (home.js), the Pages sheet (pagessheet.js). They find what is here in app.ui, and add their own functions to it.
import { icon } from './icons.js';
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
  function hint(msg) { const e = $('hint'); e.hidden = !msg; e.textContent = msg || ''; }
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

  // ---- sheets -------------------------------------------------------------
  let whenClosed = null;      // runs once when the open sheet goes away, however it goes
  function closeSheet() {
    const f = whenClosed;
    whenClosed = null;
    sheet.hidden = true; sheet.textContent = '';
    if (f) f();
  }
  function openSheet(title, body, { wide = false, onClose = null } = {}) {
    if (app.editing) app.commitEdit();
    closePop();
    closeSheet();
    sheet.append(h('div', { class: wide ? 'sheet-card wide' : 'sheet-card', role: 'dialog', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close'), onclick: closeSheet })),
      h('div', { class: 'sheet-body' }, body)));
    whenClosed = onClose;
    sheet.hidden = false;
  }
  // The tap that opens a sheet must not press it as well: on a touch screen its click arrives after the sheet is up.
  let pressedAt = null;
  window.addEventListener('pointerdown', e => { pressedAt = e.target; }, true);
  sheet.addEventListener('click', e => { if ((e.pointerType ? e.pointerType !== 'mouse' : e.detail > 0) && !sheet.contains(pressedAt)) { e.stopPropagation(); e.preventDefault(); } }, true);
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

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
  // Features add their own lines with app.ui.addMore('drawing' | 'revisions' | 'files', { icon, title, text, onclick, when, order }).
  // `text` may be a function; `when` hides the line while it returns false.
  const more = { drawing: [], revisions: [], files: [] };
  function addMore(group, line) { more[group].push(Object.assign(line, { group })); more[group].sort((x, y) => (x.order ?? 50) - (y.order ?? 50)); }
  /** Every line, in order, each with its `group`. The lines themselves, not copies: some work out their title when it is read. */
  const moreEntries = () => Object.values(more).flat();

  // ---- redrawing ----------------------------------------------------------
  function refresh() {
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
    rail.refresh();
    props.refresh();
  }

  // ---- the parts ----------------------------------------------------------
  app.ui = { refresh, toast, hint, busy, alert, choose, openSheet, closeSheet, openPop, closePop, polyBar, addMore, moreEntries, icon, h };
  const rail = initRail(app), props = initProps(app);
  initDialogs(app);
  initHome(app);
  initPagesSheet(app);
  const { showHome, pagesSheet, exportSheet, settingsSheet, moreSheet } = app.ui;

  addMore('drawing', { order: 10, icon: 'list', title: 'Markups and report', text: 'Everything marked on this drawing, symbol counts, and the site report.', onclick: () => app.report.open() });
  addMore('drawing', { order: 20, icon: 'search', title: 'Find text', text: 'Search every page of the drawing for a word or a number.', onclick: () => app.search.open() });
  addMore('drawing', { order: 30, icon: 'scale', title: 'Drawing scale', text: () => `For measuring. This page: ${app.scales.label(app.doc.pageIndex)}.`, onclick: () => app.ui.scaleSheet() });
  addMore('revisions', { order: 10, icon: 'copy', title: 'Compare with another revision', text: 'Lay an older or newer PDF of this drawing over it to see what changed.', onclick: () => app.compare.start() });
  addMore('files', { order: 10, icon: 'doc', title: 'Text to Word', text: 'Copy the words out of this PDF into a Word file. Layout and pictures are not kept.', onclick: () => app.search.textToWord() });
  addMore('files', { order: 20, icon: 'download', title: 'Back up or restore', text: 'Save every drawing, photo and symbol on this device as one file, or bring one back.', onclick: () => app.backup.open() });
  addMore('files', { order: 30, icon: 'edit', title: 'Keyboard shortcuts', text: 'The same keys as Revu. F1 shows this list at any time.', onclick: () => app.keys.help() });
  addMore('files', { order: 40, icon: 'settings', title: 'Settings', text: 'Your name on markups, and Pencil and finger behaviour.', onclick: settingsSheet });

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
