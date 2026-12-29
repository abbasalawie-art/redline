// What became of a pin, what the next one gets, and what goes on the list of a trade:  node tests/trades-test.mjs
// Only rules, no file and no screen. The PDF has pin-columns-test.mjs, the lists themselves features/trade-lists.js.
import * as T from '../app/js/trades.js';
import { contentOf, summaryOf, listName } from '../app/js/list-content.js';

let bad = 0;
const ok = (c, what) => { console.log(c ? '  ok  ' : 'FAIL  ', what); if (!c) bad++; }, eq = (a, b, what) => { const same = JSON.stringify(a) === JSON.stringify(b); ok(same, `${what}${same ? '' : `\n        got  ${JSON.stringify(a)}\n        want ${JSON.stringify(b)}`}`); };
const TODAY = '2026-12-24', at = d => new Date(`${d}T10:00`).getTime();
const pin = (n, more = {}) => ({ id: `p${n}`, made: "D:20261211090000+11'00'", page: 0, type: 'pin', k: 1, n, p: { x: 0, y: 0 }, color: '#e11d2a', note: `Defect ${n}`, ...more });

console.log('what the next pin gets');
eq([T.dueFrom({ days: 7 }, TODAY), T.dueFrom({ on: '2026-12-20' }, TODAY), T.dueFrom({ on: '2026-12-24' }, TODAY), T.dueFrom(null, TODAY)], ['2026-12-31', '', TODAY, ''], 'seven days from the day it is made; a day that has gone by is no date, today still is');
eq([T.dueRule('2026-12-31', 7), T.dueRule('2027-02-01'), T.dueRule('')], [{ days: 7 }, { on: '2027-02-01' }, null], 'a chip is so many days, a day from the calendar is that day');

console.log('what became of a pin');
{
  const m = pin(1);
  T.setPinStatus(m, 'fixed', at('2026-12-15'));
  ok(!m.hist && m.statusAt === at('2026-12-15'), 'one change is kept as before 0.8: status and statusAt, nothing else');
  T.setPinStatus(m, 'rejected', at('2026-12-18'));
  eq(['2026-12-10', '2026-12-11', '2026-12-16', '2026-12-18'].map(d => T.statusOn(m, d)), [null, 'open', 'fixed', 'rejected'], 'its status on four days');
  m.status = 'fixed'; m.statusAt = at('2026-12-20');                 // an iPad that still has 0.7
  eq([T.statusOn(m, '2026-12-19'), T.statusOn(m, '2026-12-20')], ['rejected', 'fixed'], 'changed by an older Redline, which keeps only the last one: still right');
  const old = pin(2, { made: undefined, status: 'fixed', statusAt: at('2026-12-15') });
  eq([T.statusOn(old, '2026-12-14'), T.statusOn(old, '2026-12-15')], ['open', 'fixed'], 'a pin from before pins had a date of birth');
}

console.log('the list of one trade');
{
  const all = [
    pin(3, { trade: 'Electrical', due: '2026-12-21', status: 'rejected', statusAt: at('2026-12-18') }), pin(1, { trade: 'Electrical', due: '2026-12-31' }), pin(9, { trade: 'electrical ', due: '2026-12-22', page: 1 }),
    pin(4, { trade: 'Electrical', status: 'fixed', statusAt: at('2026-12-20') }), pin(5, { trade: 'Electrical', status: 'fixed', statusAt: at('2026-12-10') }), pin(6, { trade: 'Fire' }), pin(7), pin(12, { trade: 'Electrical' }),
    { ...pin(1), id: 'other', type: 'cloud', trade: 'Electrical' },
  ];
  const last = { at: at('2026-12-18'), pins: [['p1', 1], ['p3', 3], ['p4', 4], ['p6', 6], ['p7', 7], ['pGone', 2]] }, c = contentOf(all, 'Electrical', last, TODAY), n = list => list.map(m => m.n);
  eq(n(c.todo), [1, 3, 12, 9], 'what is to do, sheet by sheet and by number, however the trade was typed');
  eq([n(c.late), n(c.rejected), n(c.fresh)], [[3, 9], [3], [12, 9]], 'overdue, not accepted and new since the last list');
  eq(n(c.fixed), [4], 'fixed since: only what was on that list');
  eq(c.gone, [2, 6, 7], 'no longer on it: gone to another trade, without a trade, deleted');
  ok(c.gaps, 'its numbers have gaps');
  eq(summaryOf(c, last), '4 defects to fix: 2 overdue, 1 not accepted, 2 new since the list of 18 Dec 2026.', 'in one sentence');
  const first = contentOf(all, 'Fire', null, TODAY);
  eq([summaryOf(first, null), first.gone, first.fixed.length, first.fresh.length], ['1 defect to fix.', [], 0, 0], 'the first list says nothing of an earlier one');
  ok(first.gaps && !contentOf([pin(1, { trade: 'Fire' }), pin(2, { trade: 'Fire' }), pin(3, { trade: 'Fire', status: 'fixed' })], 'Fire', null, TODAY).gaps, 'a list with only number 6 has gaps, one with 1 and 2 has none');
  ok(!contentOf([pin(1, { trade: 'Fire' }), pin(2, { trade: 'Fire', status: 'fixed', statusAt: at('2026-12-20') }), pin(3, { trade: 'Fire' })], 'Fire', { at: at('2026-12-18'), pins: [['p1', 1], ['p2', 2]] }, TODAY).gaps, 'a number that stands under Fixed since is not missing');
  eq(contentOf([pin(8, { trade: 'Fire' })], 'Fire', { at: at('2026-12-18'), pins: [['p6', 6], ['p2', 2], ['p2b', 2]] }, TODAY).gone, [2, 6], 'numbers in order and each once');
  eq(contentOf([], 'Fire', { at: at('2026-12-18'), pins: [['p6', 6]] }, TODAY).todo.length, 0, 'a trade with nothing left');
}
console.log('the name of the file');
eq(listName({ job: 'NH-104', trade: 'Electrical', day: '2026-12-24', drawing: 'Plan A/B: "new"?', kind: 'pdf' }), 'NH-104 Electrical defects 24 Dec 2026 - Plan A B new.pdf', 'number, trade and day in front, then the drawing, without what a file name cannot have');
eq(listName({ job: '', trade: 'HVAC/R', day: '2026-12-24', drawing: 'Plan', kind: 'docx' }), 'HVAC R defects 24 Dec 2026 - Plan.docx', 'no job number, a slash in the trade');
eq(listName({ job: 'a\u202egpj.exe', trade: 'Fire', day: '2026-12-24', drawing: `${'P'.repeat(89)}\u{1F600} b`, kind: 'pdf' }), `a gpj.exe Fire defects 24 Dec 2026 - ${'P'.repeat(89)}.pdf`, 'nothing in it turns the name round, and an emoji is there whole or not at all: a mail with half of one is none');
console.log('a trade that has the name of something in JavaScript');
eq([typeof T.ofTrade({}, 'constructor'), typeof T.ofTrade(null, 'toString'), T.ofTrade({ Constructor: { firm: 'B' } }, 'constructor').firm], ['undefined', 'undefined', 'B'], 'nothing is known of it before somebody has said it');
console.log(bad ? `${bad} FAILED` : 'all good');
process.exit(bad ? 1 : 0);
