// What the features of 0.8 share, as far as it needs no screen: days, names, the job, replies that are not sent, what else belongs to a drawing.
// The clock is Sydney's, which changes to summer time and back. Usage: node tests/shared-test.mjs
process.env.TZ = 'Australia/Sydney';
const assert = (await import('node:assert/strict')).default;
const days = await import('../app/js/days.js'), { sameName, corrected, likeName, talkOf, isMine, awaits, isRemark } = await import('../app/js/talk.js');
const { tradeLine, dueFrom, daysLate, TRADES, passes, tradesFor, sameTrade, ofTrade, setPinStatus, statusOn } = await import('../app/js/trades.js');
const { initMe } = await import('../app/js/me.js'), { initJobs, mergeJobs } = await import('../app/js/jobs.js'), { initKeeps } = await import('../app/js/keeps.js'), { initDrafts, draftsOf } = await import('../app/js/drafts.js');

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok   ', name); };
const is = (a, b, what) => assert.deepEqual(a, b, what);

/** As much of the app as these parts ask for. `heard` counts the events. */
function anApp(prefs = {}, doc = null) {
  const on = new Map(), heard = {}, app = {
    prefs: { author: '', report: { title: 'Site report', company: '', logo: null }, ...prefs }, doc, markups: [], saves: 0, heard,
    ui: { addSetting() {}, refresh() {} }, revu: { entryOf: m => ((app.doc && app.doc.revu) || {})[m.id] || null }, sheets: { label: i => ({ number: i === 9 ? 'E110' : '', name: `Page ${i + 1}` }) },
    savePrefs() { this.saves++; }, saveSoon() {}, getMarkup: id => app.markups.find(m => m.id === id),
    drawings: () => (app.doc ? [{ doc: app.doc }] : []),
    on: (name, fn) => on.set(name, [...(on.get(name) || []), fn]), emit: (name, ...a) => { heard[name] = (heard[name] || 0) + 1; for (const fn of on.get(name) || []) fn(...a); },
    open(d, markups = []) { app.doc = { job: { number: '', address: '' }, form: {}, scale: { def: null, pages: {} }, trades: null, drafts: null, over: null, revu: null, ...d }; app.markups = markups; app.emit('doc', app.doc); },
  };
  initMe(app); initJobs(app); initKeeps(app); initDrafts(app);
  return app;
}
const pin = (id, more) => ({ id, type: 'pin', page: 0, n: 1, note: 'Seal this', ...more });

// ---- days ------------------------------------------------------------------------------------------------------
await test('a day later is a day later when the clock changes, and at the end of a month and a year', () => {
  is(days.addDays('2026-04-04', 1), '2026-04-05'); is(days.addDays('2026-04-05', 1), '2026-04-06'); is(days.addDays('2026-10-03', 1), '2026-10-04'); is(days.addDays('2026-10-04', 1), '2026-10-05');
  is(days.addDays('2026-12-31', 1), '2027-01-01'); is(days.addDays('2027-03-01', -1), '2027-02-28'); is(days.addDays('2028-02-28', 1), '2028-02-29');
  is(days.daysBetween('2026-04-01', '2026-04-30'), 29); is(days.daysBetween('2026-10-01', '2026-10-08'), 7); is(days.daysBetween('2027-01-02', '2026-12-30'), -3);
});
await test('the day of a moment is the one on the wall here', () => {
  is(days.dayOf(new Date(2026, 3, 5, 2, 30)), '2026-04-05'); is(days.dayOf(new Date(2026, 9, 4, 23, 59).getTime()), '2026-10-04'); is(days.dayOf('2026-12-23T14:30:00Z'), '2026-12-24');
  is(days.today(), days.dayOf(Date.now()));
});
await test('a day is a day only if the calendar has it', () => { is(['2026-12-24', '2026-02-29', '2028-02-29', '2026-13-01', '24 Dec 2026', '', null].map(days.isDay), [true, false, true, false, false, false, false]); });
await test('a day is written in one way, and this year may be left out', () => {
  const y = days.today().slice(0, 4), other = `${Number(y) + 1}-02-09`;
  is(days.dayText('2026-12-24'), '24 Dec 2026'); is(days.dayText('2026-12-24', { week: true }), 'Thu 24 Dec 2026'); is(days.dayText('no day'), '');
  is(days.dayText(`${y}-02-09`, { year: false }), '9 Feb'); is(days.dayText(other, { year: false }), `9 Feb ${Number(y) + 1}`, 'another year is said'); is(days.dayText(`${y}-02-09`), `9 Feb ${y}`);
});
await test('a moment is written with its hour, and "today" and "yesterday" where that is what it was', () => {
  is(days.timeText(new Date(2026, 11, 24, 13, 37)), '24 Dec 2026, 1:37 PM'); is(days.timeText(new Date(2026, 11, 24, 0, 5).getTime()), '24 Dec 2026, 12:05 AM'); is(days.timeText(new Date(2026, 11, 24, 12, 0).toISOString()), '24 Dec 2026, 12:00 PM');
  is(['', null, undefined, 'soon', NaN].map(days.timeText), ['', '', '', '', '']);
  const now = new Date(2026, 11, 24, 14, 0).getTime();
  is(days.ago(new Date(2026, 11, 24, 0, 1), now), 'today at 12:01 AM'); is(days.ago(new Date(2026, 11, 23, 23, 59), now), 'yesterday at 11:59 PM'); is(days.ago(new Date(2026, 11, 22, 23, 59), now), '22 Dec 2026');
});
await test('a day somebody typed is read; without a year it is the next one to come', () => {
  is(['2026-12-31', '31/12/2026', '31.12.26', '31 Dec 2026', '31 december 2026', 'Thu 31 Dec 2026', '31-12-2026'].map(t => days.readDay(t)), Array(7).fill('2026-12-31'));
  is(days.readDay('9 Feb', '2026-12-24'), '2027-02-09'); is(days.readDay('9 Feb', '2027-02-09'), '2027-02-09', 'on the day itself it is today'); is(days.readDay('9 Feb', '2027-02-10'), '2028-02-09'); is(days.readDay('9 Feb', '2027-01-01'), '2027-02-09');
  is(['31 Feb 2027', '32/1/2027', 'soon', '', null, '31 Foo 2027', '29 Feb'].map(t => days.readDay(t, '2026-12-24')), Array(7).fill(''));
  is(days.readDay('9 Feb'), days.today().slice(5) > '02-09' ? `${Number(days.today().slice(0, 4)) + 1}-02-09` : `${days.today().slice(0, 4)}-02-09`);
});
await test('trades write their days in full: another device compares them', () => {
  is(tradeLine(pin('p', { trade: 'Electrical', due: '2026-12-31' })), 'Electrical, due 31 Dec 2026'); is(tradeLine(pin('p', { due: '2026-12-31' })), 'Due 31 Dec 2026'); is(tradeLine(pin('p')), '');
  is(dueFrom({ days: 7 }, '2026-12-28'), '2027-01-04'); is(daysLate(pin('p', { due: '2026-12-31' }), '2027-01-03'), 3); assert.ok(TRADES.length === 10);
});

await test('a trade is the same one in capitals or not: its pins, its firm and its lists', () => {
  const pins = [pin('a', { trade: 'Electrical' }), pin('b', { trade: 'electrical', due: '2026-12-01' }), pin('c', { trade: 'Fire' }), pin('d')], of = trade => pins.filter(m => passes(m, { trade })).map(m => m.id).join();
  is([of('Electrical'), of('ELECTRICAL'), of('Fire'), of(''), of(null)], ['a,b', 'a,b', 'c', 'd', 'a,b,c,d']); is(tradesFor(['Electrical', 'Fire'], pins), ['Electrical', 'Fire'], 'every pin is under one of those that are offered'); is(tradesFor(['Fire', 'FIRE', 'Lift', 'fire'], pins), ['Fire', 'Lift', 'Electrical'], 'typed twice it is offered once: two lists would have the same pins');
  is([sameTrade('Fire', ' fire '), sameTrade('Fire', 'Fir'), sameTrade('', '')], [true, false, true]); is(ofTrade({ Electrical: { firm: 'Watt Now' } }, 'electrical'), { firm: 'Watt Now' }); is([ofTrade(null, 'Fire'), ofTrade({}, 'Fire')], [undefined, undefined]);
  const app = anApp(); app.open({ id: 'a', job: { number: '7', address: '' } }); app.job.setFirm('Electrical', { firm: 'Watt Now' }); app.job.setFirm('electrical', { phone: '0400' }); is(app.job.firms(), { Electrical: { firm: 'Watt Now', phone: '0400' } }, 'one firm, not two');
  app.open({ id: 'b' }); app.job.setFirm('FIRE', { firm: 'Hose Co' }); app.job.fill({ Fire: 'Another' }); is(app.job.firms(), { FIRE: { firm: 'Hose Co' } }); app.job.setFirm('ELECTRICAL', { firm: 'Other Sparks' }); app.job.set({ number: '7' }); is(app.job.firms().Electrical.firm, 'Watt Now', 'nor is the firm of the job written over'); is(Object.keys(app.job.firms()).sort(), ['Electrical', 'FIRE']);
});

await test('a status that a pin has already is no change of it', () => {
  const day = n => Date.parse(`2026-12-${n}T01:00:00Z`), p = pin('p'); setPinStatus(p, 'fixed', day(10)); setPinStatus(p, 'fixed', day(12)); is([p.status, p.statusAt, 'hist' in p], ['fixed', day(12), false], 'the date moves, as in 0.7.1, and nothing else is kept');
  setPinStatus(p, 'rejected', day(14)); setPinStatus(p, 'rejected', day(15)); is(p.hist, [[day(12), 'fixed'], [day(14), 'rejected']]); is([statusOn(p, '2026-12-13'), statusOn(p, '2026-12-16'), p.statusAt], ['fixed', 'rejected', day(15)]);
});
await test('a firm that is set to what it is takes nothing away from what a drawing in passing brought', () => {
  const app = anApp(), trades = () => ({ Electrical: { firm: 'Watt Now' }, Lift: { firm: 'Up Co' } }); app.isPassing = () => true; app.open({ id: 'p', job: { number: '9', address: '' }, trades: trades() }); is(app.job.firms(), trades());
  app.job.setFirm('Electrical', { firm: 'Watt Now' }); is(app.job.firms(), trades(), 'still there'); app.open({ id: 'q', job: { number: '9', address: '' } }); is(app.job.firms(), trades(), 'and on the job for the next drawing');
});

// ---- names -----------------------------------------------------------------------------------------------------
await test('capitals, dots and spaces do not make somebody else; other letters do', () => {
  is([['M. Tester', 'm tester'], ['M. Tester', 'M.Tester'], ['M. Tester', ' M  Tester '], ['M. Tester', 'A. Tester'], ['M. Tester', 'Tester, M'], ['', '']].map(([a, b]) => sameName(a, b)), [true, true, true, false, false, false]);
  is([['J. Smth', 'J. Smith'], ['A. Smith', 'Adam Smith'], ['J. Smith', 'B. Builder'], ['', 'J. Smith'], ['J. Smith', '']].map(([a, b]) => corrected(a, b)), [true, true, false, false, false]);
  is(['Tester, M', 'Mia Tester', 'A. Tester', 'MTester', 'testerm', 'TESTER', 'A. Colleague', 'Mia', 'M. Testament', ''].map(x => likeName('M. Tester', x)), [true, true, true, true, true, true, false, false, false, false]);
});
await test('who is me, and who is asked about', () => {
  const app = anApp({ author: 'M. Tester' });
  app.open({ id: 'd', revu: { f1: { ref: '1R', notes: [{ by: 'Mia Tester', text: 'Yes', at: '2026-12-01T00:00:00Z' }, { by: 'A. Colleague', text: 'No' }] } } },
    [{ id: 'f1', type: 'text', by: 'Tester, M' }, { id: 'f2', type: 'text', by: 'Tester, M' }, { id: 'a', type: 'text', by: 'A. Tester' }, { id: 'c', type: 'text', by: 'A. Colleague' }, { id: 'm', type: 'text', by: 'm tester' }, { id: 'mine', type: 'text' }]);
  const { me } = app;
  is(['M. Tester', 'm tester', 'Tester, M', 'Mia Tester', 'A. Tester', 'A. Colleague', '', undefined].map(me.is), [true, true, false, false, false, false, false, false]);
  is(me.maybe(), 'Tester, M', 'the one that is there most often'); is(me.maybe(), 'Tester, M', 'until it is answered');
  me.claim('Tester, M', true); is(app.heard.me, 1); is(me.is('Tester, M'), true); is(me.also, ['Tester, M']); is(me.name, 'M. Tester', 'what is written stays the one name');
  const next = me.maybe(); assert.ok(['Mia Tester', 'A. Tester'].includes(next)); me.claim(next, false); is(me.is(next), false);
  const last = me.maybe(); assert.ok(['Mia Tester', 'A. Tester'].includes(last) && last !== next); me.claim(last, false); is(me.maybe(), null, 'A. Colleague is never asked about');
  app.open({ id: 'e' }, [{ id: 'z', type: 'text', by: 'A. Tester' }]); is(app.me.maybe(), null, 'once, on all drawings');
  is(app.prefs.me.not.length, 2);
  me.claim('Tester, M', false); is(me.also, [], 'taken off again'); is(me.is('Tester, M'), false); is(me.maybe(), null);
});
await test('without a name nobody is me', () => {
  const app = anApp({ me: { also: ['Tester, M'], not: [] } });
  app.open({ id: 'd' }, [{ id: 'c', type: 'text', by: 'Tester, M' }, { id: 'mine', type: 'text' }]);
  is([app.me.is('Tester, M'), app.me.is(''), app.me.maybe(), app.me.wrote(app.markups[0]), app.me.wrote(app.markups[1])], [false, false, null, false, true]);
});
await test('what I wrote: made here, or under a name of mine; from the file without a name it is nobody\'s', () => {
  const app = anApp({ author: 'M. Tester' });
  app.open({ id: 'd', revu: { x: { ref: '9R' }, o: { own: true, notes: [] } } }, []);
  is([{ id: 'new' }, { id: 'o' }, { id: 'x' }, { id: 'x', by: 'M Tester' }, { id: 'new', by: 'A. Colleague' }].map(app.me.wrote), [true, true, false, true, false]);
});
await test('a name put right goes on the replies that are in no file yet; another person\'s does not', () => {
  const app = anApp({ author: 'J. Smth' }), talk = () => [{ id: 'A', by: 'J. Smth', text: 'Yes' }, { id: 'B', by: 'B. Builder', text: 'No' }, { ref: '5R', text: 'Other words' }];
  app.open({ id: 'd' }, [pin('p', { talk: talk() })]);
  app.me.set({ name: 'J. Smith' }); is(app.markups[0].talk, [{ id: 'A', by: 'J. Smith', text: 'Yes' }, { id: 'B', by: 'B. Builder', text: 'No' }, { ref: '5R', text: 'Other words' }]); is(app.me.also, ['J. Smth']); is(app.heard.me, 1, 'said once');
  app.me.set({ name: 'J. Smith' }); is(app.heard.me, 1, 'nothing has changed');
  app.me.set({ name: 'B. Builder' }); is(app.markups[0].talk.map(t => t.by), ['J. Smith', 'B. Builder', undefined]); is(app.me.also, [], 'J. Smth is not B. Builder'); is(app.me.is('J. Smith'), false);
});
await test('a drawing that was closed when the name was put right has it once it is opened', () => {
  const app = anApp({ author: 'J. Smth' });
  app.open({ id: 'd' }); app.me.set({ name: 'J. Smith' });
  app.open({ id: 'e' }, [pin('p', { talk: [{ id: 'A', by: 'J. Smth', text: 'Yes' }, { id: 'C', by: 'K. Example', text: 'Hm' }] })]);
  is(app.markups[0].talk.map(t => t.by), ['J. Smith', 'K. Example']);
});
await test('firm, phone and email have their places; the firm is the company of the report', () => {
  const app = anApp({ author: 'M. Tester' });
  app.me.set({ firm: ' Example  Engineers ', phone: '0400 000 000', email: 'm@example.test' });
  is([app.prefs.report.company, app.me.firm, app.me.phone, app.me.email, app.me.name], ['Example Engineers', 'Example Engineers', '0400 000 000', 'm@example.test', 'M. Tester']); is(app.heard.me, 1);
  is(anApp({ author: 'M. Tester' }).prefs.me, undefined, 'nothing is written down until there is something');
});

// ---- the conversation --------------------------------------------------------------------------------------------
await test('whose turn it is, with every name of mine', () => {
  const app = anApp({ author: 'M. Tester', me: { also: ['Tester, M'], not: [] } }), { me } = app, m = { id: 'm', type: 'callout', by: 'A. Colleague' }, says = 'Move this rack';
  app.open({ id: 'd' }, [m]);
  const by = m.by, at = i => `2026-12-0${i}T00:00:00Z`, entry = notes => ({ ref: '1R', notes });
  const turn = notes => awaits(m, talkOf(m, entry(notes), me), { me, by, says });
  is(turn([]), true); is(turn([{ ref: '2R', by: 'Tester, M', at: at(1), text: 'Done' }]), false); is(turn([{ ref: '2R', by: 'm tester', at: at(1), text: 'Done' }, { ref: '3R', by: 'A. Colleague', at: at(2), text: 'Where to?' }]), true);
  is(turn([{ ref: '3R', by: 'A. Colleague', at: at(2), text: 'Where to?' }, { ref: '4R', by: 'M. Tester', at: at(3), state: 'Completed', model: 'Review' }]), false);
  is(talkOf(m, entry([{ ref: '2R', by: 'Tester, M', at: at(1), text: 'Done' }, { ref: '3R', by: 'A. Colleague', at: at(2), text: 'Where to?' }]), me).map(x => isMine(x, me)), [true, false]);
  is(isRemark({ type: 'text' }, '2/GPO'), false); is(isRemark({ type: 'text' }, 'Move this rack to riser'), true);
});
await test('a reply from Revu is "changed" only from ten minutes on: its time is when the typing ended', () => {
  const app = anApp({ author: 'M. Tester' }), m = { id: 'm', type: 'text' }, note = (made, at) => talkOf(m, { ref: '1R', notes: [{ ref: '2R', by: 'A. Colleague', made, at, text: 'Yes' }] }, app.me)[0];
  is([note('2026-12-01T10:00:00Z', '2026-12-01T10:00:09Z').edited, note('2026-12-01T10:00:00Z', '2026-12-01T10:09:59Z').edited, note('2026-12-01T10:00:00Z', '2026-12-01T10:10:00Z').edited], [undefined, undefined, true]);
});
await test('a status taken off here is by whoever took it off', () => {
  const app = anApp({ author: 'M. Tester' });
  is(talkOf({ id: 'm', type: 'text' }, { ref: '1R', notes: [{ by: 'A. Colleague', at: '2026-12-01T00:00:00Z', state: 'Accepted', model: 'Review' }] }, app.me).map(x => [x.by, x.state]), [['A. Colleague', 'Accepted'], ['M. Tester', 'None']]);
});

// ---- the job ----------------------------------------------------------------------------------------------------
await test('a job typed once is offered to the next drawing', () => {
  const app = anApp();
  app.open({ id: 'd' }); is(app.job.key, ''); is(app.job.now, { number: '', address: '', rev: '' });
  app.job.set({ number: ' 2411 ', address: '45 Example Street', rev: 'B' }); is(app.doc.job, { number: '2411', address: '45 Example Street', rev: 'B' }); is(app.job.key, '2411'); is(app.heard.job, 1);
  app.job.set({ number: '2411' }); is(app.heard.job, 1, 'nothing has changed');
  app.open({ id: 'e' }); is(app.job.recent, [{ number: '2411', address: '45 Example Street' }]); is(app.doc.job, { number: '', address: '' }, 'it has none until somebody says so');
  app.job.set({ number: '2411' }); is(app.job.now, { number: '2411', address: '45 Example Street', rev: '' }, 'a number that is known fills an empty site');
  app.job.set({ address: '' }); is(app.job.now.address, '', 'and it can be emptied');
  app.job.set({ number: '99', address: '1 Sample Road' }); app.job.set({ number: '2411' }); is(app.job.now.address, '1 Sample Road', 'a site that is there is left alone');
});
await test('the key: the number, else the site, in small letters', () => {
  const app = anApp(); app.open({ id: 'd', job: { number: '', address: ' 45 Example Street ' } }); is(app.job.key, '45 example street');
  app.open({ id: 'e', job: { number: ' EX1001 ', address: 'x' } }); is(app.job.key, 'ex1001');
});
await test('the last four, the one used last first; forty are kept, the one not used for longest goes', () => {
  const app = anApp(); let now = 1e12; const real = Date.now; Date.now = () => (now += 1000);
  try {
    for (let i = 1; i <= 45; i++) { app.open({ id: `d${i}` }); app.job.set({ number: `J${i}`, address: `${i} Example Street` }); if (i === 30) app.open({ id: 'd1', job: { number: 'J1', address: '1 Example Street' } }); }
    is(app.job.recent.map(j => j.number), ['J45', 'J44', 'J43', 'J42']); is(app.prefs.jobs.length, 40); is(app.prefs.jobs.some(j => j.number === 'J1'), true, 'J1 was opened again'); is(['J2', 'J6', 'J7'].map(k => app.prefs.jobs.some(j => j.number === k)), [false, false, true]);
  } finally { Date.now = real; }
});
await test('firms belong to the job; without one the drawing keeps them until it has one', () => {
  const app = anApp();
  app.open({ id: 'a', job: { number: '2411', address: '' } }); app.job.setFirm('Electrical', { firm: 'Watt Now', contact: 'S. Spark' }); app.job.setFirm('Electrical', { phone: '0400 000 001' });
  is(app.job.firms(), { Electrical: { firm: 'Watt Now', contact: 'S. Spark', phone: '0400 000 001' } }); is(app.doc.trades, null, 'none of it is in the drawing');
  app.open({ id: 'b' }); is(app.job.firms(), {}); app.job.setFirm('Electrical', { firm: 'Other Sparks' }); app.job.setFirm('Fire', { firm: 'Hose Co', email: 'h@example.test' }); app.doc.trades.Fire.last = { at: 5, pins: [] };
  is(app.job.firms(), { Electrical: { firm: 'Other Sparks' }, Fire: { firm: 'Hose Co', email: 'h@example.test' } });
  app.job.set({ number: '2411' }); is(app.job.firms(), { Electrical: { firm: 'Watt Now', contact: 'S. Spark', phone: '0400 000 001' }, Fire: { firm: 'Hose Co', email: 'h@example.test' } }, 'nothing of the job is written over'); is(app.doc.trades.Fire, { last: { at: 5, pins: [] } });
  app.open({ id: 'a', job: { number: '2411', address: '' } }); is(app.job.firms().Fire.firm, 'Hose Co');
  app.job.setFirm('Fire', { firm: '', email: '' }); is(app.job.firms().Fire, undefined, 'emptied, it is gone');
});
await test('a number put right, or added to a site, is the same job', () => {
  const app = anApp(); app.open({ id: 'a' }); app.job.set({ number: '241' }); app.job.setFirm('Fire', { firm: 'Hose Co' }); app.job.set({ number: '2411' });
  is(app.prefs.jobs.map(j => j.number), ['2411']); is(app.job.firms().Fire.firm, 'Hose Co');
  app.open({ id: 'b' }); app.job.set({ address: '1 Sample Road' }); app.job.setFirm('Lift', { firm: 'Up Ltd' }); app.job.set({ number: '99' }); is(app.job.recent.map(j => `${j.number} ${j.address}`), ['99 1 Sample Road', '2411 ']); is(app.job.firms().Lift.firm, 'Up Ltd');
  app.open({ id: 'c', job: { number: '2411', address: '' } }); app.job.set({ number: '99' }); is(app.prefs.jobs.map(j => j.number).sort(), ['2411', '99'], 'a job that was there before stays'); is(app.job.firms(), { Lift: { firm: 'Up Ltd' } });
});
await test('over to another job that is known: the firms of the one typed a moment ago stay with it', () => {
  const app = anApp({ jobs: [{ key: 'nh-200', number: 'NH-200', address: '2 Other Street', firms: { Fire: { firm: 'Hose Co', at: 1 } }, used: 5 }] });
  app.open({ id: 'a' }); app.job.set({ number: 'NH-104' }); app.job.setFirm('Electrical', { firm: 'Volt Ltd', email: 'office@volt.example' }); app.job.set({ number: 'NH-200', address: '2 Other Street' });
  is(app.job.firms(), { Fire: { firm: 'Hose Co' } }, 'NH-200 has its own firms and no other'); is(app.prefs.jobs.map(j => j.number).sort(), ['NH-104', 'NH-200'], 'both are there');
  app.job.set({ number: 'NH-104', address: '' }); is(app.job.firms(), { Electrical: { firm: 'Volt Ltd', email: 'office@volt.example' } }, 'and back: its firm is there');
  app.open({ id: 'b' }); app.job.set({ number: 'NH-20' }); app.job.set({ number: 'NH-200' }); is(app.prefs.jobs.some(j => j.number === 'NH-20'), false, 'a slip that nothing was noted for goes, also when the right one was known');
});
await test('first the site with its firms, then the number of a job that is known: they come along, and none is lost', () => {
  const known = firms => ({ jobs: [{ key: '2411', number: '2411', address: '', firms, used: 5 }] });
  let app = anApp(known({ Fire: { firm: 'Hose Co', at: 1 } })); app.open({ id: 'a' }); app.job.set({ address: '1 Sample Road' }); app.job.setFirm('Electrical', { firm: 'Volt Ltd' }); app.job.set({ number: '2411' });
  is(app.job.firms(), { Fire: { firm: 'Hose Co' }, Electrical: { firm: 'Volt Ltd' } }, 'the firm typed for this site is there'); is(app.prefs.jobs.map(j => `${j.number} ${j.address}`), ['2411 1 Sample Road'], 'one job');
  app = anApp(known({ Electrical: { firm: 'Amp Co', at: 1 } })); app.open({ id: 'a' }); app.job.set({ address: '1 Sample Road' }); app.job.setFirm('Electrical', { firm: 'Volt Ltd' }); app.job.set({ number: '2411' });
  is(app.job.firms(), { Electrical: { firm: 'Amp Co' } }, 'the job has another one for that trade: that stays'); is(app.prefs.jobs.some(j => Object.values(j.firms).some(f => f.firm === 'Volt Ltd')), true, 'and the one just typed is still noted for the site');
});
await test('names of firms out of a PDF go only where there is none', () => {
  const app = anApp(); app.open({ id: 'a', job: { number: '7', address: '' } }); app.job.setFirm('Fire', { firm: 'Hose Co' }); app.job.fill({ Fire: 'Another', Lift: 'Up Ltd', Painter: '' });
  is(app.job.firms(), { Fire: { firm: 'Hose Co' }, Lift: { firm: 'Up Ltd' } });
  app.open({ id: 'b' }); app.job.fill({ Fire: 'Another' }); is(app.job.firms(), { Fire: { firm: 'Another' } }); const heard = app.heard.job; app.job.fill({ Fire: 'Third' }); is(app.heard.job, heard);
});
await test('two windows kept the same job: it is one again', () => {
  const app = anApp({ jobs: [{ key: '7', number: '7', address: '', firms: { Fire: { firm: 'Hose Co' } }, used: 5 }, { key: '7', number: '7', address: '1 Sample Road', firms: { Lift: { firm: 'Up Ltd' } }, used: 9 }] });
  app.open({ id: 'a', job: { number: '7', address: '' } }); is(app.job.recent, [{ number: '7', address: '1 Sample Road' }]); is(Object.keys(app.job.firms()).sort(), ['Fire', 'Lift']);
});

await test('a number put right takes nothing from the other drawings of that job', () => {
  const app = anApp(); app.open({ id: 'a' }); app.job.set({ number: '2411' });
  app.open({ id: 'b' }); app.job.set({ number: '2411' }); app.job.setFirm('Fire', { firm: 'Hose Co', phone: '0400 000 001' });
  app.open({ id: 'a', job: { number: '2411', address: '' } }); app.job.set({ number: '2412' }); is(app.job.key, '2412');
  app.open({ id: 'b', job: { number: '2411', address: '' } }); is(app.job.firms(), { Fire: { firm: 'Hose Co', phone: '0400 000 001' } }, 'b has its job as it was'); is(app.prefs.jobs.map(j => j.number).sort(), ['2411', '2412']);
  app.open({ id: 'c' }); app.job.set({ number: '99' }); app.open({ id: 'c', job: { number: '99', address: '' } }); app.job.set({ number: '98' }); is(app.prefs.jobs.some(j => j.number === '99'), false, 'one that only this drawing had is put right, also after it was away');
});
await test('of the same firm on two devices the one put right last holds, whichever was used last', async () => {
  const at = (phone, at, used) => ({ key: '7', number: '7', address: '', firms: { Fire: { firm: 'Hose Co', phone, at } }, used });
  is(mergeJobs([at('0499', 50, 60)], [at('0400', 10, 900)])[0].firms.Fire.phone, '0499', 'a drawing opened later with the old one does not count'); is(mergeJobs([at('0400', 10, 900)], [at('0499', 50, 60)])[0].firms.Fire.phone, '0499');
  is(mergeJobs([{ key: '7', number: '7', address: '2 Right Street', at: 50, firms: {}, used: 60 }], [{ key: '7', number: '7', address: '1 Wrong Street', at: 10, firms: {}, used: 900 }])[0].address, '2 Right Street', 'nor for the site');
  const app = anApp(); app.open({ id: 'a', job: { number: '7', address: '' } }); app.job.setFirm('Lift', { firm: 'Up Ltd' }); const before = JSON.parse(JSON.stringify(app.prefs.jobs)); await new Promise(done => setTimeout(done, 5)); app.job.setFirm('Lift', { firm: '' });
  app.prefs.jobs = mergeJobs(app.prefs.jobs, before.map(j => ({ ...j, used: Date.now() + 1e6 }))); is(app.job.firms(), {}, 'one that was taken off stays off'); app.job.fill({ Lift: 'Up Ltd' }); is(app.job.firms(), { Lift: { firm: 'Up Ltd' } }, 'and can be put on again');
});
await test('a drawing that is only looked at in passing is not changed by its job, and adds none', () => {
  const app = anApp(); let passing = true; app.isPassing = () => passing;
  const trades = { Fire: { firm: 'Hose Co', last: { at: 5, pins: [] } } }; app.open({ id: 'a', job: { number: '7', address: '1 Sample Road' }, trades: JSON.parse(JSON.stringify(trades)) });
  is(app.doc.trades, trades, 'as it came'); is(app.prefs.jobs || [], []); is(app.job.firms(), { Fire: { firm: 'Hose Co' } }, 'its firms are there all the same');
  passing = false; app.open(app.doc); is(app.doc.trades, { Fire: { last: { at: 5, pins: [] } } }, 'opened by itself, the firm goes to the job'); is(app.job.firms(), { Fire: { firm: 'Hose Co' } }); is(app.job.recent.length, 1);
});

// ---- the settings, in two windows of the browser --------------------------------------------------------------------
const room = new Map(); globalThis.localStorage = { getItem: k => (room.has(k) ? room.get(k) : null), setItem: (k, v) => { room.set(k, String(v)); }, removeItem: k => { room.delete(k); } };
/** Two windows that start with the same settings: each has its own copy of store.js. */
let round = 0;
async function twoWindows(prefs) {
  room.clear(); round++; const open = async n => { const s = await import(`../app/js/store.js?${round}${n}`), p = s.loadPrefs(); return { p, save: () => s.savePrefs(p), again: () => s.loadPrefs() }; };
  const first = await open('x'); Object.assign(first.p, prefs); first.save(); return [await open('a'), await open('b')];
}
const text = v => JSON.stringify(v);
await test('two windows: a signature is one thing, the one made last', async () => {
  const [a, b] = await twoWindows({ author: 'M. Tester' }); a.p.signature = { aspect: 2, strokes: [[[0, 0], [1, 1]]] }; a.save(); b.p.signature = { aspect: 3, strokes: [[[0, 1], [1, 0]], [[0, 0], [1, 0]]] }; b.save();
  is(b.p.signature, { aspect: 3, strokes: [[[0, 1], [1, 0]], [[0, 0], [1, 0]]] }); is(b.again().signature, b.p.signature); a.save(); is(a.p.signature, b.p.signature, 'and in the other one as well');
});
await test('two windows: every other name, every answer about a set and every stamp of both', async () => {
  const [a, b] = await twoWindows({ me: { also: ['Tester, M'], not: [] }, setFine: { x: ['1'] }, reviewStamps: [{ id: 'S1', title: 'FOR TENDER' }] });
  a.p.me.also.push('Mia Tester'); a.p.me.phone = '0400'; a.p.setFine.x.push('2'); a.p.reviewStamps = [{ id: 'S1', title: 'TENDER' }]; a.save(); b.p.me.also.push('M. Testar'); b.p.me.email = 'm@example.test'; b.p.setFine = { x: ['1', '3'], y: ['9'] }; b.p.reviewStamps = [{ id: 'S1', title: 'FOR TENDER ONLY' }, { id: 'S2', title: 'CHECKED' }]; b.save();
  is([[...b.p.me.also].sort(), b.p.me.phone, b.p.me.email], [['M. Testar', 'Mia Tester', 'Tester, M'], '0400', 'm@example.test']); is([[...b.p.setFine.x].sort(), b.p.setFine.y], [['1', '2', '3'], ['9']]); is(b.p.reviewStamps.map(s => `${s.id} ${s.title}`), ['S1 FOR TENDER ONLY', 'S2 CHECKED'], 'one stamp changed in both is there once');
});
await test('two windows: what was put right on a job in the one is not undone by the other, which only goes on working', async () => {
  const job = { key: '7', number: '7', address: '', firms: { Fire: { firm: 'Hose Co', phone: '0400' }, Lift: { firm: 'Up Ltd' } }, used: 5 }, [a, b] = await twoWindows({ jobs: [job] });
  const app = anApp(); app.prefs = a.p; app.savePrefs = a.save; app.open({ id: 'one', job: { number: '7', address: '' } }); app.job.setFirm('Fire', { phone: '0499' }); app.job.setFirm('Lift', { firm: '' });
  const other = anApp(); other.prefs = b.p; other.savePrefs = b.save; other.open({ id: 'two', job: { number: '7', address: '' } }); is(other.job.firms(), { Fire: { firm: 'Hose Co', phone: '0499' } }, 'the second one shows a drawing of the job');
  other.job.setFirm('Fire', { contact: 'B. Builder' }); app.job.setFirm('Data', { firm: 'Wire Ltd' }); is(app.job.firms(), { Fire: { firm: 'Hose Co', contact: 'B. Builder', phone: '0499' }, Data: { firm: 'Wire Ltd' } }); a.save(); is(a.again().jobs.length, 1);
  other.job.set({ number: '8' }); app.savePrefs(); is(app.prefs.jobs.map(j => j.number).sort(), ['7', '8']);
});
await test('a window of 0.7.1 that is still open writes its settings whole: what is new stays', async () => {
  const [a, b] = await twoWindows({ author: 'M. Tester', theme: 'dark' }); is([...room.keys()], ['redline.prefs'], 'without any of it there is no second place'); const its = JSON.parse(room.get('redline.prefs')); is(text(its), text({ author: 'M. Tester', theme: 'dark' }));
  Object.assign(a.p, { me: { also: ['Tester, M'] }, jobs: [{ key: '7', number: '7', address: '', firms: {}, used: 5 }], trades: ['Lift'], reviewStamps: [{ id: 'S1' }], setFine: { x: ['1'] }, setBlocks: [{ mark: 'E' }] }); a.save();
  room.set('redline.prefs', text({ ...its, author: 'M. Testar', fingerDraws: true })); const now = a.again(); is([now.author, now.fingerDraws, now.me, now.jobs.length, now.trades, now.reviewStamps, now.setFine, now.setBlocks], ['M. Testar', true, { also: ['Tester, M'] }, 1, ['Lift'], [{ id: 'S1' }], { x: ['1'] }, [{ mark: 'E' }]]);
  b.save(); is(b.p.trades, ['Lift'], 'nor does a window that opened before there was any of it take it away');
  delete a.p.trades; a.p.me = undefined; a.save(); is(['trades', 'me'].map(k => k in a.again()), [false, false], 'taken away here it is gone');
});

// ---- what else belongs to a drawing ---------------------------------------------------------------------------------
const trio = (was, mine, theirs) => [was, mine, theirs].map(x => ({ scale: { def: null, pages: {} }, job: {}, forms: {}, trades: {}, over: null, drafts: {}, ...x }));
await test('what stands in a drawing, as copies', () => {
  const app = anApp(); is(app.keeps.all.map(k => k.key), ['scale', 'job', 'forms', 'trades', 'over', 'drafts']);
  const doc = { form: { A: 'x' }, scale: { def: 1, pages: {} }, job: { number: '1' }, drafts: { 'reply:m': { text: 'Hm', at: 1 } } }, s = app.keeps.standing(doc); is(s.forms, { A: 'x' }); s.forms.A = 'y'; is(doc.form.A, 'x');
});
await test('mine changed, theirs changed, both the same', () => {
  const { keeps } = anApp();
  is(keeps.join(...trio({ forms: { A: '1', B: '1' } }, { forms: { A: '2', B: '1' } }, { forms: { A: '1', B: '3' } })), { values: trio({ forms: { A: '2', B: '3' } })[0], both: [] });
  is(keeps.join(...trio({ job: { number: '1' } }, { job: { number: '2' } }, { job: { number: '2' } })).both, []);
  is(keeps.join(...trio({ forms: { A: '1' } }, { forms: {} }, { forms: { A: '1' } })).values.forms, {}, 'an answer I took out is out');
  is(keeps.join(...trio({}, { scale: { def: null, pages: { 2: 0.0353 } } }, { scale: { def: null, pages: { 0: 0.0176 } } })).values.scale.pages, { 0: 0.0176, 2: 0.0353 });
});
await test('both changed: theirs stays, and it is named', () => {
  const { keeps } = anApp(), r = keeps.join(...trio({ forms: { 'Checked by': '' } }, { forms: { 'Checked by': 'M. Tester', Date: 'today' } }, { forms: { 'Checked by': 'K. Example' } }));
  is(r.values.forms, { 'Checked by': 'K. Example', Date: 'today' }); is(r.both.map(({ key, name, mine, theirs }) => ({ key, name, mine, theirs })), [{ key: 'forms', name: 'Checked by', mine: 'M. Tester', theirs: 'K. Example' }]);
  const s = keeps.join(...trio({}, { scale: { def: null, pages: { 2: 0.0352778 } } }, { scale: { def: null, pages: { 2: 0.0176389 } } })); is(s.both.map(b => [b.name, b.mine, b.theirs]), [['Scale for Page 3', '1:100', '1:50']]);
  const t = keeps.join(...trio({}, { trades: { Fire: { firm: 'Hose Co' }, Lift: { firm: 'Up Ltd' } } }, { trades: { Fire: { firm: 'Another' } } })); is(t.values.trades, { Fire: { firm: 'Another' }, Lift: { firm: 'Up Ltd' } }); is(t.both.map(b => [b.name, b.mine, b.theirs]), [['Fire, firm', 'Hose Co', 'Another']]);
});
await test('a job is one thing: the site of mine does not go to a job that is another', () => {
  const { keeps } = anApp(), r = keeps.join(...trio({}, { job: { number: '2411', address: '45 Example Street' } }, { job: { number: '99', address: '' } }));
  is(r.values.job, { number: '99', address: '' }); is(r.both.map(b => [b.name, b.mine, b.theirs]), [['Job', '2411 · 45 Example Street', '99']]);
  is(keeps.join(...trio({}, { job: { number: '2411', address: '45 Example Street' } }, { job: { number: '2411' } })).values.job, { number: '2411', address: '45 Example Street' });
});
await test('words that are not sent: none are lost, whoever typed them', () => {
  const { keeps } = anApp(), d = (text, at) => ({ 'reply:m': { text, at } });
  const r = keeps.join(...trio({}, { drafts: d('Agreed', 5) }, { drafts: { ...d('Changed to 2.5', 9), 'reply:n': { text: 'Hm', at: 1 } } })); is(r.values.drafts, { 'reply:m': { text: 'Changed to 2.5\nAgreed', at: 9 }, 'reply:n': { text: 'Hm', at: 1 } }); is(r.both, []);
  is(keeps.join(...trio({}, { drafts: d('Agreed, changed', 9) }, { drafts: d('Agreed', 5) })).values.drafts['reply:m'].text, 'Agreed, changed');
  is(keeps.join(...trio({ drafts: d('Agreed', 5) }, { drafts: {} }, { drafts: d('Agreed', 5) })).values.drafts, {}, 'sent here, it is sent');
});
await test('something new can be kept', () => {
  const { keeps } = anApp(); keeps.add({ key: 'note', name: 'Note', of: d => d.note, put: (d, v) => { d.note = v; } }); const r = keeps.join({ note: 'a' }, { note: 'b' }, { note: 'c' }); is(r.values.note, 'c'); is(r.both.map(b => [b.key, b.name, b.mine, b.theirs]), [['note', 'Note', 'b', 'c']]);
});

// ---- words not sent --------------------------------------------------------------------------------------------------
await test('what is typed stays with the drawing, letter by letter, until it is emptied', () => {
  const app = anApp({ author: 'M. Tester' }); app.open({ id: 'd' }, [pin('m'), pin('n')]);
  app.drafts.set('reply:m', 'A'); app.drafts.set('reply:m', 'Ag'); app.drafts.set('reply:n', 'No '); is(app.heard.drafts, 3); is(app.drafts.get('reply:m'), 'Ag'); is(app.drafts.get('reply:x'), ''); is(app.drafts.list().map(x => [x.key, x.id, x.text]), [['reply:m', 'm', 'Ag'], ['reply:n', 'n', 'No ']]);
  app.drafts.set('reply:n', 'No '); is(app.heard.drafts, 3); app.drafts.set('reply:n', '  '); is(app.drafts.list().length, 1); app.drafts.drop('reply:m'); is(app.doc.drafts, null, 'nothing is left in the drawing'); is(app.heard.drafts, 5); app.drafts.drop('reply:m'); is(app.heard.drafts, 5);
  app.drafts.set('reply:m', 'Yes'); app.markups.shift(); is(app.drafts.list(), [], 'its markup is deleted'); is(app.drafts.get('reply:m'), 'Yes', 'Undo brings both back');
  is(draftsOf({ drafts: { 'reply:q': { text: 'Hm', at: 1 } }, markups: [pin('q')] }).length, 1, 'of a drawing as it is stored');
});

// ---- what goes along with a file, a page and a copy ----------------------------------------------------------------
const { infoOf, infoFrom } = await import('../app/js/info.js'), { newerTrades, joinTrades } = await import('../app/js/keeps.js'), { followRefs } = await import('../app/js/talk.js'), counted = await import('../app/js/counted.js'), { rotateQuarter } = await import('../app/js/shapes.js');
await test('a file says the job, the firms by name and what each was given; never who to ask for there', () => {
  const doc = { job: { number: 'EX-1', address: '1 Sample Street', rev: 'C' }, trades: { Electrical: { firm: 'Old name', contact: 'B. Builder', email: 'b@example.test', phone: '0400 000 000', last: { at: 5, pins: [['p1', 1], ['p2', 2]] }, saved: null } } };
  const firms = { Electrical: { firm: 'Example Electrical', contact: 'B. Builder', email: 'b@example.test', phone: '0400 000 000' }, Fire: { contact: 'A. Colleague', phone: '0400 000 001' } }, info = infoOf({ doc, markups: [pin('p1', { trade: 'Electrical' })], firms });
  is(info, { job: { number: 'EX-1', address: '1 Sample Street', rev: 'C' }, trades: { Electrical: { firm: 'Example Electrical', last: { at: 5, pins: [['p1', 1], ['p2', 2]] } } } });
  assert.ok(!/B\. Builder|A\. Colleague|example\.test|0400/.test(JSON.stringify(info))); is(infoFrom(JSON.parse(JSON.stringify(info))), info, 'and reads as it was written');
  is(infoOf({ doc, markups: [pin('p1')], firms }), null, 'no trade and no date on any pin: nothing');
});
await test('what a file says is not believed blindly: anybody may have written it', () => {
  for (const raw of [null, undefined, 5, 'x', [], { job: 'x', trades: [] }, { job: { number: {} }, trades: { Fire: 7, Lift: { last: { at: 'soon', pins: [] } } } }]) is(infoFrom(raw), { job: {}, trades: {} });
  const got = infoFrom({ job: { number: `  EX\n1 ${'x'.repeat(900)}`, extra: 1 }, trades: { '  Fire ': { firm: 'Example Fire', email: 'x@example.test', last: { at: '2026-12-24T03:00:00Z', pins: [['p1', 1], 'no', ['', 2], ['p2', 'three']] } } } });
  is(got.job.number.length, 200); is(Object.keys(got.job), ['number']); is(got.trades, { Fire: { firm: 'Example Fire', last: { at: Date.parse('2026-12-24T03:00:00Z'), pins: [['p1', 1], ['p2', 0]] } } });
});
await test('a newer copy out of a file: what it says counts, but the list handed over last is the last one', () => {
  const here = { Electrical: { firm: 'Here', last: { at: 20, pins: [] }, before: { at: 10, pins: [] } }, Fire: { last: { at: 5, pins: [] } }, Lift: { firm: 'Only here' } }, file = { Electrical: { firm: 'In the file', last: { at: 15, pins: [] } }, Fire: { last: { at: 9, pins: [] } }, Builder: { firm: 'Only there' } };
  is(newerTrades(here, file), { Electrical: { firm: 'In the file', last: { at: 20, pins: [] }, before: { at: 10, pins: [] } }, Fire: { last: { at: 9, pins: [] } }, Builder: { firm: 'Only there' }, Lift: { firm: 'Only here' } });
  is(newerTrades(null, {}), {}); is(newerTrades(here, {}), here);
});
await test('capitals make no second trade in a file, nor where two copies come together', () => {
  const last = (at, more) => ({ last: { at, pins: [['p1', 1]] }, ...more }), info = infoOf({ doc: { job: {}, trades: { fire: last(20) } }, markups: [pin('p1', { trade: 'Fire' })], firms: { Fire: { firm: 'Hose Co' } } });
  is(info.trades, { fire: { firm: 'Hose Co', last: { at: 20, pins: [['p1', 1]] } } }, 'the firm and the list stand together'); is(infoFrom({ trades: { Fire: { firm: 'Hose Co', ...last(10), before: { at: 5, pins: [] } }, FIRE: last(20) } }).trades, { Fire: { firm: 'Hose Co', ...last(20) } }, 'a file that has it twice: the later list, and not the one before the other');
  is(newerTrades({ fire: last(20) }, { Fire: last(10, { firm: 'Hose Co' }) }), { Fire: { firm: 'Hose Co', ...last(20) } }, 'the last list is the last one, however it is written');
  is(joinTrades({ was: { Fire: last(10) }, mine: { fire: last(20) }, theirs: { FIRE: last(10, { firm: 'Hose Co' }) } }), { value: { FIRE: { firm: 'Hose Co', ...last(20) } }, both: [] });
  const both = joinTrades({ was: {}, mine: { fire: { firm: 'A' } }, theirs: { Fire: { firm: 'B' } } }); is(both.value, { Fire: { firm: 'B' } }); is(both.both.map(b => [b.name, b.mine, b.theirs, b.path]), [['Fire, firm', 'A', 'B', ['Fire', 'firm']]], 'two firms for one trade are asked about');
});
await test('replies are found again under their new numbers in another file', () => {
  const refs = new Map([['12R', '40R'], ['13R', '41R']]);
  is(followRefs([{ ref: '12R', by: 'A' }, { ref: '13R', to: '12R', text: 'b' }, { ref: '99R', to: '98R', text: 'c' }, { text: 'd' }], refs), [{ ref: '40R', by: 'A' }, { ref: '41R', to: '40R', text: 'b' }, { text: 'c' }, { text: 'd' }]);
  is(followRefs([{ id: 'X', text: 'mine' }, { ref: '12R', gone: true }, { ref: '99R', gone: true }], refs, true), [{ id: 'X', text: 'mine' }, { ref: '40R', gone: true }], 'one taken back that is not there is nothing any more'); is(followRefs(undefined, refs), []);
});
await test('a count says what is still open on it, and nothing where nothing is', () => {
  const at = (n, open = 0, missed = [], more = {}) => ({ type: 'count', label: 'D1', pts: Array.from({ length: n }, (_, i) => [i, 0]), page: 0, alike: { by: 'redline', open: Array.from({ length: open }, () => ({ x: 1, y: 2, page: 0 })), missed }, ...more }), hand = { type: 'count', label: 'D1', pts: [[0, 0]], page: 0 };
  is(counted.countWords(at(24, 3, ['E103 (a scan)'])), 'D1: 24. Found by Redline, 3 not checked, E103 not searched.'); is(counted.countWords(at(24)), '', 'as before there was any'); is(counted.countWords(hand), '');
  is(counted.howCounted([hand]), 'Counted on the drawing'); is(counted.howCounted([at(3)]), 'Found by Redline'); is(counted.howCounted([at(3), hand]), 'Found by Redline and by hand'); is(counted.howCounted([at(3, 2), at(2, 1, ['E103 (a scan)'])]), 'Found by Redline, 3 not checked, not searched: E103 (a scan)');
  // Of a sheet only a part was searched, or of a set only one sheet: its number may be too low as well.
  const with1 = (m, more, page = 0) => ({ ...m, page, alike: { ...m.alike, ...more } }), half = with1(at(9, 0, ['E102 (not all of it)']), { part: 'lines' }), alone = page => with1(at(5), { only: 3 }, page);
  is(counted.openWords([at(3, 2, ['E103 (a scan)', 'E102 (not all of it)', 'E105 (its picture)'])]), ['2 not checked', 'E103 not searched', 'not all of E102, E105 searched']); is(counted.countWords(half), 'D1: 9. Found by Redline, not all of E102 searched.'); is(counted.countWords(with1(at(4), { part: 'picture' })), 'D1: 4. Found by Redline, not all of this sheet searched.');
  is(counted.openWords([counted.onSheet(half, 0)]), ['not all of this sheet searched'], 'the legend of that sheet'); is(counted.openWords([counted.onSheet(half, 1)]), [], 'of another one'); is(counted.onSheet(hand, 0), hand);
  is([counted.openWords([alone(0)]), counted.howCounted([alone(0), alone(1)]), counted.countWords(alone(0))], [['other sheets not searched'], 'Found by Redline, other sheets not searched', ''], 'said where they are added up, and not of the one count: it is that of its sheet');
  is([counted.openWords([alone(0), alone(1), alone(2)]), counted.openWords([alone(0), { ...hand, page: 1 }, { ...hand, page: 2 }]), counted.openWords([alone(0), at(3)]), counted.openWords([counted.onSheet(alone(0), 0)])], [[], [], [], []], 'on each of the three sheets there is one, by hand or not; or all were searched once');
});
await test('the places still to be looked at turn with their sheet', () => {
  const m = { type: 'count', page: 0, pts: [[10, 20]], alike: { by: 'redline', open: [{ x: 10, y: 20, kind: 'maybe', page: 0 }] } }; rotateQuarter(m, 200, 100);
  is(m.pts, [[80, 10]]); is(m.alike.open, [{ x: 80, y: 10, kind: 'maybe', page: 0 }]);
});

console.log(`${n} passed`);
