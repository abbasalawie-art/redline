// The numbers of the defects against a count of its own: fifty pins over five days, put down, fixed, not accepted, moved to another trade, deleted, with
// lists sent now and then. Over the end of a month and of a year, a leap day and the two nights when the clocks change.   node tests/defects-count-test.mjs
import assert from 'node:assert/strict';
import { setPinStatus, tally, lastVisit, daysLate, dueFrom } from '../app/js/trades.js';
import { contentOf, summaryOf } from '../app/js/list-content.js';
import { dayText } from '../app/js/days.js';
import { madeNow } from '../app/js/shapes.js';

let n = 0;
const is = (a, b, what) => { n++; assert.deepEqual(a, b, what); }, two = v => String(v).padStart(2, '0'), name = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const TRADES = ['Electrical', 'Fire', 'Lift'], ids = l => l.map(m => m.id).sort(), some = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;
const STARTS = [[2027, 4, 1], [2026, 10, 1], [2027, 3, 12], [2027, 3, 25], [2026, 10, 29], [2026, 12, 29], [2028, 2, 26]];          // Sydney's nights are 4 Apr 2027 and 4 Oct 2026, New York's 14 Mar and 1 Nov, Berlin's 28 Mar and 25 Oct

for (const zone of ['Australia/Sydney', 'Europe/Berlin', 'America/New_York', 'UTC']) {
  process.env.TZ = zone;
  for (const [y, mo, d0] of STARTS) {
    let seed = 5; const any = k => (seed = (seed * 16807) % 2147483647) % k, pins = [], sent = {}, at = (i, h, m, s = 0) => new Date(y, mo - 1, d0 + i, h, m, s).getTime(), what = `${zone}, from ${y}-${mo}-${d0}`;
    const was = new Map();                                  // what every pin was, and since when: this count's own book
    for (let i = 0; i < 5; i++) {
      for (let k = 0; k < 10; k++) {
        const t = at(i, [0, 2, 7, 12, 23][any(5)], any(30)), m = { id: `P${pins.length + was.size}`, type: 'pin', n: was.size + 1, page: any(3), note: 'x', status: 'open', trade: TRADES[any(3)], made: madeNow(new Date(t)) };
        if (any(4)) m.due = name(at(i + any(5) - 1, 12, 0));
        was.set(m, [[t, 'open']]); pins.push(m);
      }
      for (let k = 0; k < 8; k++) { const m = pins[any(pins.length)], s = ['fixed', 'fixed', 'rejected', 'open'][any(4)], t = at(i, 23, 35 + k); if (s !== m.status) { setPinStatus(m, s, t); was.get(m).push([t, s]); } }
      if (i > 1) { was.get(pins.splice(any(pins.length), 1)[0]).push([0, 'gone']); const m = pins[any(pins.length)]; m.trade = TRADES[(TRADES.indexOf(m.trade) + 1) % 3]; }
      const today = name(at(i, 23, 59));
      for (const t of TRADES) {
        const mine = pins.filter(m => m.trade === t), last = sent[t] || null, had = last ? last.pins.map(p => p[0]) : [], todo = mine.filter(m => m.status !== 'fixed'), late = todo.filter(m => m.due && m.due < today), no = todo.filter(m => m.status === 'rejected'), c = contentOf(pins, t, last, today);
        const fresh = last ? todo.filter(m => !had.includes(m.id)) : [], fixed = mine.filter(m => m.status === 'fixed' && had.includes(m.id)), gone = last ? last.pins.filter(([id]) => !mine.some(m => m.id === id)).map(p => p[1]).sort((a, b) => a - b) : [], numbers = [...todo, ...fixed].map(m => m.n);
        is([c.todo, c.late, c.rejected, c.fresh, c.fixed].map(ids), [todo, late, no, fresh, fixed].map(ids), `${what}, ${today}, ${t}`); is([c.gone, c.gaps], [gone, numbers.length > 0 && Math.max(...numbers) !== numbers.length], `${what}, ${today}, ${t}: gone, and gaps`);
        const more = [late.length && `${late.length} overdue`, no.length && `${no.length} not accepted`, fresh.length && `${fresh.length} new since the list of ${last && dayText(name(last.at))}`].filter(Boolean).join(', ');
        is(summaryOf(c, last), todo.length ? `${some(todo.length, 'defect')} to fix${more && `: ${more}`}.` : 'No defects left to fix.');
        for (const m of late) { let k = 0; for (const d = new Date(`${m.due}T12:00`); name(d) !== today; d.setDate(d.getDate() + 1)) k++; is(daysLate(m, today), k, `${what}: due ${m.due}, today ${today}`); }
        if (!any(3)) sent[t] = { at: at(i, 18, 0), pins: todo.map(m => [m.id, m.n]) };
      }
      // The panel: since the last time somebody was there.
      const since = [...new Set(pins.flatMap(m => was.get(m).map(h => name(h[0]))))].filter(d => d < today).sort().at(-1) || '', then = m => was.get(m).filter(([t]) => name(t) <= since).map(h => h[1]).at(-1);
      is(lastVisit(pins, today), since, `${what}, ${today}: the last visit`);
      if (since) { const g = tally(pins, { today, since }); is([g.all, g.todo, g.was, g.closed, g.fresh], [pins.length, pins.filter(m => m.status !== 'fixed').length, pins.filter(m => then(m) && then(m) !== 'fixed').length, pins.filter(m => m.status === 'fixed' && then(m) && then(m) !== 'fixed').length, pins.filter(m => !then(m)).length], `${what}, ${today}: all, to do, to do then, fixed since, new`); }
      is([3, 7, 14].map(days => dueFrom({ days }, today)), [3, 7, 14].map(k => name(at(i + k, 12, 0))), `${what}: so many days from ${today}`);
    }
  }
}
console.log(`${n} checks passed`);
