// The Pages sheet: a small picture of every page, and the tools that turn, add, move and take out pages.
export function initPagesSheet(app) {
  const { h, openSheet, closeSheet } = app.ui;

  let tiles = null;             // those of the list that was made last
  function pagesSheet() {
    const d = app.doc;
    if (!d) return;
    if (app.editing) app.commitEdit();
    const grid = tiles = h('div', { class: 'page-grid' });
    const counts = {};
    for (const m of app.markups) counts[m.page] = (counts[m.page] || 0) + 1;
    const queue = [];
    let running = false;
    const pump = async () => {
      if (running) return;
      running = true;
      while (queue.length && grid.isConnected && app.doc === d) {
        const { i, canvas } = queue.shift();
        let page = null;
        try {
          page = await d.pdf.getPage(i + 1);
          const vp1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: Math.min(260 / vp1.width, 200 / vp1.height) });
          canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
          // The sheet in view has a picture already: asking pdf.js would make it read the whole sheet a second time.
          if (!(await app.hasFields(d.pdf, i)) && app.viewer.copySmall(page, canvas)) continue;
          await app.revu.prepare(d.pdf, i);
          await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp, ...app.viewer.options(d.pdf) }).promise;
        } catch { /* skip this thumbnail */ }
        app.viewer.letGo(page);
      }
      running = false;
    };
    const io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        io.unobserve(en.target);
        queue.push({ i: Number(en.target.parentNode.dataset.page), canvas: en.target });
      }
      pump();
    }, { root: null, rootMargin: '200px' });
    for (let i = 0; i < d.pageCount; i++) {
      const tile = h('button', { class: 'page-tile', 'data-page': i, 'aria-current': String(i === d.pageIndex), onclick: () => { closeSheet({ soft: true }); app.goPage(i); } },
        h('canvas', { width: 4, height: 3 }),
        h('span', {}, app.sheets.nameOf(i), counts[i] ? h('span', { class: 'badge' }, `  · ${counts[i]}`) : null));
      grid.append(tile);
      io.observe(tile.querySelector('canvas'));        // not shown in the list view, so not drawn either
    }
    openSheet('Pages', [app.pagesTool.toolbar(pagesSheet), app.sheets.pagesHeader(grid), grid], { wide: true, panel: 'sheets' });
    const cur = grid.querySelector('[aria-current="true"]');
    if (cur) cur.scrollIntoView({ block: 'center' });
  }

  // Beside the drawing the list stays while one goes from sheet to sheet: it marks the one in view.
  app.on('page', () => {
    if (app.ui.panel !== 'sheets' || !tiles || !tiles.isConnected || !app.doc) return;
    for (const t of tiles.children) t.setAttribute('aria-current', String(Number(t.dataset.page) === app.doc.pageIndex));
    const cur = tiles.querySelector('[aria-current="true"]');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  });

  app.ui.pagesSheet = pagesSheet;
  app.ui.registerPanel('sheets', { title: 'Sheets', icon: 'pages', open: pagesSheet });
}
