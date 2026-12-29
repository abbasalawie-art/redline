// Two sheets side by side, and the rest of the app: fingers beside a Pencil, a text being typed, layers, what was found, the overlay, the keys and the phone.
const { wait } = T, $ = s => document.querySelector(s), bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const settled = async () => { for (let i = 0; i < 600; i++) { if (!$('.layer.loading') && app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working)) return void (await wait(60)); await wait(20); } };
const press = (type, x, y, more = {}, el = document.elementFromPoint(x, y)) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, ...more }));
const key = (k, more) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true, ...more }));

await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf')); await app.goPage(4); await app.goPage(1); await settled();
if (app.look.phone) {
  ok(!$('#btn-split') || $('#btn-split').offsetWidth === 0, 'no button for it on the phone');
  await app.split.beside({ page: 4 }); await wait(200);
  ok(!app.split.on, 'and it does not split');
  return window.__errs;
}
await app.split.beside(); await settled(); await wait(200);

// ---- fingers beside a Pencil: they move the paper, a short tap changes sides ----------------
{
  const was = { pen: app.penSeen, f: app.prefs.fingerDraws }; app.penSeen = true; app.prefs.fingerDraws = false; app.setTool('pen');
  const r = $('.glass').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, act = app.split.act, v = app.split.other.viewer, tx = v.view.tx, g = $('.glass');
  press('pointerdown', x, y); for (let i = 1; i < 6; i++) press('pointermove', x + i * 12, y, {}, g); press('pointerup', x + 60, y, {}, g);
  ok(app.split.act === act && Math.abs(v.view.tx - tx - 60) < 1 && !app.markups.length, 'a finger moves the sheet beside and draws nothing');
  const s0 = v.view.scale;
  press('pointerdown', x - 40, y, { pointerId: 8 }, g); press('pointerdown', x + 40, y, { pointerId: 9, isPrimary: false }, g);
  press('pointermove', x - 80, y, { pointerId: 8 }, g); press('pointermove', x + 80, y, { pointerId: 9 }, g);
  press('pointerup', x - 80, y, { pointerId: 8 }, g); press('pointerup', x + 80, y, { pointerId: 9 }, g);
  ok(app.split.act === act && Math.abs(v.view.scale / s0 - 2) < 0.05, 'two fingers zoom it');
  v.fit();
  press('pointerdown', x, y); press('pointerup', x, y, {}, g);
  ok(app.split.act !== act && !app.markups.length, 'a tap takes it in hand, and leaves no dot');
  Object.assign(app, { penSeen: was.pen }); app.prefs.fingerDraws = was.f; app.setTool('select');
}

// ---- a text being typed is finished when the other side is pressed ------------------------------
{
  app.setTool('text');
  const [sx, sy] = [app.el.stage.getBoundingClientRect().left + 200, app.el.stage.getBoundingClientRect().top + 220];
  T.ev('pointerdown', sx, sy, document.elementFromPoint(sx, sy)); T.ev('pointerup', sx, sy); await wait(150);
  const e = document.activeElement; ok(!!app.editing, 'a text is open');
  if ('value' in e) e.value = 'CHECK'; else e.textContent = 'CHECK';
  e.dispatchEvent(new Event('input', { bubbles: true }));
  const page = app.doc.pageIndex; app.split.take(1 - app.split.act); await wait(80);
  ok(!app.editing && app.markups.some(m => m.page === page && JSON.stringify(m).includes('CHECK')) && $('#other .still g[data-id]'), 'it is kept, on the sheet it was typed on');
  app.setTool('select');
}

// ---- the keys ---------------------------------------------------------------------------------------
{ const act = app.split.act; key('1'); ok(app.split.act !== act, 'Ctrl+1 goes to the other side'); key('2'); await wait(60); ok(app.split.on, 'Ctrl+2 with two sheets leaves them'); key('@', { code: 'Digit2', shiftKey: true }); await wait(60); ok(!app.split.on, 'Ctrl+Shift+2 puts one away'); key('2'); await settled(); await wait(200); ok(app.split.on, 'and Ctrl+2 brings it back'); }

// ---- an overlay belongs to the side it was laid on --------------------------------------------------
{
  await app.compare.begin?.(new File([await bytes('/tests/test-split-c.pdf')], 'rev C.pdf', { type: 'application/pdf' })); await settled(); await wait(300);
  if (app.compare.on) {
    ok(app.el.stage.classList.contains('comparing'), 'an overlay on the side in hand');
    app.split.take(1 - app.split.act); ok(app.compare.on && !app.el.stage.classList.contains('comparing'), 'its bar is not on the other one');
    app.split.take(1 - app.split.act); ok(app.el.stage.classList.contains('comparing'), 'and comes back with it'); app.compare.stop();
  } else log('no overlay in this build');
}

// ---- a layer goes on both sides ------------------------------------------------------------------------
{
  app.split.end(); await wait(60);
  const red = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] - d[i + 1] > 60 && Math.abs(d[i + 1] - d[i + 2]) < 40) n++; return n; };
  await app.openBytes('layers.pdf', await bytes('/tests/test-features.pdf')); await settled(); await wait(500);
  const reds = []; for (let i = 0; i < app.doc.pageCount; i++) { await app.goPage(i); await settled(); reds.push(red(app.el.base)); }
  const two = reds.map((n, i) => [n, i]).filter(([n]) => n > 50).map(([, i]) => i);
  log(`red (power) on the sheets: ${reds.join(', ')}`);
  if (two.length > 1) {
    await app.goPage(two[0]); await app.split.beside({ page: two[1] }); await settled(); await wait(200);
    // what stays red are the coloured fringes of small text
    const was = [red($('#other .base')), red(app.el.base)];
    app.layers.open(); await wait(500);
    const line = [...$('#layerpanel').querySelectorAll('.lay-line')].find(e => (e.querySelector('.lay-name > :first-child, b') || {}).textContent === 'E-POWER');
    (line.matches('button') ? line : line.querySelector('.lay-flip')).click(); await wait(600); await settled(); await wait(300);
    const now = [red($('#other .base')), red(app.el.base)];
    ok(was[0] > 40 && was[1] > 40 && now[0] < was[0] / 2 && now[1] < was[1] / 2, `a layer goes off on both sides: ${was} -> ${now}`);
    app.layers.close?.();
  }
}

// ---- what follows the drawing in hand ----------------------------------------------------------------------
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await wait(30); } return false; };
const go = () => app.split.take(1 - app.split.act), tab = id => $(`.tab[data-tab="${id}"]`), said = e => (e.textContent || '').trim(), seen = e => !!e && !e.hidden && e.getBoundingClientRect().width > 0;
const mark = (page, id, more = {}) => ({ id, type: 'rect', page, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 300, y: 300, w: 200, h: 120 }, ...more });
const click = e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y), how = { pointerType: app.look.pc ? 'mouse' : 'touch' }; press('pointerdown', x, y, how, t); press('pointerup', x, y, how, document.elementFromPoint(x, y)); };
const menuOf = async e => { const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 9, clientY: r.top + 9 })); await wait(60); const rows = [...document.querySelectorAll('#menu [role^="menuitem"]')], names = rows.map(said); return { names, pick: n => rows[names.findIndex(x => x.startsWith(n))].click() }; };
app.split.end(); for (const t of [...app.tabs.list]) await app.removeStored(t.id);
const ONE = '2024-117 Ground floor lighting rev C.pdf', TWO = '2024-117 Ground floor lighting rev D.pdf';
await app.openBytes(ONE, await bytes('/tests/test-split-c.pdf')); const one = app.doc.id;
app.markups = [mark(0, 'mine-1')]; app.changed();
await app.openBytes(TWO, await bytes('/tests/test-split.pdf')); const two = app.doc.id;
app.markups = [mark(1, 'their-1'), mark(3, 'their-2')]; app.changed(); await app.goPage(1); await settled();

// The tabs: the lit one is in hand, the one on the other side is up as well.
{
  const rows = await menuOf(tab(one).querySelector('.tab-go')); ok(rows.names[0] === 'Open on the other side', `a tab can be opened on the other side (${rows.names})`);
  rows.pick('Open on the other side'); await until(() => app.split.on && app.doc.id === one); await settled(); await wait(200);
  ok(app.split.on && app.doc.id === one && app.split.other.doc.id === two, 'that puts it on the other side, in hand');
  const plain = e => { const c = getComputedStyle(e).backgroundColor; return c; };
  ok(tab(one).classList.contains('cur') && !tab(two).classList.contains('cur') && seen(tab(two).querySelector('.tab-side')) && said(tab(two).querySelector('.tab-side')) === '(other side)' && !seen(tab(one).querySelector('.tab-side')), 'its tab is the lit one, the other says "(other side)"');
  ok(tab(two).querySelector('.tab-go').getAttribute('aria-label').startsWith(`${TWO} (other side)`), `that is read out as well (${tab(two).querySelector('.tab-go').getAttribute('aria-label')})`);
  ok(new Set([plain(tab(one)), plain(tab(two)), 'rgba(0, 0, 0, 0)']).size === 3, `it has a tint of its own (${plain(tab(two))})`);
  const none = await menuOf(tab(two).querySelector('.tab-go')); ok(!none.names.some(n => n === 'Open on the other side'), 'the one that is there already is not offered again'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);

  const { viewer } = app.split.other, { pdf } = app.split.other.doc; tab(two).querySelector('.tab-go').click(); await until(() => app.doc.id === two); await wait(100);
  ok(app.split.on && app.viewer === viewer && app.doc.pdf === pdf, 'a press on that tab takes its half, and opens nothing again');
  ok(tab(two).classList.contains('cur') && seen(tab(one).querySelector('.tab-side')), 'then that tab is the lit one');
}
// Two names that differ only at the end: what differs is there in full, however little room there is.
{
  const own = [...document.querySelectorAll('.half-head .half-own')]; ok(own.map(said).join() === (app.split.act ? 'rev C,rev D' : 'rev D,rev C') || own.map(said).sort().join() === 'rev C,rev D', `the headings begin with what tells the two apart (${own.map(said)})`);
  const w = $('#app').style.width, [h1, h2] = [...document.querySelectorAll('.half-head')].map(h => h.getBoundingClientRect()), over = h2.top > h1.bottom, tight = over ? h1.width : app.look.pc ? 442 : 346;
  // 346 is what is left on an iPad with the sheets open; on a PC the two go one above the other before that. Where they do, each has the whole width: made that narrow the window would be a phone's, which has no second half.
  if (!over) $('#app').style.width = `${$('#app').offsetWidth - (document.querySelector('.half-head').offsetWidth - tight) * 2}px`;
  await wait(120);
  const head = document.querySelector('.half-head').getBoundingClientRect(), whole = [...document.querySelectorAll('.half-head')].every(h => { const o = h.querySelector('.half-own'), a = o.getBoundingClientRect(), b = h.getBoundingClientRect(); return o.scrollWidth <= o.clientWidth + 1 && a.left >= b.left && a.right <= b.right && h.scrollWidth <= h.clientWidth + 1; });
  ok(Math.abs(head.width - tight) < 3 && whole, `also with ${Math.round(head.width)} px for a half`); await shot('more-346'); $('#app').style.width = w; await wait(120);
  ok(document.querySelectorAll('.half-head .tab-dot').length === 2, 'both have changes that are in no file: each heading has its dot'); app.markSaved(); await wait(60);
  const dots = [...document.querySelectorAll('.half-head')].map(h => !!h.querySelector('.tab-dot')); ok(!dots[app.split.act] && dots[1 - app.split.act], 'with the one in hand saved the other one keeps it');
}
// The table, what was found, and the lines for the snaps.
{
  const rows = () => [...document.querySelectorAll('#tablelist .tl-row, .tl-row')].filter(seen).length; if (!app.table.open) app.table.toggle(); await wait(200);
  const n = rows(); go(); await wait(200); const m = rows(); ok(n === 2 && m === 1, `the table is that of the drawing in hand (${n} rows, then ${m})`); app.table.toggle(); go(); await wait(100);

  app.setTool('line'); await until(() => app.snap.state === 'on' && app.snap.index); go(); await until(() => app.snap.state === 'on' && app.snap.index); const { took } = app.snap; let read = 0; const real = app.doc.pdf.getPage; void real;
  for (let i = 0; i < 2; i++) { go(); if (!app.snap.index || app.snap.state !== 'on') read++; await wait(150); }
  ok(!read && app.snap.took === took, 'the lines of both are kept: a snap works at once on the side that is taken'); app.setTool('select');
}
// Find: another sheet of the same drawing leaves what was found; another drawing has nothing of it.
{
  if (app.doc.id !== two) { go(); await wait(100); }
  app.search.open(); await wait(150); $('#sheet input[type=search]').value = 'EXAMPLE JOB'; $('#sheet .fi-top .btn.primary').click(); await until(() => app.search.found > 3); const n = app.search.found, doc = app.doc.id; app.search.step(1); await until(() => $('#found .found.now')); await settled(); const at = app.doc.pageIndex;
  ok(n >= 6 && $('#stage').contains($('#findbar')) && seen($('#findbar')), `found on all sheets (${n})`); app.search.step(1); await until(() => app.doc.pageIndex === at + 1); await settled(); await wait(100);
  ok(app.doc.id === doc && $('#found .found.now') && app.search.found === n && app.split.other.doc.id === one, 'the next one is on the next sheet, in the half in hand'); if (app.ui.panel === 'find') await app.ui.togglePanel('find');
  go(); await wait(100); ok(!app.search.found && !seen($('#findbar')) && !$('#found .found'), 'the other drawing has nothing of it');
  await app.goPage(0); await app.split.beside({ page: 1 }); await settled(); app.search.open(); await wait(150); $('#sheet input[type=search]').value = 'EXAMPLE JOB'; $('#sheet .fi-top .btn.primary').click(); await until(() => app.search.found > 1); const k = app.search.found; if (app.ui.panel === 'find') await app.ui.togglePanel('find'); go(); await wait(100);
  ok(app.search.found === k && $('#found .found') && seen($('#findbar')), 'one drawing on both sides: what was found is there on the other one too');
  await app.openStored(two); if (!app.split.on || app.split.other.doc.id !== one) { app.split.end(); await app.openStored(one); await app.split.beside({ id: two }); } await settled();
}
// Closing.
{
  const { doc } = app; await app.tabs.close(app.split.other.doc.id, { quiet: true });
  ok(!app.split.on && app.doc === doc && app.tabs.list.length === 1, 'closing the tab of the other side closes that half');
  await app.openStored(one); await app.split.beside({ id: two }); await settled(); await app.tabs.close(two, { quiet: true });
  ok(!app.split.on && app.doc.id === one && app.markups.length === 1 && !$('#sheets'), 'closing the one in hand closes its half: the other one is in hand, with its markups');
  await app.openStored(two); await app.openStored(one); await app.split.beside(); await settled(); ok(app.split.on && app.split.other.doc === app.doc, 'one drawing on both sides'); await app.tabs.close(one, { quiet: true });
  ok(!app.split.on && app.doc.id === two && app.tabs.list.length === 1, 'closing that is one sheet, of the drawing beside it in the row');
}
// How many keep their PDF open: the one on the other side does not count, and is never closed.
{
  await app.openStored(one); await app.split.beside({ id: two }); await settled(); const up = app.split.other.doc;
  for (const n of ['a', 'b', 'c', 'd']) { await app.openBytes(`more ${n}.pdf`, await bytes('/tests/test-2page.pdf')); await wait(80); }
  const open = app.drawings().filter(r => r.doc.pdf && r.doc !== app.doc && r.doc !== up).length;
  ok(app.split.on && app.split.other.doc === up && !!up.pdf && open === (app.look.pc ? 2 : 1), `with five more opened the other side still shows its sheet, and besides the two ${open} ${open === 1 ? 'is' : 'are'} ready`);
  for (const t of app.tabs.list.filter(x => x.name.startsWith('more'))) await app.tabs.close(t.id, { quiet: true });
}
app.split.end(); for (const t of [...app.tabs.list]) await app.removeStored(t.id);

// The list of sheets.
{
  await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf')); await app.goPage(1); await settled(); await app.ui.togglePanel('sheets'); await wait(200);
  const tile = i => $(`.page-tile[data-page="${i}"]`); let rows = await menuOf(tile(4)); ok(rows.names.includes('Open on the other side'), `a sheet in the list: ${rows.names.slice(0, 3).join(', ')}`);
  rows.pick('Open on the other side'); await until(() => app.split.on && app.doc.pageIndex === 4); await settled(); await wait(200);
  ok(app.split.on && app.split.other.page === 1 && app.doc.pageIndex === 4, 'puts it beside the one in view');
  ok(app.look.pc === (app.ui.panel === 'sheets'), app.look.pc ? 'the list stays' : 'and the list goes: with it each half would be 346 px wide');
  if (app.ui.panel !== 'sheets') { await app.ui.togglePanel('sheets'); await wait(200); }
  ok('beside' in tile(1).dataset && said(tile(1)).endsWith('(other side)') && document.querySelectorAll('.page-tile[data-beside]').length === 1 && getComputedStyle(tile(1).querySelector('canvas')).boxShadow.includes('0px 0px 0px 2px'), 'the one on the other side is framed, and says so');
  await shot('more-sheets'); go(); await wait(60); ok('beside' in tile(4).dataset && !('beside' in tile(1).dataset), 'with the other half in hand it is the other one');
  rows = await menuOf(tile(3)); ok(rows.names.filter(n => n === 'Open on the other side').length === 1, 'and so does the row with two sheets up');
  const { act } = app.split; rows.pick('Open on the other side'); await until(() => app.doc.pageIndex === 3); await settled(); ok(app.split.act === 1 - act && app.split.other.page === 1, 'that shows it there');
  if (app.ui.panel !== 'sheets') { await app.ui.togglePanel('sheets'); await wait(200); }
  tile(2).click(); await until(() => app.doc.pageIndex === 2); await settled(); ok(app.look.pc === (app.ui.panel === 'sheets'), app.look.pc ? 'picked from the list, it stays on a PC' : 'on the iPad it closes when one is picked for a half');
  if (app.ui.panel === 'sheets') await app.ui.togglePanel('sheets');
}
// Undo of what nobody sees.
{
  const toast = () => (seen($('#toast')) ? said($('#toast')) : ''); app.ui.toast(''); app.markups.push(mark(1, 'u-1')); const { act } = app.split;
  app.pushUndo(); app.markups.push(mark(4, 'u-2')); app.changed(); app.pushUndo(); app.markups.push(mark(1, 'u-3')); app.changed(); await wait(50);
  app.undo(); await wait(50); ok(!toast().includes('Undone'), 'taken back on the other side it can be seen, and nothing is said');
  app.undo(); await wait(50); ok(toast().startsWith('Undone on E501') && toast().includes('Show'), `on a third sheet it is said where (${toast()})`);
  [...$('#toast').querySelectorAll('button')].find(b => said(b) === 'Show').click(); await until(() => app.doc.pageIndex === 4); ok(app.doc.pageIndex === 4 && app.split.act === act && app.split.other.page === 1, 'Show brings it up in the half in hand');
  app.redo(); await wait(50); ok(!toast().startsWith('Done again'), 'and Redo is seen there'); app.markups = []; app.changed();
}
// Dark drawing is for both.
{
  const light = c => { const d = c.getContext('2d').getImageData(4, 4, 1, 1).data; return d[0] + d[1] + d[2]; }; await settled(); const was = [light(app.el.base), light($('#other .base'))];
  app.darkSheet.choose(!app.darkSheet.on); await until(() => light(app.el.base) !== was[0] && light($('#other .base')) !== was[1]); await settled(); await wait(200); const now = [light(app.el.base), light($('#other .base'))];
  ok(Math.abs(was[0] - was[1]) < 9 && Math.abs(now[0] - now[1]) < 9 && Math.abs(now[0] - was[0]) > 500, `dark drawing is for both sides (${was} -> ${now})`); const look = e => { const c = getComputedStyle(e); return `${c.backgroundColor} ${c.boxShadow}`; }, [a, b] = [look($('#stage .layer')), look($('#other .layer'))]; ok(a === b && !a.startsWith('rgb(255'), `the paper under them is the same: nothing white shows before a sheet is there (${a} | ${b})`); app.darkSheet.choose(!app.darkSheet.on); await settled(); await wait(200);
}
// Links, and the way back.
app.split.end(); for (const t of [...app.tabs.list]) await app.removeStored(t.id);
{
  await app.openBytes('Linked.pdf', await bytes('/tests/test-features.pdf')); await app.goPage(0); await settled(); await app.split.beside({ page: 2 }); await settled(); go(); await until(() => app.links.list().length > 2);
  const l = app.links.list().find(x => x.kind === 'page'), from = app.doc.pageIndex, { act } = app.split, other = app.split.other.page; await app.links.tap(l.id); await until(() => app.doc.pageIndex !== from); await settled(); await wait(350);
  const to = app.doc.pageIndex, bar = $('#linkback'); ok(app.split.act === act && to !== from && app.split.other.page === other, 'a link opens in the half in hand'); ok(seen(bar), `with a way back (${said(bar)})`);
  go(); await wait(100); go(); await wait(100); go(); await wait(100); ok(seen(bar) && app.split.act !== act, `going to and fro does not lose it (${said(bar)})`); go(); await wait(100);
  bar.querySelector('.linkback-go').click(); await until(() => app.doc.pageIndex === from); await wait(350); ok(app.doc.pageIndex === from && !seen(bar) && app.split.other.page === other, 'and it goes back there');
  // One press on a link of the half that is not in hand.
  { app.setTool('select'); const r = l.rect, v = app.viewer.view, st = $('#stage').getBoundingClientRect(), x = st.left + v.tx + (r.x + r.w / 2) * v.scale, y = st.top + v.ty + (r.y + r.h / 2) * v.scale, mine2 = app.split.act, t = (type, e = document.elementFromPoint(x, y)) => press(type, x, y, { pointerType: app.look.pc ? 'mouse' : 'touch' }, e);
    go(); await wait(100); t('pointerdown'); t('pointerup'); await until(() => app.doc.pageIndex === to, 4000); await settled(); await wait(400); ok(app.split.act === mine2 && app.doc.pageIndex === to, 'one press on a link of the other half takes that half, and follows the link there'); bar.querySelector('.linkback-go').click(); await until(() => app.doc.pageIndex === from); await wait(400); }
  // A link of one half, and the other is taken before its sheet is there: it stays in the half it was tapped in.
  const slow = app.doc.pdf.getPage.bind(app.doc.pdf); let free; const gate = new Promise(go2 => { free = go2; }); app.doc.pdf.getPage = async n => { if (n === to + 1) await gate; return slow(n); };
  const v = app.viewer; void app.links.tap(l.id); await wait(80); go(); const view = { ...app.viewer.view }; free(); await until(() => v.shown === to); await wait(300); delete app.doc.pdf.getPage;
  ok(v.shown === to && app.split.other.page === to && app.viewer.view.scale === view.scale && app.viewer.view.tx === view.tx, 'one that arrives late moves only the half it was tapped in');
}
// A form on the half that is not in hand: one press, and it is filled in.
app.split.end(); for (const t of [...app.tabs.list]) await app.removeStored(t.id);
{
  await app.openBytes('Form.pdf', await bytes('/tests/test-form.pdf')); await settled(); const form = app.doc.id; await until(() => $('#fields .fld')); const n = document.querySelectorAll('#fields .fld').length;
  await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf')); await app.split.beside({ id: form }); await settled(); await until(() => $('#fields .fld')); go(); await wait(100);
  const there = document.querySelectorAll('#other .still [data-field]').length; ok(there === n && n > 3, `the fields of a form are seen on the half that is not in hand too (${there} of ${n})`); app.setTool('select');
  const fs = await app.forms.fieldsOf(0, app.split.other.doc), k = fs.findIndex(f => f.type === 'check'), box = $(`#other .still [data-field="0:${k}"] .fld-box`), was = fs[k].initial; click(box); await wait(150);
  ok(app.doc.id === form && app.doc.form[fs[k].name] === !was, 'one press on a tick box there ticks it'); const t = fs.findIndex(f => f.type === 'text'); go(); await wait(100); click($(`#other .still [data-field="0:${t}"] .fld-box`)); await until(() => $('#sheet input, #sheet textarea'));
  $('#sheet input, #sheet textarea').value = 'Level 1'; app.ui.closeSheet(); await wait(100); go(); await wait(100); ok(said($(`#other .still [data-field="0:${t}"]`)) === 'Level 1', 'and one on a line opens it; the answer is seen on the other side, too');
  await app.split.beside({ id: form }); await wait(100);
}
// Three more that must not go wrong: the PDFs of a folder looked at in passing, a markup shown on another sheet, a drawing that comes back newer.
app.split.end(); for (const t of [...app.tabs.list]) await app.removeStored(t.id);
{
  const S = await import('/js/store.js'); await app.openBytes('Kept.pdf', await bytes('/tests/test-split.pdf')); await app.goPage(1); await app.openBytes('Looked at 1.pdf', await bytes('/tests/test-split-c.pdf'), { passing: true }); const p1 = app.doc.id; await app.split.beside({ page: 1 }); await settled();
  await app.openBytes('Looked at 2.pdf', await bytes('/tests/test-2page.pdf'), { passing: true }); await wait(100); ok(app.split.on && app.split.other.doc.id === p1 && !!app.split.other.doc.pdf && !app.isPassing(p1), 'one that is only looked at stays as long as it stands on the other side'); app.split.end(); await app.dropPassing(); await wait(100);
  await app.openStored(p1); await app.openStored(app.tabs.list.find(t => t.name === 'Kept.pdf').id); const kept = app.doc.id; app.markups = [mark(4, 'late')]; app.changed(); await app.split.beside({ id: p1 }); await settled(); await app.saveNow(); await wait(200);
  const there = await S.getDoc(kept), old = app.split.other.doc.pdf; await S.saveDoc({ ...there, updated: there.updated + 5000, markups: [mark(1, 'newer-1'), mark(1, 'newer-2')] }); app.holdSave(null); await until(() => app.split.other.doc && app.split.other.doc.pdf !== old, 12000); await settled();
  ok(app.split.on && app.split.other.page === 1 && document.querySelectorAll('#other .still .marks [data-id^="newer"]').length === 2, `a newer copy that a backup brought in is what the other side shows (${app.split.on}, sheet ${app.split.on && app.split.other.page + 1}, ${[...document.querySelectorAll('#other .still .marks [data-id]')].map(e => e.dataset.id)})`); go(); ok(app.markups.length === 2 && app.markups.every(m => m.id.startsWith('newer')), 'and what is in hand when it is taken');
  await app.goPage(0); app.markups.push(mark(4, 'far')); app.changed(); const mine = app.split.act, slow = app.doc.pdf.getPage.bind(app.doc.pdf); let free; const gate = new Promise(r => { free = r; }); app.doc.pdf.getPage = async n => { if (n === 5) await gate; return slow(n); };
  void app.reveal(app.getMarkup('far')); await wait(60); go(); const v = { ...app.viewer.view }; free(); await until(() => app.split.other.viewer.shown === 4); await wait(100); delete app.split.other.doc.pdf.getPage;
  ok(app.split.act !== mine && !app.picked().length && app.viewer.view.scale === v.scale && app.viewer.view.tx === v.tx, 'a markup that is gone to while the other half is taken moves nothing there'); app.split.end();
}
return window.__errs;
