// The new things of 0.8 on an iPad and an iPhone, with real fingers and the Pencil (tests/glass.js): two halves, the calendar of the device, the keyboard over a panel,
// controls a finger can hit, the device turned. On a PC only what holds there too is looked at.
//   node tests/drive.mjs tests/features/fingers.js [--phone | --ipad] [--size 820x1180] [--dark] [--timeout 240]
const { glass } = await import('/tests/glass.js'), { touch: tip, swipe, pen, keyboard, turn, tight } = glass({ T }), { hands } = await import('/tests/hands.js');
const { $, sheet, phone, touch, dark, until, same, seen, says, btn, tapOn, press, type } = hands({ app, T, hand, ok }), { today, addDays, dayText } = await import('/js/days.js');
const pad = touch && !phone, tag = `fingers-${phone ? 'phone' : pad ? 'ipad' : 'pc'}${dark ? '-dark' : ''}`, q = s => document.querySelector(s), all = (s, r = document) => [...r.querySelectorAll(s)];
const settled = async () => { await until(() => !q('.layer.loading') && app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working)); await T.wait(80); };
const least = touch ? 44 : 24, hits = async (root, what) => { const t = await tight(root, least); ok(!t.length, `${what}: every control is ${least} px and nothing lies over it${t.length ? `: ${t.join('; ')}` : ''}`); };
async function part(name, f) { try { await f(); } catch (e) { ok(false, `${name}: ${e.stack || e}`); } }

await part('Two halves', async () => {
  if (phone) return;
  await T.fresh('/tests/test-split.pdf', 'Example job.pdf'); await settled(); await app.goPage(4); await app.goPage(1); await settled();
  $('btn-split').click(); await settled(); await T.wait(250);
  await hits($('sheets'), 'the headings, with the divider between them');
  // The divider is still wider for a hand than it looks.
  { const r = $('split-bar').getBoundingClientRect(), tall = app.look.tall, [x, y] = [r.left + r.width / 2, r.top + r.height / 2], by = n => $('split-bar') === (tall ? document.elementFromPoint(x, r.top - n) : document.elementFromPoint(r.left - n, y)); ok(by(touch ? 15 : 7), 'the divider can be taken hold of beside itself');
    if (touch) { const before = app.el.stage.getBoundingClientRect(), dx = tall ? 0 : 90, dy = tall ? 90 : 0; await swipe(tall ? [x, r.top - 12] : [r.left - 12, y], tall ? [x + dx, r.top - 12 + dy] : [r.left - 12 + dx, y + dy]); await settled(); const now = app.el.stage.getBoundingClientRect(); ok(Math.abs(Math.abs(tall ? now.height - before.height : now.width - before.width) - 90) < 24, `and moved with a finger: ${Math.round(tall ? now.height - before.height : now.width - before.width)} px`); } }
  if (!touch) return;
  const there = (px, py) => { const r = $('other').getBoundingClientRect(), v = app.split.other.viewer.view; return [r.left + px * v.scale + v.tx, r.top + py * v.scale + v.ty]; }, hold = Element.prototype.setPointerCapture;
  // A drag that begins in the half beside goes on to #stage. Safari may go on sending it to where the finger went down: the tool must not wait for ever for its end.
  for (const [no, by] of [[false, 'finger'], [true, 'finger'], [false, 'pen'], [true, 'pen']]) {
    Element.prototype.setPointerCapture = no ? function () { /* nobody holds on to it */ } : hold;
    try {
      const heard = [], ear = e => heard.push(`${e.type.slice(7)} ${e.target.className || e.target.id} ${Math.round(e.clientX)},${Math.round(e.clientY)}`), T4 = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']; for (const t of T4) addEventListener(t, ear, true);
      app.setTool('rect'); const n = app.markups.length, half = app.split.act, a = there(400, 400), b = there(1300, 1000);
      if (by === 'pen') await pen.line(a, b); else await swipe(a, b);
      await T.wait(200); const m = app.markups[n], words = heard.join(' | '); for (const t of T4) removeEventListener(t, ear, true);
      ok(app.markups.length === n + 1 && m.page === app.doc.pageIndex && m.rect.w > 600 && !app.tools.busy && app.split.act !== half, `a box drawn with the ${by} in the half beside${no ? ', where the glass keeps the pointer' : ''}: ${JSON.stringify(m && m.rect)}${m ? '' : `, ${app.markups.length - n} more, side ${half} then ${app.split.act}, tool ${app.tool}, ${words}`}${app.tools.busy ? ', and the tool still waits' : ''}`);
    } finally { Element.prototype.setPointerCapture = hold; }
  }
  // The palm lies on one side and the Pencil writes on the other, both ways; what was handed on once is forgotten when it has ended.
  const inside = (e, i) => { const r = e.getBoundingClientRect(); return [r.left + 90 + 170 * i, r.top + 90 + 80 * i]; };
  for (let k = 0; k < 4; k++) {
    const beside = k % 2, made = [], ear = e => { if (!e.isTrusted) made.push(e.type.slice(7)); }, act = app.split.act, n = app.markups.length, pen1 = beside ? $('other') : app.el.stage, rest = inside(beside ? app.el.stage : $('other'), 0), at = JSON.stringify(app.split.other.viewer.view);
    app.setTool('pen'); addEventListener('pointermove', ear, true); await tip.down([[rest[0], rest[1] + 60]]); await T.wait(80); await pen.line(inside(pen1, 0), inside(pen1, 1)); await tip.move([[rest[0] + 30, rest[1] + 90]]); await tip.up(); await T.wait(450); removeEventListener('pointermove', ear, true);
    ok(app.markups.length === n + 1 && app.markups[n].type === 'pen' && (app.split.act !== act) === !!beside && !app.tools.busy && !made.length && (beside || at === JSON.stringify(app.split.other.viewer.view)), `the Pencil ${beside ? 'beside' : 'on the side in hand'}, the palm on the other: one line, nothing moved, nothing made up${made.length ? ` but ${made}` : ''}`);
  }
  // Turned while the two stand there: both are there still, and the same one is in hand.
  { const act = app.split.act, w = innerWidth, h = innerHeight; app.setTool('select'); await turn(h, w); await settled(); ok(app.split.on && app.split.act === act && app.look.tall === w > h && $('other').clientWidth > 300 && $('other').clientHeight > 300, 'turned: both sheets are there, one above the other or side by side'); await hits($('sheets'), 'the headings after turning'); await shot(`${tag}-turned-halves`); await turn(w, h); await settled(); }
  app.penSeen = false; app.split.end(); await settled();
});

await part('Turned while something is under way', async () => {
  if (!touch) return;
  const w = innerWidth, h = innerHeight, twice = async f => { await turn(h, w); await f('turned'); await turn(w, h); await f('and back'); };
  await T.fresh('/tests/defects.pdf', 'Defects.pdf'); await settled(); app.setTool('rect'); const n = app.markups.length;
  await tip.down([T.c(300, 300)]); await tip.move([T.c(700, 600)]); await turn(h, w); await tip.cancel(); await settled(); ok(app.markups.length === n && !app.tools.busy, 'a drag that turning puts an end to leaves nothing behind'); await turn(w, h); await settled();
  app.setTool('pin'); await hand.tap(...T.c(420, 420)); await until(() => !sheet.hidden && sheet.querySelector('.note-in'), 4000); const note = sheet.querySelector('.note-in'); type('Half typed', note); note.focus();
  await twice(async when => { ok(!sheet.hidden && sheet.querySelector('.note-in') === note && note.value === 'Half typed' && document.activeElement === note, `a note that is half typed, ${when}`); await hits(sheet, `the box of a pin, ${when}`); }); await press('Done');
  app.defects.lists(); await T.wait(250); const ticks = () => all('.send-one input[type=checkbox]', sheet).map(i => i.checked).join(); if (all('.send-one input[type=checkbox]', sheet).length) { all('.send-one input[type=checkbox]', sheet)[0].click(); const was = ticks(); await twice(async when => ok(ticks() === was, `the lists for the trades keep their ticks, ${when}`)); } app.ui.closeSheet(); await T.wait(60);
  await T.fresh('/tests/test-symbols.pdf', 'Symbols.pdf'); await settled(); const at = (await (await fetch('/tests/test-symbols.json')).json()).E101.D1[0]; app.alike.start(); await T.wait(150);
  app.viewer.setView({ scale: 1.4, tx: 150 - at[0] * 1.4, ty: 150 - at[1] * 1.4 }); await T.wait(100); await hand.tap(...T.c(at[0] + 1, at[1] + 1)); await until(() => app.alike.showing); const panel = () => q('.alike').closest('#alikepanel, .sheet-card'), found = app.alike.run.sum.counted; type('Lights', panel().querySelector('input'));
  if (Math.min(w, h) > 340) await twice(async when => { ok(app.alike.showing && app.alike.run.sum.counted === found && panel().querySelector('input').value === 'Lights', `the count, ${when}: ${found}`); await hits(panel(), `its panel, ${when}`); });
  // The window of an iPad made as narrow as a phone, and wide again (Split View): what was found and answered is still there, and so are words half typed.
  if (pad && h > 700) {
    await turn(500, h); ok(app.look.phone && app.alike.showing && app.alike.run.sum.counted === found && panel().id === 'alikepanel', 'the count in a narrow window'); await hits(panel(), 'its panel there');
    await turn(w, h); ok(!app.look.phone && app.alike.showing && !!app.alike.run && app.alike.run.sum.counted === found && panel().querySelector('input').value === 'Lights' && app.ui.panel === 'alike', `and wide again: ${app.alike.run ? app.alike.run.sum.counted : 'gone'}`);
  }
  if (app.alike.run) app.alike.close(); app.setTool('select'); await settled();
  if (pad && h > 700) {
    await T.fresh('/tests/revu-reply.pdf', 'Reply.pdf'); await settled(); app.me.set({ name: 'M. Tester' }); const m = app.markups[0]; await app.replies.open(m); await until(() => $('rp-text')); type('Half an answer', $('rp-text')); await turn(500, h); await turn(w, h); await app.replies.open(m); await until(() => $('rp-text')); ok($('rp-text').value === 'Half an answer', 'a reply half typed, after a narrow window'); type('', $('rp-text')); app.ui.closeSheet();
  }
});

await part('The bar of a pin on a phone', async () => {
  if (!phone) return;
  await T.fresh('/tests/defects.pdf', 'Defects.pdf'); await settled(); app.setTool('pin'); await hand.tap(...T.c(420, 420)); await until(() => !sheet.hidden && sheet.querySelector('.note-in'), 4000); type('A door', sheet.querySelector('.note-in')); await press('Done');
  app.setTool('select'); app.select(app.markups.at(-1).id); await T.wait(150); const bar = $('props'), row = () => [...bar.children].filter(e => !e.classList.contains('rest') && e.getClientRects().length), out = row().filter(e => e.getBoundingClientRect().right > innerWidth), more = bar.querySelector('.more-options');
  ok(!out.length, `all of it stands in the bar${out.length ? `, but ${out.map(e => `${e.getAttribute('aria-label')} ${Math.round(e.getBoundingClientRect().right)}`)}` : ''}`); await shot(`${tag}-pin-bar-${innerWidth}`);
  await hand.tap(more); await T.wait(150); const reply = btn('Reply', bar); ok(more.getAttribute('aria-expanded') === 'true' && !!reply && reply.getClientRects().length > 0, 'Reply is there, in the row or behind More options'); await hits(bar, 'the bar with More options open'); await shot(`${tag}-pin-more-${innerWidth}`); app.select(null);
  // The longest words a pin has, of a colleague's and of several: the way to the trade and the date is whole at every width.
  const w = innerWidth, h = innerHeight, first = app.markups.at(-1); Object.assign(first, { status: 'rejected', n: 121, by: 'A. Colleague' }); app.markups.push({ ...first, id: 'second', n: 22, p: { x: first.p.x + 200, y: first.p.y } }); app.changed(); await T.wait(100);
  for (const wide of [390, 360, 320]) { await turn(wide, h); for (const [what, ids] of [['one that is not accepted', [first.id]], ['two of them', [first.id, 'second']]]) { app.select(null); app.selectMany(ids); await T.wait(150); const b = bar.querySelector('.more-options'), r = b.getBoundingClientRect(); ok(innerWidth === wide && r.width > 43.5 && r.right <= wide && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && bar.querySelector('[data-key="status"]').textContent.includes('Not accepted'), `${what} at ${wide}: More options ends at ${Math.round(r.right)}`); if (wide !== 390) await shot(`${tag}-rejected-${ids.length}-${wide}`); } }
  app.select(null); await turn(w, h);
});

await part('The boxes of the defects', async () => {
  if (!touch) return;
  const { put } = await import('/tests/defects-set.js'); await T.fresh('/tests/defects.pdf', 'Defects.pdf'); await settled(); await put(app, { photos: false }); await T.wait(100);
  app.defects.open(); await T.wait(200); await hits(sheet, 'the panel of the defects'); await shot(`${tag}-defects-${innerWidth}`); app.defects.lists(); await T.wait(250); await hits(sheet, 'the lists for the trades'); app.ui.closeSheet();
});

await part('The calendar of the iPad', async () => {
  await T.fresh('/tests/defects.pdf', 'Defects.pdf'); await settled(); Object.assign(app.prefs.tools.pin, { trade: '', due: null });
  app.setTool('pin'); const [x, y] = T.c(420, 420); await (touch ? hand.tap(x, y) : hand.click(x, y)); await until(() => !sheet.hidden && sheet.querySelector('.chip-date input'), 4000);
  const pin = () => app.markups.find(m => m.type === 'pin'), cal = () => sheet.querySelector('.chip-date input'), says1 = () => sheet.querySelector('.chip-date .chip').textContent;
  // What Safari does: an empty field that is opened says today at once; Reset empties it, and the calendar stays; put away, the field lets go.
  const sets = v => { cal().value = v; for (const t of ['input', 'change']) cal().dispatchEvent(new Event(t, { bubbles: true })); };
  if (!touch) { sets(addDays(today(), 3)); cal().focus(); await hand.key('Backspace'); sets(''); await T.wait(60); same(pin().due, addDays(today(), 3), 'on a PC an emptied field, as it is while a day is typed, is no answer'); return press('Done'); }
  sets(today()); same(pin().due, today(), 'the calendar opens on today'); sets(''); await T.wait(60); same([pin().due, says1()], [undefined, 'Pick a date'], 'Reset takes the day away'); cal().dispatchEvent(new Event('blur')); await T.wait(60); same([pin().due, says1()], [undefined, 'Pick a date'], 'also when the calendar is put away');
  const day = addDays(today(), 40); sets(day); cal().dispatchEvent(new Event('blur')); await T.wait(60); same(pin().due, day, 'a day that is picked stands'); sets(''); cal().dispatchEvent(new Event('blur')); await T.wait(60);
  ok(pin().due === undefined && says1() === 'Pick a date' && says(sheet).includes('Due No date'), `Reset on a pin that had a day: ${pin().due}, ${says1()}`); await press('Done'); same(pin().due, undefined, 'and it stays so');
});

await part('The keyboard on the glass', async () => {
  if (!touch) return;
  // It lies over the page and the window keeps its size: what one types in, and the button that goes with it, come above it by themselves. On a phone that lies there is room for the field.
  const lies = innerWidth > innerHeight, up = phone ? (lies ? 210 : 336) : lies ? 420 : 340, room = innerHeight - up, inView = e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= room + 0.5 && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }, at = e => { const r = e.getBoundingClientRect(); return `${Math.round(r.top)} to ${Math.round(r.bottom)}`; };
  const both = async (what, field, button) => {
    field.scrollIntoView({ block: 'nearest' }); await hand.tap(field); await keyboard(up); await T.wait(100);
    ok(document.activeElement === field && inView(field) && (!button || (phone && lies) || inView(button)), `${what}: ${at(field)}${button ? `, its button ${at(button)}` : ''}, of ${room}`);
    await shot(`${tag}-keyboard-${what.toLowerCase().replace(/\W+/g, '-')}`);
  }, down = async () => { await keyboard(0); document.activeElement.blur(); await T.wait(60); };
  await T.fresh('/tests/revu-reply.pdf', 'Reply.pdf'); await settled(); app.me.set({ name: 'M. Tester' });
  const m = app.markups.find(x => (x.talk || []).length || (x.src && x.src.talk)) || app.markups[0]; await app.replies.open(m); await until(() => $('rp-text')); await T.wait(250); const before = sheet.getBoundingClientRect().height;
  await both('A reply', $('rp-text'), btn('Reply')); type('Agreed.\n'.repeat(9), $('rp-text')); await T.wait(60); ok(inView($('rp-text')) && ((phone && lies) || inView(btn('Reply'))), `also with many lines: ${at($('rp-text'))}, its button ${at(btn('Reply'))}, of ${room}`);
  await down(); ok(!sheet.classList.contains('keyboard') && sheet.getBoundingClientRect().height === before, 'with the keyboard away the panel is as it was'); await app.replies.open(m); await both('The panel opened again', $('rp-text'), btn('Reply')); await down(); type('', $('rp-text')); app.ui.closeSheet(); await T.wait(60);
  await T.fresh('/tests/test-set.pdf', 'Set.pdf'); await settled(); app.reviewStamp.open(); await T.wait(200); await press('Change the stamp'); await T.wait(150);
  await both('What a stamp says', $('rs-title')); await down(); await both('Words under a stamp', $('rs-note')); await down(); app.ui.closeSheet(); await T.wait(60);
  const { put } = await import('/tests/defects-set.js'); await T.fresh('/tests/defects.pdf', 'Defects.pdf'); await settled(); await put(app, { photos: false, firms: null, job: null, me: null }); app.prefs.me = null; app.prefs.author = ''; await T.wait(100); app.defects.lists(); await T.wait(250); await hits(sheet, 'the lists, with nothing known of the firms or the site');
  const row = sheet.querySelectorAll('.send-firm'); row[row.length - 1].scrollIntoView({ block: 'center' }); await hand.tap(row[row.length - 1]); await T.wait(150); await both('The firm of a trade', $('firm-firm')); await down(); await both('Its phone', $('firm-phone')); await down();
  const change = sheet.querySelector('.send-job button'); change.scrollIntoView({ block: 'center' }); await hand.tap(change); await T.wait(150); await both('The site', $('send-site')); await down(); await both('The job number', $('send-number')); await down();
  const own = [...sheet.querySelectorAll('.me-fields input')]; await both('Your phone, asked with the lists', own.at(-1)); await down(); app.ui.closeSheet(); await T.wait(60);
  app.setTool('pin'); await hand.tap(...T.c(420, 420)); await until(() => !sheet.hidden && sheet.querySelector('.note-in'), 4000); await both('The note of a pin', sheet.querySelector('.note-in'), btn('Done')); await down();
  const more = btn('Other'); more.scrollIntoView({ block: 'center' }); await hand.tap(more); await T.wait(100); await both('A trade of one\u2019s own', sheet.querySelector('.chip-in'), btn('Add')); await down(); app.ui.closeSheet(); app.setTool('select'); await T.wait(60);
  delete app.prefs.me; app.prefs.author = ''; app.me.ask({ firm: true }); await T.wait(150); const f = [...sheet.querySelectorAll('input')]; await both('Your firm', f.at(-1), innerWidth > 330 ? btn('Done') : null); await down(); app.ui.closeSheet();
});
return window.__errs;
