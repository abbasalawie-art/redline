// What stands on the list one trade gets, and the words that say it. No DOM in here: Node tests ask the same functions the lists are made with.
//
// `last` is the list that was handed over before this one: { at, pins: [[id, number], ...] }. It keeps the numbers too: a pin that was deleted since, or
// went to another trade, can still be named by the number the trade knows it by.
import { sameTrade, tradeOf, isTodo, daysLate, walkOrder } from './trades.js';
import { statusOf } from './shapes.js';
import { today as now, dateText, dayText } from './days.js';

const byNumber = (a, b) => a - b, once = list => [...new Set(list)].sort(byNumber);

/**
 * { todo, fixed, late, rejected, fresh, gone, gaps } of a trade. `fixed`: what was on the last list and is done now. `fresh`: what is to do and was not
 * on it. `gone`: the numbers that were on it and are no longer this trade's. `gaps`: are numbers missing, because the drawing has other pins too?
 */
export function contentOf(markups, trade, last = null, today = now()) {
  const own = markups.filter(m => m.type === 'pin' && sameTrade(tradeOf(m), trade)).sort(walkOrder), had = new Map((last && last.pins) || []), here = new Set(own.map(m => m.id));
  const todo = own.filter(isTodo), fixed = own.filter(m => !isTodo(m) && had.has(m.id)), numbers = new Set([...todo, ...fixed].map(m => m.n));
  return {
    todo, fixed, fresh: last ? todo.filter(m => !had.has(m.id)) : [],
    late: todo.filter(m => daysLate(m, today)), rejected: todo.filter(m => statusOf(m) === 'rejected'),
    // The number of a pin that was deleted may have been given to a new one of theirs: that one is on the list.
    gone: once([...had].filter(([id, n]) => !here.has(id) && !numbers.has(n)).map(([, n]) => n)),
    gaps: numbers.size > 0 && Math.max(...numbers) > numbers.size,
  };
}

/** "7 defects to fix: 2 overdue, 1 not accepted, 3 new since the list of 18 Dec 2026." */
export function summaryOf(c, last = null) {
  const n = c.todo.length, more = [c.late.length && `${c.late.length} overdue`, c.rejected.length && `${c.rejected.length} not accepted`, last && c.fresh.length && `${c.fresh.length} new since the list of ${dateText(last.at)}`].filter(Boolean);
  return n ? `${n} ${n === 1 ? 'defect' : 'defects'} to fix${more.length ? `: ${more.join(', ')}` : ''}.` : 'No defects left to fix.';
}

const forFile = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
/** "NH-104 Electrical defects 24 Dec 2026 - Plan.pdf": in a mailbox full of plans the front of the name is what is read. An emoji cut in two is taken out: no mail takes half of one. */
export const listName = ({ job, trade, day, drawing, kind }) =>
  `${[forFile(job).slice(0, 40), `${forFile(trade)} defects`, dayText(day)].filter(Boolean).join(' ')}${forFile(drawing) ? ` - ${forFile(drawing).slice(0, 90).trim()}` : ''}.${kind}`.replace(/[\ud800-\udfff]/gu, '');
