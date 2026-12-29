// What came with 0.8, used with the keys alone and read out: is there a way in and a way out, is the cursor never lost with the button
// that was pressed, does a control say what it is for. Real keys (`hand` in drive.mjs), as in keyboard.js, which has what was there before.
//   node tests/drive.mjs tests/features/no-mouse.js [--size 1680x950 | --size 840x475 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), at = () => document.activeElement, sheet = $('sheet');
const until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(80); };
const seen = e => !!e && e.getClientRects().length > 0;
const says = e => (e.getAttribute('aria-label') || e.textContent || '').trim();
const name = (e = at()) => (e === document.body ? 'nothing' : `${e.id ? `#${e.id} ` : ''}"${says(e).slice(0, 40)}"`);
const button = (text, within = sheet) => [...within.querySelectorAll('button')].find(b => seen(b) && [b.textContent.trim(), b.getAttribute('aria-label')].includes(text));
const press = async (e, key = 'Enter') => { e.focus(); await hand.key(key); };
const type = async figures => { for (const c of figures) await hand.key(c); };
const openPdf = async (file, bytes) => { await app.openBytes(file, bytes); await until(() => app.doc && app.doc.name === file); await ready(); };
const bytesOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
const clear = () => { app.menu.close(); app.ui.closePop(); while (app.ui.boxOpen()) app.ui.closeSheet(); if (app.ui.panel) app.ui.closeSheet(); app.select(null); app.setTool('select'); at().blur(); };
const fresh = async () => { clear(); for (const d of await store.listDocs()) await app.removeStored(d.id); clear(); for (const k of ['me', 'jobs', 'trades', 'lists', 'setFine', 'setBlocks']) delete app.prefs[k]; app.savePrefs(); app.me.set({ name: 'M. Tester' }); };
/** Is the ring round what has the cursor there, and not cut off at an edge of `box`? */
const whole = (e, box) => { const c = getComputedStyle(e), out = parseFloat(c.outlineOffset) + parseFloat(c.outlineWidth), a = e.getBoundingClientRect(), r = box.getBoundingClientRect(); return c.outlineStyle !== 'none' && a.top - out >= r.top - 0.5 && a.bottom + out <= r.bottom + 0.5 && a.left - out >= r.left - 0.5 && a.right + out <= r.right + 0.5; };
/** What comes to lie under a foot that stands still over the list, when the cursor gets there. */
const under = foot => { const f = sheet.contains(foot) ? sheet : foot.parentElement; return [...f.querySelectorAll('button, input, textarea, summary')].filter(e => seen(e) && !e.disabled && !foot.contains(e)).filter(e => { e.focus(); return at() === e && e.getBoundingClientRect().bottom > foot.getBoundingClientRect().top + 1; }).map(says); };
const clearOf = (what, foot) => { const l = under(foot); ok(!l.length, `${what}: the cursor is never under the buttons that stand at the foot${l.length ? ` (${l.length}: ${l.slice(0, 3).map(t => t.slice(0, 24)).join(', ')})` : ''}`); };
/** Tab, so many times: what has the cursor each time. */
const walk = async n => { const on = []; for (let i = 0; i < n; i++) { await hand.key('Tab'); on.push(name()); } return on; };

await fresh(); await openPdf('Site.pdf', await bytesOf('/tests/defects.pdf')); await (await import('/tests/defects-set.js')).put(app); await T.wait(300); clear(); await hand.key('Shift+Tab'); clear();
const pins = () => app.markups.filter(m => m.type === 'pin').sort((a, b) => a.n - b.n), pin = n => pins().find(m => m.n === n);

// ---- a day that is typed -----------------------------------------------------------------------------------
{ const day = () => sheet.querySelector('input[type=date]'), open = async () => { clear(); app.select(pin(30).id); await app.pins.open(pin(30)); await T.wait(150); day().focus(); };
  const now = pin(30).due; await open(); const on = []; for (const c of '05052027') { await hand.key(c); on.push(pin(30).due); }
  ok(on.every(d => d === now) && seen(day()) && at() === day() && day().value === '2027-05-05', `a day is typed figure by figure, and nothing is taken before the end (${[...new Set(on)].join()}, the field has ${day() && day().value}, the cursor ${name()})`);
  await hand.key('Enter'); await T.wait(80); ok(pin(30).due === '2027-05-05' && at() === day(), `Enter takes it (${pin(30).due}), and the cursor stays (${name()})`);
  await open(); await type('06062027'); for (let i = 0; i < 4 && at() === day(); i++) await hand.key('Shift+Tab'); await T.wait(120);
  ok(pin(30).due === '2027-06-06' && at() !== document.body && at() !== day(), `left with Tab it is taken as well (${pin(30).due}), and the chip beside it has the cursor (${name()})`);
  await open(); await type('07072028'); await hand.key('Esc'); await T.wait(80); ok(!app.ui.boxOpen() && pin(30).due === '2028-07-07', `and with the box closed over it (${pin(30).due})`);
  await open(); await type('080831'); await hand.key('Enter'); await T.wait(80); ok(pin(30).due === '2031-08-08', `two figures for the year are this century (${pin(30).due})`);
  await open(); await type('09091031'); await hand.key('Enter'); await T.wait(80); ok(pin(30).due === '2031-08-08' && day().value === '2031-08-08', `the year 1031 is a slip and is put back (${pin(30).due}, ${day().value})`);
  await open(); await type('10102030'); await hand.click(button('7 days')); await T.wait(150); ok(button('7 days').getAttribute('aria-pressed') === 'true' && pin(30).due < '2030', `typed, and then a chip pressed after all: the chip counts (${pin(30).due})`);
  const press = async e => { e.scrollIntoView({ block: 'center' }); await T.wait(60); return matchMedia('(pointer: coarse)').matches ? hand.tap(e) : hand.click(e); }; await open(); await type('11112027'); await press(button('Fire')); await T.wait(150);
  ok(pin(30).due === '2027-11-11' && pin(30).trade === 'Fire' && says(sheet.querySelector('.pin-field')).includes('11 Nov 2027'), `typed, and then a trade pressed: both count (${pin(30).due}, ${pin(30).trade}, "${says(sheet.querySelector('.pin-field'))}")`);
  await open(); await type('12122027'); await press(sheet.querySelector('textarea')); await T.wait(150); ok(at() === sheet.querySelector('textarea') && says(sheet.querySelector('.pin-field')).includes('12 Dec 2027'), `and the box says the new day when one goes on in the note (${says(sheet.querySelector('.pin-field'))})`);
  await open(); clearOf('a pin', sheet.querySelector('.box-foot'));
  { const p = pins().find(m => (m.photos || []).length), n = p.photos.length; clear(); app.select(p.id); await app.pins.open(p); await T.wait(150); button('Remove').focus(); await hand.key('Enter'); await T.wait(100);
    ok(((app.getMarkup(p.id).photos) || []).length === n - 1 && app.ui.boxOpen() && sheet.contains(at()), `a photo is taken off a pin: the cursor stays in the box (${name()})`); app.undo(); }
  if (app.look.pc) {
    let shown = 0; const real = HTMLInputElement.prototype.showPicker; HTMLInputElement.prototype.showPicker = () => { shown++; }; await open(); await hand.key('Enter'); HTMLInputElement.prototype.showPicker = real; ok(shown === 1, 'Enter with nothing typed opens the calendar');
    // The calendar itself, as Chrome and the Windows program have it: the first thing after its days is Clear.
    await open(); ok(!!pin(30).due, `there is a day (${pin(30).due})`); await hand.click(day()); await T.wait(500); await hand.key('Tab'); await hand.key('Enter'); await T.wait(200); ok(pin(30).due === undefined && says(sheet.querySelector('.pin-field')).includes('No date'), `Clear in the calendar takes the day away (${pin(30).due}, ${says(sheet.querySelector('.pin-field'))})`); app.undo();
  }
  clear(); }

// ---- the small list with the days -----------------------------------------------------------------------------
{ const pop = $('pop'); app.defects.open(); await T.wait(250); button('Tick several').click(); await T.wait(80); const rows = () => [...sheet.querySelectorAll('.df-row')]; const two = rows().slice(0, 2).map(b => b.dataset.pin); rows()[0].click(); rows()[1].click(); await T.wait(80);
  const due = () => [...sheet.querySelectorAll('button')].find(b => seen(b) && b.textContent.trim() === 'Due'), field = () => pop.querySelector('input[type=date]');
  await hand.key('Shift+Tab'); await press(due()); await T.wait(100); ok(pop.contains(at()), `Due of two that are ticked: the cursor is in the list that comes up (${name()})`);
  field().focus(); await type('05052029'); await hand.key('Enter'); await T.wait(150);
  ok(two.every(id => app.getMarkup(id).due === '2029-05-05') && pop.hidden && at() === due(), `the day typed there is for both, and Due has the cursor again (${name()})`);
  await hand.key('Enter'); await T.wait(100); ok(!pop.hidden && at() === field(), `opened once more, a day out of the calendar is what is chosen now: the cursor is on it (${name()})`);
  await hand.key('Esc'); await T.wait(50); ok(pop.hidden && at() === due(), `Esc closes the list only (${name()})`); clearOf('defects that are ticked', sheet.querySelector('.df-foot')); clear(); }

// ---- what can be pressed can be seen ------------------------------------------------------------------------------
{ app.defects.open(); await T.wait(250); const lum = c => { const v = c.map(x => x / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const ground = e => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] === 255) return c.slice(0, 3); } return [255, 255, 255]; };
  const b = sheet.querySelector('.df-fix:not([aria-pressed="true"])'), a = lum(rgb(getComputedStyle(b).color).slice(0, 3)), g = lum(ground(b)), c = (Math.max(a, g) + 0.05) / (Math.min(a, g) + 0.05);
  ok(c >= 3, `the tick that says a defect is fixed is 3 to 1 against its ground (${c.toFixed(2)})`);
  const mark = st => { const r = sheet.querySelector(`.df-row[data-pin="${pins().find(m => m.status === st).id}"] .df-n`); return getComputedStyle(r, '::after').content; }, no = mark('rejected');
  ok(/\u00d7/.test(no) && !/\u00d7/.test(mark('fixed')), `one that was not accepted has a cross beside its number, and not only another colour (${no})`);
  // The browser does not go into the high contrast of Windows for a script here: that there is a rule for what is on there, and that it is about these buttons, can be seen.
  const all = [...document.styleSheets].flatMap(f => { const r = [...f.cssRules]; return r.concat(r.filter(x => x.styleSheet).flatMap(x => [...x.styleSheet.cssRules])); }), high = all.filter(r => r.media && /forced-colors: active/.test(r.media.mediaText)).flatMap(r => [...r.cssRules]), on = sheet.querySelector('button[aria-pressed="true"]');
  ok(on && high.some(r => on.matches(r.selectorText) && /highlight/i.test(r.style.background || r.style.backgroundColor)), `in high contrast what is on is told apart (${on && says(on)})`); clear(); }

// ---- the lists for the trades ------------------------------------------------------------------------------------
{ const m = pins().find(p => p.trade); m.trade = undefined; app.changed(); app.defects.open(); await T.wait(250); await hand.key('Shift+Tab'); await press(button('Lists for the trades')); await until(() => [...sheet.querySelectorAll('button')].some(b => /^Make \d/.test(b.textContent)));
  const show = [...sheet.querySelectorAll('.send-none button')][0]; ok(show && /without a trade/.test(says(show)), `Show them says what (${show && says(show)})`);
  const firm = () => [...sheet.querySelectorAll('.send-firm')][1], f = firm(), of = says(f).split(':')[0]; await press(f); await T.wait(80); const field = at(); await hand.key('Enter'); await T.wait(80);
  ok(field.matches('input') && at() === firm(), `Enter in the field for a firm closes it, and the cursor is back on what opened it, that of ${of} (${name(field)}, then ${name()})`);
  const job = () => sheet.querySelector('[data-key="job"]'); await press(job()); await T.wait(80); await press(button('Done')); await T.wait(80); ok(at() === job(), `the same with the site and the number (${name()})`);
  await press([...sheet.querySelectorAll('button')].find(b => /^Make \d/.test(b.textContent))); await until(() => button('Stop')); ok(sheet.contains(at()), `while they are made the box has the cursor (${name()})`);
  await press(button('Stop')); await until(() => [...sheet.querySelectorAll('button')].some(b => /^Make \d/.test(b.textContent))); await T.wait(100); ok(sheet.contains(at()), `stopped, it still has it (${name()})`);
  await hand.key('Esc'); await T.wait(80); clear(); }

// ---- a panel from the menus ------------------------------------------------------------------------------------
if (app.look.pc) {
  const menu = $('menu'), row = () => [...menu.querySelectorAll('[role^="menuitem"], button')].find(b => seen(b) && b.textContent.trim().startsWith('Defects')), clearAll = clear;
  const byKeys = async () => { await hand.key('F10'); await hand.key('Down'); for (let i = 0; i < 8 && !row(); i++) await hand.key('Right'); const r = row(); for (let i = 0; i < 40 && at() !== r; i++) await hand.key('Down'); await hand.key('Enter'); await T.wait(250); };
  clearAll(); await byKeys(); ok(app.ui.panel === 'defects' && sheet.contains(at()), `Defects chosen in the menu with the keys: the cursor is in the panel (${name()})`);
  const first = await walk(3); ok(at() !== document.body && sheet.contains(at()) && !app.picked().length, `Tab goes on in it (${first.join(', ')})`);
  await hand.key('Esc'); ok(at() === document.body && app.ui.panel === 'defects', `Esc goes back to the drawing and leaves the panel there (${name()})`);
  await hand.key('Tab'); ok(app.picked().length === 1, 'where Tab picks the next markup, as it always did'); await hand.key('Esc'); ok(!app.picked().length && app.ui.panel === 'defects', 'and Esc puts that down');
  clearAll(); await hand.key('F10'); await hand.key('Down'); for (let i = 0; i < 8 && !row(); i++) await hand.key('Right'); await hand.click(row()); await T.wait(250); ok(app.ui.panel === 'defects' && !sheet.contains(at()), `chosen with the mouse the panel takes nothing (${name()})`);
  clearAll();
}

// ---- replies: whose is it, and which one -----------------------------------------------------------------------------
{ await openPdf('answered.pdf', await bytesOf('/tests/revu-reply.pdf')); clear(); app.me.set({ name: 'Viewer, R' }); await app.ui.togglePanel('replies'); await until(() => $('rp-yes'));
  const yes = $('rp-yes'), no = $('rp-no'); ok(yes && /^Yes, I am ./.test(says(yes)) && /^No, I am not ./.test(says(no)), `Yes and No say to what (${yes && says(yes)}; ${no && says(no)})`);
  app.me.set({ name: 'M. Tester' }); await T.wait(150); const rows = [...sheet.querySelectorAll('.rows')].find(seen), cut = [...rows.querySelectorAll('button')].filter(b => { b.focus(); return !whole(b, rows); });
  ok(rows.children.length && !cut.length, `the ring is whole on every row of the list${cut.length ? `: not on ${cut.map(says).map(t => t.slice(0, 20)).join(', ')}` : ''}`);
  // A row opens what it stands for, and the row goes with that.
  const row = () => [...sheet.querySelectorAll('.rp-row')].find(seen); await press(row()); await until(() => $('rp-text')); await T.wait(300); const one = app.picked()[0]; let k = 0; while (at() !== $('rp-text') && k < 12) { await hand.key('Tab'); k++; }
  ok(at() === $('rp-text') && app.picked()[0] === one, `a row is opened with Enter: Tab leads to the box to answer in, and not to the next markup (${k} times, ${name()})`); app.select(null); at().blur(); await T.wait(150);
  // Two replies of one's own: whose, and which one, is Change for?
  const m = app.markups.find(x => app.replies.count(x) > 1); app.select(m.id); await until(() => $('rp-text')); app.replies.say(m, 'One'); app.replies.say(app.getMarkup(m.id), 'Two'); await until(() => sheet.querySelectorAll('[aria-label="Change this reply"]').length > 1);
  const of = [...sheet.querySelectorAll('[aria-label="Change this reply"]')].map(b => b.closest('[role="group"]')).map(g => g && g.getAttribute('aria-label')); ok(of.length > 1 && of.every(t => /^M\. Tester, /.test(t || '')), `Change and Delete stand in a group that says whose reply it is, and from when (${of.join('; ')})`); app.undo(); app.undo(); app.select(null); app.select(m.id); await until(() => $('rp-text')); await T.wait(150);
  const dels = () => [...sheet.querySelectorAll('[aria-label="Delete this reply"]')].filter(seen), had = dels().length; app.replies.say(app.getMarkup(m.id), 'Three'); await until(() => dels().length === had + 1); await press(dels().at(-1)); await until(() => dels().length === had); await T.wait(120);
  ok(sheet.contains(at()) && app.picked()[0].id === m.id, `a reply is deleted with the keys: the cursor stays in the panel (${name()})`); clear();
  // One that is locked in Revu cannot be picked: the panel alone shows it.
  const L = app.PDFLib, N = L.PDFName, X = L.PDFString, d = await L.PDFDocument.load(await bytesOf('/tests/revu-reply.pdf')), day = X.of("D:20261220120000+11'00'");
  for (const p of d.getPages()) { const a = p.node.Annots(); for (let i = 0; a && i < a.size(); i++) { const nm = a.lookup(i, L.PDFDict).get(N.of('NM')); if (nm && nm.decodeText && nm.decodeText() === 'SQUARELOCKEDXXXX') { p.node.addAnnot(d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Text', Name: 'Note', F: 30, IRT: a.get(i), T: X.of('A. Colleague'), Contents: X.of('Keep it'), Subj: X.of('Re: Markup'), CreationDate: day, M: day, NM: X.of('MORE1'), Rect: [10, 10, 28, 30], P: p.ref }))); break; } } }
  await openPdf('locked.pdf', await d.save({ useObjectStreams: false })); clear(); await app.ui.togglePanel('replies'); await until(() => $('rp-tab-all')); await press($('rp-tab-all')); const lock = () => [...sheet.querySelectorAll('.rp-row')].find(b => b.querySelector('.rp-lock')); await until(lock);
  await press(lock()); await until(() => $('rp-all')); await T.wait(200); const got = name(), here = sheet.contains(at()); let n = 0; while (at() !== $('rp-all') && n < 4) { await hand.key('Tab'); n++; }
  ok(here && at() === $('rp-all') && !app.picked().length, `a locked one is opened with Enter: the cursor is in the panel, and Tab leads to Back (${got}, ${n} times, ${name()})`);
  await hand.key('Enter'); await until(lock); await T.wait(80); ok(sheet.contains(at()), `Back: it is in the panel still (${name()})`); clear(); }

// ---- the count ---------------------------------------------------------------------------------------------------
{ await openPdf('E101 Symbols.pdf', await bytesOf('/tests/test-symbols.pdf')); clear(); const p = (await (await fetch('/tests/test-symbols.json')).json()).E101.D1[7], root = document.querySelector('.alike') || sheet;
  app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 400 - p[0] * 1.6, ty: 300 - p[1] * 1.6 }, { settle: true }); await T.wait(100); T.tap(p[0] + 2.8, p[1]); await until(() => app.alike.showing); await T.wait(300);
  const box = document.querySelector('.alike'), more = box.querySelector('summary');
  if (seen(more)) { await hand.key('Shift+Tab'); more.focus(); await hand.key('Tab'); ok(at() !== more && at() !== document.body && !app.picked().length, `Tab leaves the line that folds out (${name()})`); }
  clearOf('a count', box.querySelector('.al-end'));
  await press([...box.querySelectorAll('.al-end button')].find(b => /^Check/.test(b.textContent))); await until(() => button('Skip', box)); await T.wait(200); ok(at() !== document.body && at().contains(button('Skip', box)) && !at().contains(app.el.stage), `"Check" has gone with its press: the cursor is where the question stands (${name()})`);
  const on = await walk(8), named = ['No', 'Yes', 'Skip', 'Done']; ok(named.every(n => on.some(s => s.includes(`"${n}`))), `and Tab reaches every answer (${on.join(', ')})`);
  await hand.key('Esc'); await T.wait(150); ok(app.alike.showing && !button('Skip', box), 'Esc goes back to what was counted'); await hand.key('Esc'); await T.wait(100); await hand.key('Esc'); clear(); }

// ---- a set that is checked ------------------------------------------------------------------------------------------
{ const { makeSet, badSet } = await import('/tests/made-set.mjs'), bar = $('setbar'), read = async () => { await until(() => document.querySelector('.set-of') && !document.querySelector('.setcheck .work')); await T.wait(150); };
  await openPdf('Sample set.pdf', await makeSet(app.PDFLib, badSet())); clear(); app.setcheck.open(); await read(); const said = [], state = sheet.querySelector('.unseen[role="status"]');
  if (state) new MutationObserver(() => { if (state.textContent) said.push(state.textContent); }).observe(state, { childList: true, characterData: true, subtree: true });
  await hand.key('Tab'); let during = ''; const eye = new MutationObserver(() => { const stop = button('Stop'); if (!stop || during) return; during = name(); stop.focus(); }); eye.observe(sheet, { childList: true, subtree: true });          // it may be done in a moment
  await press(button('Read again')); await until(() => during); eye.disconnect(); ok(during && during !== 'nothing', `while the set is read again the box has the cursor (${during})`); await read(); ok(sheet.contains(at()), `and when it is done and Stop, which had it, has gone (${name()})`);
  ok(said.length === 1 && /\d/.test(said[0]), `what came of it is said, once (${said.join(' | ')})`);
  const table = sheet.querySelector('.set-table table'); if (table) ok(table.getAttribute('aria-label') === 'Sheets', 'the table of the sheets has a name');
  await press(button('Go to E202, page 6')); await until(() => !app.ui.boxOpen() && seen(bar)); await T.wait(700); ok(bar.contains(at()), `"Go to" with Enter: the cursor is in the bar on the sheet (${name()})`);
  const was = bar.textContent; await hand.key('Enter'); await T.wait(700); ok(bar.contains(at()) && bar.textContent !== was, `Enter again is the next one (${name()})`);
  if (app.look.phone) { const x = [...bar.querySelectorAll('button')].find(b => /^Close/.test(says(b))).getBoundingClientRect(), r = bar.getBoundingClientRect(); ok(r.right - x.right < 24, `the cross is in the corner of the bar (${Math.round(r.right - x.right)} from its edge)`); }
  await hand.key('Esc'); await T.wait(80); ok(!seen(bar), 'Esc closes the bar'); clear(); }

// ---- two sheets ---------------------------------------------------------------------------------------------------
if (!app.look.phone) {
  await openPdf('E101 Lighting.pdf', await bytesOf('/tests/test-split.pdf')); clear(); await hand.key('Ctrl+2'); await until(() => app.split.on && document.querySelectorAll('.half-name').length === 2); await T.wait(500);
  const heads = () => [...document.querySelectorAll('.half-head')], names = () => [...document.querySelectorAll('.half-name')]; await hand.key('Shift+Tab'); names()[0].focus(); await hand.key('Enter'); await until(() => app.ui.panel === 'sheets'); await T.wait(300);
  ok(sheet.contains(at()), `the sheet of a side is changed with the keys: the cursor goes into the list (${name()})`);
  const cut = heads().flatMap(h => [...h.querySelectorAll('button')].filter(seen).filter(b => { b.focus(); return !whole(b, h); }).map(says));
  ok(!cut.length, `the ring is whole on every button in the headings${cut.length ? `: ${cut.join(', ')}` : ''}`); clear(); await hand.key('Ctrl+Shift+2'); await until(() => !app.split.on); ok(!app.split.on, 'and Ctrl+Shift+2 is one sheet again');
  // The cursor is in a field of a panel: the keys are not the field's.
  await hand.key('Ctrl+F'); await until(() => sheet.contains(at()) && at().matches('input')); await hand.key('a'); const f = at(); await hand.key('Ctrl+2'); await until(() => app.split.on, 3000); await T.wait(500); const two = app.split.on, side = app.split.act; await hand.key('Ctrl+1'); await T.wait(500); const other = app.split.act; await hand.key('Ctrl+Shift+2'); await until(() => !app.split.on, 3000);
  ok(two && other !== side && !app.split.on && f.value === 'a', `from the field of Find as well: two sheets, the other side, one again (${two}, ${side} to ${other}, ${app.split.on}, "${f.value}")`); clear();
}
await fresh();
