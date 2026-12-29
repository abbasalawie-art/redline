// Two sheets side by side: the same PDF at two sheets, two PDFs, moving, drawing in either, copying, together, the bar between,
// swapped, closed, and there again after a restart (that part is split-again.js).
const { wait } = T, $ = s => document.querySelector(s), bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const settled = async () => { for (let i = 0; i < 600; i++) { if (!$('.layer.loading') && app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working)) { await wait(60); return true; } await wait(20); } return false; };
const at = (x, y) => document.elementFromPoint(x, y);
const glass = () => $('.glass').getBoundingClientRect();
/** With a mouse, in the half that is not in hand: from one point of the window to another. */
const dragThere = (x0, y0, x1, y1) => { T.ev('pointerdown', x0, y0, at(x0, y0)); for (let i = 1; i <= 6; i++) T.ev('pointermove', x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6); T.ev('pointerup', x1, y1); };
/** A point of the sheet in the other half, in the window. */
const there = (px, py) => { const r = $('#other').getBoundingClientRect(), v = app.split.other.viewer.view; return [r.left + px * v.scale + v.tx, r.top + py * v.scale + v.ty]; };
const ink = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] < 120) n++; return n; };
const near = (a, b, by = 1) => Math.abs(a - b) <= by;

await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf'));
await settled();
if (app.look.phone) return window.__errs;          // none of it there: split-more.js looks at that
await app.goPage(4); await app.goPage(1); await settled();

// ---- making it ---------------------------------------------------------------
const alone = app.el.stage.getBoundingClientRect();
$('#btn-split').click(); await settled(); await wait(250);
ok(app.split.on && app.doc.pageIndex === 4 && app.split.other.page === 1, 'the button puts the sheet looked at before beside this one, and it is in hand');
ok($('#btn-split').getAttribute('aria-pressed') === 'true' && $('.half-head.now').textContent.includes('E501'), 'the button is lit and the heading of the side in hand too');
const a = glass(), b = app.el.stage.getBoundingClientRect(), tall = app.look.tall;
ok(tall ? near(a.width, alone.width) && a.bottom <= b.top : near(a.height, b.height) && a.right <= b.left, `one ${tall ? 'above' : 'beside'} the other`);
ok(ink(app.split.other.viewer.page && $('#other .base')) > 100 && ink(app.el.base) > 100, 'both sheets are drawn');
// On half a dot of the screen every line would be smeared over two: both begin on a whole one, wherever the bar stands and whichever is in hand.
{
  const off = [], dots = v => v * devicePixelRatio, whole = v => Math.abs(dots(v) - Math.round(dots(v))) < 0.05, bar = $('#sheets [role="separator"]'), key = k => bar.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  for (const k of ['', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Enter']) {
    if (k) key(k);
    for (let i = 0; i < 2; i++) { await wait(60); for (const q of ['#stage', '#other']) { const r = $(q).getBoundingClientRect(); if (![r.left, r.top, r.width, r.height].every(whole)) off.push(`${k || 'at first'} ${q} ${r.left} ${r.top} ${r.width} ${r.height}`); } const a = $('#stage').getBoundingClientRect(), h = $('.half-head.now').getBoundingClientRect(); if (Math.abs(h.left - a.left) > 0.05 || Math.abs(h.width - a.width) > 0.05) off.push(`${k}: the heading does not stand over its half`); app.split.take(1 - app.split.act); }
  }
  ok(!off.length, `both halves begin on a whole dot of the screen${off.length ? `, but ${off.slice(0, 4).join('; ')} (${off.length})` : ''}`); await settled();
}

// ---- the first press draws -----------------------------------------------------
app.setTool('cloud');
{
  const [x, y] = there(300, 300), [x2, y2] = there(900, 700), before = $('#other .base');
  const t0 = performance.now();
  dragThere(x, y, x2, y2);
  log(`press to drawn in the script: ${Math.round(performance.now() - t0)} ms`);
  const m = app.markups[0];
  ok(app.doc.pageIndex === 1 && m && m.page === 1 && near(m.rect.x, 300, 3) && near(m.rect.w, 600, 5), 'a drag that starts in the other half draws there, at that place');
  ok(app.el.base === before && $('#base') === before, 'its picture was not drawn again');
}
ok(app.split.other.page === 4 && $('#other .still').getAttribute('viewBox') === '0 0 2384 1684', 'the schedule stays beside it');

// ---- going over with nothing in the way ------------------------------------------
app.select(null); app.setTool('select');
await wait(200);
{
  const view = { ...app.split.other.viewer.view };
  app.split.take(1 - app.split.act);
  ok(app.doc.pageIndex === 4 && near(view.scale, app.viewer.view.scale, 1e-9) && near(view.tx, app.viewer.view.tx, 0.01), 'the view of a side stays as it was');
  ok($('#other .still g[data-id]') && !$('#marks g[data-id]'), 'the cloud is on the sheet beside, not on this one');
  const [x, y] = there(300, 500);
  T.ev('pointerdown', x, y, at(x, y)); T.ev('pointerup', x, y);
  ok(app.doc.pageIndex === 1 && app.picked().length === 1 && app.picked()[0].type === 'cloud', 'one press on a markup beside picks it');
}

// ---- undo is one for the drawing ----------------------------------------------------
app.split.take(1 - app.split.act);
app.undo(); await wait(60);
ok(app.markups.length === 0 && !$('#other .still g[data-id]'), 'undo takes the cloud off the sheet beside, and that shows');
app.redo(); await wait(60);
ok(app.markups.length === 1 && !!$('#other .still g[data-id]'), 'and redo puts it back');

// ---- wheel: each on its own ---------------------------------------------------------
{
  const mine = { ...app.viewer.view }, was = app.split.other.viewer.view.scale, r = glass(), act = app.split.act;
  $('.glass').dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -300, clientX: r.left + 100, clientY: r.top + 200 }));
  ok(app.split.other.viewer.view.scale > was * 1.5 && app.viewer.view.scale === mine.scale && app.split.act === act, 'the wheel over the other half zooms that sheet and changes nothing else');
  await wait(300); await settled();
  { const v = app.split.other.viewer, b = $('#other .base'); ok($('#other .detail').style.display === 'block' || b.width / v.size.w >= v.view.scale * devicePixelRatio * 0.9, 'and it is drawn sharp there'); }
  app.split.other.viewer.fit();
}

// ---- the bar along the bottom is that of the half in hand ---------------------------
const foot = async name => {
  await wait(60); const figure = () => $('#status .st-zoom').textContent, real = () => `${Math.round(app.viewer.view.scale * 75)}%`, { w, h } = app.viewer.size, mm = v => Math.round(v * 25.4 / 72);
  const first = figure() === real(), paper = $('#status .st-paper').textContent.replace(/\s+/g, ' ').includes(`${mm(w)} × ${mm(h)} mm`), was = app.viewer.view.scale, beside = app.split.on ? app.split.other.viewer.view.scale : 0;
  $('#status .st-in').click(); await wait(60);
  ok(first && paper && near(app.viewer.view.scale / was, 1.25, 0.01) && (!beside || app.split.other.viewer.view.scale === beside) && figure() === real(), `${name}: the bar says its zoom and its paper, and Zoom in is for it (${figure()}, really ${real()}, ${(app.viewer.view.scale / was).toFixed(2)} times)`);
  app.viewer.fit(); await wait(60); ok(figure() === real(), `${name}: and follows`);
};
for (let i = 0; i < 2; i++) { app.split.take(1 - app.split.act); await settled(); await foot(`${app.split.act ? 'second' : 'first'} half in hand`); }
await settled();

// ---- together ------------------------------------------------------------------------
{
  await app.split.beside({ page: 2 }); await settled();          // now E202 where E201 was, E501 beside
  app.split.take(1 - app.split.act); await app.goPage(1); await settled();
  const o = app.split.other;
  app.viewer.setView({ scale: 0.9, tx: -400, ty: -300 });
  $('.half-link').click();
  const mid = (v, el) => ({ x: (el.clientWidth / 2 - v.view.tx) / v.view.scale, y: (el.clientHeight / 2 - v.view.ty) / v.view.scale, s: v.view.scale });
  const same = () => { const p = mid(app.viewer, app.el.stage), q = mid(app.split.other.viewer, $('#other')); return near(p.x, q.x, 0.5) && near(p.y, q.y, 0.5) && near(p.s, q.s, 0.001); };
  ok(app.split.together && same(), 'Move together: the same place of both sheets');
  app.viewer.zoomAt(1.6, 200, 200); ok(same(), 'zoomed here, it follows');
  const r = glass();
  $('.glass').dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 200, clientX: r.left + 60, clientY: r.top + 60 }));
  ok(same(), 'zoomed there, this one follows');
  const place = mid(app.viewer, app.el.stage);
  await app.goPage(3); await settled();
  ok(same() && near(mid(app.viewer, app.el.stage).x, place.x, 1), 'another sheet comes up at the same place');
  await app.goPage(5); await settled();
  { const p = mid(app.viewer, app.el.stage), q = mid(app.split.other.viewer, $('#other')); ok(near(p.x * 2, q.x, 3) && near(p.s / 2, q.s, 0.01), 'an A3 beside an A1: as far across it, twice as large'); }
  await app.goPage(1); await settled();
  app.split.keepTogether(false);
  app.viewer.setView({ tx: app.viewer.view.tx + 200 });
  app.split.keepTogether('stand');
  const d0 = mid(app.viewer, app.el.stage).x - mid(app.split.other.viewer, $('#other')).x;
  app.viewer.setView({ tx: app.viewer.view.tx - 150 });
  ok(Math.abs(d0) > 10 && near(d0, mid(app.viewer, app.el.stage).x - mid(app.split.other.viewer, $('#other')).x, 0.5), 'or as they stand now: the distance is kept');
  app.split.keepTogether(false);
  void o;
}

// ---- copying ---------------------------------------------------------------------------
{
  app.viewer.fit(); app.split.other.viewer.fit();
  app.setTool('select'); app.select(app.markups[0].id);
  const m = app.markups[0], n = app.markups.length;
  app.split.copyOver(); await wait(60);
  const c = app.markups[app.markups.length - 1];
  ok(app.markups.length === n + 1 && c.page === app.doc.pageIndex && c.page === 2 && near(c.rect.x, m.rect.x, 0.1) && near(c.rect.y, m.rect.y, 0.1), 'Copy to the other side: the same place, and that side is in hand');
  ok(app.picked().length === 1 && app.picked()[0] === c, 'the copy is picked');
  app.copySelected(); app.split.take(1 - app.split.act); app.paste(true);
  ok(app.markups[app.markups.length - 1].page === 1, 'copy here and paste there as ever');
  app.undo(); app.undo();
}

// ---- two drawings ------------------------------------------------------------------------
const one = app.doc.id;
{
  app.split.end();
  ok(!app.split.on && !$('#other') && near(app.el.stage.getBoundingClientRect().width, alone.width) && !$('.half-head'), 'one sheet again');
  await app.goPage(1); await settled();
  await app.openBytes('Example job rev C.pdf', await bytes('/tests/test-split-c.pdf')); await settled();
  const two = app.doc.id;
  await app.split.beside({ id: one }); await settled(); await wait(200);
  ok(app.split.on && app.doc.id === one && app.split.other.doc.id === two, 'another drawing on this device beside this one');
  ok([...document.querySelectorAll('.half-file')].map(x => x.textContent).join() === (app.split.act ? 'rev C · Example job,Example job' : 'Example job,rev C · Example job'), 'the headings say which file, and what tells them apart first');
  ok(app.markups.length === 1 && app.markups[0].type === 'cloud', 'with the markups of its own');
  const steps = app.undoStack.length;
  app.setTool('rect');
  const [x, y] = there(400, 400), [x2, y2] = there(800, 700);
  dragThere(x, y, x2, y2);
  ok(app.doc.id === two && app.markups.length === 1 && app.markups[0].type === 'rect' && app.undoStack.length === 1, 'drawn in the other drawing, with an undo of its own');
  app.split.take(1 - app.split.act);
  ok(app.doc.id === one && app.markups.length === 1 && app.markups[0].type === 'cloud' && app.undoStack.length === steps, 'and this one has not changed, nor what Undo has of it');
  app.copySelected(); app.select(app.markups[0].id); app.split.copyOver();
  ok(app.doc.id === two && app.markups.length === 2, 'a markup copied from one drawing to the other');
  app.split.take(1 - app.split.act);
  app.split.keepTogether('same');
  app.viewer.setView({ scale: 0.8, tx: -300, ty: -200 });
  await app.goPage(2); await settled(); await wait(100);
  ok(app.split.other.page === 1 && app.sheets.label(1, app.split.other.doc).number === 'E202', 'two revisions together: the sheet with the same number comes up beside it');
  await app.goPage(4); await settled();
  ok(app.split.other.page === 1, 'a sheet the other one does not have leaves it as it is');
  await app.goPage(1); await settled(); await wait(100);
  ok(app.split.other.page === 0, 'and back');
  app.split.keepTogether(false);
  await app.saveNow(); await wait(500);
  await app.openStored(two);
  ok(app.doc.id === two && app.split.on && app.split.other.doc.id === one, 'opening a drawing that is on the other side goes there: never the same one twice');
}

// ---- the pages of a drawing on both sides are changed --------------------------------------
{
  await app.split.beside({ page: 1 }); await settled();
  ok(app.split.other.doc === app.doc && app.doc.name === 'Example job rev C.pdf' && app.doc.pageIndex === 1 && app.split.other.page === 0, 'a sheet of this drawing on the other side, in place of the drawing that was there');
  await app.goPage(0); app.split.take(1 - app.split.act); await app.goPage(1); await settled();
  await app.pagesTool.turn(1); await settled(); await wait(200);
  ok(app.viewer.size.w === 1684 && app.split.other.viewer.size.w === 2384 && ink($('#other .base')) > 100, 'a sheet is turned: the one beside is still there');
  await app.pagesTool.turn(-1); await settled();
}

// ---- the bar between, and swapped --------------------------------------------------------------
{
  const bar = $('#split-bar'), r = bar.getBoundingClientRect(), all = $('#sheets').getBoundingClientRect();
  const to = tall ? all.top + all.height * 0.3 : all.left + all.width * 0.3;
  T.ev('pointerdown', r.left + 3, r.top + 3, bar); T.ev('pointermove', tall ? r.left + 3 : to, tall ? to : r.top + 3, bar); T.ev('pointerup', to, to, bar);
  await wait(60);
  const f = $('.half-head[data-half="0"]').getBoundingClientRect(), g = tall ? $(app.split.act ? '#other' : '#stage').getBoundingClientRect().height / all.height : f.width / all.width;
  ok(Math.abs(g - 0.3) < 0.07, `the bar is dragged: the first side has ${Math.round(g * 100)} %`);
  const page = app.doc.pageIndex, left = app.el.stage.getBoundingClientRect().left + app.el.stage.getBoundingClientRect().top;
  app.split.swap(); await wait(60);
  ok(app.doc.pageIndex === page && app.el.stage.getBoundingClientRect().left + app.el.stage.getBoundingClientRect().top !== left, 'Swap sides: the sheet in hand stays in hand, on the other side');
  bar.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await wait(60);
  ok(near(Number(bar.getAttribute('aria-valuenow')), 50), 'a double click makes them alike');
}

// ---- closing one side ------------------------------------------------------------------------------
{
  const other = app.split.other.page, i = app.split.act;
  $(`.half-head[data-half="${i}"] [aria-label="Close this side"]`).click(); await wait(100); await settled();
  ok(!app.split.on && app.doc.pageIndex === other, 'the cross of the side in hand closes it, and the other sheet has the whole room');
  await wait(300); await settled();
  ok(ink(app.el.base) > 100, 'and is drawn');
  // Either side can be the one that stays: the bar goes on with it.
  await foot('one side closed'); await app.split.beside({}); await settled(); const n = app.split.act; $(`.half-head[data-half="${n}"] [aria-label="Close this side"]`).click(); await wait(100); await settled(); await foot('closed once more');
  await app.split.beside({}); await settled(); $(`.half-head[data-half="${1 - app.split.act}"] [aria-label="Close this side"]`).click(); await wait(100); await settled(); ok(!app.split.on, 'the side not in hand closed'); await foot('the other side closed');
}
return window.__errs;
