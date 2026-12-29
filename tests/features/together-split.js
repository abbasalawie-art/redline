// Two sheets of one drawing side by side, and what is new in 0.8 on both of them: a count on all sheets while they are up and change over, stamps on every
// sheet, a legend that says what is open, pins that are faint, the check of a set. The drawing is that of tests/together-set.js. With two drawings:
// together-split-two.js.
//   node tests/drive.mjs tests/features/together-split.js [--size 1680x950 | --size 1180x820 | --ipad] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, until, same, says, touch } = hands({ app, T, hand, ok }), { together } = await import('/tests/together-set.js'), { makeSet, badSet } = await import('/tests/made-set.mjs'), { halves } = await import('/tests/halves.js');
const { ready, go, rich, count, stamps, facts } = together({ app, T, until }), { split } = app, night = matchMedia('(prefers-color-scheme: dark)').matches, tag = `split-${app.look.name}${innerWidth > 1500 ? '' : '-mid'}${night ? '-dark' : ''}`;
if (app.look.phone) { await split.beside({}); ok(!split.on, 'the phone has one sheet'); return; }
const { part, calm, to, over, take, drawn, faint, whole, key, begin } = halves({ app, T, hand, ok, log, until, touch }), truth = await (await fetch('/tests/test-symbols.json')).json();
const sums = () => app.markups.filter(m => m.type === 'count').map(m => `${app.sheets.label(m.page).number} ${m.label} ${m.pts.length} open ${((m.alike || {}).open || []).length} not ${((m.alike || {}).missed || []).length}`).sort();

await part('A count on all sheets, with two of them up', async () => {
  await rich(); app.markups = app.markups.filter(m => m.type !== 'count'); app.changed(); await go(0); await count(truth.E101.D1[7]); const ONE = sums(); app.undo(); await T.wait(60); same(sums(), [], 'as it is with one sheet, and taken back');
  await split.beside({ page: 1 }); await calm(); await take(0); same(app.views.map(v => v.page), [0, 1], 'E101 beside E102'); await begin(truth.E101.D1[7]);
  // While the sheets are gone through one after the other the other half is taken and turned, and back.
  const { pdf } = app.doc, real = pdf.getPage, seen = []; pdf.getPage = async function (n) { seen.push(n); await T.wait(app.alike.run && app.alike.run.busy ? 120 : 0); return real.call(pdf, n); };
  key('all').click(); await until(() => app.alike.run.busy > 1); ok(await take(1), 'the other sheet is taken while the count is under way'); ok(app.alike.run && app.alike.run.busy > 0 && app.work.on, `the count goes on (at sheet ${app.alike.run && app.alike.run.busy})`); await app.goPage(4); await calm(); await take(0);
  await until(() => app.alike.run.all && !app.alike.run.busy); delete pdf.getPage; await calm(); same(app.views.map(v => v.page), [0, 4], 'each half shows the sheet that was asked for');
  const marks = () => [...$('alike').querySelectorAll('.al')].length, n0 = marks(); await take(1); const items = [...app.alike.run.items.values()].filter(e => e.page === 4 && e.line.state !== 'other').length; ok(n0 >= 24 && marks() === items && items >= 40, `the marks are on the sheet in hand: ${n0} on E101, ${marks()} on E105`); await shot(`${tag}-count`); await take(0);
  key('make').click(); await until(() => !app.alike.showing); app.setTool('select'); await calm(); same(sums(), ONE, 'the same number on every sheet as with one'); ok(whole(0) && whole(1), 'and the ticks are drawn on both');
  app.undo(); await T.wait(80); ok(!app.markups.some(m => m.type === 'count') && whole(0) && whole(1), 'Undo: gone from both'); app.redo(); await T.wait(80); ok(whole(0) && whole(1) && same(sums(), ONE, 'and there again'), 'on both');
});

await part('Check: from place to place, and the other half', async () => {
  const c = app.markups.find(m => m.type === 'count' && m.page === 0), left = c.alike.open.length, view = v => { const { tx, ty, scale } = v.viewer.view; return [tx, ty, scale].map(n => Math.round(n * 10) / 10).join(); }; await take(0); await go(0); app.select(c.id); app.viewer.fit(); await T.wait(300); await calm();
  const at0 = view(app.views[0]), at1 = view(app.views[1]), page1 = app.views[1].page, list = () => app.getMarkup(c.id).alike.open.length, press = async (...ks) => { const b = ks.map(key).find(Boolean); if (!b) throw new Error(`none of ${ks}: ${$('sheet').innerText.slice(0, 200)}`); b.click(); await T.wait(350); await calm(); };
  app.alike.resume(c); await until(() => app.alike.walk); await calm(); const now1 = view(app.views[1]);          // the panel takes some of the room from both
  await press('yes', 'two'); same([view(app.views[1]), app.views[1].page, list()], [now1, page1, left - 1], 'one is looked at in the half in hand, the other stays as it is'); ok(whole(0) && whole(1), 'the tick is drawn');
  // The other half is taken in the middle of it, to look at something there. It goes on, and the next answer takes the half where the places are looked at.
  await take(1); ok(!!app.alike.walk && app.alike.showing, 'the other half in hand: it goes on'); await press('yes', 'two'); same([split.act, view(app.views[1]), app.views[1].page, list()], [0, now1, page1, left - 2], 'answered from there: the next place comes up where the last one was, and what was looked at beside it stays'); ok(whole(0) && whole(1), 'both are as they should be');
  await take(1); await press('done'); same([split.act, app.views.map(v => v.page), view(app.views[0]), view(app.views[1]), list()], [0, [0, page1], at0, at1, left - 2], 'Done: both halves show what they showed before'); app.undo(); await T.wait(60); same(list(), left, 'one step of Undo for all of it');
  // Two sheets are made while it goes on, and the half it was begun in is closed.
  split.end(); await calm(); app.select(c.id); app.alike.resume(c); await until(() => app.alike.walk); await calm(); await split.beside({ page: 5 }); await calm(); ok(!!app.alike.walk, 'a second sheet beside it: it goes on'); split.close(0); await calm(); await press('skip'); ok(!!app.alike.walk && !split.on && app.doc.pageIndex === c.alike.open[1].page, 'its half closed: it goes on in the one that is left'); await press('done'); same(app.doc.pageIndex, c.alike.open[1].page, 'and there it stays'); await go(0); await split.beside({ page: 4 }); await calm(); await take(0);
});

await part('A press beside the paper', async () => {
  // It takes the other half in hand, and that is all it does: the sheet ends above it.
  await take(0); await go(0); app.markups = app.markups.filter(m => m.type !== 'count'); app.changed(); await begin(truth.E101.D1[7]); key('all').click(); await until(() => app.alike.run.all && !app.alike.run.busy); await take(1); app.viewer.fit(); await T.wait(300); await calm(); await take(0); const n = () => [...app.alike.run.sheets].map(([, k]) => (k.hand || []).length).reduce((a, b) => a + b, 0); await over(); same([split.act, n()], [1, 0], 'a press beside the sheet adds no mark at its edge');
  const r = app.el.stage.getBoundingClientRect(); await (touch ? hand.tap(r.left + r.width / 2, r.bottom - 30) : hand.click(r.left + r.width / 2, r.bottom - 30)); await T.wait(120); same(n(), 0, 'nor another one there'); key('make').click(); await until(() => !app.alike.showing); app.setTool('select'); await calm();
});

await part('A legend on one sheet, what is open beside it', async () => {
  await take(0); await go(0); app.select(null); await app.legend.add(); await calm(); const l = app.markups.find(m => m.type === 'legend'), text = i => { const g = app.views[i].el.marks.querySelector(`[data-id="${l.id}"]`); return g ? g.textContent : ''; }, D1 = () => app.markups.find(m => m.type === 'count' && m.page === 0), mine = () => D1().alike.open.filter(o => (o.page ?? 0) === 0).length, n = mine();
  ok(n > 1 && text(0).includes(`D1: ${n} not checked`), `the legend says what is open on its sheet: ${text(0)}`); const before = text(0); log(`all open: ${D1().alike.open.length}, on this sheet ${n}`);
  await take(1); await go(1); app.alike.resume(D1()); await until(() => app.alike.walk); await calm(); while (app.alike.walk.list[app.alike.walk.i].page !== 0) { key('skip').click(); await T.wait(60); } await calm(); const beside = app.views[0].page; key('no').click(); await T.wait(300); await calm(); app.alike.close(); await T.wait(200);
  same([mine(), beside], [n - 1, 0], 'one place is answered from the other half'); ok(text(0).includes(`${n - 1} not checked`) && whole(0) && whole(1), `the legend beside it says so at once: ${text(0)}`); await shot(`${tag}-legend`); app.undo(); await T.wait(250); same(text(0), before, 'and with Undo what it said before'); app.undo(); await T.wait(100); ok(!app.markups.includes(l) && whole(0) && whole(1), 'the legend taken back');
});

await part('Stamps on every sheet, with two of them up', async () => {
  await to(0); await go(0); await to(1); await go(8); app.markups = app.markups.filter(m => !m.rs); app.changed(); await T.wait(100); const n = app.markups.length; await stamps('FOR INFORMATION ONLY'); await calm();
  const stamp = i => app.markups.find(m => m.rs && m.page === app.views[i].page), there = i => !!stamp(i) && drawn(i).includes(stamp(i).id) && !!app.views[i].el.marks.querySelector(`[data-id="${stamp(i).id}"] path`); same([app.markups.length - n, there(0), there(1)], [9, true, true], 'it is drawn on both at once'); await shot(`${tag}-stamps`);
  // Its words, then off, and back.
  app.reviewStamp.reword(stamp(1)); await until(() => $('rs-title')); $('rs-title').value = 'NOT REVIEWED'; $('rs-title').dispatchEvent(new Event('input')); [...$('sheet').querySelectorAll('button')].find(b => b.textContent.trim() === 'Save on all 9 sheets').click(); await until(() => app.markups.filter(m => m.rs && m.rs.title === 'NOT REVIEWED').length === 9); await T.wait(200);
  const same2 = i => { const g = app.views[i].el.marks.querySelector(`[data-id="${stamp(i).id}"]`); return g ? g.innerHTML.length : 0; }; ok(there(0) && there(1) && Math.abs(same2(0) - same2(1)) < 400, `other words on all of them: on both sheets (${same2(0)} and ${same2(1)})`);
  app.select(stamp(1).id); await T.wait(80); [...document.querySelectorAll('#props button')].find(b => /^On 9 sheets$/.test((b.getAttribute('aria-label') || b.textContent).trim())).click(); await until(() => /Take off all 9 sheets/.test(says())); [...$('sheet').querySelectorAll('button')].find(b => b.textContent.trim() === 'Take off all 9 sheets').click(); await until(() => !app.markups.some(m => m.rs)); await T.wait(80);
  ok(whole(0) && whole(1), 'taken off: gone from both'); app.undo(); await T.wait(80); ok(there(0) && there(1), 'Undo: on both again'); app.undo(); await T.wait(80); ok(stamp(0).rs.title === 'FOR INFORMATION ONLY' && there(0) && there(1), 'with the words from before'); app.undo(); await T.wait(80); ok(!app.markups.some(m => m.rs) && whole(0) && whole(1), 'and off again');
  // The same sheet twice: all that is done to it is seen on both.
  await go(0); await stamps(); await calm(); same([app.views.map(v => v.page), there(0), there(1)], [[0, 0], true, true], 'the same sheet on both sides'); app.undo(); await T.wait(80);
});

await part('Only some of the pins', async () => {
  await to(0); await go(0); await to(1); await go(1); app.defects.show({ show: 'late' }); await T.wait(100); const chip = () => ($('pinchip').hidden ? '' : $('pinchip').innerText.trim());
  same([chip(), faint(0), faint(1)], ['Overdue: 1 of 3', [], ['PIN2AAAAAAAAAAAA']], 'the pin on E102 is faint, the overdue one on E101 is not'); app.defects.show({ trade: 'Fire', show: 'all' }); await T.wait(100); same([faint(0), faint(1)], [['PIN1AAAAAAAAAAAA'], []], 'another choice, taken in the right half: it shows in the left one');
  await go(8); same([faint(0), faint(1)], [['PIN1AAAAAAAAAAAA'], ['PIN3AAAAAAAAAAAA']], 'a sheet turned to: both are faint'); await shot(`${tag}-faint`); await to(0); same([!!chip(), faint(0), faint(1)], [true, ['PIN1AAAAAAAAAAAA'], ['PIN3AAAAAAAAAAAA']], 'the other half in hand, the same drawing: it holds'); 
  $('pinchip').querySelector('button').click(); await T.wait(100); same([chip(), faint(0), faint(1)], ['', [], []], 'all pins again: on both');
});

await part('The check of a set', async () => {
  split.end(); await app.openBytes('Set.pdf', await makeSet(app.PDFLib, badSet())); await until(() => app.doc.name === 'Set.pdf'); await ready(); await split.beside({ page: 5 }); await calm(); await to(0); const bar = () => { const e = $('setbar'); return !e.hidden && e.getClientRects().length > 0 && app.el.stage.contains(e); };
  app.setcheck.open(); await until(() => app.setcheck.now && !app.work.on); await T.wait(100); const { check } = app.setcheck.now, flag = check.flags.find(f => f.sheets.length > 1) || check.flags.find(f => f.sheets.length), row = i => app.setcheck.now.rows[i].page;
  await app.setcheck.go(flag.sheets[0], flag); await calm(); same([app.views.map(v => v.page), bar()], [[row(flag.sheets[0]), 5], true], 'the sheet comes up in the half in hand, the other stays, and the bar is there'); const r = $('setbar').getBoundingClientRect(), s = app.el.stage.getBoundingClientRect(); ok(r.left >= s.left - 1 && r.right <= s.right + 1, 'the bar is as wide as the half at most'); await shot(`${tag}-setcheck`);
  await to(1); ok(bar(), 'the other half in hand, the same drawing: the bar stays'); const other = $('setbar').querySelector('[data-key="other"]'), next = [...$('setbar').querySelectorAll('button')].find(b => b.textContent.trim() === 'Next'); (other || next).click(); await until(() => app.views[1].page !== 5 || !$('busy').hidden, 3000); await calm(); same([app.views[0].page, app.views[1].page, bar()], [row(flag.sheets[0]), other ? row(flag.sheets[1]) : app.views[1].page, true], 'and goes on in that half: the two sheets of one finding stand side by side'); await shot(`${tag}-setcheck-both`);
  app.select(null); await hand.key('Escape'); await T.wait(80); ok(!bar(), 'Esc puts the bar away'); split.end();
});
