// The Sheets panel: a small picture, the number and the name of every page, how many markups are on it, and the tools that turn,
// add, move and take out pages. A right-click on a sheet, or holding it, gives those tools for that sheet.
import { headTools, headButton, walk, onceAFrame, unlessPressed, count } from './panel-parts.js';

const NEAR = '400px';          // how far outside the list a picture is still drawn beforehand

export function initPagesSheet(app) {
  const { h, openSheet, closeSheet } = app.ui;
  const root = h('div', { class: 'sheets-panel' });
  let tiles = null;             // the list that was made last
  let tools = false;            // the page tools are folded out
  let word = { doc: null, text: '' };          // what was typed to find a sheet: still there when the list is made anew
  let held = -1;                // the sheet in the list that had the cursor, by its new number while the pages change

  let attached = false;

  const current = () => tiles && tiles.querySelector('[aria-current="true"]');

  // ---- the small pictures ----------------------------------------------------
  /** Draws them one at a time, those near the part of the list that can be seen, and gives up on the ones scrolled past. */
  function pictures(d, grid) {
    const queue = new Set();
    let running = false;
    async function draw(tile) {
      const i = Number(tile.dataset.page), canvas = tile.querySelector('canvas');
      let page = null;
      try {
        page = await d.pdf.getPage(i + 1);
        const vp1 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(260 / vp1.width, 200 / vp1.height) });
        canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
        // The sheet in view has a picture already, and so has the one beside it: asking pdf.js would make it read the whole sheet a second time.
        if (!(await app.hasFields(d.pdf, i)) && app.views.some(v => v.viewer.copySmall(page, canvas))) return;
        await app.revu.prepare(d.pdf, i);
        await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp, recordImages: true, ...app.viewer.options(d.pdf) }).promise;
        await app.darkSheet.small(canvas, page);
      } catch { /* this one stays white */ }
      app.viewer.letGo(page);
    }
    async function pump() {
      if (running) return;
      running = true;
      while (queue.size && grid.isConnected && app.doc === d) {
        const [tile] = queue;
        queue.delete(tile);
        near.unobserve(tile.querySelector('canvas'));
        await draw(tile);
      }
      running = false;
    }
    // The canvas is watched, not the row: in the list of names there is none to see, so none is drawn.
    const near = new IntersectionObserver(entries => {
      for (const en of entries) { const tile = en.target.closest('.page-tile'); if (en.isIntersecting) queue.add(tile); else queue.delete(tile); }
      pump();
    }, { root: grid.closest('.sheet-body'), rootMargin: NEAR });
    for (const c of grid.querySelectorAll('canvas')) near.observe(c);
  }

  // ---- the list --------------------------------------------------------------
  function countAll() {
    const n = [];
    for (const m of app.markups) if (m.type !== 'legend') n[m.page] = (n[m.page] || 0) + 1;
    return n;
  }
  function sayCounts() {
    if (!tiles || !tiles.isConnected || !app.doc) return;
    const n = countAll();
    for (const t of tiles.children) {
      const e = t.querySelector('.pt-count'), text = n[t.dataset.page] ? count(n[t.dataset.page], 'markup') : '';
      if (e.textContent !== text) e.textContent = text;
    }
  }
  function goTo(i) {
    closeSheet({ soft: true });
    if (app.split.on) app.split.shutSheets();
    if (i !== app.doc.pageIndex) app.goPage(i);
  }
  /** With two sheets side by side: the number of the one on the other side, if it is of this drawing. */
  const across = () => { const o = app.split.other; return o && o.doc === app.doc ? o.page : -1; };
  let marked = -1;
  function sayBeside() {
    const i = across();
    if (!tiles || (i < 0 && marked < 0)) return;
    marked = i;
    for (const t of tiles.children) {
      const is = Number(t.dataset.page) === i, said = t.querySelector('.pt-side');
      if (is === ('beside' in t.dataset)) continue;
      if (is) { t.dataset.beside = ''; t.querySelector('.pt-text').append(h('span', { class: 'pt-side' }, '(other side)')); } else { delete t.dataset.beside; if (said) said.remove(); }
    }
  }

  /** After the pages were changed: beside the drawing the panel is filled again by itself, a box has to be told. */
  const again = () => { if (app.ui.panel === 'sheets' && !app.ui.docks('sheets')) pagesSheet({ again: true }); };
  const focused = () => { const t = document.activeElement && document.activeElement.closest('.page-tile'); return t && tiles && tiles.contains(t) && t.matches(':focus-visible') ? Number(t.dataset.page) : -1; };

  /** The tools for the sheet in view, folded out under the heading. Drawn anew for each sheet: the first cannot go earlier. */
  let toolbar = null;
  const button = headButton(h, 'more', 'Turn, move, pull out, delete', () => { tools = !tools; sayTools(); });
  const add = headButton(h, 'plus', 'Add pages', () => app.menu.open([
    { title: 'Add a PDF', icon: 'merge', off: () => !app.doc.writable, onclick: () => app.pagesTool.addPdf(again) },
    { title: 'Blank page', icon: 'plus', key: app.look.pc ? app.keys.say('Ctrl+Shift+N') : '', off: () => !app.doc.writable, onclick: () => app.pagesTool.blank(again) },
  ], add), { 'aria-haspopup': 'menu' });
  function sayTools() {
    button.setAttribute('aria-expanded', String(tools));
    if (!root.isConnected || !app.doc) return;
    unlessPressed([root], drawTools);
  }
  function drawTools() {
    if (!root.isConnected || !app.doc) return;
    app.ui.redraw(root, () => {
      const next = app.pagesTool.toolbar(again);
      next.hidden = !tools;
      if (toolbar && toolbar.isConnected) toolbar.replaceWith(next); else root.prepend(next);
      toolbar = next;
    }, [app.doc]);
  }

  function pagesSheet(how) {
    const d = app.doc;
    if (!d) return;
    if (app.editing) app.commitEdit();
    if (how && how.tools) tools = true;
    const had = held >= 0 ? held : focused();
    held = -1;
    const grid = tiles = h('div', { class: 'page-grid' });
    for (let i = 0; i < d.pageCount; i++) {
      grid.append(h('button', { class: 'page-tile', 'data-page': i, 'aria-current': String(i === d.pageIndex), onclick: () => goTo(i) },
        h('canvas', { width: 4, height: 3, 'aria-hidden': 'true' }),
        h('span', { class: 'pt-text' }, h('b', { class: 'num' }), h('span', { class: 'pt-name' }), h('span', { class: 'pt-count' }))));
    }
    if (!attached) { attached = true; app.menu.attach(root, menuAt); }          // the menu comes to be after this panel
    if (word.doc !== d.id) word = { doc: d.id, text: '' };
    toolbar = null;
    marked = -1;
    sayBeside();
    root.replaceChildren(...[app.sheets.pagesHeader(grid, word), grid].filter(Boolean));
    openSheet('Pages', root, { wide: true, panel: 'sheets' });
    headTools(root, add, button);
    sayTools();
    sayCounts();
    pictures(d, grid);
    const cur = current();
    if (cur) cur.scrollIntoView({ block: how && how.again ? 'nearest' : 'center' });
    const mine = had >= 0 ? grid.children[Math.min(had, d.pageCount - 1)] : null;
    if (mine) { mine.focus({ preventScroll: true, focusVisible: true }); mine.scrollIntoView({ block: 'nearest' }); }
  }
  app.on('pages', ({ map }) => { const i = focused(); if (i >= 0) held = Math.max(0, map(i) < 0 ? i : map(i)); });

  // Beside the drawing the list stays while one goes from sheet to sheet, and while markups come and go.
  app.on('page', () => {
    if (app.ui.panel !== 'sheets' || !tiles || !tiles.isConnected || !app.doc) return;
    for (const t of tiles.children) t.setAttribute('aria-current', String(Number(t.dataset.page) === app.doc.pageIndex));
    const cur = current();
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    sayBeside();
    sayTools();
  });
  app.on('split', sayBeside);
  app.on('change', onceAFrame(() => { if (app.ui.panel === 'sheets') sayCounts(); }));

  // ---- the tools for one sheet, wherever it is in the list -------------------------
  function rowsFor(i) {
    const { toolsFor } = app.pagesTool, name = app.sheets.label(i);
    // On a phone there is no room for two.
    const beside = app.look.phone ? [] : [{ title: 'Open on the other side', icon: 'split', off: i === across(), onclick: () => app.split.beside({ page: i }) }];
    return app.doc.writable ? [{ title: `Go to ${name.number || `page ${i + 1}`}`, icon: 'next', off: i === app.doc.pageIndex, onclick: () => goTo(i) }, ...beside, '-', ...toolsFor(i, again)]
      : [...beside, { title: 'This PDF cannot be changed', off: true }];
  }
  const menuAt = e => { const t = e.target.closest('.page-tile'); return t && app.doc ? rowsFor(Number(t.dataset.page)) : null; };
  root.addEventListener('keydown', e => {
    const t = e.target.closest('.page-tile');
    if (!t || !tiles) return;
    if (walk(e, [...tiles.children].filter(x => !x.hidden))) return;
    // Delete takes the sheet out, as in Revu, but only when one has gone to it with the keys: after a press with the mouse it is still for the markups.
    if (e.key === 'Delete' && !e.shiftKey && !e.ctrlKey && t.matches(':focus-visible') && !app.picked().length && app.doc.writable) { e.preventDefault(); e.stopPropagation(); app.pagesTool.remove(Number(t.dataset.page), again); }
  });

  app.ui.pagesSheet = pagesSheet;
  app.ui.registerPanel('sheets', { title: 'Sheets', icon: 'pages', open: pagesSheet });
}
