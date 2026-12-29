// The ways the parts of the app talk to each other, each used once through the running app: events, boxes and panels, the
// entries of the menus, the pop-up menu, Esc, prompts, starting a tool at a point, statuses, the report's functions, saving.
// The overlay is not in this version: what stands in for it has to answer without an error. Every drawing, name and picture in here is invented.
//   node tests/drive.mjs tests/features/interfaces.js [--phone | --ipad] [--dark]
const $ = id => document.getElementById(id), $$ = q => [...document.querySelectorAll(q)];
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 30) { if (await f()) return true; await T.wait(30); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading')); await T.wait(150); };
const key = async (k, more = {}) => { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true, ...more })); await T.wait(20); };
const touch = matchMedia('(pointer: coarse)').matches, phone = innerWidth < 720;
const head = () => ($('sheet').hidden ? '' : $('sheet').querySelector('h2').textContent);
const press = label => { const b = [...$('sheet').querySelectorAll('button')].find(x => [x.textContent.trim(), x.getAttribute('aria-label')].includes(label)); if (b) b.click(); return !!b; };
const equal = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? what : `${what}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`);
const throws = fn => { try { fn(); return ''; } catch (e) { return e.message; } };
const heard = [];
const NAMES = ['tool', 'state', 'view', 'layers', 'pages', 'doc', 'page', 'change', 'close', 'panel', 'table', 'tabs', 'overlay', 'snap', 'pins', 'split'];
for (const n of NAMES) app.on(n, (...a) => heard.push([n, ...a]));
const listen = () => { heard.length = 0; }, names = (...only) => heard.map(x => x[0]).filter(n => !only.length || only.includes(n)), last = n => heard.filter(x => x[0] === n).pop();
const kind = t => app.markups.filter(m => m.type === t);
const clear = () => { if (app.editing) app.commitEdit(); app.ui.closeSheet(); app.select(null); app.setTool('select'); };

await T.fresh('/tests/test-features.pdf', 'Level 1 power.pdf'); await ready();

// ---- events ---------------------------------------------------------------------------------------
listen(); app.setTool('rect');
ok(names('tool', 'state').join() === 'state,tool' && last('tool')[1] === 'rect', `taking a tool: "state", then "tool" with its name (${names().join()})`);
listen(); app.ui.refresh(); ok(names().join() === 'state', `refresh() only says "state" (${names().join()})`);
listen(); app.viewer.zoomAt(1.2, innerWidth / 2, innerHeight / 2); await T.wait(50);
ok(last('view') && last('view')[1].scale === app.viewer.view.scale, 'moving or zooming says "view", with it'); app.viewer.fit();
listen(); await app.layers.open(); await until(() => $('layerpanel').querySelector('.lay-flip, .lay-one'));
$('layerpanel').querySelector('.lay-flip, .lay-one').click(); await T.wait(100);
ok(names('layers').length === 1, `switching a layer says "layers" (${names().join()})`); app.layers.reset(); app.layers.close(); await T.wait(200);
listen(); T.drag(200, 200, 320, 280); ok(names('change').length > 0, 'drawing says "change"'); clear();

// ---- "pages": where every page went -----------------------------------------------------------------
listen(); await app.pagesTool.turn(1); await ready();
{ const e = last('pages');
  ok(e && names('pages', 'doc').join() === 'pages,doc', `editing pages says "pages", then "doc" (${names('pages', 'doc').join()})`);
  ok(e && [0, 1, 2].map(e[1].map).join() === '0,1,2' && e[1].turned && e[1].turned.page === 0 && e[1].turned.quarters === 1, `a page turned: every page keeps its number, ${JSON.stringify(e && e[1].turned)}`); }
await app.pagesTool.turn(3); await ready();
listen(); await app.pagesTool.blank(); await ready();
ok(last('pages') && [0, 1, 2].map(last('pages')[1].map).join() === '0,2,3' && last('pages')[1].turned === null, `a page put in after the first: the others move up (${[0, 1, 2].map(last('pages')[1].map)})`);
await app.goPage(1); await ready(); window.confirm = () => true;
listen(); await app.pagesTool.remove(); await ready();
ok(last('pages') && [0, 1, 2, 3].map(last('pages')[1].map).join() === '0,-1,1,2', `taken out again: -1 for it (${[0, 1, 2, 3].map(last('pages')[1].map)})`);
await app.goPage(0); await ready();

// ---- the table, the overlay, the tabs --------------------------------------------------------------------
listen(); ok(app.table.open === false, 'the table is not open from the start'); app.table.toggle();
if (phone) { await until(() => app.ui.boxOpen()); ok(!app.table.open && app.ui.boxOpen() && head() === 'Markups' && !names('table').length, `on the phone toggle() opens the list as a sheet (${head()})`); app.ui.closeSheet(); }
else { ok(app.table.open && $('table').getClientRects().length > 0 && names('table').length === 1, `toggle() opens the table and says "table" (${names('table')})`); app.table.toggle(true); ok(app.table.open && names('table').length === 1, 'asked to be open it stays, and nothing is said'); app.table.toggle(); ok(!app.table.open && !$('table').getClientRects().length && names('table').length === 2, 'once more closes it, and says so'); }
if (app.overlay.missing) { listen(); const said = throws(() => { app.overlay.toggleAll(); app.overlay.start({ mode: 'lay' }); }); ok(!said && app.overlay.on === false && !app.ui.boxOpen() && !names('overlay').length, `the overlay, not in this version, answers and does nothing ${said}`); }
{ const was = JSON.stringify(app.tabs.list), id = app.doc.id, said = []; listen(); for (const f of ['show', 'close', 'closeOthers']) await Promise.resolve(app.tabs[f]('x')).catch(e => said.push(`${f}: ${e.message}`));
  ok(!said.length && JSON.stringify(app.tabs.list) === was && app.doc.id === id && !names('tabs', 'doc', 'close').length, `a tab that is not there cannot be shown or closed: nothing happens ${said.join()}`); }
ok(app.tabs.list.length === 1 && app.tabs.list[0].id === app.doc.id && app.tabs.list[0].current && app.tabs.list[0].name === app.doc.name && app.tabs.list[0].dirty === true, `the one tab is the open drawing (${JSON.stringify(app.tabs.list)})`);

// ---- object snaps: the choice is kept (what they catch is in snap.js) -------------------------------------
{ const { kinds } = app.snap;
  ok(kinds.map(k => k.id).join() === 'end,mid,int,cen,qua,per,near' && kinds.map(k => k.name).join() === 'Endpoint,Midpoint,Intersection,Centre,Quadrant,Perpendicular,Nearest', `the seven kinds, in order (${kinds.map(k => k.name).join()})`);
  ok(kinds.filter(k => k.on).map(k => k.id).join() === 'end,mid,int,cen,per', `five of them are on from the start (${kinds.filter(k => k.on).map(k => k.id).join()})`);
  ok(kinds.every(k => app.ui.icon(k.icon).includes('/>')), 'each has its mark');
  ok(app.snap.on === false && app.snap.state === 'off', 'T.fresh has switched them off');
  const drawn = () => JSON.parse(localStorage.getItem('redline.prefs')).osnap;
  listen(); T.snaps(true); ok(app.snap.on && app.snap.state === 'on' && names('snap').length === 1 && drawn().on === true, 'on again: said once, and kept');
  T.snaps(true); app.snap.toggle(true); ok(names('snap').length === 1, 'not said when nothing changes'); app.snap.toggle(); ok(!app.snap.on, 'without an answer toggle() goes to the other');
  const bits = drawn().kinds; app.snap.setKind('near', true); app.snap.setKind('end', false);
  ok(app.snap.kinds.filter(k => k.on).map(k => k.id).join() === 'mid,int,cen,per,near' && drawn().kinds === ((bits | 64) & ~1), `each kind by itself, kept as a number of bits (${drawn().kinds})`);
  app.snap.setKind('near', false); app.snap.setKind('end', true); ok(/no snap called/.test(throws(() => app.snap.setKind('x', true))), 'a wrong name is an error');
  listen(); app.snap.level = false; ok(app.snap.level === false && app.prefs.snap === false && names('snap').length === 1, 'level and upright is the switch of 0.6'); app.snap.level = true; }

// ---- boxes and panels ---------------------------------------------------------------------------------
{ const { h } = app.ui, order = 'files,sheets,layers,symbols,props,measure,defects,find,replies';
  ok(app.ui.panels.map(p => p.name).join() === order.split(',').filter(n => app.ui.panels.some(p => p.name === n)).join() && ['sheets', 'layers', 'symbols', 'measure', 'find'].every(n => app.ui.panels.some(p => p.name === n)), `panels, in the order of the strip: ${app.ui.panels.map(p => p.name).join()}`);
  ok(/no panel called/.test(throws(() => app.ui.togglePanel('nonsense'))) && /no panel called/.test(throws(() => app.ui.registerPanel('nonsense', { open() {} }))) && /no panel called/.test(throws(() => app.ui.openSheet('x', [], { panel: 'nonsense' }))), 'a wrong name is an error');
  clear(); listen();
  // First as it is where there is no room to dock a panel, whatever the screen this runs on; docked further down.
  const docks = app.ui.docks; app.ui.docks = () => false;
  // Every old way in opens the same panel, and opens it again when it is open; only togglePanel closes.
  for (const [name, open, title] of [['sheets', () => app.ui.pagesSheet(), 'Pages'], ['measure', () => app.ui.scaleSheet(), 'Drawing scale'], ['measure', () => app.scales.open(), 'Drawing scale'], ['symbols', () => app.kit.open(), 'Symbols'], ['find', () => app.search.open(), 'Find text']]) {
    await open(); await T.wait(60); const one = app.ui.panel, t = head(); await open(); await T.wait(60);
    ok(one === name && app.ui.panel === name && t === title, `${title} is the panel "${one}" and stays when asked for again`);
    await app.ui.togglePanel(name); ok(app.ui.panel === null && $('sheet').hidden, `togglePanel puts it away (${app.ui.panel})`);
  }
  await app.ui.togglePanel('layers'); await until(() => !$('layerpanel').hidden);
  ok(app.ui.panel === 'layers' && !app.ui.boxOpen() && !$('layerpanel').hidden, 'Layers is one too, and no box');
  await app.ui.togglePanel('layers'); ok(app.ui.panel === null && $('layerpanel').hidden, 'and goes the same way');
  const said = heard.filter(x => x[0] === 'panel').map(x => x[1]);
  ok(said.length > 4 && said.every((n, i) => n !== said[i - 1]) && said[said.length - 1] === null, `"panel" is said when it changes (${said.join()})`);
  ok(!('panel' in app.prefs) || app.prefs.panel === null, 'no panel is remembered where there is no room to dock one');

  // The rules for closing, with panels docked (layout.js says when; here they always are).
  app.ui.docks = () => true;
  const log = [], body = (n, onClose) => [h('p', {}, n), h('input', { type: 'search', class: `in-${n}` })];
  const panel = (name, n) => app.ui.openSheet(n, body(n), { panel: name, onClose: () => log.push(`${n} gone`) }), box = n => app.ui.openSheet(n, [...body(n), h('button', { class: 'btn', onclick: () => app.ui.closeSheet() }, 'OK')], { onClose: () => log.push(`${n} gone`) });
  await app.ui.togglePanel('sheets');
  ok(app.ui.panel === 'sheets' && !app.ui.boxOpen() && $('sheet').dataset.dock === 'side' && head() === 'Sheets' && $('sheet').querySelector('.sheet-card').getAttribute('role') === 'complementary', `docked it is no box, and has its own heading (${head()})`);
  ok(app.prefs.panel === 'sheets', 'opened by the person it is remembered');
  app.ui.closeSheet({ soft: true }); ok(app.ui.panel === 'sheets', 'closing softly leaves it');
  panel('find', 'A'); ok(app.ui.panel === 'find' && head() === 'Find' && $$('.sheet-card').length === 1 && app.prefs.panel === 'sheets', 'another panel takes its place; opened by the app it is not remembered');
  $('sheet').querySelector('.in-A').value = 'kept'; const mine = $('sheet').querySelector('.sheet-card');
  box('B'); ok(app.ui.boxOpen() && app.ui.panel === 'find' && head() === 'B' && mine.isConnected && !$('sheet').contains(mine) && $('sheet').dataset.dock === 'box' && !log.includes('A gone'), 'a box goes over it, and the panel waits');
  box('C'); ok(head() === 'C' && log.join() === 'B gone' && mine.isConnected, 'a second box takes the place of the first, not of the panel');
  ok(press('OK') && !app.ui.boxOpen() && $('sheet').contains(mine) && $('sheet').querySelector('.in-A').value === 'kept' && log.join() === 'B gone,C gone', 'answered, the box gives the panel back as it was');
  box('D'); $('sheet').click(); ok(!app.ui.boxOpen() && $('sheet').contains(mine), 'so does a press beside the box'); $('sheet').click(); ok($('sheet').contains(mine), 'and beside a panel there is nothing to press');
  box('E'); app.ui.closeSheet({ soft: true }); ok(!app.ui.boxOpen() && app.ui.panel === 'find', 'softly closes a box all the same');
  box('F'); await key('Escape'); ok(!app.ui.boxOpen() && app.ui.panel === 'find', 'Esc closes the box, not the panel'); await key('Escape'); ok(app.ui.panel === 'find', 'and Esc on the drawing leaves the panel alone');
  // Bringing it to the front, and Esc in its own field.
  box('G'); app.ui.togglePanel('find'); ok(!app.ui.boxOpen() && $('sheet').contains(mine), 'togglePanel brings a waiting panel to the front');
  const field = $('sheet').querySelector('.in-A'); field.focus(); await key('Escape'); ok(app.ui.panel === 'find', 'Esc in a search field with words in it is for the field');
  app.setTool('select'); await key('v'); await key('c'); ok(app.tool === 'select', 'letters typed in a panel are no tools'); field.blur(); await key('c', { code: 'KeyC' }); ok(app.tool === 'cloud', `and with the cursor out of it they are (${app.tool})`); app.setTool('select');
  field.value = ''; field.focus(); app.prefs.panel = 'find'; await key('Escape'); ok(app.ui.panel === null && app.prefs.panel === null && log[log.length - 1] === 'A gone', 'in the empty field Esc closes the panel, and that is remembered');
  await app.ui.togglePanel('sheets'); app.ui.closeSheet(); ok(app.ui.panel === null && app.prefs.panel === 'sheets', 'closed by the app it stays remembered');
  await app.ui.togglePanel('sheets'); press('Close'); ok(app.ui.panel === null && app.prefs.panel === null, 'closed with its cross it is not');
  // A docked panel outlives what is picked in it, another drawing, and a question.
  await app.ui.togglePanel('sheets'); $$('.page-tile')[1].click(); await ready(); ok(app.doc.pageIndex === 1 && app.ui.panel === 'sheets', 'a sheet picked in it: the panel stays');
  await app.openStored(app.doc.id); await ready(); ok(app.ui.panel === 'sheets' && !app.ui.boxOpen(), 'a drawing opened: it stays'); app.ui.togglePanel('sheets');
  app.ui.docks = () => false; delete app.prefs.panel; app.savePrefs(); await app.goPage(0); await ready();
  // Where there is no room the same panel is a box, with the heading it always had, and a pick puts it away.
  await app.ui.togglePanel('sheets'); ok(app.ui.boxOpen() && head() === 'Pages' && $('sheet').dataset.dock === 'box', `as a box its heading is "${head()}"`); $$('.page-tile')[0].click(); await T.wait(60); ok($('sheet').hidden, 'and a pick closes it'); app.ui.docks = docks; }

// ---- the lines of the More list, and the same as rows of the menus ----------------------------------------
{ clear(); const all = app.ui.moreEntries(), menus = ['file', 'edit', 'view', 'document', 'markup', 'measure', 'help'];
  ok(all.length >= 13 && all.every(e => e.title && menus.includes(e.menu) && e.part >= 1 && e.part <= 9 && ['drawing', 'revisions', 'files'].includes(e.group)), `each of the ${all.length} lines knows its menu (${all.filter(e => !menus.includes(e.menu)).map(e => e.title).join() || 'all do'})`);
  const row = t => all.find(e => e.title === t) || {};
  ok(row('Markups and report').menuTitle === 'Markups table' && row('Markups and report').key === 'Alt+L' && row('Compare with another revision').menuTitle === 'What changed' && row('Settings').key === 'Ctrl+K' && row('Keyboard shortcuts').menu === 'help', 'some have another name there, and a key');
  let ran = 0; app.ui.addMore('files', { order: 5, icon: 'doc', title: 'Test first', text: () => 'Worked out', onclick: () => { ran++; app.ui.closeSheet(); }, menu: 'file', part: 1 });
  app.ui.addMore('files', { order: 6, icon: 'doc', title: 'Test menus only', text: '', onclick() {}, menu: 'file', part: 1, only: 'pc' });
  app.ui.addMore('files', { order: 7, icon: 'doc', title: 'Test not now', text: '', onclick() {}, when: () => false });
  $('btn-more').click(); const lines = $$('.sheet-body .choice b').map(b => b.textContent);
  ok(['Markups and report', 'Legend with counts', 'Find text', 'Layers', 'Drawing scale', 'Compare with another revision', 'Bring markups to a new revision', 'Text to Word', 'Back up or restore', 'Keyboard shortcuts', 'Settings'].every(t => lines.includes(t)), `the More list still has every line (${lines.join(', ')})`);
  ok(lines.indexOf('Test first') === lines.indexOf('Text to Word') - 1 && !lines.includes('Test menus only') && !lines.includes('Test not now'), 'a new one stands in its place; one for the menus only, or not for now, is left out');
  $$('.sheet-body .choice').find(b => /Test first/.test(b.textContent)).click(); ok(ran === 1 && $('sheet').hidden, 'and does its work');
  ok(app.ui.moreEntries().some(e => e.title === 'Test menus only') && app.ui.moreEntries().some(e => e.title === 'Test not now'), 'moreEntries() has them all'); }

// ---- settings and exports a feature brings along ------------------------------------------------------------
{ const { h } = app.ui, one = (order, id) => ({ order, build: () => h('div', { class: 'test-row', id }, id) });
  app.ui.addSetting(one(25, 'between')); app.ui.addSetting(one(1, 'before')); app.ui.addSetting({ order: 2, build: () => null });
  await app.ui.settingsSheet(); await until(() => $('between'));
  const at = id => [...$('sheet').querySelector('.sheet-body').children].findIndex(e => e.id === id || e.querySelector(`#${id}`));
  ok(at('before') < at('set-author') && at('set-author') < at('set-finger') && at('set-finger') < at('between') && at('between') < at('set-snap') && at('before') >= 0, `a setting stands in its order (${['before', 'set-author', 'set-finger', 'between', 'set-snap'].map(at)})`);
  $('set-snap').click(); ok(app.snap.level === false, 'level and upright is switched there too'); $('set-snap').click(); app.ui.closeSheet();
  let now = false; app.ui.addExport({ order: 15, when: () => now, build: () => h('button', { class: 'choice' }, h('b', {}, 'Test export')) });
  const choices = () => { app.ui.exportSheet(); const t = $$('.sheet-body .choice b').map(b => b.textContent).join(); app.ui.closeSheet(); return t; };
  ok(choices() === 'Editable markups,Flattened,Site report', `the ways to export (${choices()})`); now = true; ok(choices() === 'Editable markups,Test export,Flattened,Site report', `and one more when it applies (${choices()})`); now = false; }

// ---- the prompt: the next step, and back to the first one ------------------------------------------------------
{ const { PROMPT, TOOLS } = await import('/js/tooldefs.js'), way = touch || phone ? 'tap' : 'click', said = () => ($('hint').hidden ? '' : $('hint').textContent);
  clear(); ok(said() === (phone ? '' : PROMPT.select[way]), `Select in hand: "${said()}"`);
  const without = TOOLS.flatMap(t => t.tools).filter(t => !PROMPT[t] || !PROMPT[t].click || !PROMPT[t].tap); ok(!without.length, `every tool has a prompt in both words (${without.join() || 'all'})`);
  app.setTool('text'); ok(said() === PROMPT.text[way] && (way === 'tap') === /^Tap/.test(said()), `Text in hand: "${said()}"`);
  app.ui.hint('Now the other end'); ok(said() === 'Now the other end', 'what a tool says takes its place'); app.ui.refresh(); ok(said() === 'Now the other end', 'and stays'); app.ui.hint(null); ok(said() === PROMPT.text[way], 'hint(null) goes back to the first prompt');
  app.setTool('cloud'); app.prefs.tools.cloud.shape = 'poly'; app.ui.refresh(); ok(said() === PROMPT['cloud:poly'][way], `the prompt goes with how a cloud is drawn ("${said()}")`); app.prefs.tools.cloud.shape = 'box';
  app.setTool('area'); T.tap(700, 700); ok(said() !== PROMPT.area[way] && said(), `half-way through: "${said()}"`); await key('Escape'); ok(said() === PROMPT.area[way], 'dropped: the first prompt again');
  if (phone) { app.setTool('select'); app.ui.hint('Tap where the note goes'); ok(said() === 'Tap where the note goes', 'on a phone Select says something only when there is something'); app.ui.hint(null); ok(!said(), 'and then nothing'); }
  clear(); ok(!$$('#props .tip:not(.strong)').length, 'the bar of options no longer says it a second time'); }

// ---- Esc: one step back at a time ----------------------------------------------------------------------------------
{ clear(); T.tap(5, 5); const steps = []; let mine = false;
  app.keys.onEsc(35, () => { steps.push(35); return mine; }); app.keys.onEsc(5, () => { steps.push(5); return false; }); app.keys.onEsc(45, () => { steps.push(45); return false; });
  app.setTool('area'); T.tap(700, 700); T.tap(760, 700); app.ui.openPop($('btn-undo'), app.ui.h('p', {}, 'pop'));
  await key('Escape'); ok($('pop').hidden && app.tools.tapping, 'first the pop-up goes'); ok(steps.join() === '5', `whoever is asked comes in order (${steps.join()})`);
  mine = true; steps.length = 0; await key('Escape'); ok(app.tools.tapping && steps.join() === '5,35', 'a step that answers true uses the press up'); mine = false;
  await key('Escape'); ok(!app.tools.tapping && app.tool === 'area' && !kind('area').length, 'then the half-drawn shape');
  await key('Escape'); ok(app.tool === 'select', 'then the tool');
  { let kept = ''; const f = app.ui.h('input', { type: 'text' }); f.blur = () => { kept = f.value; HTMLElement.prototype.blur.call(f); }; app.setTool('rect'); app.ui.openPop($('btn-pages'), f); f.focus(); f.value = '450'; await key('Escape');
    ok($('pop').hidden && kept === '450' && app.tool === 'rect', `typing in a pop-up, Esc leaves the field first, so that what was typed counts, and leaves the tool alone (${kept})`); app.setTool('select'); }
  const m = kind('rect')[0]; app.select(m.id); await key('Escape'); ok(!app.picked().length, 'then what is picked'); await key('Escape'); ok(app.tool === 'select', 'and after that nothing');
  app.setTool('rect'); app.ui.settingsSheet(); await until(() => $('set-author')); $('set-author').focus(); $('set-author').value = 'A. Smith'; await key('Escape');
  $('sheet').querySelector('#set-author') && await T.wait(50); ok($('sheet').hidden && app.tool === 'rect', 'with a box open Esc is for the box alone'); clear(); }

// ---- the pop-up menu ------------------------------------------------------------------------------------------------
const menu = $('menu'), rows = () => $$('#menu .menu-row'), titles = () => rows().map(r => r.querySelector('.menu-title').textContent).join();
const list = done => [
  { title: 'Alpha', icon: 'copy', key: 'Ctrl+C', onclick: () => done.push('Alpha') }, '-', '-',
  { title: () => 'Beta', checked: () => true, onclick: () => done.push('Beta') }, { title: 'Bravo', off: () => true, onclick: () => done.push('Bravo') },
  { title: 'More', sub: () => [{ title: 'Deep', onclick: () => done.push('Deep') }, { title: 'Deeper', sub: () => [{ title: 'Deepest', onclick: () => done.push('Deepest') }] }] }, { title: 'Basta', onclick: () => done.push('Basta') }, '-',
];
{ const done = [], inside = e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 60; };
  app.menu.open(list(done), { x: innerWidth - 4, y: innerHeight - 4 });
  ok(!menu.hidden && titles() === 'Alpha,Beta,Bravo,More,Basta' && $$('#menu .menu-rule').length === 1, `a menu: ${titles()}, with one rule`);
  ok($$('#menu .menu-rows').every(inside), 'opened in the corner it is all in the window');
  ok(rows()[1].getAttribute('aria-checked') === 'true' && rows()[2].getAttribute('aria-disabled') === 'true' && rows().every(r => r.textContent.trim()), 'ticked, greyed, and none without words');
  if (touch) ok(rows().every(r => r.getBoundingClientRect().height >= 44), `rows a finger can hit (${Math.round(rows()[0].getBoundingClientRect().height)})`);
  await shot(`interfaces-menu${phone ? '-phone' : touch ? '-ipad' : ''}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`);
  rows()[2].click(); ok(!menu.hidden && !done.length, 'a grey row does nothing'); rows()[0].click(); ok(menu.hidden && done.join() === 'Alpha', 'a row does its work and the menu goes');
  // With the keys. None of them reaches the drawing.
  const at = () => (document.activeElement.closest('.menu-row') ? document.activeElement.querySelector('.menu-title').textContent : '');
  app.setTool('select'); app.menu.open(list(done), $('btn-undo')); await key('ArrowDown'); const first = at(); await key('ArrowDown'); await key('ArrowDown');
  ok(first === 'Alpha' && at() === 'More', `arrows go from row to row, past the grey one (${first}, ${at()})`);
  await key('ArrowRight'); ok(at() === 'Deep' && $$('#menu .menu-rows').length === 2 && $$('#menu .menu-rows').every(inside), 'to the right a list of its own'); await key('End'); await key('ArrowRight'); ok(at() === 'Deepest', 'and a third');
  await key('Escape'); ok(at() === 'Deeper' && $$('#menu .menu-rows').length === 2, 'Esc goes back one list'); await key('ArrowLeft'); ok(at() === 'More', 'so does left');
  await key('b'); const b1 = at(); await key('b'); ok(b1 === 'Basta' && at() === 'Beta', `a letter goes to what starts with it (${b1}, ${at()})`); await key('Home'); await key('ArrowUp'); ok(at() === 'Basta', 'up from the first is the last'); await key('p'); ok(app.tool === 'select', 'and no letter takes a tool');
  await key('Enter'); ok(done.join() === 'Alpha,Basta' && menu.hidden, 'Enter does it'); app.menu.open(list(done), $('btn-undo')); await key('Escape'); ok(menu.hidden && app.tool === 'select', 'Esc puts it away');
  // Beside it.
  app.setTool('rect'); const n = app.markups.length; app.menu.open(list(done), { x: 20, y: 20 }); T.drag(600, 600, 760, 700); ok(menu.hidden && app.markups.length === n, 'a press beside it only puts it away: nothing is drawn'); T.drag(600, 600, 760, 700); ok(app.markups.length === n + 1, 'the next one draws'); app.undo(); clear();
  app.menu.open([], { x: 9, y: 9 }); ok(menu.hidden, 'no rows, no menu'); app.menu.open(list(done), { x: 9, y: 9 }); app.menu.open([{ title: 'Other', onclick() {} }], { x: 9, y: 9 }); ok(titles() === 'Other', 'one at a time'); app.menu.close(); ok(menu.hidden, 'close()');
  app.menu.open(list(done), { x: 9, y: 9 }); app.ui.settingsSheet(); await until(() => !$('sheet').hidden); ok(menu.hidden, 'a box puts it away'); app.ui.closeSheet(); }

// ---- right-click, and holding a finger ---------------------------------------------------------------------------------
{ const asked = [], give = [{ title: 'Here', onclick() {} }]; let rowsNow = give;
  app.menu.attach($('stage'), e => { asked.push(e); return rowsNow; });
  const right = (x, y, o = {}) => { const [a, b] = T.c(x, y), t = document.elementFromPoint(a, b), e = new PointerEvent('contextmenu', { bubbles: true, cancelable: true, clientX: a, clientY: b, button: 2, pointerType: 'mouse', ...o }); t.dispatchEvent(e); return e; };
  let e = right(700, 700); ok(!menu.hidden && titles() === 'Here' && e.defaultPrevented && asked.length === 1 && asked[0].target instanceof Element, 'right-click asks, and shows the rows at the pointer');
  { const r = $('menu').querySelector('.menu-rows').getBoundingClientRect(), [a, b] = T.c(700, 700); ok(Math.abs(r.left - a) < 3 && Math.abs(r.top - b) < 3 || r.right > innerWidth - 12 || r.bottom > innerHeight - 12, `there (${Math.round(r.left - a)}, ${Math.round(r.top - b)})`); } app.menu.close();
  rowsNow = null; right(700, 700); ok(menu.hidden, 'nothing to offer: no menu'); rowsNow = give;
  asked.length = 0; app.setTool('rect'); const n = app.markups.length;
  await T.hold(700, 700, 700); ok(!menu.hidden && asked.length === 1 && app.markups.length === n && $('draft').childElementCount === 0, `a finger held still opens it, and draws nothing (asked ${asked.length} time, ${app.markups.length - n} drawn)`); await T.wait(50); ok(!menu.hidden, 'lifting the finger leaves it open'); app.menu.close();
  // Lifted after that, a tool that works with a tap must not take it for one.
  app.setTool('count'); await T.hold(1200, 1000, 700); ok(!menu.hidden && app.markups.length === n, `nor is anything counted there (${app.markups.length - n})`); app.menu.close(); app.setTool('rect');
  await T.hold(700, 700, 250); ok(menu.hidden, 'a short press does not'); clear(); app.setTool('rect');
  asked.length = 0; const [x, y] = T.c(700, 700), stage = $('stage'); T.finger('pointerdown', x, y, stage); T.finger('pointermove', x + 12, y, stage); await T.wait(650); T.finger('pointerup', x + 12, y, stage); ok(menu.hidden && !asked.length, 'nor one that has moved'); if (app.markups.length > n) app.undo(); clear();
  T.finger('pointerdown', x, y, stage); T.finger('pointerdown', x + 80, y, stage, 12); await T.wait(650); T.finger('pointerup', x, y, stage); T.finger('pointerup', x + 80, y, stage, 12); ok(menu.hidden && !asked.length, 'nor two fingers');
  ok(right(700, 700, { pointerType: 'touch' }).defaultPrevented && menu.hidden, 'the browser\'s own menu for a held finger stays away');
  // Anywhere else the browser's menu stays where there is nothing to offer, and in a field always: that is where one pastes.
  const { h } = app.ui, field = h('input', { type: 'text' }), word = h('b', {}, 'word'), bar = h('div', { style: 'position:fixed;left:0;top:0;z-index:99' }, field, word);
  document.body.append(bar); let has = null; app.menu.attach(bar, () => has);
  const on = t => { const ev = new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'mouse', clientX: 9, clientY: 9 }); t.dispatchEvent(ev); return ev.defaultPrevented; };
  const kept = !on(word); has = give; const inField = !on(field) && menu.hidden;
  ok(kept && inField && on(word) && !menu.hidden, `the browser keeps its menu without rows, and in a field (${kept}, ${inField})`); app.menu.close(); bar.hidden = true;
  rowsNow = null; clear(); }
{ const m = kind('rect')[0], row = t => app.menu.markupRows().find(r => r.title === t); app.select(m.id); ok(row('Copy') && row('Delete'), 'the rows for what is picked: Copy and Delete are among them'); const n = app.markups.length; row('Copy').onclick(); row('Delete').onclick(); ok(app.markups.length === n - 1, 'and they work'); app.undo(); app.select(null); ok(!app.menu.markupRows().length, 'none without a pick'); }

// ---- pasting at a point ------------------------------------------------------------------------------------------------------
const middle = m => ({ x: m.rect.x + m.rect.w / 2, y: m.rect.y + m.rect.h / 2 }), near = (a, b, by = 0.6) => Math.hypot(a.x - b.x, a.y - b.y) < by;
{ const m = kind('rect')[0]; app.select(m.id); app.copySelected(); app.paste(false, { x: 900, y: 640 }); const c = app.selected(); ok(c.id !== m.id && near(middle(c), { x: 900, y: 640 }), `pasted with its middle on the point (${JSON.stringify(middle(c))})`);
  app.paste(true); ok(near(middle(app.selected()), middle(m)), 'in place it lies where it was'); app.paste(false); ok(app.selected().id !== c.id, 'and without a point in the middle of the screen'); for (let i = 0; i < 3; i++) app.undo(); clear(); }

// ---- a tool started at a point ----------------------------------------------------------------------------------------------------
{ app.tools.startAt('text', { x: 500, y: 640 }); const t = kind('text').pop(); ok(t && app.editing === t.id && near({ x: t.box.ax, y: t.box.ay }, { x: 500, y: 640 }, 30), `Text there: open for typing (${t && JSON.stringify(t.box)})`);
  $('editor').value = 'CHECK'; $('editor').dispatchEvent(new Event('input', { bubbles: true })); app.commitEdit(); ok(kind('text').length === 1 && t.text === 'CHECK', 'and it is kept'); clear();
  app.tools.startAt('pin', { x: 640, y: 640 }); const p = kind('pin').pop(); await until(() => app.ui.boxOpen()); ok(p && near(p.p, { x: 640, y: 640 }) && app.ui.boxOpen(), 'a pin there, asking for its note'); app.ui.closeSheet(); clear();
  app.tools.startAt('callout', { x: 760, y: 640 }); const c = kind('callout').pop(); ok(c && app.editing === c.id && near(c.tip, { x: 760, y: 640 }), `a callout pointing at it, open for typing (${c && JSON.stringify(c.tip)})`); $('editor').value = 'MOVE'; $('editor').dispatchEvent(new Event('input', { bubbles: true })); clear();
  const n = app.markups.length; app.tools.startAt('cloudplus', { x: 860, y: 640 }); ok(app.tool === 'cloudplus' && app.markups.length === n && !$('hint').hidden, `Cloud+ is only taken: "${$('hint').textContent}"`); clear(); }

// ---- a figure left out while drawing -------------------------------------------------------------------------------------------------
{ app.setTool('dim'); T.drag(200, 700, 420, 700); await T.wait(100); app.ui.closeSheet(); const d = kind('dim')[0], real = app.shapesOf, got = [];
  app.shapesOf = (m, how) => { got.push(how && how.bare); return real(m, how); };
  app.renderOne(d); app.renderOne(d, { bare: true }); app.renderDraft(d); app.renderDraft(d, { bare: true }); app.shapesOf = real; app.clearDraft();
  ok(got.map(Boolean).join() === 'false,true,false,true', `renderOne and renderDraft pass "bare" on (${got.join()})`); app.renderOne(d); clear(); }

// ---- when a markup was made ------------------------------------------------------------------------------------------------------------
{ const { madeNow } = await import('/js/shapes.js'), form = /^D:\d{14}[+-]\d\d'\d\d'$/, d = new Date(2026, 9, 4, 9, 5, 7);
  ok(form.test(madeNow()) && madeNow(d).startsWith('D:20261004090507'), `the form of a PDF date (${madeNow(d)})`);
  const before = app.markups.length;
  for (const [t, go] of [['cloud', () => T.drag(200, 900, 500, 1100)], ['pen', () => T.drag(600, 1000, 1000, 1000)], ['polyline', () => { T.tap(1100, 900); T.tap(1300, 1100); app.tools.polyDone(); }], ['count', () => T.tap(1400, 1000)]]) { app.setTool(t); go(); clear(); }
  app.prefs.signature = { aspect: 2, strokes: [[[0, 0], [1, 1]]] }; app.setTool('sig'); T.tap(1600, 1000); clear(); app.legend.add(); await T.wait(150); clear();
  await app.kit.importFile(new File([JSON.stringify({ redlineKit: 1, name: 'My symbols', symbols: [{ key: 'gpo', name: 'Double GPO', group: 'Power', w: 24, h: 24, items: [{ d: [['M', 2, 2], ['L', 22, 22]], stroke: '#000000', w: 1 }] }] })], 'My symbols.redlinekit')); clear();
  app.prefs.tools.stamp.lib = app.kit.entries()[0].id; app.setTool('stamp'); T.tap(1850, 1000); clear();
  const none = app.markups.filter(m => !form.test(m.made || '')); ok(app.markups.length >= before + 6 && !none.length, `everything made here has it (${app.markups.length} markups; without: ${none.map(m => m.type).join() || 'none'})`);
  const s = kind('stamp')[0]; s.made = "D:20200101000000+00'00'"; app.select(s.id); app.copySelected(); app.paste(false); ok(app.selected().made !== s.made && form.test(app.selected().made), 'a copy is made now, not when the first one was'); app.undo();
  const pen = kind('pen')[0]; pen.made = "D:20200101000000+00'00'"; app.setTool('eraser'); T.drag(800, 900, 800, 1100); const left = kind('pen'); ok(left.length === 2 && left.every(m => m.made === pen.made), `what the eraser leaves of a stroke is as old as the stroke (${left.length})`); app.undo(); clear(); }

// ---- statuses, through one door ------------------------------------------------------------------------------------------------------------
{ const pin = kind('pin')[0], rect = kind('rect')[0], cloud = kind('cloud')[0], names2 = s => s.choices.map(c => c.name).join();
  let s = app.statusFor(pin); ok(s.now === 'open' && s.choices.map(c => c.id).join() === 'open,fixed,rejected' && names2(s) === 'Open,Fixed,Not accepted', `a pin is ${s.now}: ${names2(s)}`);
  s = app.statusFor(rect); ok(s.now === 'None' && names2(s) === 'None,Accepted,Rejected,Cancelled,Completed' && s.choices.slice(1).every(c => app.ui.icon(c.sign).includes('<path') || app.ui.icon(c.sign).includes('/>')), `another markup: ${names2(s)}`);
  const undo = app.undoStack.length; app.setStatus([rect, cloud], 'Accepted'); ok(app.statusFor(rect).now === 'Accepted' && app.statusFor([rect, cloud]).now === 'Accepted' && rect.review.state === 'Accepted' && app.undoStack.length === undo + 1, 'set for two at once, one step to undo');
  app.setStatus([rect], 'None'); ok(!app.getMarkup(rect.id).review && app.statusFor([rect, cloud]).now === null, 'taken off one; two that differ have none in common');
  app.setStatus([pin], 'fixed'); ok(app.getMarkup(pin.id).status === 'fixed' && app.getMarkup(pin.id).statusAt > 0 && app.statusFor(pin).now === 'fixed' && app.undoStack.length === undo + 3, 'a pin fixed, with the day');
  app.setStatus([pin, rect], 'Completed'); ok(app.getMarkup(pin.id).status === 'fixed' && !app.getMarkup(pin.id).review && app.getMarkup(rect.id).review.state === 'Completed' && names2(app.statusFor([pin, rect])).startsWith('None,Accepted'), 'a pin among others stays as it is');
  app.setStatus([pin, rect], 'open'); ok(app.getMarkup(pin.id).status === 'fixed', 'whatever is asked for');
  app.setStatus([rect], 'nonsense'); app.setStatus([pin], 'nonsense'); app.setStatus([rect], 'Completed'); ok(app.undoStack.length === undo + 4 && app.getMarkup(pin.id).status === 'fixed', 'what is no status, or already is, changes nothing'); clear(); }

// ---- the report's own functions ----------------------------------------------------------------------------------------------------------------
{ const r = app.report, text = kind('text')[0], dim = kind('dim')[0]; ok(['open', 'gather', 'details', 'build', 'kindOf', 'wordsOf', 'authorOf', 'measureRow', 'fromFile'].every(k => typeof r[k] === 'function'), `they are there (${Object.keys(r).join()})`);
  app.prefs.author = 'A. Smith'; ok(r.kindOf(text) && r.wordsOf(text) === 'CHECK' && r.authorOf(text) === 'A. Smith' && r.fromFile(text) === false && r.measureRow(dim), `a text: ${r.kindOf(text)}, ${r.wordsOf(text)}, ${r.authorOf(text)}`);
  const n = T.saved.length; await r.build('xlsx'); await until(() => T.saved.length > n); ok(T.saved.length === n + 1 && /\.xlsx$/.test(T.saved[n].name), `build('xlsx') hands one over (${T.saved[n] && T.saved[n].size} bytes)`); app.ui.closeSheet(); }

// ---- was it written down ------------------------------------------------------------------------------------------------------------------------------
{ const store = await import('/js/store.js'); ok((await app.saveNow()) === true && (await store.getDoc(app.doc.id)).markups.length === app.markups.length, 'saveNow() says true when it is');
  app.holdSave(app.doc.id); ok((await app.saveNow()) === true, 'also when a newer copy is there already'); app.holdSave(null);
  const was = app.doc.job; app.doc.job = { number: 1, bad: () => {} }; const warn = console.warn; console.warn = () => {}; let threw = false, said = null; try { said = await app.saveNow(); } catch { threw = true; } console.warn = warn; app.doc.job = was;
  ok(said === false && !threw, `false when it could not be, and no error (${said})`); ok((await app.saveNow()) === true, 'and true again after that'); }

// ---- several files at once ---------------------------------------------------------------------------------------------------------------------------------------
{ ok($('file').multiple, 'the file picker takes several'); const get = async (u, n) => new File([await (await fetch(u)).blob()], n, { type: 'application/pdf' }), dt = new DataTransfer();
  dt.items.add(await get('/tests/test-a1.pdf', 'One.pdf')); dt.items.add(await get('/tests/test-2page.pdf', 'Two.pdf')); $('file').files = dt.files; $('file').dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => app.doc.name === 'One.pdf' && $('busy').hidden); await until(() => /first of 2/.test($('toast').textContent)); ok(app.doc.name === 'One.pdf' && /first of 2/.test($('toast').textContent), `one drawing at a time still: the first is opened, and it says so ("${$('toast').textContent}")`); await ready(); }

// ---- a finger in the tests --------------------------------------------------------------------------------------------------------------------------------------------
{ app.penSeen = false; app.setTool('pen'); await T.slide([[300, 300], [360, 340], [420, 300]]); const m = kind('pen').pop(); ok(m && near({ x: m.pts[0][0], y: m.pts[0][1] }, { x: 300, y: 300 }, 3) && near({ x: m.pts.at(-1)[0], y: m.pts.at(-1)[1] }, { x: 420, y: 300 }, 3), `T.slide draws (${m && m.pts.length} points)`); clear();
  app.setTool('rect'); await T.slide([[500, 300], [640, 380]]); const r = kind('rect').pop(); clear(); T.touch(500, 340); ok(app.picked().length === 1 && app.selected().id === r.id, 'T.touch picks'); clear(); }

// ---- what the parts offer one another ----------------------------------------------------------------------------------------------------------------------------------
{ // A pop-up belongs to what it was opened from: only that, or the person, puts it away.
  clear(); const { h, openPop, closePop } = app.ui, pop = $('pop'), own = h('button', { style: 'position:fixed;left:250px;top:300px;z-index:5' }, 'SNAP'), inner = h('button', { class: 'chip' }, 'Colour');
  $('app').append(own); own.addEventListener('click', () => (pop.hidden ? openPop(own, h('div', {}, h('p', {}, 'The snaps'), inner)) : closePop()));
  const pressOn = e => { const r = e.getBoundingClientRect(), x = r.left + 5, y = r.top + 5; T.ev('pointerdown', x, y, e); T.ev('pointerup', x, y, e); e.click(); };
  pressOn(own); const one = !pop.hidden; app.ui.refresh(); const two = !pop.hidden; ok(one && two, 'a pop-up of another part of the window stays when "state" comes by'); pressOn(own); ok(pop.hidden, 'its own button puts it away again');
  pressOn(own); ok(app.ui.popIn(own) && app.ui.popIn($('app')) && !app.ui.popIn($('props')), 'popIn() says whose it is');
  const from = inner.getBoundingClientRect(); openPop(inner, h('div', { style: 'width:90px;height:60px' }, 'Colours')); const at = pop.getBoundingClientRect(); ok(Math.abs(at.left + at.width / 2 - (from.left + from.width / 2)) < 60 && (Math.abs(at.bottom - from.top) < 14 || Math.abs(at.top - from.bottom) < 14) && app.ui.popIn(own), `opened from inside one, the next stands where that button was (${Math.round(at.left)}, ${Math.round(at.top)} for ${Math.round(from.left)}, ${Math.round(from.top)})`);
  closePop(); ok(!app.ui.popIn(own) && !pop.dataset.key, 'closed it is nobody\'s'); app.menu.open([{ title: 'A', onclick() {} }], { x: 50, y: 300 }); openPop(own, h('p', {}, 'x')); ok($('menu').hidden && !pop.hidden, 'and a menu goes when one opens'); closePop(); own.hidden = true;
  // The list of a field in the bar: it goes with what it is about, not with a drawing that saves itself.
  app.setTool('rect'); await T.wait(50); const colour = () => $('props').querySelector('[data-key="color"]'); pressOn(colour()); app.ui.refresh(); ok(!pop.hidden && app.ui.popIn(colour()), 'nor does the list of a colour'); pressOn(colour()); ok(pop.hidden, 'its field, drawn anew meanwhile, still puts it away'); pressOn(colour()); app.setTool('text'); ok(pop.hidden, 'another tool does'); clear(); }

{ // Keys and buttons go through the functions of the part they belong to.
  clear(); const { on, level } = app.snap; if ($('findbar') && !$('findbar').hidden) [...$('findbar').querySelectorAll('button')].pop().click();
  await key('F3'); ok(app.snap.on === !on && !app.ui.boxOpen() && !app.ui.panel, 'F3 is snaps on and off'); await key('F3');
  if (!phone) { await app.ui.togglePanel('find'); await T.wait(100); document.activeElement.blur(); await key('F3'); ok(app.snap.on === !on, 'beside a Find panel with nothing in it as well'); await key('F3'); await app.ui.togglePanel('find'); } await key('F8'); ok(app.snap.on === on && app.snap.level === !level, 'F8 level and upright'); await key('F8');
  app.keys.help(); ok(/F8/.test($('sheet').textContent) && /[Ss]naps on or off/.test($('sheet').textContent), 'and F1 lists them'); app.ui.closeSheet();
  const next = app.snap.next; let n = 0; ok(next && next() === false, 'with no point being set there is no next snap'); T.tap(5, 5); app.snap.next = () => { n++; return true; }; app.select(null); await key('Tab'); ok(n === 1 && !app.picked().length, 'Tab asks for the next snap'); app.snap.next = next; await key('Tab'); ok(app.picked().length === 1, 'and goes to the next markup when there is none'); clear();
  const { toggle } = app.table, { open } = app.report; let t = 0, r = 0; app.table.toggle = () => { t++; }; app.report.open = () => { r++; }; $('btn-list').click(); await key('l', { altKey: true, code: 'KeyL' }); await key('u', { altKey: true, code: 'KeyU' }); app.table.toggle = toggle; app.report.open = open;
  ok(phone ? r === 3 && !t : t === 3 && !r, `the Markups button, Alt+L and Alt+U open the ${phone ? 'sheet' : 'table'} (${t}, ${r})`);
  $('btn-list').click(); await until(() => (phone ? app.ui.boxOpen() : app.table.open)); ok(phone ? app.ui.boxOpen() && !app.table.open : app.table.open && !app.ui.boxOpen(), `pressed for real: the ${phone ? 'sheet' : 'table'} is there`); if (phone) app.ui.closeSheet(); else { $('btn-list').click(); ok(!app.table.open, 'and pressed again it goes'); } }

{ // The Properties panel and its fields.
  const b = app.ui.propButton('rect', 'opacity'); ok(b.matches('button.prop[data-key="opacity"]') && b.getAttribute('aria-label'), 'a field of the bar, for whoever wants one');
  const m = app.markups.find(x => x.type === 'rect'); app.select(m.id); if (!phone) { await app.ui.togglePanel('props'); await until(() => $('sheet').querySelector('.props-panel [data-key]')); ok(app.ui.panel === 'props' && $('sheet').querySelector('.props-panel [data-key="color"]') && /Rectangle|Box/.test($('sheet').querySelector('.props-panel h3').textContent), 'the panel shows what is picked, with the same fields'); ok($('sheet').querySelector('.props-panel').textContent.includes((d => `${d.getDate()} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getFullYear()}`)(new Date())), 'and says when it was made'); await app.ui.togglePanel('props'); } clear(); }

{ // What a drawing keeps, and what is said when another comes up.
  app.doc.over = [{ name: 'Issue B.pdf', on: true }]; await app.saveNow(); const id = app.doc.id; app.setTool('dim'); listen(); await app.openStored(id); await ready();
  ok(JSON.stringify(app.doc.over) === '[{"name":"Issue B.pdf","on":true}]', 'what is laid over a drawing is kept with it'); ok(app.tool === 'select' && names('tool').length === 1 && last('tool')[1] === 'select' && names('tool', 'doc').join() === 'tool,doc', `the tool in hand is put down with the old drawing, and it is said (${names('tool', 'doc').join()})`); app.doc.over = null; await app.saveNow();
  const { drawn } = app.overlay, seen = []; ok(typeof drawn === 'function', 'the overlay hears what the page is drawn as'); app.overlay.drawn = (...a) => seen.push(a); await app.goPage(1); await ready(); await until(() => seen.some(s => s[0] === 'base'));
  const base = seen.find(s => s[0] === 'base'), { w, h } = app.viewer.size; ok(seen[0] && seen.some(s => s[0] === 'page' && s[1].page === 1) && base && base[1].page === 1 && base[1].s > 0 && base[1].x1 === w && base[1].y1 === h, `another sheet, then its picture (${seen.map(s => s[0]).join()})`);
  seen.length = 0; app.viewer.zoomAt(6, innerWidth / 2, innerHeight / 2); app.viewer.settle(0); await until(() => seen.some(s => s[0] === 'detail')); const part = seen.find(s => s[0] === 'detail'); ok(part && part[1].x1 > part[1].x0 && part[1].s > base[1].s && part[1].x1 - part[1].x0 <= w, 'zoomed in: the part in view'); seen.length = 0; app.viewer.fit(); app.viewer.settle(0); await until(() => seen.some(s => s[0] === 'none')); ok(seen.some(s => s[0] === 'none'), 'and that there is none any more'); app.overlay.drawn = drawn; await app.goPage(0); await ready(); }

{ // The last sheet taken out: whoever hears of it looks up a sheet that is there.
  const at = [], look = () => at.push([app.doc.pageIndex, app.doc.pageCount]); app.on('pages', look); app.on('doc', look); await app.goPage(app.doc.pageCount - 1); await ready(); window.confirm = () => true; at.length = 0; await app.pagesTool.remove(); await ready(); ok(at.length >= 2 && at.every(([i, n]) => i < n), `after a sheet has gone the number of the one in view is one that is there (${at.map(a => a.join(' of ')).join('; ')})`); await app.goPage(0); await ready(); }

{ // The row of tabs, whatever is in it: drawn anew, the slot in the tab that is current.
  clear(); const { h } = app.ui, row = $('tablist'), old = [...row.childNodes], slot = document.querySelector('[data-slot="tab"]'), box = $('app'), errors = [], bad = e => { if (!/^ResizeObserver loop/.test(e.message)) errors.push(e.message); };          // (that one is only the browser's note that it goes on in the next picture) addEventListener('error', bad);
  row.replaceChildren(); const lost = throws(() => app.ui.refresh()); const wide = async w => { box.style.width = w ? `${w}px` : ''; await T.wait(150); }; await wide(phone ? 800 : 400); await wide(0);
  ok(!lost && !errors.length && (phone || slot.contains($('doc-name') || slot.firstElementChild)), `the bars go on while the row is empty ${lost} ${errors.join()}`);
  const second = h('div', { class: 'tab', role: 'tab', 'aria-selected': 'true' }, slot); row.replaceChildren(h('div', { class: 'tab', role: 'tab', 'aria-selected': 'false' }, 'Another.pdf'), second);
  await wide(phone ? 800 : 400); const away = second.contains($('doc-name')); await wide(0); ok((phone ? away : !away && second.contains($('doc-name'))) && $('doc-name').textContent === app.doc.name, `the name stands in the tab that is current, after a turn as well (${away}, ${second.contains($('doc-name'))})`); removeEventListener('error', bad);
  row.replaceChildren(...old); const first = row.querySelector('.tab'); if (first && !first.contains(slot)) first.querySelector('.tab-dot') ? first.querySelector('.tab-dot').after(slot) : first.prepend(slot); app.ui.refresh();
  const mine = () => app.tabs.list.filter(t => t.current), had = app.tabs.list.length;
  listen(); await app.openBytes('Other.pdf', new Uint8Array(await (await fetch('/tests/test-features.pdf')).arrayBuffer())); await ready(); ok(names('tabs').length >= 1 && mine().length === 1 && mine()[0].name === 'Other.pdf' && mine()[0].id === app.doc.id && app.tabs.list.length === had + 1, `"tabs" is said when another drawing is up, and that one is current (${names('tabs').length}; ${app.tabs.list.map(t => t.name)})`); listen(); app.ui.refresh(); ok(!names('tabs').length, 'and not when nothing about them has changed'); app.setTool('rect'); T.drag(300, 300, 500, 420); await T.wait(60); ok(names('tabs').length === 1 && mine()[0].dirty, 'a drawing with changes that are not in the file: said once'); clear(); }

{ // What the rows of the menus will call.
  const m = kind('rect')[0]; app.select(m.id); const asked = [], prompt = window.prompt; window.prompt = (q, d) => { asked.push(d); return 'Mine'; }; const had = (app.prefs.favourites || []).length;
  app.kit.addFavourite('rect', { color: '#16a34a', width: 5 }); const f = app.prefs.favourites.at(-1); ok(app.prefs.favourites.length === had + 1 && f.style.color === '#16a34a' && f.style.width === 5 && f.style.opacity === app.prefs.tools.rect.opacity && /^Green/.test(asked[0]) && app.prefs.tools.rect.width !== 5, `a tool of my own out of a markup's colours (${asked[0]})`); app.prefs.favourites.pop(); app.savePrefs(); clear();
  app.setTool('count'); T.tap(700, 700); T.tap(760, 700); clear(); const c = kind('count').at(-1); app.ui.nameCount(c); ok(app.getMarkup(c.id).label === 'Mine', 'a count is given its name'); window.prompt = prompt;
  ok(app.revuPanel.canPutBack([m]) === false && app.revuPanel.canPutBack(null) === false, 'whether a markup can be put back as it was in the file'); app.select(m.id); app.copySelected(); ok(app.canPaste === true, 'whether there is something to paste');
  clear(); app.scales.known(); await T.wait(60); ok(app.tool === 'dim' || app.ui.boxOpen(), 'measuring something known'); clear(); app.ui.hint(null);
  const was = app.tool; ok(/no tool called/.test(throws(() => app.setTool('nonsense'))) && app.tool === was && !throws(() => app.setTool('retype')), 'a tool that does not exist is an error, and the one in hand stays'); clear(); }

{ // The start page lies over the drawing: nothing in the menus touches what nobody sees.
  if (app.look.pc) {
    const m = kind('rect')[0], n = app.markups.length, open = async name => { $$('#menus button').find(b => b.textContent === name).click(); await T.wait(30); return rows(); }, grey = r => r.getAttribute('aria-disabled') === 'true', row = t => rows().find(r => r.querySelector('.menu-title').textContent === t); app.select(m.id);
    await open('Edit'); const live = !grey(row('Delete')) && !grey(row('Undo')); app.menu.close(); await app.ui.showHome(true); await open('Edit'); const all = rows().every(grey); row('Delete').click(); app.menu.close(); await open('Markup'); const mark = rows().every(grey); app.menu.close(); await open('File'); const file = !grey(row('Open')) && grey(row('Save')) && !grey(row('Settings')); app.menu.close(); await app.ui.showHome(false);
    ok(live && all && mark && file && app.markups.length === n, `with the start page over the drawing the rows for the drawing are grey (${[live, all, mark, file]})`); await open('Edit'); ok(!grey(row('Delete')), 'and black again after it'); app.menu.close(); clear(); }
  // Files has to read first. What was asked for after it stays in front.
  if (!phone) { app.ui.togglePanel('files'); await app.ui.togglePanel('symbols'); await T.wait(400); ok(app.ui.panel === 'symbols', `Files, then Symbols at once: Symbols (${app.ui.panel})`); await app.ui.togglePanel('symbols'); await app.ui.togglePanel('files'); await until(() => $('sheet').querySelector('.doc-open')); ok($('sheet').querySelectorAll('.doc-open').length >= 1, 'and by itself it lists the drawings'); await app.ui.togglePanel('files'); }
  app.ui.addMore('files', { order: 1, icon: 'doc', title: 'No words', onclick() {} }); $('btn-more').click(); await T.wait(30); const line = $$('.choice').find(b => /No words/.test(b.textContent)); ok(line && line.textContent.trim() === 'No words', `a line without a second line (${line && line.textContent})`); app.ui.closeSheet(); }

// ---- the six parts of 0.8: while they are only held open nothing of them can be seen, and once they are there every way in calls them ------------------------------------------
{ clear(); app.tools.startAt('pin', { x: 900, y: 900 }); await until(() => app.ui.boxOpen()); clear(); const M = kind('rect')[0], C = MouseEvent, PARTS = ['alike', 'setcheck', 'replies', 'reviewStamp', 'defects', 'split'];
  const WANT = { alike: 'start,tap,box,close,resume', setcheck: 'open,go', replies: 'open,next,talk,count,waits,waiting,say', reviewStamp: 'open,entry,entries,reword,everywhere,block', defects: 'open,show,change,lists,forNew,fields', split: 'beside,take,swap,end,holds,at' };
  const short = PARTS.filter(n => typeof app[n].ready !== 'boolean' || WANT[n].split(',').some(f => typeof app[n][f] !== 'function')); ok(!short.length, `each answers for every function it will have ${short}`);
  const had = PARTS.map(n => app[n].ready), stand = n => PARTS.forEach((p, i) => { app[p].ready = typeof n === 'boolean' ? n : had[i]; });
  stand(false);
  const pin = kind('pin')[0], bare = [app.replies.count(M), app.replies.waits(M), app.replies.waiting().length, app.reviewStamp.entry('x'), app.reviewStamp.entries().length, JSON.stringify(app.defects.forNew()), app.defects.fields(pin, { before() {}, isNew: false }), app.split.holds('x'), app.setcheck.now];
  if (!had.some(Boolean)) ok(JSON.stringify(bare) === '[0,false,0,null,0,"{}",null,false,null]' && app.reviewStamp.block().hidden && !app.split.on && app.split.act === 0 && !app.alike.showing, `held open they answer: nothing said, nothing waits, a new pin as before, one sheet (${JSON.stringify(bare)})`);
  for (const n of PARTS) for (const f of WANT[n].split(',')) if (!/^(count|waits|waiting|entr|block|forNew|fields|holds)/.test(f) && !had.some(Boolean)) { const t = throws(() => app[n][f](M, {})); if (t) ok(false, `app.${n}.${f}(): ${t}`); }

  /** Every place where something of them could be seen, as it is now. */
  const right = (x, y, t = document.elementFromPoint(x, y)) => t.dispatchEvent(new C('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
  const seenNow = async () => {
    const at = {}; clear(); app.ui.refresh(); await T.wait(30);
    at.strip = $$('#side :is(.pan, #btn-files)').filter(b => b.getClientRects().length).map(b => b.getAttribute('aria-label')); at.strip = [...new Set(at.strip)]; at.tabs = $('btn-split').getClientRects().length > 0;
    $('btn-more').click(); await until(() => app.ui.boxOpen()); at.more = $$('#sheet .choice').map(c => (c.querySelector('b') || c).textContent); clear();
    app.ui.exportSheet(); await until(() => app.ui.boxOpen()); at.out = $$('#sheet .choice b').map(b => b.textContent); clear();
    app.setTool('count'); await T.wait(40); if (phone) document.querySelector('#props .more-options').click(); await T.wait(40); at.ways = $$('#props .seg button').filter(b => b.getClientRects().length && b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().height > 20).map(b => b.textContent); clear();
    app.select(M.id); at.one = app.menu.markupRows().filter(r => r && r.title).map(r => r.title); clear();
    app.menu.here(); await T.wait(30); at.sheet = titles().split(','); app.menu.close();
    at.menus = {}; if (app.look.pc) for (const b of $$('#menus button')) { b.click(); await T.wait(30); at.menus[b.textContent] = titles().split(','); app.menu.close(); }
    app.keys.help(); at.keys = $('sheet').textContent; clear();
    await app.ui.showHome(true); at.home = $$('#home .home-link').map(b => b.textContent); await app.ui.showHome(false);
    at.row = null; if (!phone) { if (app.ui.panel !== 'files') await app.ui.togglePanel('files'); await until(() => $$('#sheet .doc').length > 1); const other = $$('#sheet .doc').find(d => d.dataset.doc !== app.doc.id), r = other.getBoundingClientRect(); right(r.left + 30, r.top + 12, other.querySelector('.doc-open')); await T.wait(30); at.row = app.menu.isOpen ? titles() : ''; app.menu.close(); const own = $$('#sheet .doc').find(d => d.dataset.doc === app.doc.id); if (own) { right(r.left + 30, r.top + 12, own.querySelector('.doc-open')); await T.wait(30); at.own = app.menu.isOpen ? titles() : ''; app.menu.close(); } await app.ui.togglePanel('files'); }
    return at; };
  const TWO = app.look.tall ? 'Two sheets' : 'Two sheets side by side';
  const NEW = ['Defects', 'Replies', 'Reply', 'Next one to answer', 'Count a symbol', 'Count all like this', 'Review stamps', TWO, 'Check a drawing set', 'Lists for the trades', 'Open on the other side', 'All alike'];
  const KEYS8 = ['While a count is checked: yes, no, back, one or two', 'Add the reply that is being written', 'Replies: next one to answer', TWO, 'One sheet again', 'the other side'];
  const every = at => [...at.strip, ...at.more, ...at.out, ...at.ways, ...at.one, ...at.sheet, ...at.home, ...Object.values(at.menus).flat(), at.row, at.own];
  const none = await seenNow(), found = every(none).filter(t => NEW.includes(t)), named = KEYS8.filter(k => none.keys.includes(k));
  ok(!found.length && !named.length && !none.tabs && !none.ways.length && !none.row, `held open: in the strip, the row of tabs, the menus, More, Export, the start page, the bar and F1 there is nothing of them (${[...found, ...named].join() || 'nothing'}; ${none.strip.length} in the strip, ${none.more.length} lines in More)`);
  ok(app.ui.panels.map(p => p.name).join() === 'files,sheets,layers,symbols,props,measure,find' && !app.ui.panel, 'and no panel');
  // Their keys are nobody's: the browser keeps them.
  const calls = [], spied = []; for (const n of PARTS) for (const f of WANT[n].split(',')) { if (/^(count|waits|waiting|entr|block|holds|forNew|fields)/.test(f)) continue; const real = app[n][f]; app[n][f] = (...a) => { calls.push([`${n}.${f}`, ...a]); }; spied.push(() => { app[n][f] = real; }); }
  const hit = async (k, o = {}) => { document.activeElement && document.activeElement.blur(); const e = new KeyboardEvent('keydown', { key: k, code: /^\d$/.test(k) ? `Digit${k}` : k.length === 1 ? `Key${k.toUpperCase()}` : k, bubbles: true, cancelable: true, ...o }); document.body.dispatchEvent(e); await T.wait(20); return e.defaultPrevented; };
  const four = [['n', { altKey: true }], ['2', { ctrlKey: true }], ['2', { ctrlKey: true, shiftKey: true }], ['1', { ctrlKey: true }]], taken = []; for (const [k, o] of four) taken.push(await hit(k, o));
  ok(!taken.some(Boolean) && !calls.length, `Alt+N, Ctrl+2, Ctrl+Shift+2 and Ctrl+1 are left alone (${taken}; ${calls.length} calls)`);

  // ---- and there ----
  stand(true); const now = await seenNow(), { pc, pad } = app.look, has = (list, t) => list.includes(t), strip = ['Files', 'Sheets', 'Layers', 'Symbols', 'Properties', 'Measurements', 'Defects', 'Find', 'Replies'];
  ok(app.ui.panels.map(p => p.name).join() === 'files,sheets,layers,symbols,props,measure,defects,find,replies', `the order of the strip (${app.ui.panels.map(p => p.name).join()})`);
  if (phone) ok(!now.strip.length && !now.tabs, 'on the phone there is no strip and no row of tabs');
  else ok(now.strip.slice(0, strip.length).join() === strip.join() && now.tabs && now.strip.length === none.strip.length + 2, `the strip: ${now.strip.join()}; and the button after the +`);
  const added = (a, b) => a.filter(t => !b.includes(t)).join(), says = (what, a, b, want) => ok(added(a, b) === want && !b.some(t => !a.includes(t)), `${what}: ${added(a, b) || 'nothing'}${added(a, b) === want ? '' : `, not ${want || 'nothing'}`}`);
  says('More', now.more, none.more, phone ? 'Defects,Replies,Count a symbol,Review stamps,Check a drawing set' : pad ? `Count a symbol,Review stamps,${TWO},Check a drawing set` : `Defects,Replies,Next one to answer,Count a symbol,Review stamps,${TWO},Check a drawing set`.split(',').filter(t => now.more.includes(t)).join());
  says('Export', now.out, none.out, 'Lists for the trades'); says('the Count tool', now.ways, none.ways, 'One by one,All alike'); says('one markup', now.one, none.one, 'Reply'); says('the sheet', now.sheet, none.sheet, pc ? 'Count all like this' : ''); says('the start page', now.home, none.home, 'Check a drawing set');
  if (!phone) ok(now.row === 'Open on the other side' && !now.own, `a drawing in Files: ${now.row}; the one in view: ${now.own || 'nothing'}`);
  if (pc) { const m = n => [now.menus[n], none.menus[n]]; says('File', ...m('File'), ''); says('Edit', ...m('Edit'), ''); says('View', ...m('View'), `Defects,Replies,${TWO}`); says('Document', ...m('Document'), 'Check a drawing set'); says('Markup', ...m('Markup'), 'Review stamps,Defects,Replies,Next one to answer'); says('Measure', ...m('Measure'), 'Count a symbol'); }
  const twice = [now.more, now.one, now.sheet, ...Object.values(now.menus)].flatMap(l => l.filter((t, i) => t && l.indexOf(t) !== i)); ok(!twice.length, `no line stands twice in one list ${twice}`);
  const keysNow = KEYS8.filter(k => now.keys.includes(k)); ok(keysNow.length === (phone ? 3 : pad ? 5 : 6), `F1 lists their keys, Ctrl+1 not where the browser keeps it (${keysNow.length})`);

  // Every one of them calls its part.
  calls.length = 0; const did = (what, want) => { const got = calls.map(c => c[0]).join(); ok(got === want, `${what}: ${got || 'nothing'}`); const c = calls.slice(); calls.length = 0; return c; };
  if (!phone) for (const n of ['Defects', 'Replies']) { $$('#side .pan').find(b => b.getAttribute('aria-label') === n).click(); await T.wait(30); did(`the button ${n}`, `${n.toLowerCase()}.open`); }
  if (!pad) { const had = app.markups; app.markups = had.filter(m => m.type !== 'pin'); app.changed(); $('btn-more').click(); await T.wait(40); const c = $$('#sheet .choice').find(x => (x.querySelector('b') || x).textContent === 'Defects'); ok(c && c.querySelector('span span').textContent === 'No pins yet. Put one on with the Pin tool.', `before there is a pin the line says how to begin (${c ? c.innerText.replace(/\s+/g, ' ') : 'no line'})`); clear(); app.markups = had; app.changed(); calls.length = 0; }
  const line = async (t, want) => { $('btn-more').click(); await T.wait(40); $$('#sheet .choice').find(c => (c.querySelector('b') || c).textContent === t).click(); await T.wait(40); did(`More, ${t}`, want); clear(); };
  for (const [t, want] of [['Defects', 'defects.open'], ['Replies', 'replies.open'], ['Count a symbol', 'alike.start'], ['Review stamps', 'reviewStamp.open'], [TWO, 'split.beside'], ['Check a drawing set', 'setcheck.open']]) if (now.more.includes(t)) await line(t, want);
  if (pc) for (const [name, t, want] of [['View', 'Defects', 'defects.open'], ['View', 'Replies', 'replies.open'], ['View', TWO, 'split.beside'], ['Document', 'Check a drawing set', 'setcheck.open'], ['Markup', 'Review stamps', 'reviewStamp.open'], ['Markup', 'Defects', 'defects.open'], ['Markup', 'Next one to answer', 'replies.next'], ['Measure', 'Count a symbol', 'alike.start']]) {
    $$('#menus button').find(b => b.textContent === name).click(); await T.wait(30); rows().find(r => r.querySelector('.menu-title').textContent === t).click(); await T.wait(40); did(`${name}, ${t}`, want); app.menu.close(); clear(); }
  app.ui.exportSheet(); await until(() => app.ui.boxOpen()); $$('#sheet .choice').find(c => /Lists for the trades/.test(c.textContent)).click(); did('Export, Lists for the trades', 'defects.lists'); clear();
  app.select(M.id); app.menu.markupRows().find(r => r && r.title === 'Reply').onclick(); ok(did('Reply', 'replies.open')[0][1] === M, 'with the markup'); clear();
  await app.ui.showHome(true); $$('#home .home-link').find(b => b.textContent === 'Check a drawing set').click(); did('the start page', 'setcheck.open'); await app.ui.showHome(false);
  // Two sheets, for the frame alone: split.js itself says whether there are, so what it says is covered up for as long.
  const says2 = Object.getOwnPropertyDescriptors(app.split), twoUp = (on, act = 0) => { for (const [k, value] of [['on', on], ['act', act]]) Object.defineProperty(app.split, k, on ? { value, configurable: true, enumerable: true } : says2[k]); };
  if (!phone) { listen(); $('btn-split').click(); ok(JSON.stringify(did('the button after the +', 'split.beside')[0][1]) === '{}', 'with nothing chosen yet'); twoUp(true); app.emit('split', 'on'); ok($('btn-split').getAttribute('aria-pressed') === 'true' && names('split').length === 1, 'pressed while there are two sheets, at the event "split"'); $('btn-split').click(); did('pressed again', 'split.end'); twoUp(false); app.emit('split', 'off'); ok($('btn-split').getAttribute('aria-pressed') === 'false', 'and not after it'); }
  taken.length = 0; for (const [k, o] of four) taken.push(await hit(k, o)); did('Alt+N, Ctrl+2, and Ctrl+Shift+2 and Ctrl+1 with one sheet', phone ? 'replies.next' : 'replies.next,split.beside');
  if (!phone) { ok(taken.every(Boolean), `none of the four goes on to the browser (${taken})`); twoUp(true); await hit('2', { ctrlKey: true }); await hit('2', { ctrlKey: true, shiftKey: true }); await hit('1', { ctrlKey: true }); twoUp(true, 1); await hit('1', { ctrlKey: true }); const c = did('with two', 'split.end,split.take,split.take'); ok(c[1] && c[1][1] === 1 && c[2][1] === 0, 'Ctrl+1 is the other side, each time'); twoUp(false); }
  listen(); app.emit('pins'); ok(names('pins').length === 1, 'the event "pins"');

  // ---- the Count tool, one by one or all alike ----
  clear(); listen(); app.setTool('alike'); await T.wait(40); ok(app.tool === 'alike' && names('tool').length === 1, `the tool is taken: "${$('hint').textContent}"`); ok(new RegExp(`^${touch ? 'Tap' : 'Click'} one symbol to count all like it, or drag a box round it\\.$`).test($('hint').textContent.trim()), 'with its own words');
  ok($$('#rail [aria-pressed="true"], #rail .on').some(b => /Count/.test(b.textContent + (b.getAttribute('aria-label') || ''))), 'the button Count in the tools is the one in hand');
  if (phone) document.querySelector('#props .more-options').click(); await T.wait(40); const way = t => $$('.seg button').find(b => b.textContent === t && b.getClientRects().length); ok(way('All alike').getAttribute('aria-pressed') === 'true', 'the bar says so'); way('One by one').click(); await T.wait(40); ok(app.tool === 'count', 'One by one'); await key('m'); ok(app.tool === 'select', 'M puts it down'); clear();
  const n0 = app.markups.length, a = { x: 300, y: 300 }, scale = app.viewer.view.scale, far = 60 / scale;
  app.penSeen = false; app.setTool('alike'); T.tap(a.x, a.y); ok(near(did('a click', 'alike.tap')[0][1], a, 1), 'with the point of the page');
  T.drag(a.x, a.y, a.x + far, a.y + far); let b = did('a box', 'alike.box')[0][1]; ok(near(b, a, 2) && Math.abs(b.w - far) < 3 && Math.abs(b.h - far) < 3 && !app.el.draft.childNodes.length, `points of the page (${JSON.stringify(b)}), and the drawn box is gone`);
  T.drag(a.x, a.y, a.x + 5 / scale, a.y); did('a hand that is not quite still', 'alike.tap');
  const v = () => { const { tx, ty, scale: s } = app.viewer.view; return [tx, ty, s].map(Math.round).join(); }; let v0 = v();
  await T.slide([[a.x, a.y], [a.x + far, a.y + far]]); did('a finger, before there was a pen', 'alike.box'); ok(v() === v0, 'the sheet stands still'); T.touch(a.x, a.y); did('a finger that taps', 'alike.tap');
  app.penSeen = true; await T.slide([[a.x, a.y], [a.x + far, a.y + far]]); ok(!calls.length && v() !== v0, 'after a pen it moves the sheet'); T.touch(a.x, a.y); did('and a tap is a tap', 'alike.tap'); app.penSeen = false;
  app.alike.showing = true; v0 = v(); T.drag(a.x, a.y, a.x + far, a.y + far); ok(!calls.length && v() !== v0, 'while marks are shown the mouse moves the sheet too'); await key('Escape'); did('Esc ends the check first', 'alike.close'); app.alike.showing = false; ok(app.tool === 'alike', 'the tool stays'); await key('Escape'); ok(app.tool === 'select' && !calls.length, 'and goes with the next');
  { app.setTool('alike'); const s = app.el.stage, [x, y] = T.c(a.x, a.y), z = app.viewer.view.scale, f = (t, i, dx) => T.finger(t, x + dx, y, s, i); f('pointerdown', 11, 0); f('pointerdown', 12, 60); for (const d of [80, 110, 140]) { f('pointermove', 12, d); await T.wait(20); } f('pointerup', 12, 140); f('pointerup', 11, 0); await T.wait(50); ok(app.viewer.view.scale > z * 1.3 && !calls.length, `two fingers zoom (${z.toFixed(2)} to ${app.viewer.view.scale.toFixed(2)}) and count nothing`); app.viewer.fit(); await T.wait(300); }
  if (pc) { clear(); const r = app.el.stage.getBoundingClientRect(), mid = app.viewer.toPage(r.left + r.width / 2, r.top + r.height / 2); app.menu.here(); await T.wait(30); rows().find(r => /Count all like this/.test(r.textContent)).click(); await T.wait(30); ok(near(did('Count all like this', 'alike.start,alike.tap')[1][1], mid, 2), 'at the point it was asked for'); }
  ok(app.markups.length === n0, 'and none of it has made a markup'); clear();

  // ---- the Pin tool stays ----
  { const box = async () => { const up = await until(() => app.ui.boxOpen()); press('Done'); await T.wait(40); return up; }, P = app.prefs.tools.pin, was = P.stay, made = kind('pin').length; const [rx, ry] = [app.viewer.size.w * 0.2, app.viewer.size.h * 0.55];
    ok(P.stay !== false, 'as it comes the Pin tool stays'); app.setTool('pin'); T.tap(rx, ry); const one = await box(), t1 = app.tool; T.tap(rx + 90, ry); const two = await box(); ok(one && two && t1 === 'pin' && app.tool === 'pin' && kind('pin').length === made + 2, `two pins one after the other (${kind('pin').length - made}), each asking for its note`);
    ok(!('trade' in kind('pin').at(-1)) && !('due' in kind('pin').at(-1)), 'and nothing more in them than before'); await key('Escape'); ok(app.tool === 'select', 'Esc puts it down'); app.setTool('pin'); app.setTool('rect'); ok(app.tool === 'rect', 'or another tool');
    app.defects.forNew = () => ({ trade: 'Electrical', due: '2026-12-01' }); app.setTool('pin'); T.tap(rx, ry + 60); await box(); const p = kind('pin').at(-1); ok(p.trade === 'Electrical' && p.due === '2026-12-01', 'a new pin gets the trade and the date of forNew()'); app.defects.forNew = () => ({}); clear();
    app.setTool('pin'); await T.wait(40); document.querySelector('#props .more-options').click(); await T.wait(60); const sw = () => $$('[data-key="stay"]').find(e => e.getClientRects().length); ok(sw() && /^Put the tool down after each pin$/.test(sw().textContent) && sw().getAttribute('aria-pressed') === 'false', `under More options: "${sw() && sw().textContent}"`); sw().click(); await T.wait(60); ok(P.stay === false && sw() && sw().getAttribute('aria-pressed') === 'true', 'switched on, and still in sight'); app.ui.closePop();
    const keep = () => $$('#props .keep').find(e => e.getClientRects().length), closed = () => keep().getAttribute('aria-pressed') === 'true', more = async () => { if (!$('props').classList.contains('open')) { document.querySelector('#props .more-options').click(); await T.wait(60); } };
    if (phone) { await more(); ok(!keep() && !!sw(), 'the phone has one switch for it, not two that say the opposite'); app.setTool('rect'); await T.wait(30); await more(); ok(!!keep(), 'other tools have their padlock'); app.setTool('pin'); await T.wait(30); }
    else { ok(keep() && !closed(), 'the padlock beside the name says the same: open'); keep().click(); await T.wait(40); ok(closed() && P.stay === true && !app.lock, 'closed, the tool stays: it is the same switch'); keep().click(); await T.wait(40); ok(!closed() && P.stay === false, 'and open again'); }
    app.lock = true; T.tap(rx + 180, ry + 180); await box(); ok(app.tool === 'select', 'a padlock that was closed for another tool does not make the tick untrue'); app.lock = false; app.setTool('pin');
    T.tap(rx + 90, ry + 60); await box(); ok(app.tool === 'select', 'then it is put down after each'); P.stay = true;
    // On a pin that is there it opens that one, instead of putting another on top of it. A drag from there, or a press beside it, is a new one.
    { const title = () => $('sheet').textContent.trim(), first = kind('pin').at(-1); first.note = 'By hand'; app.changed(); app.setTool('pin'); const n = kind('pin').length, { x, y } = first.p, px = 1 / app.viewer.view.scale;
      T.tap(x, y); const up = await until(() => app.ui.boxOpen()); ok(up && kind('pin').length === n && title().includes(`Pin ${first.n}`) && app.tool === 'pin', `pressed on pin ${first.n} its box comes, and no pin is added (${kind('pin').length - n}, "${title().slice(0, 12)}")`); await box(); ok(app.tool === 'pin' && first.note === 'By hand', 'the tool is still in the hand');
      app.setAway(m => m === first, 'Faded'); T.tap(x, y); await box(); ok(kind('pin').length === n + 1, 'a faint one is not pressed'); app.setAway(null); app.undo();
      T.drag(x, y, x + 80 * px, y + 40 * px); await box(); ok(kind('pin').length === n + 1 && Math.abs(kind('pin').at(-1).p.x - x) > 30 * px, 'dragged off it, it is a new one there'); app.undo(); T.tap(x + 45 * px, y); await box(); ok(kind('pin').length === n + 1, 'so is one beside it'); app.undo(); app.tools.startAt('pin', { x, y }); await box(); ok(kind('pin').length === n + 1, 'Pin here puts one there'); app.undo();
      // Far out two small pins stand closer together than a finger is exact: it is the nearer one that is meant.
      const near = 3.4 * px, k = 1.2 * px / 9, two = [0, 1].map(i => ({ id: `near${i}`, type: 'pin', page: app.doc.pageIndex, n: 71 + i, p: { x: x + 120 * px + i * near, y }, k, size: 1, color: '#e11d2a', opacity: 1, note: '', status: 'open' })); app.markups.push(...two); app.changed(); await T.wait(60); const got = [];
      for (const t of two) { T.tap(t.p.x, t.p.y); await until(() => app.ui.boxOpen()); got.push((/Pin (\d+)/.exec(title()) || [])[1]); await box(); } ok(got.join() === '71,72', `of two that stand close together the one that was pressed opens (${got})`); clear(); }
    app.tools.startAt('pin', { x: rx + 180, y: ry }); await box(); ok(app.tool === 'select', 'Pin here, from the menu at that point, is for one pin only'); app.setTool('pin'); app.tools.startAt('pin', { x: rx + 180, y: ry + 60 }); await box(); ok(app.tool === 'pin', 'unless the tool was in hand already'); clear(); if (was === undefined) delete P.stay; else P.stay = was; app.savePrefs(); }
  for (const f of spied) f(); stand(null); clear(); app.ui.refresh(); }

{ // The strip with everything in it, at the heights there are: Files, Overlay and Settings stay in sight, those between scroll.
  await app.saveNow(); const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;border:0;z-index:999;background:#fff'; document.body.append(f);
  for (const [look, w, h] of [['pc', 1180, 950], ['pc', 1180, 820], ['pc', 1180, 620], ['pad', 1180, 820], ['pad', 820, 1180], ['pad', 1180, 620], ['phone', 390, 844]]) {
    f.style.width = `${w}px`; f.style.height = `${h}px`; f.src = `/?look=${look}&t=${h}`; const A = () => f.contentWindow.redline, D = () => f.contentDocument; await T.wait(200); await until(() => A() && A().ui && A().ui.panels && A().doc && A().doc.pageInfo && A().split);
    for (const n of ['alike', 'setcheck', 'replies', 'reviewStamp', 'defects', 'split']) A()[n].ready = true; A().ui.refresh(); await T.wait(250);
    const side = D().getElementById('side').getBoundingClientRect(), mid = D().querySelector('#side .pans'), m = mid.getBoundingClientRect(), list = [...D().querySelectorAll('#side :is(.pan, #btn-files)')].filter(b => b.getClientRects().length), byName = n => list.find(b => b.getAttribute('aria-label') === n || b.id === n);
    if (look === 'phone') { ok(!list.length, `${look} ${w} x ${h}: no strip`); continue; }
    const whole = b => { const r = b.getBoundingClientRect(); return r.top >= side.top - 0.5 && r.bottom <= side.bottom + 0.5 && r.height >= (look === 'pad' ? 43.5 : 24); }, stay = ['Files', 'Overlay', 'Settings'].filter(n => !byName(n) || !whole(byName(n)));
    const inside = [...mid.children], fits = mid.scrollHeight <= mid.clientHeight + 1, order = inside.map(b => b.getAttribute('aria-label')).join(); mid.scrollTop = 9999; await T.wait(60); const last = inside.at(-1).getBoundingClientRect(), end = last.bottom <= m.bottom + 1 && last.top >= m.top - 1, fades = mid.classList.contains('up'); mid.scrollTop = 0; await T.wait(60); const first = inside[0].getBoundingClientRect().top >= m.top - 1;
    ok(!stay.length && order === 'Sheets,Layers,Symbols,Properties,Measurements,Defects,Find,Replies' && end && first && (fits || (fades && mid.classList.contains('down'))) && (h < 700 || fits), `${look} ${w} x ${h}: Files, Overlay and Settings are in sight ${stay}, ${fits ? 'and all the others' : `the others scroll (${mid.clientHeight} of ${mid.scrollHeight})`}`);
    if (!fits) { await A().ui.togglePanel('find'); await T.wait(80); const r = [...mid.children].find(b => b.dataset.panel === 'find').getBoundingClientRect(); ok(r.top >= m.top - 1 && r.bottom <= m.bottom + 1, `${look} ${w} x ${h}: what a key opens is brought into sight`); await A().ui.togglePanel('find'); }
  }
  f.remove(); await T.wait(50); }

// ---- what the six stand on (shared.js, shared-hands.js and shared-files.js try each of these out; here they answer, and say so once) ----------------------------------------------
{ clear(); const WANT = { me: 'set,is,wrote,maybe,claim,fields,ask,sign,credit', job: 'set,firms,setFirm,fill,chips', drafts: 'get,set,drop,list,settle', keeps: 'add,standing,join', work: 'run,stop' };
  const short = Object.entries(WANT).flatMap(([n, f]) => f.split(',').filter(x => typeof (app[n] || {})[x] !== 'function').map(x => `${n}.${x}`)), own = 'setAway,away,inReach,bringBack,mayDelete,repliedTo,deleteSelected,loadPdfjs,openBytes,dropPassing,isPassing,inView,nextPin'.split(',').filter(x => typeof app[x] !== 'function');
  ok(!short.length && !own.length && typeof app.ui.toast === 'function' && typeof app.ui.saveFile === 'function' && typeof app.crashed === 'boolean', `all of it is there ${[...short, ...own]}`); equal(app.keeps.all.map(k => k.key), ['scale', 'job', 'forms', 'trades', 'over', 'drafts'], 'what is kept with a drawing besides its markups');
  const M = kind('rect')[0], heardOf = {}; for (const n of ['me', 'job', 'drafts']) app.on(n, () => { heardOf[n] = (heardOf[n] || 0) + 1; }); const once = (n, fn, what) => { heardOf[n] = 0; listen(); fn(); const k = heardOf[n] + names(n).length; ok(k === what, `${n}: ${what ? 'said once' : 'the same again: nothing is said'} (${k})`); }, was = { name: app.me.name, firm: app.me.firm };
  once('me', () => app.me.set({ name: 'B. Builder', firm: 'Example Builders' }), 1); once('me', () => app.me.set({ name: 'B. Builder' }), 0); once('job', () => app.job.set({ number: 'EX-9', address: '9 Sample Street', rev: 'B' }), 1); once('job', () => app.job.set({ number: 'EX-9' }), 0);
  once('job', () => app.job.setFirm('Fire', { firm: 'Example Fire', email: 'x@example.test' }), 1); once('job', () => app.job.setFirm('Fire', { firm: 'Example Fire' }), 0); once('drafts', () => app.drafts.set(`reply:${M.id}`, 'Not yet'), 1); once('drafts', () => app.drafts.set(`reply:${M.id}`, 'Not yet'), 0); once('drafts', () => app.drafts.drop(`reply:${M.id}`), 1);
  once('pins', () => app.setAway(m => m.type === 'rect', 'Only pins'), 1); ok(app.away(M) && !app.inReach(M), 'what is faded is out of reach'); once('pins', () => app.setAway(null), 1); once('pins', () => app.setAway(null), 0); ok(!app.away(M) && app.inReach(M), 'and back');
  ok(app.inView(app.doc.pageIndex) && !app.inView(app.doc.pageIndex + 1) && !app.isPassing(app.doc.id), 'the sheet in view is in view, and this drawing is here to stay'); equal([await app.mayDelete([M]), app.repliedTo(M)], [true, false], 'without replies nothing is asked');
  const got = await app.work.run('Trying', async job => { job.say('Half', 1, 2); await job.breath(); return [app.work.on, job.stopped]; }); equal([got, app.work.on], [['Trying', false], null], 'long work runs, and is over'); equal([typeof app.replies.talk(M), app.replies.talk(M).length], ['object', 0], 'nothing was said');
  app.me.set(was); clear(); }

// ---- no drawing at all ---------------------------------------------------------------------------------------------------------------------------------------------------
for (const t of app.tabs.list.filter(t => !t.current)) await app.tabs.close(t.id);
ok(app.tabs.list.length === 1 && app.tabs.list[0].current, 'the tabs behind are closed, the one in view stays');
listen(); await app.removeStored(app.doc.id); await T.wait(100);
ok(names('close').length === 1 && !app.tabs.list.length && $('hint').hidden && (await app.saveNow()) === true && !throws(() => { app.tools.startAt('text', { x: 1, y: 1 }); app.paste(false, { x: 1, y: 1 }); app.menu.markupRows(); app.ui.refresh(); app.statusFor(null); app.setStatus([], 'None'); }), 'with no drawing open all of it still answers');
