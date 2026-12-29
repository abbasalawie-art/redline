// The menus: the line at the top of the PC, what a right-click and holding a finger offer, and the keys. Everything through the
// screen, with a real mouse, a real finger and real keys (`hand` in drive.mjs) wherever it is about those.
//   node tests/drive.mjs tests/features/menus.js [--size 1680x950 | --ipad | --phone] [--dark] --timeout 280
const $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)], at = () => document.activeElement;
const until = async (f, ms = 6000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const seen = e => !!e && e.getClientRects().length > 0;
const { pc: PC, pad: PAD, phone: PHONE } = app.look;
const clone = o => JSON.parse(JSON.stringify(o));

// ---- the hand: a right button and a finger that stays ----------------------------------------------------------------------
const send = (...what) => new Promise(res => { const key = Math.random().toString(36).slice(2); window.__shots[key] = res; window.__say(JSON.stringify({ send: what, key })); });
const mouse = (type, x, y, o = {}) => ['Input.dispatchMouseEvent', { type, x, y, ...o }], glass = (type, p) => ['Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] }];
const rightAt = (x, y) => send(mouse('mouseMoved', x, y), mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 }), mouse('mouseReleased', x, y, { button: 'right', clickCount: 1 }));
const hoverAt = e => { const r = e.getBoundingClientRect(); return send(mouse('mouseMoved', r.left + r.width / 2, r.top + r.height / 2)); };
/** Holding a finger still at a point of the window for so long, `by` pixels moved on the way, then lifting it. */
async function holdAt(x, y, ms = 650, by = 0) { await send(glass('touchStart', [x, y])); if (by) await send(glass('touchMove', [x + by, y])); await T.wait(ms); const up = isOpen(); await send(glass('touchEnd')); await T.wait(60); return up; }
/** What brings the menu up here: the right button on the PC, holding elsewhere. At a point of the sheet, once it lies still. */
const ask = async (x, y) => { await T.wait(40); const [a, b] = T.c(x, y); if (PC) await rightAt(a, b); else await holdAt(a, b); await T.wait(60); };
const key = k => (k === 'Menu' ? send(...['rawKeyDown', 'keyUp'].map(type => ['Input.dispatchKeyEvent', { type, key: 'ContextMenu', code: 'ContextMenu', windowsVirtualKeyCode: 93 }])) : hand.key(k));
const press = e => (PC ? hand.click(e) : hand.tap(e));

// ---- reading a menu ------------------------------------------------------------------------------------------------------------
const menu = $('menu'), isOpen = () => !menu.hidden, lists = () => [...menu.querySelectorAll('.menu-rows')];
const rowOf = b => ({ b, title: b.querySelector('.menu-title').textContent, key: (b.querySelector('.menu-key') || {}).textContent || null, off: b.getAttribute('aria-disabled') === 'true', on: b.getAttribute('aria-checked') });
const rows = (i = lists().length - 1) => (lists()[i] ? [...lists()[i].querySelectorAll('.menu-row')].map(rowOf) : []);
/** "A, B | C": the rows, with a stroke for a rule. */
const said = (i = lists().length - 1) => (lists()[i] ? [...lists()[i].children].map(e => (e.className === 'menu-rule' ? '|' : e.querySelector('.menu-title').textContent)).join(', ').replace(/, \|, /g, ' | ') : 'no menu');
const row = title => rows().find(r => r.title === title);
const word = name => $$('#menus [role="menuitem"]').find(b => b.textContent === name);
const drop = async name => { app.menu.close(); await hand.click(word(name)); await T.wait(30); };
const names = () => (at() === document.body ? 'nothing' : (at().querySelector && at().querySelector('.menu-title') ? at().querySelector('.menu-title').textContent : at().id || at().getAttribute('aria-label') || at().textContent.trim()));
const title = () => (app.ui.boxOpen() ? $('sheet').querySelector('h2').textContent : null);
const clear = () => { app.menu.close(); app.ui.closePop(); for (let i = 0; i < 5 && app.ui.boxOpen(); i++) app.ui.closeSheet(); if (app.ui.panel) app.ui.closeSheet(); if (app.table.open) app.table.toggle(); app.tools.cancelPending({ discard: true }); app.setTool('select'); app.select(null); if (at() !== document.body) at().blur(); };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading')); await T.wait(300); };

await T.fresh('/tests/test-features.pdf', 'E101 Ground floor.pdf'); await ready(); clear();
app.prefs.author = 'A. Tester';
const prompts = []; let answer = null; window.prompt = (q, v) => { prompts.push([q, v]); return answer; }; window.confirm = () => false;

// ---- one of everything on the first sheet ------------------------------------------------------------------------------------------
app.setTool('rect'); T.drag(300, 300, 520, 420); const RECT = app.markups[0].id;
app.setTool('cloud'); T.drag(700, 300, 900, 420); const CLOUD = app.markups[1].id;
app.setTool('dim'); T.drag(300, 560, 700, 560); const DIM = app.markups[2].id;
app.setTool('count'); T.tap(900, 560); T.tap(960, 560); const COUNT = app.markups[3].id;
app.tools.startAt('text', { x: 1100, y: 420 }); $('editor').value = 'Downlight'; $('editor').dispatchEvent(new Event('input')); app.commitEdit(); const TEXT = app.markups[4].id;
app.tools.startAt('pin', { x: 1200, y: 600 }); await T.wait(80); clear(); const PIN = app.markups.find(m => m.type === 'pin').id;
app.setTool('sketch'); T.drag(300, 700, 420, 780); const SKETCH = app.markups[app.markups.length - 1].id;
clear();
const M = id => app.getMarkup(id), bin = id => { const b = app.shapesOf(M(id)).bbox; return [b.x + b.w / 2, b.y + b.h / 2]; };
/** A point on the line of a shape that is not filled: the middle of its upper edge. */
const edge = id => { const m = M(id); return m.rect ? [m.rect.x + m.rect.w * 0.3, m.rect.y] : m.p1 ? [m.p1.x + (m.p2.x - m.p1.x) * 0.3, m.p1.y] : m.pts ? m.pts[0] : bin(id); };
const FIRSTS = clone(app.markups);
ok(app.markups.length === 7, `seven markups to work with (${app.markups.map(m => m.type).join()})`);

/** As long as there is only a stand-in for the overlay (overlay.js) nothing offers one. */
const LAID = row => (app.overlay.missing ? '' : `${row}, `);
/** The rows of 0.8: each is there from the moment its part of the program is. */
const NEW = (part, words) => (app[part].ready ? words : '');
const ALIGNED = 'Left, Centre, Right, Top, Middle, Bottom | Space across, Space down';
const SNAPS = 'Snaps on | Endpoint, Midpoint, Intersection, Centre, Quadrant, Perpendicular, Nearest';

// ---- the line at the top ------------------------------------------------------------------------------------------------------------
if (PC) {
  const LAST8 = [NEW('defects', 'Defects'), NEW('replies', 'Replies, Next one to answer')].filter(Boolean).join(', ');
  const WANT = {
    File: 'Open, Files on this device | Save, Save as, Export, Flatten into a copy, Text to Word | Back up or restore | Settings',
    Edit: 'Undo, Redo | Cut, Copy, Paste, Paste in place, Duplicate, Delete | Select all | Line up, Group, Ungroup, Order',
    View: `Fit page, Fit width, Actual size, Zoom in, Zoom out | Files, Sheets, Layers, Symbols, Properties, Measurements, ${NEW('defects', 'Defects, ')}Find, ${NEW('replies', 'Replies, ')}Markups table | ${NEW('split', 'Two sheets side by side, ')}${LAID('Overlay')}Links on this sheet, Snaps, Level and upright | Dark mode`,
    Document: `Next sheet, Previous sheet, First sheet, Last sheet | Turn clockwise, Turn anticlockwise, Blank page, Add a PDF, Pull out pages, Delete page | ${LAID('Overlay another PDF')}What changed, Bring markups to a new revision, Go on checking${NEW('setcheck', ' | Check a drawing set')}`,
    Markup: `Select, Lasso | Text, Highlight, Pen, Eraser, Cloud, Cloud+, Callout, Symbols, Image, Snapshot | Line, Arrow, Polyline, Box, Ellipse, Polygon | Signature, Pin${NEW('reviewStamp', ', Review stamps')} | Markups table, Add legend, Excel, Site report${LAST8 ? ` | ${LAST8}` : ''}`,
    Measure: `Run, Area, Length, Count, ${NEW('alike', 'Count a symbol, ')}To scale | Drawing scale, Measure something known, Check every sheet | Snaps`,
    Help: `Keyboard shortcuts | Redline ${app.version}`,
  };
  ok($$('#menus [role="menubar"] > [role="menuitem"]').map(b => b.textContent).join() === Object.keys(WANT).join(), 'seven words, in the order of Revu');
  for (const [name, want] of Object.entries(WANT)) {
    await drop(name); const r = lists()[0].getBoundingClientRect(), w = word(name).getBoundingClientRect();
    // Dark drawing comes with a later part: it may stand after Dark mode, and nowhere else.
    ok(said().replace(/, Dark drawing$/, '') === want.replace('Run, Area, Length', 'Length, Run, Area'), `${name}: ${said()}`);
    ok(Math.abs(r.left - w.left) < 2 && Math.abs(r.top - w.bottom) < 2 && r.right <= innerWidth && r.bottom <= innerHeight, `it drops down from its word and is all in the window (${Math.round(r.left - w.left)}, ${Math.round(r.top - w.bottom)})`);
    ok(word(name).getAttribute('aria-expanded') === 'true' && menu.querySelectorAll('.menu-row').length === rows().length, `${name} says that it is open`);
  }
  { await drop('Edit'); const b = row('Cut').b, r = b.getBoundingClientRect(), pic = row('Copy').b.querySelector('svg').getBoundingClientRect(); ok(Math.round(r.height) === 28 && Math.round(pic.width) === 16, `a row is 28 high, its picture 16 (${r.height}, ${pic.width})`); const w = word('Edit').getBoundingClientRect(); ok(Math.round(w.height) === 26, 'the word 26'); }

  // Lists of their own, with the mouse: they open by themselves, and stay while one goes over to them across other rows.
  app.selectMany([RECT, CLOUD, TEXT]); await drop('Edit'); await hoverAt(row('Line up').b); await T.wait(60); ok(lists().length === 2 && said() === ALIGNED, `Line up: ${said()}`);
  { const over = rows(0).find(r => r.title === 'Ungroup').b; await hoverAt(over); await T.wait(60); ok(lists().length === 2, 'on the way to it across another row it stays'); await hoverAt(lists()[1].querySelector('.menu-row')); await T.wait(400); ok(lists().length === 2, 'and there it stays for good'); await hoverAt(over); await T.wait(400); ok(lists().length === 1, 'resting on another row puts it away'); }
  await hoverAt(row('Order').b); await T.wait(400); ok(said() === 'Bring forward, Send back, To front, To back', `Order: ${said()}`);
  await drop('View'); await hoverAt(row('Snaps').b); await T.wait(60); ok(said() === SNAPS, `Snaps: ${said()}`);
  { const was = app.snap.kinds.find(k => k.id === 'qua').on, r = row('Quadrant'); ok(r.on === String(was), 'with a tick at those that are on'); await hand.click(r.b); ok(app.snap.kinds.find(k => k.id === 'qua').on === !was && !isOpen(), 'a click changes one'); app.snap.setKind('qua', was); }
  await drop('Measure'); await hoverAt(row('Snaps').b); await T.wait(60); ok(said() === SNAPS, 'in Measure as well'); clear();

  // One open, the mouse goes to another word; the word again; beside it.
  await drop('File'); await hoverAt(word('Edit')); await T.wait(40); ok(said().startsWith('Undo') && word('File').getAttribute('aria-expanded') === 'false', 'while one is open the mouse only has to move to another');
  await hand.click(word('Edit')); await T.wait(40); ok(!isOpen(), 'a click on the word of the open one puts it away'); await hand.click(word('Edit')); await T.wait(40); ok(isOpen(), 'and brings it back'); app.menu.close();
  await hoverAt(word('View')); await T.wait(60); ok(!isOpen(), 'with none open moving over them opens nothing');
  { await drop('Edit'); const [x, y] = T.c(1500, 1200), n = app.markups.length; app.setTool('rect'); await hand.click(x, y); await T.wait(40); ok(!isOpen() && app.markups.length === n, 'a click on the drawing only puts it away'); clear(); }

  // The keys.
  const rail = $('rail').querySelector('button'); rail.focus(); await hand.key('F10'); ok(names() === 'File', `F10 goes to the words (${names()})`); await hand.key('Right'); await hand.key('Right'); ok(names() === 'View', 'the arrows go along them'); await hand.key('End'); await hand.key('Right'); ok(names() === 'File', 'and round'); await hand.key('Left'); ok(names() === 'Help', 'both ways');
  ok($$('#menus [tabindex="0"]').length === 1 && $$('#menus [tabindex="0"]')[0] === word('Help'), 'the Tab key stops at them once');
  await hand.key('Home'); await hand.key('Down'); ok(isOpen() && names() === 'Open', `down opens it, on its first row (${names()})`); await hand.key('Right'); ok(said().startsWith('Undo'), 'right goes to the next menu'); await hand.key('Left'); await hand.key('Left'); ok(said().startsWith('Keyboard shortcuts'), 'left to the one before, round the end');
  await hand.key('Esc'); ok(!isOpen() && at() === word('Help'), `Esc puts it away, the cursor on its word (${names()})`); await hand.key('Esc'); ok(at() === document.body, 'and once more leaves the line');
  app.selectMany([RECT, CLOUD, TEXT]); await hand.key('F10'); await hand.key('Right'); await hand.key('Enter'); ok(isOpen() && !!at().closest('.menu-row'), `Enter opens one (${names()})`); await hand.key('l'); ok(names() === 'Line up', 'a letter goes to a row'); await hand.key('Right'); ok(names() === 'Left' && lists().length === 2, 'right goes into its list'); await hand.key('Right'); ok(said().startsWith('Fit page'), 'and once more to the next menu');
  await hand.key('Left'); await hand.key('l'); await hand.key('Enter'); await hand.key('Down'); await hand.key('Down'); const lefts = () => [RECT, CLOUD, TEXT].map(id => Math.round(app.shapesOf(M(id)).bbox.x + app.shapesOf(M(id)).bbox.w)); await hand.key('Enter');
  ok(!isOpen() && new Set(lefts()).size === 1, `Enter does what the row says: lined up on the right (${lefts()})`); ok(at() === document.body, 'then the arrow keys are for the drawing again'); { const x = M(RECT).rect.x; await hand.key('Right'); ok(M(RECT).rect.x > x, 'and move the markups'); } app.undo(); app.undo(); clear();
  // Going down the rows: a grey one is passed over.
  await hand.key('F10'); await hand.key('Right'); await hand.key('Down'); { const off = rows().filter(r => r.off).map(r => r.title), went = []; for (let i = 0; i < rows().length; i++) { went.push(names()); await hand.key('Down'); } ok(off.length > 3 && !went.some(t => off.includes(t)), `the arrows pass over the grey rows (${off.join(', ')})`); }
  { const grey = rows().find(r => r.off), n = app.markups.length; await hand.click(grey.b); ok(isOpen() && app.markups.length === n, `a click on a grey row does nothing (${grey.title})`); } clear();
  // The cursor stays where it was when the mouse is used.
  await hand.key('Ctrl+F'); await until(() => at().type === 'search'); { const field = at(); await drop('Edit'); await hand.key('Esc'); ok(at() === field, `a menu gives the cursor back to a field (${names()})`); } clear();
}

// ---- what is not in this version is not offered ---------------------------------------------------------------------------------------
{ const strip = $$('#side button').filter(seen).map(b => b.getAttribute('aria-label')), more = app.ui.moreEntries().filter(e => !e.when || e.when()).map(e => (typeof e.title === 'function' ? e.title() : e.title)), key = app.keys.list.some(d => /overlay/i.test(d[2]));
  if (app.overlay.missing) ok(!strip.includes('Overlay') && !$$('#side .sep').some(seen) && !more.some(t => /overlay/i.test(t)) && !key, `no button, row or key for an overlay while there is none (${strip.join(', ')})`);
  else ok((PHONE || strip.includes('Overlay')) && more.includes('Overlay another PDF'), 'the overlay has its button and its row');
  ok(more.some(t => /Compare|What changed/.test(t)), 'what changed between two revisions is there'); }

// ---- a key and its row do the same --------------------------------------------------------------------------------------------------
const calls = [], spied = [];
/** Note that something was called. `through`: and do it. */
const spy = (o, k, through = false) => { const was = o[k]; o[k] = (...a) => { calls.push(`${k}(${a.map(x => (x && typeof x === 'object' && !x.type ? JSON.stringify(x) : typeof x === 'object' ? 'event' : x)).join()})`); return through ? was(...a) : undefined; }; spied.push(() => { o[k] = was; }); };
const unspy = () => { for (const f of spied.splice(0)) f(); calls.length = 0; };
const doing = async () => { await T.wait(90); await until(() => $('busy').hidden, 8000); };
/** All of the state a menu or a key can change, with names that do not differ from one time to the next. */
function now() {
  const ids = new Map(app.markups.map((m, i) => [m.id, i])), groups = new Map(), v = app.viewer.view;
  const plain = ({ id, made, group, mpp, ...r }) => { if (group && !groups.has(group)) groups.set(group, groups.size); return [r, group ? groups.get(group) : null]; };
  return JSON.stringify({
    tool: app.tool, border: app.prefs.tools.text.border, markups: app.markups.map(plain), picked: app.picked().map(m => ids.get(m.id)), steps: [app.undoStack.length, app.redoStack.length], page: app.doc.pageIndex,
    view: [v.scale, v.tx, v.ty].map(n => Math.round(n * 100) / 100), panel: app.ui.panel, box: title(), snaps: app.snap.on, level: app.snap.level, table: app.table.open, menu: isOpen(), typing: !!app.editing, dark: app.theme.dark, word: at().getAttribute('role') === 'menuitem' && !isOpen(), calls,
  });
}
const SHEET = 1;                     // the middle one: next, previous, first and last all lead somewhere
let BASE = null;
/** The same again before each: five markups, one group, steps to take back and to do again, something copied, three picked. */
async function reset() {
  const docked = !!app.ui.panel || app.table.open; clear(); if (docked) await T.wait(60);            // the drawing gets its room back a moment later
  if (app.doc.pageIndex !== SHEET) { await app.goPage(SHEET); await ready(); }
  app.snap.toggle(false); app.snap.level = true; app.prefs.tools.text.border = false;
  app.markups = clone(BASE); app.undoStack.length = app.redoStack.length = 0; app.changed();
  app.viewer.fit(); app.viewer.zoomAt(1.7, 200, 200);
  app.select('k-a'); app.copySelected(); app.nudge(1, 0); await T.wait(0); app.pushUndo(); M('k-b').color = '#1d4ed8'; app.changed(); app.undo();
  app.selectMany(['k-a', 'k-c']); calls.length = 0;
}
await app.goPage(SHEET); await ready();
app.setTool('dim'); await T.wait(700); clear();            // it asks about the scale of a sheet once
{ const m = (id, x, y, more = {}) => ({ id, page: SHEET, type: 'rect', k: 1, color: '#e11d2a', width: 2, opacity: 1, fill: null, rect: { x, y, w: 120, h: 80 }, ...more });
  BASE = [m('k-a', 200, 200), m('k-b', 500, 260), m('k-c', 820, 330, { group: 'g' }), m('k-d', 1100, 400, { group: 'g' }), { ...m('k-t', 0, 0), type: 'text', rect: undefined, text: 'Note', textColor: '#e11d2a', fontSize: 20, border: false, box: { ax: 300, ay: 600, align: 'l', w: 300 } }].map(clone); }
/** What is not the same in two of those. */
const differs = (a, b) => { a = JSON.parse(a); b = JSON.parse(b); return Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k} ${JSON.stringify(a[k])}, by the key ${JSON.stringify(b[k])}`).join('; '); };
/** What 0.8 brings is asked for in other scripts; here it only has to be called. With two sheets there are keys that do nothing with one. */
const spy8 = () => { spy(app.replies, 'next'); for (const f of ['beside', 'end', 'take']) spy(app.split, f); };
const two = on => { const { split } = app; if (on && !split.on) { const was = Object.getOwnPropertyDescriptor(split, 'on'); Object.defineProperty(split, 'on', { value: true, configurable: true, writable: true }); one = () => Object.defineProperty(split, 'on', was); } else if (!on && one) { one(); one = null; } };
let one = null;
/** The keys as the browser is to press them. */
const real = k => k.replace(/\+\+$/, '+=').replace(/^\+$/, '=');

if (PC) {
  spy8(); spy(app.files, 'openPicker'); spy(app.files, 'save'); spy(app.kit, 'picture'); spy(app, 'copySelected', true); spy(app.ui, 'deliver'); { const was = app.buildPdf; app.buildPdf = async o => { calls.push(`buildPdf ${JSON.stringify(o)}`); return new Uint8Array(3); }; spied.push(() => { app.buildPdf = was; }); }
  for (const f of ['turn', 'blank', 'remove', 'extract', 'addPdf']) spy(app.pagesTool, f);
  let n = 0; const wrong = [], unlisted = [], listed = new Set(app.keys.list.flatMap(d => d[1].map(k => k.replace(/=$/, '+'))));
  await reset(); const todo = [];
  for (const name of ['File', 'Edit', 'View', 'Document', 'Markup', 'Measure', 'Help']) {
    await drop(name); for (const r of rows()) if (r.key) todo.push([name, r.title, r.key]);
    for (const r of rows()) if (r.b.getAttribute('aria-haspopup')) { await hand.click(r.b); await T.wait(40); if (lists().length > 1) for (const s of rows(1)) if (s.key) todo.push([name, `${r.title} › ${s.title}`, s.key]); }
  }
  const FIRST = { V: () => app.setTool('rect') };          // it does nothing with that tool in hand
  for (const [name, path, k] of todo) {
    if (!listed.has(k)) unlisted.push(k);
    await reset(); if (FIRST[k]) FIRST[k](); const before = now(), steps = path.split(' › ');
    await drop(name); if (steps[1]) { await hand.click(row(steps[0]).b); await T.wait(40); }
    const r = row(steps[steps.length - 1]); if (r.off) { wrong.push(`${name} > ${path} is grey`); continue; }
    r.b.scrollIntoView({ block: 'nearest' }); await T.wait(20); await hand.click(r.b);          // (the longest menu does not fit into a low window)
    await doing(); const one = now();
    await reset(); if (FIRST[k]) FIRST[k](); await hand.key(real(k)); await doing(); const two = now(); n++;
    if (one !== two || one === before) wrong.push(`${name} > ${path} (${k}): ${one === before ? 'nothing changed' : differs(one, two)}`);
  }
  ok(!wrong.length && n > 50, `every row with a key does what its key does (${n} rows)${wrong.length ? `\n      ${wrong.join('\n      ')}` : ''}`); ok(!unlisted.length, `and F1 has every one of those keys ${unlisted}`);
  // A tick on what is on.
  await reset(); app.setTool('polygon'); await drop('Markup'); ok(row('Polygon').on === 'true' && rows().filter(r => r.on === 'true').length === 1, 'the tool in hand has a tick, no other'); await hand.click(row('Polygon').b); ok(app.tool === 'select', 'choosing it again puts it down, as its key does');
  await app.ui.togglePanel('layers'); await drop('View'); ok(row('Layers').on === 'true' && row('Sheets').on === 'false', 'the panel that is open too'); await hand.click(row('Layers').b); ok(app.ui.panel === null, 'and there it closes'); unspy(); clear();
}

// ---- F1: every key that works, and none that does not -----------------------------------------------------------------------------------
{ spy8(); spy(app.files, 'openPicker'); spy(app.files, 'save'); spy(app.kit, 'picture'); spy(app.kit, 'favourite'); spy(app, 'copySelected', true); spy(app.ui, 'deliver'); spy(app.links, 'back'); spy(app.links, 'forward'); spy(app.search, 'step');
  { const was = app.buildPdf; app.buildPdf = async () => new Uint8Array(3); spied.push(() => { app.buildPdf = was; }); } for (const f of ['turn', 'blank', 'remove', 'extract', 'addPdf']) spy(app.pagesTool, f);
  const shown = async () => { await hand.key('F1'); await T.wait(80); const t = [...$('sheet').querySelectorAll('table.keys tr')].map(r => [r.cells[0].textContent, [...r.cells[1].querySelectorAll('kbd')].map(k => k.textContent)]); clear(); return t; };
  const list = await shown(), dead = [], said = new Set(list.flatMap(r => r[1])); ok(list.length > 80, `F1 shows ${list.length} things to do with a key`);
  // What each needs before it can do anything.
  const FIRST = { V: () => app.setTool('rect'), 'Shift+V': () => app.setTool('rect'), F2: () => app.select('k-t'), Enter: () => app.select('k-t'), 'Alt+Z': () => app.select('k-t'), 'Ctrl+Alt+M': () => app.selectMany(['k-a', 'k-b']), 'Ctrl+Shift+2': () => two(true), 'Ctrl+1': () => two(true) };
  let n = 0;
  for (const [group, keys, what, fn] of app.keys.list) {
    if (!fn) continue;
    for (const k of keys) {
      if (!said.has(app.keys.say(k))) continue;
      await reset(); if (FIRST[k]) { FIRST[k](); await T.wait(20); } const before = now(); await key(k); await doing(); n++;
      if (now() === before) dead.push(`${k} (${group}: ${what})`);
      if (app.editing) app.commitEdit();
      two(false);
    }
  }
  ok(!dead.length, `each of them does something when it is pressed (${n} keys)${dead.length ? `: ${dead.join('; ')}` : ''}`);
  // The other way round: whatever key does something is in the list.
  const bases = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', '=', '-', '[', ']', 'Left', 'Right', 'Up', 'Down', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete', 'Backspace', 'Tab', 'Enter', 'Menu', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)];
  const ways = ['', 'Shift+', 'Ctrl+', 'Alt+', 'Ctrl+Shift+', 'Ctrl+Alt+', 'Alt+Shift+', 'Ctrl+Alt+Shift+'], ways2 = { 'Shift+=': '+', 'Shift+-': '-' }, text = list.map(r => r[1].join(' ')).join(' ');
  const secret = ways.flatMap(w => bases.map(b => w + b)).filter(k => app.keys.does(k) && app.keys.say(k)).filter(k => !(said.has(app.keys.say(k)) || said.has(ways2[k]) || (/^[1-9]$/.test(k) && text.includes('1 … 9')) || (/^(Shift\+)?(Left|Right|Up|Down)$/.test(k) && text.includes('rrow keys'))));
  ok(!secret.length, `and no key works that is not in it ${secret}`);
  ok(said.has('F10') === PC && !said.has('Ctrl+Shift+N') && !/Ctrl\+[WTN]\b(?!, Ctrl|, and)/.test(text), 'the keys a browser keeps for itself are not in the list, nor the menus where there are none');
  ok(['F3', 'F8', 'Tab', 'Enter', 'Alt', 'Alt+L', 'Alt+U', 'Alt+T', 'Alt+X', 'Ctrl+F', 'Esc'].every(k => said.has(k)), 'the keys of this version are');
  // Those that answer to nothing in the table, for real.
  await reset(); app.select(null); app.setTool('polyline'); T.tap(300, 700); T.tap(500, 700); T.tap(500, 800); const was = app.markups.length; await hand.key('Enter'); ok(app.markups.length === was + 1 && !app.tools.tapping, 'Enter finishes a shape drawn point by point');
  await reset(); app.startEdit(M('k-t')); await T.wait(60); $('editor').value = 'More'; $('editor').dispatchEvent(new Event('input')); await hand.key('Ctrl+Enter'); ok(!app.editing && M('k-t').text === 'More', 'Ctrl+Enter finishes typing');
  await reset(); app.select('k-a'); { const x = M('k-a').rect.x; await hand.key('Right'); const a = M('k-a').rect.x - x; await hand.key('Shift+Right'); ok(Math.abs(a - 1) < 0.01 && Math.abs(M('k-a').rect.x - x - 11) < 0.01, 'an arrow nudges by one, with Shift by ten'); }
  if (PC) { await reset(); const [x, y] = T.c(1300, 700), v = () => ({ ...app.viewer.view }); let a = v(); await send(mouse('mouseWheel', x, y, { deltaX: 0, deltaY: -120 })); await T.wait(60); ok(v().scale > a.scale, 'the wheel zooms'); a = v(); await send(mouse('mouseWheel', x, y, { deltaX: 0, deltaY: 120, modifiers: 8 })); await T.wait(60); ok(v().scale === a.scale && v().tx !== a.tx, 'with Shift it moves the page sideways');
    app.setTool('rect'); a = v(); const n1 = app.markups.length; await send(mouse('mouseMoved', x, y), mouse('mousePressed', x, y, { button: 'middle', buttons: 4, clickCount: 1 }), mouse('mouseMoved', x + 40, y + 10, { button: 'middle', buttons: 4 }), mouse('mouseMoved', x + 60, y + 20, { button: 'middle', buttons: 4 }), mouse('mouseReleased', x + 60, y + 20, { button: 'middle', clickCount: 1 })); ok(Math.abs(v().tx - a.tx - 60) < 1 && app.markups.length === n1, 'the middle button moves the page with a tool in hand');
    await reset(); app.select('k-a'); const [bx, by] = T.c(560, 260); await send(mouse('mouseMoved', bx, by), mouse('mousePressed', bx, by, { button: 'left', buttons: 1, clickCount: 1, modifiers: 8 }), mouse('mouseReleased', bx, by, { button: 'left', clickCount: 1, modifiers: 8 })); ok(app.picked().length === 2, 'Shift and a click adds one to what is picked'); }
  // Held down, a key that switches does so once.
  { const down = (r = false) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', code: 'KeyR', bubbles: true, cancelable: true, repeat: r })); await reset(); down(); down(true); down(true); ok(app.tool === 'rect', 'a key held down takes the tool once and does not put it down again'); }
  unspy(); clear(); }


app.markups = clone(FIRSTS); app.undoStack.length = app.redoStack.length = 0; await app.goPage(0); await ready(); app.viewer.fit(); app.changed(); clear();

// ---- a right-click, or holding a finger -----------------------------------------------------------------------------------------------
const ORDER = 'Bring forward, Send back, To front, To back', TAIL = 'Save as my own tool, Properties | Delete', HEAD = `${NEW('replies', 'Reply | ')}Edit text, Status`, CLIP = 'Copy, Cut, Duplicate';
const SINGLE = `${HEAD} | ${CLIP} | ${ORDER} | ${TAIL}`, SEVERAL = 'Line up | Group, Ungroup | Copy, Cut | Delete';
const ONSHEET = `Paste here | Text here, Cloud+ here, Callout here, Pin here | Measure from here${PC ? NEW('alike', ', Count all like this') : ''} | Fit page | Layers, Drawing scale`, EMPTY = [1500, 1100];
{
  const WANT = [[RECT, 'a box', SINGLE], [CLOUD, 'a cloud', SINGLE], [SKETCH, 'a shape to scale', SINGLE], [TEXT, 'a text', SINGLE], [PIN, 'a pin', SINGLE.replace('Edit text', 'Edit note')],
    [COUNT, 'a count', `${HEAD} | Add more, Name | ${CLIP} | ${ORDER} | ${TAIL}`], [DIM, 'a length', `${HEAD} | Calibrate from this | ${CLIP} | ${ORDER} | ${TAIL}`]];
  for (const [id, what, want] of WANT) { app.select(id === RECT ? CLOUD : RECT); await T.wait(30); await ask(...edge(id)); ok(app.picked().length === 1 && app.picked()[0].id === id && said() === want, `${what}: it is picked, not the one that was, and ${said()}`); app.menu.close(); }
  app.select(null); await ask(...edge(TEXT)); ok(!row('Edit text').off && row('Status').b.getAttribute('aria-haspopup') === 'menu', 'the words of a text can be changed'); app.menu.close();
  await ask(...edge(RECT)); ok(row('Edit text').off, 'a box has none: that row is grey, in its place'); app.menu.close();
  if (PC) { ok(true, 'the keys stand beside the rows'); await ask(...edge(RECT)); ok(['Copy:Ctrl+C', 'Cut:Ctrl+X', 'Duplicate:Ctrl+D', 'Bring forward:Ctrl+]', 'Send back:Ctrl+[', 'To front:Ctrl+Shift+]', 'To back:Ctrl+Shift+[', 'Delete:Delete', 'Edit text:F2'].every(x => { const [t, ...k] = x.split(':'); return row(t).key === k.join(':'); }), `each its own (${rows().filter(r => r.key).map(r => r.key).join(' ')})`); app.menu.close(); }
  ok(rows().length === 0 && menu.childElementCount === 0, 'and nothing of it stays when it is closed');

  // Several.
  app.selectMany([RECT, CLOUD]); await ask(...edge(CLOUD)); ok(app.picked().length === 2 && said() === SEVERAL, `on one of several: they stay picked, ${said()}`); ok(!row('Group').off && row('Ungroup').off, 'they can be grouped, and are not'); await press(row('Group').b); ok(M(RECT).group && M(RECT).group === M(CLOUD).group, 'grouped');
  app.select(null); await ask(...edge(RECT)); ok(app.picked().length === 2 && row('Group').off && !row('Ungroup').off, 'on one of a group: both, to be ungrouped'); await press(row('Ungroup').b); ok(!M(RECT).group, 'which it does');
  app.selectMany([RECT, CLOUD, SKETCH]); await ask(...edge(RECT)); await press(row('Line up').b); await T.wait(60); ok(lists().length === 2 && said() === ALIGNED && !row('Space across').off, `Line up: ${said()}`); await press(row('Left').b); ok(new Set([RECT, CLOUD, SKETCH].map(id => Math.round(app.shapesOf(M(id)).bbox.x))).size <= 2 && !isOpen(), 'lined up on the left'); app.undo();
  app.selectMany([RECT, CLOUD]); await ask(...edge(TEXT)); ok(app.picked().length === 1 && app.picked()[0].id === TEXT, 'on another than those picked: that one alone'); app.menu.close();
  // On a handle of the one that is picked.
  app.select(RECT); await T.wait(60); { const hdl = $$('[data-handle]').find(e => seen(e)), r = hdl.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (PC) await rightAt(x, y); else await holdAt(x, y); ok(said() === SINGLE && app.picked()[0].id === RECT, 'on a handle it is about the markup'); app.menu.close(); }

  // What the rows do.
  const go = async (id, title, sub) => { app.select(null); await ask(...edge(id)); await press(row(title).b); await T.wait(60); if (sub) { await press(row(sub).b); await T.wait(60); } };
  await go(TEXT, 'Edit text'); ok(!!app.editing && at() === $('editor'), `Edit text: the cursor is in the words (${names()})`); $('editor').value = 'Downlight 12 W'; $('editor').dispatchEvent(new Event('input')); app.commitEdit(); ok(M(TEXT).text === 'Downlight 12 W', 'they can be typed over');
  await ask(...edge(RECT)); const states = (await press(row('Status').b), await T.wait(60), rows(1)); ok(states.length > 2 && states.filter(r => r.on === 'true').length === 1 && lists()[1].querySelectorAll('svg').length === 1, `Status: ${said()}, one of them ticked`); { const other = states.find(r => r.on === 'false'); await press(other.b); await T.wait(30); const { now, choices } = app.statusFor([M(RECT)]); ok(choices.find(c => c.id === now).name === other.title, `set to ${other.title}`); app.undo(); }
  { const n = app.markups.length; await go(RECT, 'Duplicate'); ok(app.markups.length === n + 1 && app.picked()[0].id !== RECT, 'Duplicate'); app.undo(); await go(RECT, 'Delete'); ok(!M(RECT), 'Delete'); app.undo(); await go(RECT, 'Cut'); ok(!M(RECT) && app.canPaste, 'Cut'); app.undo(); }
  { const i = () => app.markups.findIndex(m => m.id === RECT); await go(RECT, 'To front'); const top = i(); await go(RECT, 'To back'); ok(top === app.markups.length - 1 && i() === 0, 'To front, To back'); }
  if (app.ui.docks()) { await go(RECT, 'Properties'); ok(app.ui.panel === 'props' && app.picked()[0].id === RECT, 'Properties: the panel'); await ask(...edge(CLOUD)); await press(row('Properties').b); await T.wait(60); ok(app.ui.panel === 'props', 'asked for again it stays'); } else { await go(RECT, 'Properties'); ok(app.ui.boxOpen() && app.ui.panel === 'props', `Properties: the box (${title()})`); }
  clear();
  await go(DIM, 'Calibrate from this'); await until(() => app.ui.boxOpen()); ok(!!title(), `Calibrate from this: ${title()}`); clear();
  { const n = app.markups.length, had = M(COUNT).pts.length; await go(COUNT, 'Add more'); T.tap(1020, 560); ok(app.markups.length === n && M(COUNT).pts.length === had + 1, 'Add more: the next press adds to this count'); clear(); app.undo(); answer = 'Downlights'; await go(COUNT, 'Name'); ok(M(COUNT).label === 'Downlights', `Name (${M(COUNT).label})`); answer = null; }
  { M(CLOUD).color = '#1d4ed8'; M(CLOUD).width = 5; app.changed(); answer = 'Blue cloud'; const was = clone(app.prefs.tools.cloud); await go(CLOUD, 'Save as my own tool'); const f = (app.prefs.favourites || []).slice(-1)[0]; answer = null;
    ok(f && f.name === 'Blue cloud' && f.tool === 'cloud' && f.style.color === '#1d4ed8' && f.style.width === 5 / M(CLOUD).k && f.style.shape === 'box' && JSON.stringify(app.prefs.tools.cloud) === JSON.stringify(was), `Save as my own tool: its colours and sizes, those of the tool in hand stay (${f && JSON.stringify(f.style)})`);
    { const like = []; for (const id of [null, RECT, CLOUD]) { app.select(id); like.push(JSON.stringify(app.kit.styleOf(M(CLOUD)))); } ok(f && like.every(s => s === JSON.stringify(f.style)), `app.kit.styleOf gives the same, whatever is picked (${[...new Set(like)].join(' or ')})`); app.select(null); } app.kit.favourite((app.prefs.favourites || []).length - 1); T.drag(1300, 800, 1500, 950); { const m = app.markups[app.markups.length - 1]; ok(m.type === 'cloud' && m.id !== CLOUD && m.color === '#1d4ed8' && m.width === 5, 'taken, it draws the same again'); app.undo(); } app.prefs.tools.cloud = was; app.prefs.favourites = []; app.savePrefs(); clear(); }
  { // Of each kind, whatever its bar offers: saved, taken and drawn again it is the same.
    const { PROPS } = await import('/js/props.js'), was = clone(app.prefs.tools), marks = app.markups, other = { color: '#1d4ed8', textColor: '#0a7d34', width: 5, opacity: 0.6, fill: '#ffe08a', fillOpacity: 0.4, dash: 'dash', fontSize: 22, border: true, bold: true, talign: 'center' }, not = []; answer = 'Mine';
    const draw = async t => { app.setTool(t); if (['polygon', 'path', 'area'].includes(t)) { T.tap(300, 300); T.tap(900, 300); T.tap(900, 900); app.tools.polyDone(); } else if (t === 'text' || t === 'callout') { app.tools.startAt(t, { x: 900, y: 800 }); $('editor').value = 'Words'; $('editor').dispatchEvent(new Event('input')); app.commitEdit(); } else T.drag(300, 300, 900, 700); await T.wait(20); if (app.ui.boxOpen()) app.ui.closeSheet(); return app.markups[app.markups.length - 1]; };
    const kinds = ['rect', 'arrow', 'line', 'polygon', 'pen', 'hl', 'text', 'callout', 'sketch', 'dim', 'path', 'area'], look = m => { const { id, made, ...x } = m; return x; };
    for (const t of kinds) { app.prefs.tools = clone(was); app.markups = []; const m = await draw(t); app.setTool('select'); app.select(m.id); for (const k of PROPS[t]) if (other[k] !== undefined) app.setProp(k, other[k]); const want = look(app.selected()); app.menu.markupRows().find(r => r.title === 'Save as my own tool').onclick(); app.markups = []; app.select(null); const f = app.prefs.favourites.pop(); app.prefs.tools[f.tool] = { ...app.prefs.tools[f.tool], ...f.style }; const got = look(await draw(f.tool)), d = [...new Set([...Object.keys(want), ...Object.keys(got)])].filter(k => JSON.stringify(want[k]) !== JSON.stringify(got[k])); if (d.length || f.tool !== t) not.push(`${t}: ${d}`); }
    ok(!not.length, `so it is with ${kinds.length} other kinds ${not.join('; ')}`); answer = null; app.prefs.tools = was; app.prefs.favourites = []; app.markups = marks; app.savePrefs(); app.setTool('select'); app.changed(); clear(); }
  for (const id of [COUNT, PIN]) { await ask(...edge(id)); ok(row('Save as my own tool').off, `a ${M(id).type} is not kept as one`); app.menu.close(); }

  // The sheet.
  app.select(RECT); app.copySelected(); await ask(...EMPTY); ok(said() === ONSHEET && !app.picked().length, `the sheet: ${said()}, and nothing stays picked`); ok(!row('Paste here').off, 'there is something to paste'); await press(row('Paste here').b); await T.wait(40);
  { const b = app.picked().length === 1 && app.shapesOf(app.picked()[0]).bbox; ok(b && Math.hypot(b.x + b.w / 2 - EMPTY[0], b.y + b.h / 2 - EMPTY[1]) < 3, 'Paste here puts it there'); app.undo(); }
  const near = (p, q, by = 4) => Math.hypot(p.x - q[0], p.y - q[1]) < by / app.viewer.view.scale;
  await ask(...EMPTY); await press(row('Text here').b); await T.wait(60); { const typing = !!app.editing && at() === $('editor'); $('editor').value = 'Here'; $('editor').dispatchEvent(new Event('input')); app.commitEdit(); const m = app.markups[app.markups.length - 1], b = app.shapesOf(m).bbox; ok(typing && m.type === 'text' && m.text === 'Here' && EMPTY[0] > b.x - 40 && EMPTY[0] < b.x + b.w + 40 && Math.abs(EMPTY[1] - b.y) < 60, `Text here: the cursor stands there (${Math.round(b.x)}, ${Math.round(b.y)})`); app.undo(); } clear();
  await ask(...EMPTY); await press(row('Pin here').b); await T.wait(80); clear(); { const m = app.markups[app.markups.length - 1]; ok(m.type === 'pin' && near(m.at || m.p || bin(m.id), EMPTY, 40), 'Pin here'); app.undo(); } clear();
  await ask(...EMPTY); await press(row('Callout here').b); await T.wait(60); { const m = app.markups[app.markups.length - 1]; ok(app.markups.length === 8 && m.type === 'callout' && !!app.editing, 'Callout here puts one, to be written in'); app.commitEdit(); if (app.markups.length === 8) app.undo(); } clear();
  await ask(...EMPTY); await press(row('Cloud+ here').b); await T.wait(60); ok(app.tool === 'cloudplus' && app.markups.length === 7, 'Cloud+ here takes the tool: the cloud has to be drawn'); clear();
  // Measure from here. With the snaps of task 5 the first end is there at once; until then it is only the tool.
  await ask(...EMPTY); await press(row('Measure from here').b); await until(() => app.ui.boxOpen(), 600); if (app.ui.boxOpen()) app.ui.closeSheet(); ok(app.tool === 'dim', 'Measure from here takes Length');
  if (app.tools.tapping || app.tools.pending) { T.tap(EMPTY[0] + 200, EMPTY[1]); const m = app.markups[app.markups.length - 1]; ok(app.markups.length === 8 && m.type === 'dim' && near(m.p1, EMPTY, 6), 'and one press more is one length, that begins there'); app.undo(); } else log('      (its first point waits for task 5: only the tool was checked)'); clear();
  app.viewer.zoomAt(2, 300, 300); await ask(...app.viewer.toPage ? (() => { const r = app.el.stage.getBoundingClientRect(), p = app.viewer.toPage(r.left + r.width * 0.72, r.top + r.height * 0.6); return [p.x, p.y]; })() : EMPTY); const big = app.viewer.view.scale; if (row('Fit page')) await press(row('Fit page').b); await T.wait(60); ok(app.viewer.view.scale < big, `Fit page (${big.toFixed(2)} to ${app.viewer.view.scale.toFixed(2)})`); clear(); app.viewer.fit();
  for (const [t, panel] of [['Layers', 'layers'], ['Drawing scale', 'measure']]) { await ask(...EMPTY); await press(row(t).b); await until(() => app.ui.panel === panel, 1500); ok(app.ui.panel === panel, t); if (app.ui.docks()) { await ask(...EMPTY); await press(row(t).b); await T.wait(80); ok(app.ui.panel === panel, `${t}, open already, stays open`); } clear(); await T.wait(60); }

  // A link: "WEB: SPEC", and one that goes to a sheet.
  const LINKS = 'Go there, Copy address', links = app.links.list(), web = links.find(l => l.kind === 'web' && /^https/.test(l.url)), inside = links.find(l => l.kind === 'page'), mid = l => [l.rect.x + l.rect.w / 2, l.rect.y + l.rect.h / 2];
  const written = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { written.push(t); } } });
  await ask(...mid(web)); ok(said() === LINKS, `a link to a web page: ${said()}`); await press(row('Copy address').b); await T.wait(60); ok(written.join() === web.url && /copied/.test($('toast').textContent), `its address: ${written.join()}`);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('not allowed'); } } }); const exec = document.execCommand; let old = null; document.execCommand = c => { old = [c, at().value]; return true; }; await ask(...mid(web)); await press(row('Copy address').b); await T.wait(60); document.execCommand = exec; ok(old && old[0] === 'copy' && old[1] === web.url && !$$('textarea.unseen').length, 'where the newer way is not allowed, the older one'); delete navigator.clipboard;
  await ask(...mid(inside)); ok(said() === 'Go there', 'one inside the drawing has no address'); await press(row('Go there').b); await until(() => app.doc.pageIndex !== 0, 3000); ok(app.doc.pageIndex !== 0, `it goes to sheet ${app.doc.pageIndex + 1}`); await ready(); await app.goPage(0); await ready(); clear(); app.viewer.fit();
  await ask(...mid(web)); await press(row('Go there').b); await until(() => app.ui.boxOpen(), 1500); ok(app.ui.boxOpen(), `Go there on a web page asks first (${title()})`); clear();

  // At the pointer, and in the window at all four edges.
  { app.select(null); await T.wait(80); app.viewer.fitWidth(); await T.wait(60); const r = app.el.stage.getBoundingClientRect(), W = innerWidth, H = innerHeight, bad = []; let n = 0;
    const rim = PC ? 3 : 26;           // a finger near a button is taken for a press on it
    for (const fx of [0, 0.35, 1]) for (const fy of [0, 0.35, 1]) {
      const x = Math.round(r.left + rim + (r.width - 2 * rim) * fx), y = Math.round(r.top + rim + (r.height - 2 * rim) * fy); if ([[0, 0], [-20, 0], [20, 0], [0, -20], [0, 20]].some(([a, b]) => { const e = document.elementFromPoint(x + a, y + b); return PC ? !a && !b && e.closest('.stage-ui') : !e || e.closest('button'); })) continue;
      app.menu.close(); app.select(null); await T.wait(40); await (PC ? rightAt(x, y) : holdAt(x, y)); await T.wait(30); if (!isOpen()) { bad.push(`${x},${y}: none`); continue; } n++;
      const b = lists()[0].getBoundingClientRect(), room = x + b.width <= W - 8 && y + b.height <= H - 8; if (b.left < 7 || b.top < 7 || b.right > W - 7 || b.bottom > H - 7 || (room && (Math.abs(b.left - x) > 1 || Math.abs(b.top - y) > 1))) bad.push(`${x},${y}: ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`);
      const sub = rows().find(q => q.b.getAttribute('aria-haspopup')); if (sub) { await press(sub.b); await T.wait(40); const c = lists()[1].getBoundingClientRect(); if (c.left < 7 || c.top < 7 || c.right > W - 7 || c.bottom > H - 7) bad.push(`its list ${[c.left, c.top, c.right, c.bottom].map(Math.round)}`); }
    }
    ok(n >= (PC ? 7 : 5) && !bad.length, `it opens at the pointer, and all of it is in the window at every edge (${n} places)${bad.join('; ')}`); clear(); app.viewer.fit(); }

  // With a tool in hand; half drawn; a press beside it.
  if (PC) { app.setTool('rect'); await ask(...edge(CLOUD)); ok(said() === SINGLE && app.tool === 'select' && app.picked()[0].id === CLOUD, 'with a tool in hand the right button is for what lies there, and the tool is put down'); clear(); app.setTool('rect'); await ask(...mid(web)); ok(said() === LINKS, 'a link too'); clear(); app.setTool('rect'); await ask(...EMPTY); ok(said() === ONSHEET && app.tool === 'rect', 'on the sheet it stays in hand'); clear(); }
  app.setTool('polyline'); T.tap(1200, 500); T.tap(1600, 500); T.tap(1600, 1000); if (PC) { await ask(1400, 1200); ok(said() === 'Done, Undo point | Cancel' && app.tools.tapping, `half way through a shape: ${said()}`); await hand.click(row('Undo point').b); await ask(1400, 1200); await hand.click(row('Done').b); const m = app.markups[app.markups.length - 1]; ok(app.markups.length === 8 && m.type === 'polyline' && m.pts.length === 2, 'one point back, then done'); app.undo(); app.setTool('polyline'); T.tap(1300, 800); T.tap(1500, 800); await ask(1400, 1200); await hand.click(row('Cancel').b); ok(!app.tools.tapping && app.markups.length === 7, 'Cancel leaves nothing'); }
  else { await ask(1400, 1200); ok(!isOpen(), 'with a drawing tool in hand holding a finger is not for a menu'); } clear();
  { app.select(RECT); await ask(...edge(CLOUD)); const r = app.el.stage.getBoundingClientRect(), x = r.left + 24, y = r.top + 24; await (PC ? hand.click(x, y) : hand.tap(x, y)); await T.wait(60); ok(!isOpen() && app.picked().length === 1, 'a press beside it only puts it away: what is picked stays so'); clear(); }
  if (PC) { await ask(...EMPTY); { const r = app.el.stage.getBoundingClientRect(), z = app.viewer.view.scale; await send(mouse('mouseWheel', r.left + 30, r.top + 30, { deltaX: 0, deltaY: -120 })); await T.wait(60); ok(!isOpen() && app.viewer.view.scale > z, 'turning the wheel over the drawing puts it away'); } await ask(...EMPTY); window.dispatchEvent(new Event('blur')); ok(!isOpen(), 'going to another window too'); clear(); app.viewer.fit();
    await ask(...edge(CLOUD)); await ask(...edge(RECT)); ok(isOpen() && app.picked()[0].id === RECT, 'the right button somewhere else opens it there'); clear();
    // In a text that is being typed the browser's own list has Paste and the spelling.
    app.startEdit(M(TEXT)); await T.wait(60); const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); $('editor').dispatchEvent(e); ok(!e.defaultPrevented && !isOpen(), 'in a text that is being typed it is the list of the browser'); app.commitEdit(); clear();
    // From the keyboard.
    app.select(CLOUD); await key('Shift+F10'); { const b = lists()[0] && lists()[0].getBoundingClientRect(), c = T.c(...bin(CLOUD)); ok(said() === SINGLE && names() === (app.replies.ready ? 'Reply' : 'Status') && Math.hypot(b.left - c[0], b.top - c[1]) < 3, `Shift+F10: the same on what is picked, the cursor on the first row that can be chosen (${names()})`); } if (app.replies.ready) await hand.key('Down'); await hand.key('Down'); await hand.key('Down'); ok(names() === 'Cut', 'the arrows go down it'); await hand.key('Esc'); ok(!isOpen() && app.picked().length === 1, 'Esc puts it away, no more'); await key('Menu'); ok(isOpen(), 'the menu key does too'); await hand.key('End'); await hand.key('Enter'); ok(!M(CLOUD), 'and Enter chooses'); app.undo(); clear(); await key('Menu'); ok(said() === ONSHEET, 'with nothing picked it is about the sheet'); clear(); }
}

// ---- holding a finger ---------------------------------------------------------------------------------------------------------------------
if (!PC) {
  app.viewer.fit(); app.select(null); const [x, y] = T.c(...edge(CLOUD)), before = JSON.stringify(app.markups);
  ok(await holdAt(x, y, 560), 'half a second opens it, with the finger still down'); ok(isOpen() && app.picked()[0].id === CLOUD && title() === null, 'lifting it does nothing: it stays'); app.menu.close(); app.select(null); await T.wait(60);
  { const [a, b] = T.c(...edge(CLOUD)); ok(!await holdAt(a, b, 380) && !isOpen(), 'less than half a second does not'); clear(); await T.wait(60); }
  { const [a, b] = T.c(...EMPTY); ok(!await holdAt(a, b, 650, 9), 'moving more than 8 px calls it off'); clear(); app.viewer.fit(); await T.wait(60); ok(await holdAt(a, b, 650, 5), 'a finger that trembles does not'); clear(); app.viewer.fit(); }
  { const [a, b] = T.c(...EMPTY); await send(['Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: b, id: 1 }] }]); await T.wait(120); await send(['Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: b, id: 1 }, { x: a - 90, y: b - 60, id: 2 }] }]); await T.wait(650); ok(!isOpen(), 'two fingers are a pinch'); await send(glass('touchEnd')); clear(); app.viewer.fit(); }
  // The row under the finger is not pressed by its lifting, wherever the list comes to lie.
  { const r = app.el.stage.getBoundingClientRect(), n = app.markups.length; app.select(null); await holdAt(r.right - 20, r.bottom - 20); if (!isOpen()) await holdAt(r.right - 90, r.top + r.height * 0.6); ok(isOpen() && app.markups.length === n && !app.ui.boxOpen() && lists().length === 1, 'a list that comes up under the finger has no row pressed by it'); clear(); }
  app.setTool('lasso'); await ask(...edge(CLOUD)); ok(isOpen() && app.picked()[0].id === CLOUD, 'with the lasso too, which only picks'); clear();
  await ask(...EMPTY); { const small = rows().map(r => r.b.getBoundingClientRect()).filter(r => r.height < 44); ok(!small.length && !$$('.menu-key').some(seen), 'every row is 44 high, and there are no keys to read'); } clear();
  ok(JSON.stringify(app.markups) === before, 'none of this changed a markup');
}

// ---- a list that is longer than the window ------------------------------------------------------------------------------------------------
{ const many = Array.from({ length: 60 }, (_, i) => ({ title: `Row ${i + 1}`, onclick: () => {} })), edge = () => { const l = lists()[0], c = p => getComputedStyle(l, p).content !== 'none'; return [c('::before'), c('::after')].join(); }, whole = b => { const l = lists()[0].getBoundingClientRect(), r = b.getBoundingClientRect(); return r.top >= l.top + (edge().startsWith('true') ? 20 : 0) && r.bottom <= l.bottom - (edge().endsWith('true') ? 20 : 0); };
  app.menu.open(many.slice(0, 3), { x: 200, y: 200 }); await T.wait(40); ok(edge() === 'false,false', `a short list has no edge (${edge()})`);
  app.menu.open(many, { x: 200, y: 20 }); await T.wait(40); ok(edge() === 'false,true', `cut off at the foot, it shows that it goes on (${edge()})`); await shot(`menus-long-${app.look.name}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`);
  for (let i = 0; i < 40; i++) await hand.key('Down'); await T.wait(40); ok(edge() === 'true,true' && whole(at()), `in the middle at both ends, and the row the keys are on is not under it (${edge()}, ${names()})`);
  await hand.key('End'); await T.wait(40); ok(edge() === 'true,false' && whole(at()) && names() === 'Row 60', `at the end only at the head (${edge()}, ${names()})`);
  // A mouse that only lies there takes no row from the keys when the list goes on under it; moved, it does.
  if (PC) { app.menu.close(); app.menu.open(many, { x: 200, y: 20 }); await T.wait(40); const r = lists()[0].getBoundingClientRect(), x = r.left + 60, y = r.top + r.height / 2, move = dy => send(mouse('mouseMoved', x, y + dy, { button: 'none', buttons: 0 })), under = () => document.elementFromPoint(x, y).closest('.menu-row'); await move(-3); await move(0); await T.wait(40); ok(at() === under(), `the mouse takes the row it goes to (${names()})`);
    await hand.key('End'); await T.wait(200); ok(names() === 'Row 60' && under() !== at(), `End goes to the last row, wherever the mouse lies (${names()})`); await hand.key('Up'); await T.wait(60); ok(names() === 'Row 59', `and the keys go on from there (${names()})`); await move(-3); await move(3); await T.wait(40); ok(at() === under(), `moved, the mouse has it again (${names()})`); }
  app.menu.close(); }

// ---- a markup from Revu that was changed ----------------------------------------------------------------------------------------------------
{ const keep = app.doc.id; await T.fresh('/tests/revu-like.pdf', 'From Revu.pdf'); await ready(); await T.wait(500); clear();
  const theirs = app.markups.find(m => m.page === app.doc.pageIndex && m.type === 'rect' && !m.group) || app.markups.find(m => m.page === app.doc.pageIndex && !m.group && m.rect), rest = () => app.menu.markupRows().filter(r => r !== '-').map(r => r.title);
  app.select(theirs.id); ok(!rest().includes('Put it back'), 'a markup from Revu as it was: nothing to put back'); const was = JSON.stringify(theirs.rect); app.nudge(15, 0); await T.wait(60); ok(rest().includes('Put it back'), `changed, it has a row more: ${rest().join(', ')}`);
  app.select(null); await key('Shift+F10'); app.menu.close(); app.select(theirs.id); app.menu.here(); await T.wait(30); await press(row('Put it back').b); await until(() => !rest().includes('Put it back'), 2500); { const m = app.getMarkup(theirs.id); ok(m && JSON.stringify(m.rect) === was, 'and Put it back does'); } void keep; clear(); }

// ---- Esc: one step at a press ------------------------------------------------------------------------------------------------------------------
await T.fresh('/tests/test-features.pdf', 'E101 Ground floor.pdf'); await ready(); clear(); for (const x of [300, 700]) { app.setTool('rect'); T.drag(x, 300, x + 200, 420); } clear(); const [A] = app.markups;
{ // Everything that can be open or half done at once is: a tool with a shape half drawn, a panel, a box, a menu over it.
  let byHand = true; app.keys.onEsc(30, () => { if (!byHand) return false; byHand = false; return true; });       // what the overlay says while it is being placed by hand
  if (!PHONE) { await app.ui.togglePanel('layers'); await T.wait(80); } app.setTool('polyline'); T.tap(600, 700); T.tap(800, 700); app.ui.alert('A question', 'About this drawing.'); await T.wait(60); app.menu.open([{ title: 'One', onclick: () => {} }, { title: 'Two', sub: () => [{ title: 'Three', onclick: () => {} }] }], { x: 200, y: 200 }); await hand.key('Down'); await hand.key('Down'); await hand.key('Right');
  const state = () => [lists().length, app.ui.boxOpen(), byHand, app.tools.tapping, app.tool, app.ui.panel].join(), steps = [state()]; for (let i = 0; i < 6; i++) { await hand.key('Esc'); await T.wait(40); steps.push(state()); }
  const p = PHONE ? '' : 'layers'; ok(steps.join(' > ') === [[2, true, true, true, 'polyline', p], [1, true, true, true, 'polyline', p], [0, true, true, true, 'polyline', p], [0, false, true, true, 'polyline', p], [0, false, false, true, 'polyline', p], [0, false, false, false, 'polyline', p], [0, false, false, false, 'select', p]].map(s => s.join()).join(' > '), `list, menu, box, overlay, shape, tool: ${steps.join(' > ')}`);
  app.select(A.id); await hand.key('Esc'); ok(!app.picked().length && (PHONE || app.ui.panel === 'layers'), 'then what is picked; the panel stays'); clear();
  app.setTool('text'); app.ui.openPop($('btn-list'), document.createElement('p')); const open = !$('pop').hidden; await hand.key('Esc'); ok(open && $('pop').hidden && app.tool === 'text', 'a pop-up goes before the tool'); await hand.key('Esc'); ok(app.tool === 'select', 'which is next'); clear();
  // Held down and being dragged: it goes back, and what is picked stays picked.
  app.select(A.id); const was = JSON.stringify(A.rect), [x, y] = T.c(...edge(A.id)); const m = (t, dx, dy, b) => mouse(t, x + dx, y + dy, { button: 'left', buttons: b, clickCount: t === 'mouseMoved' ? 0 : 1 });
  if (PC) { await send(m('mouseMoved', 0, 0, 0), m('mousePressed', 0, 0, 1), m('mouseMoved', 20, 10, 1), m('mouseMoved', 60, 40, 1)); const off = JSON.stringify(app.getMarkup(A.id).rect) !== was || app.tools.dragging; await hand.key('Esc'); await send(m('mouseReleased', 60, 40, 0)); ok(off && JSON.stringify(app.getMarkup(A.id).rect) === was && app.picked().length === 1, 'a markup that is being dragged goes back, and is still picked'); }
  clear(); }

// ---- the bars by keyboard ---------------------------------------------------------------------------------------------------------------------------
{ const all = $$('button, input, [tabindex="0"]').filter(e => seen(e) && !e.disabled && !e.closest('[inert]') && e.tabIndex >= 0), outside = all.filter(e => !app.el.stage.contains(e)), been = new Set(); (PC ? word('File') : outside[0]).focus();
  for (let i = 0; i < all.length + 5; i++) { been.add(at()); await hand.key('Tab'); }
  const missed = outside.filter(e => !been.has(e) && e.isConnected); ok(!missed.length && been.size > 10, `Tab goes to every button of the bars (${been.size})${missed.map(e => ` ${e.id || e.getAttribute('aria-label') || e.textContent}`)}`); clear();
  app.select(null); await hand.key('Tab'); ok(app.picked().length === 1 && at() === document.body, 'with nothing in the bars it goes on to the next markup'); await hand.key('Tab'); const two = app.picked()[0].id; await hand.key('Shift+Tab'); ok(app.picked()[0].id !== two, 'and with Shift back'); clear();
  const list = PHONE ? $('btn-undo') : $('btn-list'); while (app.undoStack.length > 1) app.undo(); app.ui.refresh(); list.focus(); await hand.key('Enter'); await T.wait(80); ok(PHONE ? !app.undoStack.length : app.table.open || app.ui.boxOpen(), 'Enter presses the button that has the cursor'); clear(); }

// ---- with the cursor in a field of a panel ---------------------------------------------------------------------------------------------------------------
if (app.ui.docks()) {
  const open = async () => { if (app.ui.panel !== 'find') await app.ui.togglePanel('find'); await until(() => $('sheet').querySelector('input[type="search"]')); await T.wait(80); const f = $('sheet').querySelector('input[type="search"]'); f.value = ''; f.focus(); return f; };
  let f = await open(); app.select(A.id); f.focus(); const n = app.markups.length;
  for (const k of ['r', 'v', 'Delete', 'Backspace', 'Ctrl+A', 'Home', '1', '=']) await hand.key(k); ok(app.tool === 'select' && app.markups.length === n && app.picked().length === 1 && f.value.length > 0, `letters, Delete and Ctrl+A belong to the field ("${f.value}")`);
  const on = app.snap.on, level = app.snap.level; f.value = ''; await hand.key('F3'); ok(app.snap.on !== on, 'F3 is the snaps'); app.snap.toggle(on); await hand.key('F8'); ok(app.snap.level !== level && at() === f, 'F8 level and upright, and the cursor stays'); app.snap.level = level;
  await hand.key('F1'); await T.wait(60); ok(title() === 'Keyboard shortcuts', 'F1 the list of keys'); await hand.key('Esc'); await T.wait(60); ok(app.ui.panel === 'find' && at() === f, `and back in the field (${names()})`);
  await hand.key('Alt+T'); await until(() => app.ui.panel === 'sheets'); ok(app.ui.panel === 'sheets', 'Alt+T: Sheets'); f = await open(); await hand.key('Alt+X'); await until(() => app.ui.panel === 'symbols'); ok(app.ui.panel === 'symbols', 'Alt+X: Symbols'); await hand.key('Ctrl+F'); await until(() => app.ui.panel === 'find' && at().type === 'search'); ok(app.ui.panel === 'find' && at().type === 'search', 'Ctrl+F: Find, with the cursor in it'); await hand.key('Ctrl+F'); await T.wait(60); ok(app.ui.panel === null, 'and again closes it');
  f = await open(); f.value = 'E101'; f.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(50); await hand.key('Esc'); ok(f.value === '' && app.ui.panel === 'find', 'Esc empties the field'); await hand.key('Esc'); await T.wait(60); ok(app.ui.panel === null, 'and then closes the panel'); clear();
} else { await key('Alt+T'); await until(() => app.ui.boxOpen()); const one = app.ui.panel; await key('Alt+T'); await T.wait(60); ok(one === 'sheets' && !app.ui.boxOpen(), 'a key opens a panel here as a box, and puts it away again'); clear(); }

// ---- nothing is lost: SPEC 8, line by line -------------------------------------------------------------------------------------------------------------------
{ const more = async t => { await press($('btn-more')); await until(() => $$('#sheet .choice').length); const c = $$('#sheet .choice').find(b => b.querySelector('b, strong, .t, span') && b.textContent.trim().startsWith(t)); if (!c) return null; c.scrollIntoView({ block: 'center' }); await T.wait(30); await press(c); await T.wait(80); return true; };
  const pcRow = (m, t) => async () => { await drop(m); const r = rows().find(q => q.title.startsWith(t)); if (!r || r.off) return null; await hand.click(r.b); await T.wait(80); return true; };
  const strip = t => async () => { const b = $$('#side button').find(q => seen(q) && q.getAttribute('aria-label') === t); if (!b) return null; await press(b); await T.wait(80); return true; };
  const id = i => async () => { const b = $(i); if (!seen(b) || b.disabled) return null; await press(b); await T.wait(80); return true; };
  const part = (i, q) => async () => { const b = $(i).querySelector(q); if (!seen(b)) return null; await press(b); await T.wait(80); return true; };      // of a button that does two things: "1 of 5" on it is a field to type in
  const byKey = k => async () => { await hand.key(k); await T.wait(80); return true; };
  const box = t => () => app.ui.boxOpen() && (title() || '').startsWith(t), panel = p => () => app.ui.panel === p, list = () => app.table.open || app.ui.boxOpen();
  const picked = []; for (const i of $$('input[type="file"]')) i.click = () => { picked.push(i.id || 'a file'); };
  const chose = () => picked.length > 0; let words = 0; { const w = app.search.textToWord; app.search.textToWord = () => { words++; }; void w; } let back = 0; app.carry.start = () => { back++; }; const compare = []; { app.compare.start = () => { compare.push(1); }; } const over = []; app.overlay.start = o => { over.push(o.mode); };
  app.setTool('rect'); T.drag(300, 600, 500, 700); app.select(null); clear();
  // [the line, how to get to it on the PC, on the iPad, on the phone, whether it came]
  const LINES = [
    ['Markups and report', [pcRow('Markup', 'Markups table'), byKey('Alt+L'), pcRow('View', 'Markups table')], [id('btn-list'), () => more('Markups and report')], [id('btn-list'), () => more('Markups and report')], list],
    ['Site report', [pcRow('Markup', 'Site report')], null, null, list],
    ['Legend with counts', [pcRow('Markup', 'Add legend')], [() => more('Legend with counts')], [() => more('Legend with counts')], box('Nothing to list yet')],
    ['Find text', [id('find-top'), strip('Find'), byKey('Ctrl+F')], [strip('Find')], [() => more('Find text')], panel('find')],
    ['Layers', [strip('Layers'), pcRow('View', 'Layers')], [strip('Layers')], [() => more('Layers')], panel('layers')],
    ['Show links on this page', [pcRow('View', 'Links on this sheet')], [() => more('Show links on this page')], [() => more('Show links on this page')], () => document.getElementById('links').classList.contains('show')],
    ['Drawing scale', [strip('Measurements'), pcRow('Measure', 'Drawing scale')], [strip('Measurements'), () => more('Drawing scale')], [() => more('Drawing scale')], panel('measure')],
    ['Compare with another revision', [pcRow('Document', 'What changed')], [() => more('Compare with another revision')], [() => more('Compare with another revision')], () => compare.length + over.filter(m => m === 'changes').length > 0],
    ['Bring markups to a new revision', [pcRow('Document', 'Bring markups to a new revision')], [() => more('Bring markups to a new revision')], [() => more('Bring markups to a new revision')], () => back > 0],
    ...(app.overlay.missing ? [] : [['Overlay another PDF', [pcRow('Document', 'Overlay another PDF')], [() => more('Overlay another PDF')], [() => more('Overlay another PDF')], () => over.includes('overlay')]]),
    ['Text to Word', [pcRow('File', 'Text to Word')], [() => more('Text to Word')], [() => more('Text to Word')], () => words > 0],
    ['Back up or restore', [pcRow('File', 'Back up or restore')], [() => more('Back up or restore')], [() => more('Back up or restore')], () => app.ui.boxOpen()],
    ['Keyboard shortcuts', [pcRow('Help', 'Keyboard shortcuts'), byKey('F1')], [() => more('Keyboard shortcuts')], [() => more('Keyboard shortcuts')], box('Keyboard shortcuts')],
    ['Dark mode', [pcRow('View', 'Dark mode')], [() => more('Dark mode')], [() => more('Dark mode')], () => app.theme.dark !== dark],
    ['Settings', [strip('Settings'), byKey('Ctrl+K'), pcRow('File', 'Settings')], [strip('Settings')], [() => more('Settings')], box('Settings')],
    ['Open', [id('btn-files'), pcRow('File', 'Open'), byKey('Ctrl+O')], [id('btn-files')], [() => more('Open'), () => more('Files')], () => chose() || app.ui.panel === 'files' || !$('home').hidden],
    ['Export', [id('btn-export'), pcRow('File', 'Export'), byKey('Ctrl+E')], [id('btn-export')], [() => more('Export')], () => app.ui.boxOpen() && /Export|Share/.test(title())],
    ['Undo', [id('btn-undo'), pcRow('Edit', 'Undo')], [id('btn-undo')], [id('btn-undo')], () => app.redoStack.length > depth],
    ['Redo', [id('btn-redo'), pcRow('Edit', 'Redo')], [id('btn-redo')], [id('btn-redo')], () => app.redoStack.length < depth],
    ['Sheets', [part('btn-pages', '.sheet'), strip('Sheets')], [id('btn-pages'), strip('Sheets')], [id('btn-pages')], panel('sheets')],
  ];
  let dark, depth = 0; const lost = [], opened = [];
  { const was = app.files.openPicker; app.files.openPicker = (...a) => { picked.push('open'); void was; void a; }; }
  for (const [name, pc, pad, phone, there] of LINES) for (const [i, go] of ((PC ? pc : PAD ? pad : phone) || []).entries()) {
    clear(); if (!$('home').hidden) app.ui.showHome(false); await T.wait(60); picked.length = compare.length = over.length = 0; words = back = 0; dark = app.theme.dark; document.getElementById('links').classList.remove('show');
    if (name === 'Undo' && !app.undoStack.length) app.redo(); if (name === 'Redo' && !app.redoStack.length) app.undo(); app.ui.refresh(); depth = app.redoStack.length;
    if (name === 'Open' && PHONE && i === 1 && opened.includes('Open 1')) continue;
    const found = await go(); const came = found && await until(there, 2500); if (came) opened.push(`${name} ${i + 1}`); else if (!(name === 'Open' && PHONE && i === 0)) lost.push(`${name}, way ${i + 1}${found ? ' (found, but it did not come)' : ' (not there)'}`);
    if (name === 'Dark mode' && app.theme.dark !== dark) app.theme.choose(dark ? 'dark' : 'light');
  }
  ok(!lost.length, `every line of the table is there and opens, ${opened.length} ways${lost.length ? `; not: ${lost.join('; ')}` : ''}`); clear(); if (!$('home').hidden) app.ui.showHome(false);
  if (!PC) { await press($('btn-more')); await until(() => $$('#sheet .choice').length); log(`      ${$$('#sheet .choice').map(b => (b.querySelector('b') || b).textContent.trim()).join(', ')}`); clear(); }
  // With a drawing that has no links and one sheet the rows are grey, and stay in their place.
  if (PC) { await T.fresh('/tests/test-form.pdf', 'One sheet.pdf'); await ready(); clear(); await drop('View'); const v = row('Links on this sheet'); await drop('Document'); const d = rows(); await drop('Measure'); ok(v && v.off && ['Next sheet', 'Previous sheet', 'First sheet', 'Last sheet', 'Delete page'].every(t => d.find(r => r.title === t).off) && row('Check every sheet').off, `what does not apply is grey, in its place (${v && v.off}, ${d.filter(r => r.off).map(r => r.title)}, ${app.doc.pageCount})`); clear();
    app.ui.showHome(true); await T.wait(60); await drop('File'); const f = rows().filter(r => !r.off).map(r => r.title).join(); await drop('Edit'); const e = rows().filter(r => !r.off); await drop('Markup'); const m = rows().filter(r => !r.off); ok(f === 'Open,Back up or restore,Settings' || f === 'Open,Text to Word,Back up or restore,Settings', `under the start page: ${f}`); ok(!e.length && !m.length, 'and nothing that changes the drawing'); app.menu.close(); app.ui.showHome(false); }
}
return `${Math.round(performance.now() / 1000)} s`;

// ---- picked on two sheets: the table can do that ------------------------------------------------------------------------------------------
await T.fresh('/tests/test-features.pdf', 'E101 Ground floor.pdf'); await ready(); clear();
{ const box = (id, page, x, y) => ({ id, page, type: 'rect', k: 1, color: '#e11d2a', width: 2, opacity: 1, fill: null, rect: { x, y, w: 160, h: 100 } });
  const START = [box('s-a', 0, 300, 300), box('s-b', 0, 700, 420), box('s-c', 0, 1200, 640), box('s-d', 1, 420, 260), box('s-e', 1, 900, 500)];
  const again = async () => { clear(); if (app.doc.pageIndex) { await app.goPage(0); await ready(); } app.markups = clone(START); app.undoStack.length = app.redoStack.length = 0; app.changed(); $('toast').textContent = ''; await T.wait(30); };
  const all = () => JSON.stringify(app.markups), at0 = id => M(id).rect, words = () => $('toast').textContent, ON2 = /on 2 sheets/, picked = () => app.picked().map(m => m.id).join();
  /** On the PC with Ctrl held on the rows of the table, which leaves the sheet in view; elsewhere the way the table's own bar does it. */
  const pickThem = async (...ids) => {
    if (!PC) return void app.selectMany(ids);
    if (!app.table.open) app.table.toggle();
    await until(() => $$('#table .tl-row').filter(seen).length >= 5); app.select(null);
    for (const id of ids) {
      const r = $$('#table .tl-row').filter(seen)[START.findIndex(m => m.id === id)].getBoundingClientRect(), p = [r.left + 200, r.top + r.height / 2];
      await send(mouse('mouseMoved', ...p), mouse('mousePressed', ...p, { button: 'left', buttons: 1, clickCount: 1, modifiers: 2 }), mouse('mouseReleased', ...p, { button: 'left', clickCount: 1, modifiers: 2 })); await T.wait(30);
    }
    if (at() !== document.body) at().blur();
  };
  await again(); await pickThem('s-a', 's-b', 's-d'); ok(picked() === 's-a,s-b,s-d' && app.doc.pageIndex === 0, `three picked on two sheets, the first in view (${picked()})`);
  ok(app.onOneSheet() === false, 'app.onOneSheet() says no'); app.selectMany(['s-a', 's-b']); ok(app.onOneSheet() === true, 'picked on one sheet it says yes'); app.select(null); ok(app.onOneSheet() === true, 'and with nothing picked');
  for (const [k, what] of [['Ctrl+Alt+L', 'lining up'], ['Ctrl+Alt+M', 'lining up by the middle'], ['Ctrl+G', 'grouping'], ['Right', 'an arrow key'], ['Shift+Down', 'the bigger step'], ['Ctrl+]', 'the order'], ['Ctrl+Shift+[', 'to the back']]) {
    await again(); await pickThem('s-a', 's-b', 's-d'); const was = all(), n = app.undoStack.length; await hand.key(k); await T.wait(40);
    ok(all() === was && app.undoStack.length === n && ON2.test(words()) && words().length < 80, `${what} does nothing, and says why: "${words()}"`);
  }
  await again(); await pickThem('s-a', 's-b', 's-c', 's-d'); { const was = all(); app.spread('across'); ok(all() === was && ON2.test(words()), `spacing too: "${words()}"`); }
  // Two on a sheet that is not in view are on one sheet, but nobody sees them move.
  await again(); await pickThem('s-d', 's-e'); { const was = all(); await hand.key('Right'); await T.wait(40); ok(picked() === 's-d,s-e' && app.doc.pageIndex === 0 && all() === was && words() === 'Go to their sheet to move them.', `picked on the sheet behind: an arrow key does not move them unseen ("${words()}")`); }

  // ---- the menus
  await again(); await pickThem('s-a', 's-b', 's-d');
  { const val = v => (typeof v === 'function' ? v() : v), list = app.menu.markupRows().filter(r => r !== '-'), of = t => list.find(r => val(r.title) === t) || {};
    ok(['Line up', 'Group'].every(t => val(of(t).off) && ON2.test(of(t).tip)) && ['Copy', 'Cut', 'Delete'].every(t => !val(of(t).off)), `the list on the markups: ${list.map(r => val(r.title) + (val(r.off) ? ` (grey${r.tip ? `: ${r.tip}` : ''})` : '')).join(', ')}`); }
  if (PC) {
    await drop('Edit'); ok(['Line up', 'Group', 'Order'].every(t => row(t).off && ON2.test(row(t).b.title)) && !row('Copy').off && !row('Delete').off, `in Edit they are grey with the reason: "${row('Line up').b.title}"`);
    clear(); app.selectMany(['s-a', 's-b']); await drop('Edit'); ok(['Line up', 'Group', 'Order'].every(t => !row(t).off && !row(t).b.title), 'on one sheet they are not'); clear();
  }

  // ---- with the hand on the drawing: only what is seen goes along
  const pull = async (from, by) => { const [x, y] = T.c(...from); if (PC) await hand.drag(x, y, x + by[0], y + by[1]); else await send(glass('touchStart', [x, y]), ...[0.3, 0.6, 1].map(f => glass('touchMove', [x + by[0] * f, y + by[1] * f])), glass('touchEnd')); await T.wait(80); };
  await again(); await pickThem('s-a', 's-b', 's-d');
  { const [a, b, d] = ['s-a', 's-b', 's-d'].map(id => ({ ...at0(id) })); await pull([a.x + 40, a.y], [60, 30]); const [a2, b2, d2] = ['s-a', 's-b', 's-d'].map(at0);
    ok(a2.x > a.x + 5 && Math.abs(b2.x - b.x - (a2.x - a.x)) < 0.1 && d2.x === d.x && d2.y === d.y && app.undoStack.length === 1, `dragged, the two in view move and the one behind stays (${Math.round(a2.x - a.x)}, ${Math.round(b2.x - b.x)}, ${d2.x - d.x})`);
    ok(picked() === 's-a,s-b,s-d', 'all three stay picked'); }
  await again(); await pickThem('s-a', 's-d', 's-e');
  { const a = { ...at0('s-a') }, behind = () => JSON.stringify([at0('s-d'), at0('s-e')]), was = behind(), se = $$('#sel [data-handle]').filter(seen).find(e => e.dataset.handle === 'se');
    if (se) { await pull([a.x + a.w, a.y + a.h], [50, 40]); const b = at0('s-a'); ok(Math.abs(b.x - a.x) < 0.1 && b.w > a.w + 5 && behind() === was, `by its handle the one in view grows, the two behind stay (${Math.round(a.w)} to ${Math.round(b.w)})`); } else ok(!$$('#sel [data-handle]').filter(seen).length && $('sel').children.length > 0, 'an outline and no handles, so nothing to pull at that would do nothing');
    await again(); await pickThem('s-a', 's-d', 's-e'); { const p = T.c(at0('s-a').x + 40, at0('s-a').y); await (PC ? hand.click(...p) : hand.tap(...p)); } await T.wait(80); ok(picked() === 's-a', `a press without moving picks that one alone (${picked()})`); }

  // ---- what makes sense on several sheets goes on working
  await again(); await pickThem('s-a', 's-d'); app.setProp('color', '#1d4ed8'); ok(M('s-a').color === '#1d4ed8' && M('s-d').color === '#1d4ed8', 'a colour is for both'); app.setStatus(app.picked(), 'Accepted'); ok(['s-a', 's-d'].every(id => app.statusFor(M(id)).now === 'Accepted'), 'a status too');
  await again(); await pickThem('s-a', 's-d'); await hand.key('Ctrl+C'); await hand.key('Ctrl+V'); await T.wait(80); ok(app.markups.length === 7, `Copy takes both, ${app.markups.length - 5} are put down`);
  await again(); await pickThem('s-a', 's-d'); await hand.key('Delete'); await T.wait(40); ok(app.markups.map(m => m.id).join() === 's-b,s-c,s-e' && app.undoStack.length === 1, 'Delete takes both out'); app.undo(); ok(app.markups.length === 5, 'with one step back');

  // ---- what is typed into, or counted on, is done where it is seen
  await again(); app.markups.push({ id: 's-t', page: 1, type: 'text', k: 1, color: '#e11d2a', textColor: '#e11d2a', width: 1, opacity: 1, fontSize: 20, border: false, fill: null, text: 'Behind', box: { ax: 500, ay: 400, align: 'l', w: null } }); app.changed();
  app.select('s-t'); await hand.key('F2'); await until(() => app.editing === 's-t' && app.doc.pageIndex === 1, 3000); ok(app.editing === 's-t' && app.doc.pageIndex === 1, `F2 on a text of the sheet behind goes there first (sheet ${app.doc.pageIndex + 1})`); if (app.editing) app.commitEdit();
  await again(); app.markups.push({ id: 's-n', page: 1, type: 'count', k: 1, color: '#16a34a', size: 1, opacity: 1, label: 'GPO', pts: [[500, 700], [560, 700]] }); app.changed();
  app.select('s-n'); app.menu.markupRows().find(r => r.title === 'Add more').onclick(); await until(() => app.doc.pageIndex === 1 && app.tool === 'count', 3000); await ready(); T.tap(640, 700); await T.wait(60); ok(M('s-n').pts.length === 3 && app.markups.length === 6, `Add more to a count of the sheet behind: it is that count that grows (${M('s-n').pts.length}, ${app.markups.length} markups)`);
  await again(); clear(); }
