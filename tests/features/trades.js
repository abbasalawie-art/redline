// Defects on the screen: what a tap costs on site, the box of a pin, the panel, which pins the drawing shows, many at once. The lists and what
// is said to have been sent: trade-send.js. What stands in the files: trade-lists.js.
//   node tests/make-defects.mjs                               once, for the drawings
//   node tests/drive.mjs tests/features/trades.js [--phone | --ipad] [--dark] [--timeout 240]
// The building, the firms, the people and the defects are invented (tests/defects-set.js).
const { put } = await import('/tests/defects-set.js'), { today, addDays, dayText } = await import('/js/days.js');
const { hands } = await import('/tests/hands.js'), { $, sheet, look, phone, touch, dark, until, same, seen, says, btn, taps, tapOn, press, type, canShare } = hands({ app, T, hand, ok });
const tag = `trades-${phone ? 'phone' : touch ? 'ipad' : 'pc'}${dark ? '-dark' : ''}`, day = today();
const pins = () => app.markups.filter(m => m.type === 'pin'), no = n => pins().find(m => m.n === n), rows = () => [...sheet.querySelectorAll('.df-row')];
const place = async (x, y) => { taps.n++; const [a, b] = T.c(x, y); await (touch ? hand.tap(a, b) : hand.click(a, b)); await until(() => seen(sheet.querySelector('.note-in')), 4000); await T.wait(60); return pins().at(-1); };
const clean = () => { for (const k of ['trades', 'lists']) app.prefs[k] = null; Object.assign(app.prefs.tools.pin, { trade: '', due: null, stay: true }); app.savePrefs(); };
const fresh = async (url = '/tests/defects.pdf') => { app.ui.closeSheet(); app.setTool('select'); clean(); await T.fresh(url, 'Northshore House E101-E102.pdf'); await until(() => app.doc && app.doc.pageCount === 3 && !app.el.layer.classList.contains('turning')); app.viewer.fit(); await T.wait(300); };
const title = () => sheet.querySelector('.sheet-head h2').textContent, chips = root => [...root.querySelectorAll('.chip[aria-pressed="true"]')].map(b => b.textContent);
canShare(true); let cost = 0;

// ---- a new pin ----
await fresh();
{ const hint = () => says($('hint')), T1 = touch ? 'Tap' : 'Click', t1 = T1.toLowerCase(); app.setTool('pin'); same(hint(), `${T1} where the defect is. The tool stays on. ${T1} a pin to open it.`, 'the tool says what it is for');
  app.prefs.tools.pin.stay = false; app.setTool('select'); app.setTool('pin'); same(hint(), `${T1} where the defect is. ${T1} a pin to open it.`, 'and not that it stays where it does not'); app.prefs.tools.pin.stay = true; app.setTool('select');
  app.defects.open(); await T.wait(150); same(says(sheet.querySelector('.defects')), `No pins on this drawing yet. Take the Pin tool and ${t1} where the defect is. Each pin on the drawing is one defect.`, 'the empty panel says what a pin is'); app.ui.closeSheet(); }
app.setTool('pin'); let m = await place(420, 420);
ok(!('trade' in m) && !('due' in m) && title() === 'Pin 1', 'the very first pin has neither trade nor date: "Pin 1"');
ok(document.activeElement === sheet.querySelector('.note-in'), 'the cursor is in the note');
same([...sheet.querySelectorAll('.pin-fields .chips:first-child > *')].map(b => b.textContent), ['Electrical', 'Communications', 'Security', 'Fire', 'Mechanical', 'Hydraulic', 'Lift', 'Builder', 'Ceilings', 'Painter', 'Other'], 'the trades, as chips');
same([...sheet.querySelectorAll('.pin-fields .chips:last-child > *')].map(b => b.textContent), ['No date', '3 days', '7 days', '14 days', 'Pick a date'], 'and the dates');
await type('Downlight not working'); await press('Electrical'); await press('7 days');
same([m = app.getMarkup(m.id), title(), sheet.querySelector('.note-in').value].slice(1), ['Pin 1, Electrical', 'Downlight not working'], 'the title says whose it is, at once, and what was typed is still there');
same([m.trade, m.due, m.note], ['Electrical', addDays(day, 7), 'Downlight not working'], 'trade, date and note are on the pin');
ok(says().includes(`Due ${dayText(addDays(day, 7), { week: true })}`), 'the day in words');
if (!phone) ok(/Trade ?Electrical/.test(says($('props'))) && !/Due ?None/.test(says($('props'))), `the bar says what the next pin gets: ${/Trade.*?(?=Save|$)/.exec(says($('props')))}`);
const head = getComputedStyle(sheet.querySelector('.sheet-head h2')); ok(parseFloat(head.fontSize) >= (touch ? 16 : 14) && +head.fontWeight >= 600, `the title has the size of a heading: ${head.fontSize} ${head.fontWeight}`);
{ const row = sheet.querySelector('.note-row').getBoundingClientRect(), b = [...sheet.querySelectorAll('.note-photo button')]; ok(b.length && b.every(x => { const r = x.getBoundingClientRect(); return r.top >= row.top - 1 && r.bottom <= row.bottom + 1 && r.width >= (touch ? 44 : 24) && r.height >= (touch ? 44 : 24); }), `the camera is in the row of the note: ${b.map(x => x.getAttribute('aria-label')).join(', ')}`); }
await shot(`${tag}-1-pin`);
await press('Done');
ok(app.tool === 'pin' && sheet.hidden, 'after Done the Pin tool is still in the hand');
m = await place(700, 420); same([m.trade, m.due, title()], ['Electrical', addDays(day, 7), 'Pin 2, Electrical'], 'the next pin has both without a tap');
await press('Fire'); await press('Done');
m = await place(980, 420); same(title(), 'Pin 3, Fire', 'another trade is one tap, and stays'); await press('Fire'); same([title(), 'trade' in app.getMarkup(m.id)], ['Pin 3', false], 'a tap on the chip that is on: none');
await press('Fire'); await press('No date'); same(['due' in app.getMarkup(m.id), chips(sheet)], [false, ['Fire', 'No date']], 'and none of the dates'); await press('14 days'); await press('Done');
// An older pin put right is only that pin. A tap on a pin that is there opens it, and the tool stays in the hand.
{ const [a, b] = T.c(no(1).p.x, no(1).p.y); await (touch ? hand.tap(a, b) : hand.click(a, b)); await until(() => title() === 'Pin 1, Electrical', 3000); same([title(), app.tool, pins().length], ['Pin 1, Electrical', 'pin', 3], 'a tap on a pin with the tool in the hand opens it'); }
ok(document.activeElement !== sheet.querySelector('.note-in'), 'in an older one the keyboard stays down');
await press('Mechanical'); await press('3 days'); await press('Done');
m = await place(1240, 420); same([no(1).trade, m.trade, m.due], ['Mechanical', 'Fire', addDays(day, 14)], 'putting an older pin right does not change what the next one gets');
await press('Other'); ok(document.activeElement && document.activeElement.placeholder === 'Name of the trade', '"Other": the name of the trade'); await type('  Glazier '); await shot(`${tag}-2-other`); await press('Add');
same([title(), app.getMarkup(m.id).trade, app.prefs.trades.at(-1), !!btn('Glazier')], ['Pin 4, Glazier', 'Glazier', 'Glazier', true], 'typed once, and from then on in the list');
await press('Other'); await type('electrical'); await press('Add'); same([app.getMarkup(m.id).trade, app.prefs.trades.filter(t => /electrical/i.test(t))], ['Electrical', ['Electrical']], 'one that is there already is not there twice');
await press('Delete'); same([pins().length, sheet.hidden], [3, true], 'Delete in the box of a new pin'); app.undo(); await T.wait(80); same(pins().length, 4, 'which Undo brings back');
{ // A picked date: used until it has gone by.
  const next = () => app.defects.forNew(); app.prefs.tools.pin.due = { on: addDays(day, 2) }; same(next().due, addDays(day, 2), 'a picked date is for the next pins too'); app.prefs.tools.pin.due = { on: addDays(day, -1) }; same('due' in next(), false, 'until it has gone by'); app.prefs.tools.pin.due = { days: 7 }; same(next().due, addDays(day, 7), '"7 days" is counted from the day the pin is made');
  m = await place(1500, 420); const cal = sheet.querySelector('.chip-date input'); cal.value = addDays(day, 40); cal.dispatchEvent(new Event('change', { bubbles: true })); if (touch) cal.dispatchEvent(new Event('blur')); await T.wait(60);
  same([app.getMarkup(m.id).due, app.prefs.tools.pin.due], [addDays(day, 40), { on: addDays(day, 40) }], 'the calendar of the device'); await shot(`${tag}-3-date`); await press('Done');
}
await hand.key('Escape'); await T.wait(60); same(app.tool, 'select', 'Esc puts the tool down');

// ---- the keyboard of a tablet ----
if (touch) {
  app.setTool('pin'); m = await place(420, 800);
  const room = innerHeight - (phone ? 336 : 420), was = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height');
  Object.defineProperty(window.visualViewport, 'height', { get: () => room, configurable: true }); window.visualViewport.dispatchEvent(new Event('resize')); await T.wait(120);
  const inView = e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= room + 0.5; }, want = [['note', sheet.querySelector('.note-in')], ['camera', sheet.querySelector('.note-photo button')], ['title', sheet.querySelector('h2')], ['Done', btn('Done')], ['Delete', btn('Delete')]];
  ok(want.every(([, e]) => inView(e)), `above a keyboard of ${innerHeight - room} px: ${want.map(([n, e]) => `${n} ${Math.round(e.getBoundingClientRect().bottom)}`).join(', ')} of ${room}`);
  { const n = sheet.querySelector('.note-in').getBoundingClientRect(), f = sheet.querySelector('.box-foot').getBoundingClientRect(); ok(n.bottom <= f.top + 1, 'the foot does not lie over the note'); }
  await shot(`${tag}-4-keyboard`);
  delete window.visualViewport.height; void was; window.visualViewport.dispatchEvent(new Event('resize')); await T.wait(60);
  ok(!sheet.classList.contains('keyboard'), 'and with the keyboard away the box is as it was'); await press('Delete'); app.setTool('select');
}

// ---- twenty pins of mixed trades, each with a note ----
{
  await fresh();
  const TRADE = ['Electrical', 'Electrical', 'Fire', 'Mechanical', 'Electrical', 'Builder', 'Builder', 'Hydraulic', 'Fire', 'Electrical', 'Communications', 'Electrical', 'Fire', 'Fire', 'Mechanical', 'Builder', 'Electrical', 'Hydraulic', 'Painter', 'Electrical'];
  taps.n = 0; const tool = [...document.querySelectorAll('[data-tool="pin"]')].find(seen); if (tool) await tapOn(tool); else { app.setTool('pin'); taps.n++; }
  if (app.tool !== 'pin') { app.setTool('pin'); }
  for (const [i, t] of TRADE.entries()) { m = await place(260 + (i % 5) * 330, 280 + Math.floor(i / 5) * 260); await type(`Defect ${i + 1} for ${t}`); if ((m.trade || '') !== t) await press(t); await press('Done'); }
  same(pins().map(p => [p.n, p.trade, p.note]), TRADE.map((t, i) => [i + 1, t, `Defect ${i + 1} for ${t}`]), 'twenty pins of seven trades, each with its note');
  cost = taps.n; ok(cost <= 60, `in ${cost} taps, 60 at most`);
  app.setTool('select');
}

// ---- the panel ----
await fresh(); await put(app); await T.wait(300);
const openPanel = async () => { app.ui.closeSheet(); app.defects.open(); await T.wait(200); }, n = key => { const b = sheet.querySelector(`[data-show="${key}"] b`); return b ? Number(b.textContent) : null; }, pick = async key => { await tapOn(sheet.querySelector(`[data-show="${key}"]`)); await T.wait(60); };
if (look !== 'pad') { const line = () => app.ui.moreEntries().find(e => e.title === 'Defects').text(), was = pins().map(p => p.status), told = [line()]; pins().forEach(p => { p.status = 'fixed'; }); told.push(line()); pins().forEach((p, i) => { p.status = was[i]; });
  same(told, ['25 to do, 7 overdue. Send each trade its own list.', 'Nothing to do.'], 'the line of the menu: with all pins fixed there is no list to send'); }
await openPanel(); same(rows().length, 30, 'all thirty are in the list');
same([n('all'), n('todo'), n('late'), n('fixed')], [30, 25, 7, 5], 'All 30, To do 25, Overdue 7, Fixed 5');
same([says(sheet.querySelector('.df-since')).startsWith('Since '), n('closed'), n('fresh'), n('was'), n('rejected')], [true, 2, 4, 23, 2], 'since the last visit: fixed, new, to do on that day; and 2 not accepted');
{ const day = says(sheet.querySelector('.df-since span')), all = [...sheet.querySelectorAll('.pick span')], high = e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size; };
  same([says(sheet.querySelector('[data-show="was"] span')), says(sheet.querySelector('.df-since'))], [`To do on ${day}`, `${phone ? 'Since your visit on' : 'Since'} ${day}`], 'the numbers of the last visit say of which day they are');
  ok(all.every(e => high(e) === 1 && e.scrollWidth <= e.parentNode.clientWidth && e.getBoundingClientRect().right <= sheet.getBoundingClientRect().right), `each on one line, none cut off: ${all.map(e => e.textContent).join(', ')}`); }
ok(/To do: Electrical 7, Communications 3, Fire 4, Mechanical 3, Hydraulic 2, Builder 4, no trade 2/.test(says()), `per trade, before anything is sent: ${says(sheet.querySelector('.df-each'))}`);
await shot(`${tag}-5-panel`);
if (!phone) ok(rows().every(r => { const w = r.querySelector('.whose'); return look === 'pc' || w.scrollWidth <= w.clientWidth; }), 'the trade is never cut on the iPad');
await pick('late');
same([rows().length, sheet.querySelector('[data-show="late"]').getAttribute('aria-pressed')], [7, 'true'], 'Overdue: seven rows');
same([...document.querySelectorAll('#marks g.away')].length, pins().filter(x => x.page === 0 && app.away(x)).length, 'on the drawing the others are faint'); ok(document.querySelectorAll('#marks g.away').length > 5, 'some of them');
ok(says($('pinchip')).includes('Overdue: 7 of 30'), `the drawing says what it shows: ${says($('pinchip'))}`);
const fix = () => sheet.querySelector('.df-fix'), firstRow = rows()[0].dataset.pin; await tapOn(fix()); await T.wait(80);
same([rows().length, n('late'), rows()[0].dataset.pin === firstRow, app.getMarkup(firstRow).status, says($('pinchip')).includes('Overdue: 6 of 30')], [7, 6, true, 'fixed', true], 'one tap: fixed. The row stays until the filter is chosen again');
same(fix().title, look === 'pc' ? 'Open it again' : '', 'its tip says what a click does');
await tapOn(fix()); await T.wait(80); same([app.getMarkup(firstRow).status || 'open', n('late')], ['open', 7], 'once more: open again'); same(fix().title, look === 'pc' ? 'Mark as fixed' : '', 'and the other way round');
await tapOn(fix()); await pick('all'); await pick('late'); same(rows().length, 6, 'chosen again it is gone'); await pick('was'); ok(says($('pinchip')).startsWith(`${says(sheet.querySelector('[data-show="was"] span'))}: 23 of 30`), `the drawing says it as the panel does: ${says($('pinchip'))}`); await pick('late'); app.undo(); await T.wait(80); same(rows().length, 7, 'Undo: it is overdue again, and there');
await openPanel();
const target = rows()[1].dataset.pin; await tapOn(rows()[1]); await T.wait(400); { const p = app.getMarkup(target), [x, y] = T.c(p.p.x, p.p.y), r = app.el.stage.getBoundingClientRect(); ok(app.sel === target || (app.selected() && app.selected().id === target), 'a tap on a row picks the pin'); ok(p.page === app.doc.pageIndex && x > r.left && x < r.right && y > r.top && y < r.bottom, 'and the drawing goes there'); if (phone) ok(sheet.hidden, 'the panel makes room on the phone'); }
{ // A faint pin cannot be picked; whoever goes to one from the table brings all back.
  app.viewer.fit(); await T.wait(300); app.select(null); const faint = pins().find(p => p.page === app.doc.pageIndex && app.away(p)), [x, y] = T.c(faint.p.x, faint.p.y); await (touch ? hand.tap(x, y) : hand.click(x, y)); await T.wait(150); ok(!app.selected(), 'a faint pin cannot be picked by accident');
  await openPanel(); const chosen = sheet.querySelector('[data-show="late"]').getAttribute('aria-pressed'); app.bringBack([faint]); app.reveal(faint); await T.wait(300); ok(chosen === 'true' && !app.away(faint) && $('pinchip').hidden !== false, 'one goes to it from the table: all are back'); await openPanel(); same([sheet.querySelector('[data-show="all"]').getAttribute('aria-pressed'), rows().length], ['true', 30], 'and the panel says so');
}
await tapOn(sheet.querySelector('[data-key="Trade"]')); await T.wait(100); ok(/All trades 25 to do Electrical 7 to do Communications 3 to do/.test(says($('menu')).replace(/✓/g, '')), `the list of trades, with the number to do of each: ${says($('menu')).slice(0, 120)}`); ok(/No trade 2 to do/.test(says($('menu'))), 'and "No trade"'); await shot(`${tag}-6-trades`);
await tapOn([...$('menu').querySelectorAll('button, [role^="menuitem"]')].find(b => /^Fire/.test(b.textContent.trim()))); await T.wait(100); same([rows().length, n('todo'), says($('pinchip')).includes('Fire: 5 of 30')], [5, 4, true], 'only Fire');
await tapOn(sheet.querySelector('[data-key="Since"]')); await T.wait(100); ok($('menu').querySelectorAll('button, [role^="menuitem"]').length >= 1, `the days of earlier visits: ${says($('menu'))}`); await hand.key('Escape'); await T.wait(60);
await pick('todo'); ok(says($('pinchip')).includes('Fire, to do: 4 of 30'), `two at once: ${says($('pinchip'))}`); if (phone) app.ui.closeSheet(); await tapOn($('pinchip').querySelector('button')); await T.wait(100); if (phone) await openPanel(); same([rows().length, says(sheet.querySelector('[data-key="Trade"]'))], [30, 'All trades'], 'the cross on the chip: all pins, in the panel too');
{ app.defects.show({ trade: 'Fire' }); const pdf = await app.PDFLib.PDFDocument.load(await app.buildPdf({})), N = app.PDFLib.PDFName.of; let n = 0; for (const p of pdf.getPages()) for (const r of p.node.Annots() ? p.node.Annots().asArray() : []) if (pdf.context.lookup(r).has(N('BSIColumnData'))) n++; same(n, 30, 'an export always has all of them'); app.defects.show({ trade: 'Painter' }); if (phone) await openPanel(); same(says(sheet.querySelector('.df-none')), 'No pins match.', 'nothing to show'); app.defects.show(null); }
{ // The iPad was put away with the panel on it, and is taken out again the next morning.
  await openPanel(); const { now } = Date, tomorrow = pins().filter(p => p.status !== 'fixed' && p.due && p.due < addDays(day, 1)).length; Date.now = () => now() + 864e5; document.dispatchEvent(new Event('visibilitychange')); await T.wait(80);
  const got = [n('late'), says(sheet.querySelector('.df-since')), /4 days late/.test(says()) && !/due today/.test(says(rows()[3]))]; Date.now = now; document.dispatchEvent(new Event('visibilitychange')); await T.wait(80);
  same([got[0] === tomorrow && tomorrow > 7, got[1], got[2], n('late')], [true, `${phone ? 'Since your visit on' : 'Since'} ${dayText(day, { year: false })}`, true, 7], `the next morning the panel counts from that day: ${got[0]} overdue, ${got[1]}`);
}

// ---- many at once ----
await openPanel(); await press('Tick several'); for (const i of [0, 1, 2, 3]) await tapOn(rows()[i]);
ok(says().includes('4 ticked') && !!btn('All 30'), '"4 ticked", All 30'); await shot(`${tag}-7-tick`);
const four = rows().slice(0, 4).map(r => app.getMarkup(r.dataset.pin)), had = four.map(p => p.due); await press('Due'); await T.wait(80); await shot(`${tag}-8-tick-due`); await press('14 days', $('pop'));
same(four.map(p => app.getMarkup(p.id).due), Array(4).fill(addDays(day, 14)), 'one date for all four'); ok($('toast') ? says($('toast')).includes(`4 pins: ${dayText(addDays(day, 14))}`) : true, `it says so: ${$('toast') ? says($('toast')) : ''}`);
app.undo(); await T.wait(80); same(four.map(p => app.getMarkup(p.id).due), had, 'and one step of Undo');
await press('All 30'); ok(says().includes('30 ticked') && !!btn('None'), 'all, and None'); await press('None'); await press('Done'); app.ui.closeSheet();
app.setTool('select'); app.selectMany([no(1).id, no(9).id, no(10).id]); await T.wait(200);
if (!phone) { ok(/Trade ?Mixed/.test(says($('props'))) && /Status ?Mixed/.test(says($('props'))), `picked with the lasso, the bar has them too: ${says($('props')).slice(0, 120)}`); const b = [...$('props').querySelectorAll('button')].find(x => seen(x) && /^Trade/.test(x.textContent.trim())); if (b) { await tapOn(b); await T.wait(100); await shot(`${tag}-9-bar`); await press('Builder', $('pop')); same([1, 9, 10].map(i => no(i).trade), ['Builder', 'Builder', 'Builder'], 'one trade for all of them, from the bar'); app.undo(); await T.wait(60); same([1, 9, 10].map(i => no(i).trade), ['Electrical', 'Fire', 'Fire'], 'one Undo'); } else ok(false, 'a Trade button in the bar'); }
app.select(null);
{ // The bar of the tool itself: what is chosen there is for the next pins.
  app.setTool('pin'); await T.wait(150); const b = [...$('props').querySelectorAll('button')].find(x => seen(x) && /^(Trade|Due)/.test(x.textContent.trim())); ok(!!b, `the bar of the Pin tool has trade and date: ${says($('props')).slice(0, 120)}`);
  app.setProp('trade', 'Lift'); app.setProp('due', { days: 3 }); same(app.defects.forNew(), { trade: 'Lift', due: addDays(day, 3) }, 'what is set there is for the next pins'); await shot(`${tag}-10-tool`); app.setTool('select'); Object.assign(app.prefs.tools.pin, { trade: '', due: null });
}
return { taps: cost };
