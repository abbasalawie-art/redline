// What has the cursor, tried with real keys and a real mouse (`hand` in drive.mjs): a box, a small list and the start page take
// it and give it back, a button that was clicked lets go of it when one works on the drawing, the properties keep it while they
// are drawn again, and Enter presses the button that has it.
//   node tests/drive.mjs tests/features/keyboard.js [--size 1680x950 | --ipad | --phone] [--dark]
const $ = id => document.getElementById(id), at = () => document.activeElement;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading')); await T.wait(300); };
const name = (e = at()) => (e === document.body ? 'nothing' : `${e.id ? `#${e.id} ` : ''}"${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)}"`);
const seen = e => !!e && e.getClientRects().length > 0;
const button = (label, within) => [...within.querySelectorAll('button')].find(b => seen(b) && [b.textContent.trim(), b.getAttribute('aria-label')].includes(label));
const touch = matchMedia('(pointer: coarse)').matches, press = e => (touch ? hand.tap(e) : hand.click(e));
const field = key => $('props').querySelector(`[data-key="${key}"]`);
const clear = () => { app.menu.close(); app.ui.closePop(); while (app.ui.boxOpen()) app.ui.closeSheet(); if (app.ui.panel) app.ui.closeSheet(); app.select(null); app.setTool('select'); at().blur(); };
/** Where the Tab key goes in so many steps. */
const walk = async (n, each) => { for (let i = 0; i < n; i++) { await hand.key('Tab'); if (at() !== document.body) each(at()); } };

await T.fresh('/tests/test-features-b.pdf', 'No scale.pdf'); await ready(); clear();

// ---- a box ------------------------------------------------------------------------------------------------
{ const from = $('btn-list'); from.focus(); await hand.key('Alt+Shift+L'); await until(() => app.ui.boxOpen()); await T.wait(100);
  ok(app.ui.boxOpen() && $('sheet').contains(at()), `a question comes up and has the cursor (${name()})`);
  await hand.key('Tab'); const first = name(); ok($('sheet').contains(at()) && at().matches('button, input'), `one Tab is at the first thing to press in it (${first})`);
  const behind = new Set(); await walk(45, e => { if (!$('sheet').contains(e)) behind.add(name(e)); });
  ok(!behind.size, `and nothing behind the veil can be reached${behind.size ? `: ${[...behind].slice(0, 5).join(', ')}` : ''}`);
  await hand.key('Esc'); await T.wait(50); ok(!app.ui.boxOpen() && at() === from, `closed, the cursor is back where it was (${name()})`); clear(); }
if (!app.look.phone) {
  // Over a panel, which waits under it: that one is behind the veil as well.
  await app.ui.togglePanel('find'); await T.wait(150); const own = $('sheet').querySelector('input'); own.focus(); app.ui.alert('A question', 'Something about this drawing.'); await T.wait(50);
  ok($('sheet').contains(at()) && !$('sheet').contains(own), `a box over a panel takes it too (${name()})`); let under = 0; await walk(12, e => { if ($('waiting').contains(e)) under++; }); ok(!under, 'and the panel under it cannot be reached');
  await hand.key('Esc'); await T.wait(50); ok(at() === own && !own.closest('[inert]'), `then the panel has it back (${name()})`); clear();
}
if (app.look.phone) {
  // The row of tools stays free under All tools: it can be pressed.
  await press(button('All tools', $('rail'))); await T.wait(150); const up = app.ui.boxOpen(); await press(button('All tools', $('rail'))); await T.wait(150); ok(up && !app.ui.boxOpen(), 'All tools is pressed again to put them away'); clear();
}
app.ui.toast('Something was done'); app.ui.settingsSheet(); await until(() => $('set-author')); ok(!$('toast').closest('[inert]'), 'a message is still read out over a box'); clear();

// ---- the start page -------------------------------------------------------------------------------------------
{ const from = $('btn-list'), home = $('home'); from.focus(); await hand.key('Shift+Tab'); from.focus(); app.ui.showHome(true); await until(() => button('Open a PDF', home));
  ok(home.contains(at()), `the start page over a drawing has the cursor (${name()})`);
  const behind = new Set(), menus = app.look.pc ? $('menus') : null; await walk(30, e => { if (!home.contains(e) && !(menus && menus.contains(e))) behind.add(name(e)); });
  ok(!behind.size, `and what it covers cannot be reached${behind.size ? `: ${[...behind].slice(0, 5).join(', ')}` : ''}`);
  button('Back to drawing', home).focus(); await hand.key('Enter'); await T.wait(50); ok(home.hidden && at() === from && !from.closest('[inert]'), `put away with Enter the cursor is back (${name()})`); clear(); }

// ---- a small list ---------------------------------------------------------------------------------------------
{ const pop = $('pop'); app.setTool('rect'); await T.wait(80); field('width').focus(); await hand.key('Space'); await T.wait(80);
  const was = app.optionsOf('rect').width; ok(!pop.hidden && pop.contains(at()) && at().getAttribute('aria-pressed') === 'true', `the widths, opened with a key: the cursor is on the one in use (${name()})`);
  await hand.key('Tab'); const next = at().textContent.trim(); await hand.key('Enter'); await T.wait(80);
  ok(pop.hidden && String(app.optionsOf('rect').width) === next && next !== String(was) && at() === field('width'), `the next one taken with Enter (${was} to ${app.optionsOf('rect').width}), and the cursor is on the field again (${name()})`);
  await hand.key('Space'); await T.wait(50); const open = !pop.hidden; await hand.key('Esc'); await T.wait(50); ok(open && pop.hidden && at() === field('width') && app.tool === 'rect', `Esc closes the list and gives it back too (${name()})`);
  app.setProp('width', was); clear(); }

// ---- the properties are drawn again after every choice -----------------------------------------------------------
{ app.setTool('text'); await T.wait(80); const bold = !!app.optionsOf('text').bold; field('bold').focus(); await hand.key('Space'); await T.wait(50); const one = at() === field('bold'); await hand.key('Space'); await T.wait(50);
  ok(one && at() === field('bold') && !!app.optionsOf('text').bold === bold, `Bold switched on and off with two presses of the space bar (${name()})`);
  const keep = () => $('props').querySelector('.keep'); keep().focus(); await hand.key('Space'); await T.wait(50); ok(app.lock && at() === keep(), `the lock keeps it (${name()})`); await hand.key('Space'); ok(!app.lock, 'and lets go again'); clear();
  app.setTool('rect'); T.drag(400, 500, 700, 700); await T.wait(80); app.select(app.markups[0].id); await T.wait(50); const n = app.markups.length;
  button('Copy', $('props')).focus(); await hand.key('Enter'); await T.wait(80); ok(app.markups.length === n + 1 && at() === button('Copy', $('props')), `so does Copy (${name()})`); app.undo(); clear(); while (app.undoStack.length) app.undo(); }

// ---- a button that was clicked ------------------------------------------------------------------------------------
{ const box = app.look.phone ? button('Callout', $('rail')) : button('Box', $('rail')), k = app.look.phone ? 'callout' : 'rect';
  await press(box); await T.wait(60); const took = app.tool === k; if (app.look.phone) app.setTool('rect'); T.drag(400, 500, 700, 700); await T.wait(80); const n = app.markups.length, tool = app.tool;
  await hand.key('Space'); await T.wait(60); ok(took && n === 1 && app.tool === tool && app.markups.length === n && at() === document.body, `a tool clicked and a box drawn: the space bar does not press the button again (${tool}, then ${app.tool}, ${name()})`); clear();
  if (app.doc.pageCount > 1) { await press($('btn-next')); await ready(); const page = app.doc.pageIndex; T.tap(300, 300); await hand.key('Space'); await T.wait(300); ok(page === 1 && app.doc.pageIndex === 1, `next sheet, then a press on the drawing: the space bar does not turn again (sheet ${app.doc.pageIndex + 1})`); await app.goPage(0); await ready(); }
  if (!app.look.phone) {
    // The field of a panel lets go as well: the next key is for the drawing.
    T.drag(400, 500, 700, 700); await app.ui.togglePanel('find'); await T.wait(150); const f = $('sheet').querySelector('input'); await press(f); await T.wait(60); const typing = at() === f; const m = app.markups[0], p = T.c(m.rect.x, m.rect.y + m.rect.h / 2);
    if (touch) await hand.tap(...p); else await hand.click(...p); await T.wait(80); const picked = app.picked().length; await hand.key('Delete'); await T.wait(60);
    ok(typing && picked === 1 && !app.getMarkup(m.id), `the cursor in a panel, then a markup picked: Delete is for the markup (${picked} picked, ${app.markups.length} left)`); app.undo(); clear();
  }
  while (app.undoStack.length) app.undo(); }

// ---- Esc in the middle of a drag ------------------------------------------------------------------------------------
{ app.setTool('rect'); T.drag(400, 500, 700, 700); await T.wait(80); const m = app.markups[0], was = JSON.stringify(m.rect), undo = app.undoStack.length, stage = app.el.stage;
  const hold = async (a, b, ...c) => { const p = T.c(...a), q = T.c(...b); T.ev('pointerdown', ...p, document.elementFromPoint(...p) || stage); T.ev('pointermove', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); T.ev('pointermove', ...q); await T.wait(40); for (const k of c) await hand.key(k); T.ev('pointermove', q[0] + 15, q[1] + 15); T.ev('pointerup', q[0] + 15, q[1] + 15); await T.wait(60); };
  app.setTool('select'); app.select(m.id); await T.wait(80); await hold([m.rect.x, m.rect.y + m.rect.h / 2], [900, 900], 'Esc');
  ok(JSON.stringify(app.getMarkup(m.id).rect) === was && app.undoStack.length === undo && app.picked().length === 1, 'Esc while a markup is being moved puts it back, and it stays picked');
  app.setTool('rect'); await hold([900, 900], [1200, 1100], 'Esc'); ok(app.markups.length === 1 && app.tool === 'rect', 'Esc while a box is being drawn: there is none, and the tool stays'); await hand.key('Esc'); ok(app.tool === 'select', 'the next Esc puts the tool down');
  app.select(m.id); await T.wait(60); await hold([m.rect.x, m.rect.y + m.rect.h / 2], [900, 900]); ok(JSON.stringify(app.getMarkup(m.id).rect) !== was && app.undoStack.length === undo + 1, 'without it the markup is moved'); clear(); while (app.undoStack.length) app.undo(); }

// ---- the ring that shows where one is --------------------------------------------------------------------------------
if (!app.look.phone) {
  // The bars end at the edge of the window, so the ring has to lie inside them.
  const out = []; let n = 0;
  for (const bar of ['status', 'tabs', 'side'].map($)) for (const b of [...bar.querySelectorAll('button')].filter(e => seen(e) && !e.disabled)) {
    b.focus({ focusVisible: true }); const c = getComputedStyle(b), r = b.getBoundingClientRect(), more = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset), p = bar.getBoundingClientRect();
    if (!b.matches(':focus-visible') || c.outlineStyle === 'none') { out.push(`none on ${name(b)}`); continue; }
    n++; if (r.left - more < p.left - 0.6 || r.top - more < p.top - 0.6 || r.right + more > p.right + 0.6 || r.bottom + more > p.bottom + 0.6) out.push(name(b));
  }
  at().blur(); ok(n > 8 && !out.length, `the ring round a button is seen whole in the status bar, the tabs and the strip${out.length ? `: not ${out.slice(0, 6).join(', ')}` : ''}`);
} else {
  // A box begins right under its heading, and what stands first in it may be a field.
  await app.search.open(); await T.wait(150); const f = $('sheet').querySelector('input'); f.focus({ focusVisible: true }); const c = getComputedStyle(f), more = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset), top = f.closest('.sheet-body').getBoundingClientRect().top;
  ok(c.outlineStyle !== 'none' && f.getBoundingClientRect().top - more >= top - 0.6, `the ring round the first field of a box is seen whole (${more} px, ${Math.round(f.getBoundingClientRect().top - top)} px of room)`); clear();
}

// ---- Enter ------------------------------------------------------------------------------------------------------------
{ const list = $('btn-list'); list.focus(); await hand.key('Enter'); await until(() => app.ui.boxOpen() || app.table.open, 1500); ok(app.ui.boxOpen() || app.table.open, 'Enter presses the button that has the cursor: Markups'); if (app.table.open) app.table.toggle(); clear();
  if (app.look.pc) { button('Settings', $('side')).focus(); await hand.key('Enter'); ok(await until(() => $('set-author'), 1500), 'and Settings'); clear();
    app.setTool('polyline'); T.tap(300, 400); T.tap(600, 400); T.tap(600, 700); await hand.key('Enter'); await T.wait(60); ok(app.markups.length === 1 && app.markups[0].type === 'polyline' && !app.tools.tapping, 'on the drawing it still ends a shape'); app.undo(); clear();
    $('btn-undo').focus(); app.setTool('rect'); const from = button('Box', $('rail')); from.focus(); await hand.key('Tab'); ok($('rail').contains(at()) && at() !== from, `Tab goes from button to button in the bars (${name()})`); clear(); } }

// ---- names ----------------------------------------------------------------------------------------------------------------
if (app.look.pc) {
  const bare = [...$('app').querySelectorAll('button')].filter(b => seen(b) && !b.title && ![...b.querySelectorAll('span, b')].some(s => s.textContent.trim() && getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().width > 2) && !b.innerText.trim());
  ok(!bare.length, `every button that is only a picture says what it is under the mouse${bare.length ? `: not ${bare.map(b => name(b)).join(', ')}` : ''}`);
  ok(/Ctrl\+E/.test($('btn-export').title) && /Ctrl\+Z/.test($('btn-undo').title) && /PageDown/.test($('btn-next').title), `with its key (${$('btn-export').title})`);
} else ok(!$('btn-export').title && !$('btn-undo').title, 'no tooltips where there is no mouse');
