// What a key takes is what can be seen: a row that the filter of the table hides is not picked any more, so Delete, a status or a colour does not
// reach it; and Delete after a press on a file tab is for what is picked on the drawing, it does not close the drawing.
//   node tests/drive.mjs tests/features/not-seen.js [--size 1680x950 | --ipad]
const $ = id => document.getElementById(id), until = async (f, ms = 6000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
await T.fresh('/tests/test-features.pdf'); await T.wait(400); app.ui.closeSheet();
if (app.look.phone) { ok(true, 'the phone has neither the table nor the tabs'); return; }
const base = { k: 1, color: '#e11d2a', width: 2, opacity: 1, type: 'rect' };
app.markups = [0, 1, 2].flatMap(page => ['duct', 'light', 'duct', 'tray'].map((says, i) => ({ ...base, id: `s${page}${i}`, page, says, rect: { x: 60 + 150 * i, y: 80, w: 90, h: 60 } }))); app.changed();
if (!app.table.open) app.table.toggle(true); await T.wait(150);
const rows = () => [...$('table').querySelectorAll('.tl-row')].filter(r => !r.hidden).sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex')), field = $('table').querySelector('input[type=search]');
const press = async (e, how = {}) => { e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...how })); await T.wait(60); }, picked = () => app.picked().map(m => m.id).join();
const filter = async words => { field.value = words; field.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(60); };
await press(rows()[0]); await press(rows()[1], { ctrlKey: true }); await press(rows()[2], { ctrlKey: true }); ok(picked() === 's00,s01,s02', `three rows are picked (${picked()})`);
await filter('duct'); ok(picked() === 's00,s02' && rows().length === 6 && rows().filter(r => r.getAttribute('aria-selected') === 'true').length === 2, `the filter hides one: it is not picked any more (${picked()}, ${rows().length} rows)`);
field.focus(); await hand.key('Enter'); await hand.key('Delete'); await T.wait(60); ok(app.markups.length === 10 && !!app.getMarkup('s01'), `Delete takes the two that are seen (${app.markups.length} left)`);
await hand.key('Ctrl+Z'); await T.wait(60); ok(app.markups.length === 12, 'Undo brings them back');
await filter(''); await press(rows()[1]); await press(rows()[5], { ctrlKey: true }); await press([...$('table').querySelectorAll('.tl-seg button')].at(-1)); ok(picked() === 's01', `with This sheet, one on another sheet is not picked any more (${picked()})`);
await press($('table').querySelector('.tl-seg button')); app.select('s03'); await filter('tray'); ok(picked() === 's03', 'one that is still listed stays picked'); await filter('');

// ---- the tab ----
const tab = document.querySelector('#tablist .tab.cur .tab-go'), id = app.doc.id; document.activeElement.blur();
if (app.look.pc) await hand.click(tab); else await hand.tap(tab); await T.wait(60); await hand.key('Ctrl+A'); const n = app.picked().length; await hand.key('Delete'); await T.wait(300);
ok(app.doc && app.doc.id === id && n === 4 && app.markups.length === 8, `a press on the tab, Ctrl+A, Delete: the four on the sheet are deleted, the drawing stays open (${n} picked, ${app.markups.length} left)`);
await hand.key('Ctrl+Z'); await T.wait(60); ok(app.doc && app.markups.length === 12, 'and Undo has them back');
document.querySelector('#tablist .tab.cur .tab-go').focus(); await hand.key('Delete'); ok(await until(() => !app.doc || app.doc.id !== id), 'with the keys on a tab, Delete still closes it');
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
