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
const throws = fn => { try { fn(); return ''; } catch (e) { return e.message; } };
const heard = [];
const NAMES = ['tool', 'state', 'view', 'layers', 'pages', 'doc', 'page', 'change', 'close', 'panel', 'table', 'tabs', 'overlay', 'snap'];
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
{ const { h } = app.ui, order = 'files,sheets,layers,symbols,props,measure,find';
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
  const m = app.markups.find(x => x.type === 'rect'); app.select(m.id); if (!phone) { await app.ui.togglePanel('props'); await until(() => $('sheet').querySelector('.props-panel [data-key]')); ok(app.ui.panel === 'props' && $('sheet').querySelector('.props-panel [data-key="color"]') && /Rectangle|Box/.test($('sheet').querySelector('.props-panel h3').textContent), 'the panel shows what is picked, with the same fields'); ok($('sheet').querySelector('.props-panel').textContent.includes(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })), 'and says when it was made'); await app.ui.togglePanel('props'); } clear(); }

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

// ---- no drawing at all ---------------------------------------------------------------------------------------------------------------------------------------------------
for (const t of app.tabs.list.filter(t => !t.current)) await app.tabs.close(t.id);
ok(app.tabs.list.length === 1 && app.tabs.list[0].current, 'the tabs behind are closed, the one in view stays');
listen(); await app.removeStored(app.doc.id); await T.wait(100);
ok(names('close').length === 1 && !app.tabs.list.length && $('hint').hidden && (await app.saveNow()) === true && !throws(() => { app.tools.startAt('text', { x: 1, y: 1 }); app.paste(false, { x: 1, y: 1 }); app.menu.markupRows(); app.ui.refresh(); app.statusFor(null); app.setStatus([], 'None'); }), 'with no drawing open all of it still answers');
