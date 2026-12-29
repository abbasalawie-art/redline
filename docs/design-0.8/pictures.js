// The pictures of this folder, taken from the app itself with made-up drawings only. pictures.mjs runs it in every look they are for:
//   node docs/design-0.8/pictures.mjs [count side …]          all, or those whose name begins so
const { hands } = await import('/tests/hands.js'), { $, until, tapOn, type } = hands({ app, T, hand, ok }), { put } = await import('/tests/defects-set.js'), { makeSet, badSet } = await import('/tests/made-set.mjs'), L = app.PDFLib, store = await import('/js/store.js');
const { pc, phone, tall } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, want = typeof ONLY === 'undefined' ? [] : ONLY;          // ONLY: written above this by pictures.mjs
const file = async url => new Uint8Array(await (await fetch(url)).arrayBuffer()), of = (all, text) => [...all].find(b => b.getClientRects().length && b.textContent.trim().startsWith(text));
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(150); };
const close = async () => { app.ui.closeSheet(); app.ui.closePop(); if (app.ui.panel) app.ui.togglePanel(app.ui.panel); app.setTool('select'); app.select(null); await T.wait(120); };
const open = async (name, bytes) => { await close(); for (const d of await store.listDocs()) await app.removeStored(d.id); await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); };
const go = async i => { await app.goPage(i); await ready(); }, tap = (x, y) => (app.look.touch ? T.touch : T.tap).call(T, x, y);
/** One picture; it says so if the app has not come as far as it is to be seen. */
const pic = async (name, there = true) => { if (want.length && !want.some(w => name.startsWith(w))) return; $('toast').hidden = true; await T.wait(900);          // the sheet is drawn sharp after it has been moved
  ok(there, name); await shot(name);
};
const part = async (what, fn) => { if (want.length && !want.some(w => what.startsWith(w) || w.startsWith(what))) return; try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } };
app.prefs.tabClosed = true; app.me.set({ name: 'M. Tester', firm: 'Example Engineers' });

await part('check', async () => {
  if ((!pc && !phone && !dark) || (tall && !phone)) return;
  await open('Sample set.pdf', await makeSet(L, badSet())); app.setcheck.open(); await until(() => app.setcheck.now && !app.work.on); await T.wait(300);
  const yes = of(document.querySelectorAll('#sheet button'), 'Yes'); if (yes) { await tapOn(yes); await T.wait(200); } $('sheet').querySelector('.sheet-body').scrollTop = 0;
  if (phone) { const f = app.setcheck.now.check.flags.find(x => x.sheets.length > 1); await app.setcheck.go(f.sheets[0], f); await ready(); await pic('check-phone', !!document.querySelector('.set-act')); return; }
  await pic(pc ? 'check-pc' : 'check-ipad', app.setcheck.now.check.flags.length === 7); if (!pc) return;
  const eye = [...document.querySelectorAll('#sheet [aria-expanded]')].find(b => /twice/.test(b.getAttribute('aria-label'))); await tapOn(eye); await T.wait(1500);
  eye.scrollIntoView({ block: 'start' }); await pic('check-pc-blocks', eye.getAttribute('aria-expanded') === 'true');
});

await part('count', async () => {
  if (dark || (tall && !phone)) return;
  const truth = (await (await fetch('/tests/test-symbols.json')).json()), key = k => document.querySelector(`.alike [data-k="${k}"]`), idle = () => until(() => app.alike.showing && !app.alike.run.busy);
  await open('Example lighting.pdf', await file('/tests/test-symbols.pdf'));
  const start = async (page, at) => { await go(page); app.alike.start(); await T.wait(80); tap(...at); await idle(); await T.wait(300); };
  const at = truth.E101.D1[7]; if (phone) { app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 200 - at[0] * 1.6, ty: 190 - at[1] * 1.6 }, { settle: true }); await T.wait(80); tap(at[0] + 2.8, at[1]); await idle(); await T.wait(300); app.viewer.setView({ scale: 0.75, tx: -60, ty: -40 }, { settle: true }); } else await start(0, [at[0] + 2.8, at[1]]);
  if (!pc) await pic(phone ? 'count-phone' : 'count-ipad', app.alike.run.sum.counted === 24);
  if (phone) { key('check').click(); await until(() => app.alike.walk); await pic('count-phone-check', !!app.alike.walk); return; } if (!pc) return;
  key('all').click(); await until(() => app.alike.run.all && !app.alike.run.busy); await T.wait(300); app.viewer.fit(); const by = document.querySelector('.al-sheets'); if (by) { by.open = true; await T.wait(100); }
  await pic('count-pc', app.alike.run.all);
  app.alike.close(); await go(2); app.alike.start(); await T.wait(80); const [x, y] = truth.E102.EM1[1]; app.viewer.setView({ scale: 2, tx: 500 - x * 2, ty: 400 - y * 2 }, { settle: true }); await T.wait(150); T.drag(x - 7, y - 4, x + 7, y + 10); await idle(); await T.wait(300); app.viewer.fit(); await pic('count-scan', app.alike.run.sum.toCheck > 0);
});

await part('reply', async () => {
  if ((tall && !phone) || (!pc && !phone && !dark)) return;
  await open('Example comments.pdf', await file('/tests/revu-reply.pdf')); app.me.set({ name: 'M. Tester' }); app.replies.open(app.getMarkup('CALLOUTCLOSEDXXX')); await until(() => document.querySelector('.rv-note')); await T.wait(200); app.viewer.fit();
  await pic(pc ? 'reply-pc' : phone ? 'reply-phone' : 'reply-ipad', document.querySelectorAll('.rv-note').length > 2);
});

await part('stamp', async () => {
  if (dark || (!pc && !phone)) return;
  await open('Example set.pdf', await file('/tests/test-set.pdf')); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: 'EX1001', address: '', rev: 'B' });
  app.prefs.signature = { aspect: 2.6, strokes: [Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [t, 0.5 - 0.42 * Math.cos(t * 17) * (1 - 0.75 * t) + 0.08 * Math.sin(t * 5)]; })] }; app.savePrefs();
  await app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); if (phone) { await tapOn(document.querySelector('.rs-tile.add')); await pic('stamp-phone', !!$('rs-title')); return; }
  await pic('stamp-pc', document.querySelectorAll('.rs-tile').length === 7);
  await tapOn([...document.querySelectorAll('.rs-tile')].find(t => t.getAttribute('aria-label') === 'REVIEWED WITH COMMENTS')); await tapOn(of(document.querySelectorAll('#sheet button'), 'Change the stamp')); await until(() => $('rs-title'));
  for (const label of ['Revision', 'Drawn signature']) { const t = [...document.querySelectorAll('.rs-ticks label')].find(l => l.textContent.trim() === label); if (!t.querySelector('input').checked) await tapOn(t); await T.wait(100); }
  type('Checked against the design only. Dimensions to be confirmed on site.', $('rs-note')); await tapOn(document.querySelector('#sheet .box-foot .primary')); await T.wait(200); app.ui.closeSheet(); await go(3);
  await app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); await tapOn([...document.querySelectorAll('.rs-tile')].find(t => t.getAttribute('aria-label') === 'REVIEWED WITH COMMENTS')); await tapOn(document.querySelector('#sheet .row .primary')); await until(() => app.tool === 'stamp');
  T.tap(150, 110); await until(() => app.tool === 'select'); await T.wait(200); await pic('stamp-on-sheet', app.picked().length === 1 && !!app.picked()[0].rs);
});

await part('side', async () => {
  if (dark || phone) return;
  await open('Example job.pdf', await file('/tests/test-split.pdf')); await go(4); await go(1); app.viewer.fit(); app.setTool('cloud'); T.drag(225, 225, 735, 690); app.setTool('arrow'); T.drag(1100, 660, 900, 380); app.setTool('select'); app.select(null); await T.wait(100);
  if (pc) { app.ui.togglePanel('sheets'); await T.wait(400); }
  await app.split.beside({}); await until(() => app.split.on); await ready(); await T.wait(400);
  app.split.take(app.views.findIndex(v => v.page === 1)); await ready(); for (const v of app.views) v.viewer.fit(); if (pc) { const s = 0.56; app.viewer.setView({ scale: s, tx: 40 - 740 * s, ty: 40 - 220 * s }, { settle: true }); }
  await pic(pc ? 'side-pc' : tall ? 'side-ipad-portrait' : 'side-ipad', app.split.on && app.views.map(v => v.page).sort().join() === '1,4'); await app.split.end();
});

await part('trade', async () => {
  if (dark || (tall && !phone)) return;
  await open('Northshore House E101-E102.pdf', await file('/tests/defects.pdf')); await put(app, {}); app.savePrefs(); await T.wait(300);
  const primary = () => [...$('sheet').querySelectorAll('button.primary')].filter(b => b.getClientRects().length).at(-1);
  if (phone) { app.defects.lists(); await until(primary); await pic('trade-phone', true); return; }
  if (pc) {
    app.ui.togglePanel('defects'); await T.wait(300); app.defects.show({ show: 'late' }); await T.wait(200); app.viewer.fit(); await pic('trade-pc', true); app.defects.show({ show: 'all' });
    // The list itself: its first page, and the first sheet of the drawing in it.
    const { buildLists } = await import('/js/trade-lists.js'), { lists: [l] } = await buildLists(app, ['Electrical'], { kind: 'pdf', sheets: 'sheets' }, { say() {}, async breath() { return true; } }), d = await app.loadPdfjs(l.bytes.slice(), { ask: false });
    const page = async (n, width, name) => {
      if (want.length && !want.some(w => name.startsWith(w))) return;
      const p = await d.getPage(n), v = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
      await p.render({ canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise; await fetch(`/__save?name=${name}.png`, { method: 'POST', body: await new Promise(r => c.toBlob(r)) }); ok(true, name);
    };
    await page(1, 910, 'trade-list'); let n = 2; for (; n < d.numPages; n++) { const { width, height } = (await d.getPage(n)).getViewport({ scale: 1 }); if (width > 1500 && width > height) break; } await page(n, 1656, 'trade-list-sheet'); return;
  }
  app.setTool('pin'); tap(700, 560); await until(() => $('sheet').querySelector('textarea')); await T.wait(200); await pic('trade-ipad-pin', app.ui.boxOpen()); app.ui.closeSheet(); app.undo(); await close();
  app.defects.lists(); await until(primary); await tapOn(primary()); await until(() => /ready/.test(($('sheet').querySelector('h2') || {}).textContent)); await pic('trade-ipad-lists', true);
});
