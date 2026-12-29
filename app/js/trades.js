// Pins as defects: whose they are (trade), when they are due, and what has become of them since the last visit.
// No DOM in here: the screen, the lists that go out and the saved PDF all ask the same functions.
//
// A trade is kept by its name, and a date as "2026-12-31": that is what goes into the file, so a list made on another device,
// or Revu, says the same thing without knowing this one's settings.
import { PIN_STATUS, statusOf } from './shapes.js';
import { dayOf, isDay, addDays, daysBetween, dayText } from './days.js';

/** What the list of trades starts with. The person's own list is prefs.trades. */
export const TRADES = ['Electrical', 'Communications', 'Security', 'Fire', 'Mechanical', 'Hydraulic', 'Lift', 'Builder', 'Ceilings', 'Painter'];
export const NO_TRADE = '';
/** Chips for "due in ... days". Anything else is picked from the calendar. */
export const DUE_DAYS = [3, 7, 14];

export const cleanTrade = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
/** Whoever typed it, "electrical" is the trade Electrical. Everything that puts a pin, a firm or a list with a trade asks this. */
export const sameTrade = (a, b) => cleanTrade(a).toLowerCase() === cleanTrade(b).toLowerCase();
/** In what is kept by trade (firms, the last lists): the name it has there, and what there is for it. */
export const tradeKey = (all, trade) => Object.keys(all || {}).find(t => sameTrade(t, trade)) ?? trade;
export const ofTrade = (all, trade) => { const k = tradeKey(all, trade); return all && Object.hasOwn(all, k) ? all[k] : undefined; };          // "constructor" is a trade as well, and a word JavaScript knows of every table
/** What was handed over to a trade. The three belong together: they are never mixed out of two places. */
export const HANDED = ['last', 'before', 'saved'];
const handedAt = x => Math.max(0, ...HANDED.map(k => Number((x && x[k] || {}).at) || 0));
/** Two entries of one trade as one: the lists of the one that was given something later, the rest from the first that has it. */
function oneEntry(a, b) {
  const lists = handedAt(b) > handedAt(a) || !HANDED.some(k => a[k]) ? b : a, rest = x => Object.entries(x).filter(([k, v]) => !HANDED.includes(k) && v);
  return Object.fromEntries([...rest(b), ...rest(a), ...Object.entries(lists).filter(([k]) => HANDED.includes(k))]);
}
/** What is kept by trade, with every trade in it once and written as in `as`, where that has it. */
export function onceEach(all, as = {}) {
  const out = {};
  for (const [t, x] of Object.entries(all || {})) { const k = tradeKey(out, tradeKey(as, t)); out[k] = Object.hasOwn(out, k) ? oneEntry(out[k], x || {}) : x; }
  return out;
}

// ---- one pin ---------------------------------------------------------------------------------
const isPin = m => m.type === 'pin';
export const tradeOf = m => (isPin(m) && typeof m.trade === 'string' ? cleanTrade(m.trade) : NO_TRADE);
export const dueOf = m => (isPin(m) && isDay(m.due) ? m.due : '');
/** Still to be done: open, or done and not accepted. */
export const isTodo = m => isPin(m) && statusOf(m) !== 'fixed';
/** How many days it is late; 0 on the day itself, before it, and once it is fixed. */
export const daysLate = (m, today = dayOf()) => (isTodo(m) && dueOf(m) ? Math.max(0, daysBetween(dueOf(m), today)) : 0);
/** Does anything on this drawing have a trade or a date? If not, everything looks and is written as before there were any. */
export const anyTrades = list => list.some(m => tradeOf(m) || dueOf(m));

/** The line under a pin's note in the file and in lists: "Electrical, due 31 Dec 2026". '' for a pin with neither. */
export function tradeLine(m) {
  const t = tradeOf(m), d = dueOf(m) && `due ${dayText(dueOf(m))}`;
  return t ? [t, d].filter(Boolean).join(', ') : d ? d.replace('d', 'D') : '';
}

/** The date a new pin gets: `due` is what the Pin tool remembers, { days } or { on }. A day that has gone by is none. */
export function dueFrom(due, today = dayOf()) {
  if (!due) return '';
  if (due.days > 0) return addDays(today, due.days);
  return isDay(due.on) && due.on >= today ? due.on : '';
}
/** What the Pin tool remembers of a date that was chosen: so many days ahead if it was one of the chips, else the date itself. */
export const dueRule = (key, days = 0) => (days ? { days } : key ? { on: key } : null);

// ---- what became of it --------------------------------------------------------------------------
/** Every change of status with when it was, oldest first: [[ms, status], ...]. Pins from before this was kept have only the last one. */
function changesOf(m) {
  const list = (Array.isArray(m.hist) ? m.hist : []).filter(x => Array.isArray(x) && x[0] > 0 && PIN_STATUS[x[1]]);
  const last = list[list.length - 1], at = Number(m.statusAt) || 0;
  // Changed on a device with an older Redline, which only keeps the last one.
  return at && (!last || at > last[0]) ? [...list, [at, statusOf(m)]] : list;
}
/** Give a pin another status. The one way to do it: the date goes with it, and what it was before stays known. */
export function setPinStatus(m, status, at = Date.now()) {
  if (!PIN_STATUS[status]) return;
  const list = changesOf(m), last = list[list.length - 1];
  if (!last || last[1] !== status) list.push([at, status]);          // pressed once more it only moves the date, as it always did
  m.status = status; m.statusAt = at;
  if (list.length > 1) m.hist = list.slice(-20);          // one alone is what statusAt says
}
/** When it was put on the drawing, in ms; 0 where that was not kept. */
export function madeAt(m) {
  const t = /^D:(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?:([+-])(\d\d)'(\d\d))?/.exec(m.made || '');
  if (!t) return 0;
  const off = t[7] ? (t[7] === '-' ? -1 : 1) * (Number(t[8]) * 60 + Number(t[9])) : 0;
  return Date.UTC(t[1], t[2] - 1, t[3], t[4], t[5], t[6]) - off * 6e4;
}
/** Its status at the end of a day, or null if it was not there yet. */
export function statusOn(m, day) {
  if (madeAt(m) && dayOf(madeAt(m)) > day) return null;
  let now = 'open';
  for (const [at, s] of changesOf(m)) if (dayOf(at) <= day) now = s;
  return now;
}
/** The days on which somebody was on site: pins were made or given a status. Newest first. */
export function visitDays(pins) {
  const days = new Set();
  for (const m of pins) { if (madeAt(m)) days.add(dayOf(madeAt(m))); for (const [at] of changesOf(m)) days.add(dayOf(at)); }
  return [...days].sort().reverse();
}
/** The last visit before today, as a day; '' on a first visit. */
export const lastVisit = (pins, today = dayOf()) => visitDays(pins).find(d => d < today) || '';

// ---- picking out -----------------------------------------------------------------------------------
/** What can be asked for, in the order of the menu. `since` is the day of the last visit; without one the last three mean nothing. */
export const SHOW = {
  all: { name: 'All pins', is: () => true },
  todo: { name: 'To do', is: isTodo },
  open: { name: 'Open', is: m => statusOf(m) === 'open' },
  rejected: { name: 'Not accepted', is: m => statusOf(m) === 'rejected' },
  late: { name: 'Overdue', is: (m, o) => daysLate(m, o.today) > 0 },
  fixed: { name: 'Fixed', is: m => statusOf(m) === 'fixed' },
  was: { name: 'To do on', since: true, is: (m, o) => { const s = statusOn(m, o.since); return s !== null && s !== 'fixed'; } },
  closed: { name: 'Fixed since', since: true, is: (m, o) => statusOf(m) === 'fixed' && !['fixed', null].includes(statusOn(m, o.since)) },
  fresh: { name: 'New since', since: true, is: (m, o) => statusOn(m, o.since) === null },
};
/** The pins that `want` lets through: { trade: null for all | name | '' for those without, show: a key of SHOW, since }. */
export const passes = (m, want, today = dayOf()) => isPin(m) && (want.trade == null || sameTrade(tradeOf(m), want.trade))
  && (SHOW[want.show] || SHOW.all).is(m, { today, since: want.since });

/** How things stand for these pins. */
export function tally(pins, { today = dayOf(), since = '' } = {}) {
  const n = k => pins.filter(m => SHOW[k].is(m, { today, since })).length;
  return { all: pins.length, todo: n('todo'), open: n('open'), rejected: n('rejected'), late: n('late'), fixed: n('fixed'), ...(since ? { was: n('was'), closed: n('closed'), fresh: n('fresh') } : { was: 0, closed: 0, fresh: 0 }) };
}
/** The trades to offer: the person's list, then those on the drawing that are not in it. */
export function tradesFor(own, pins = []) {
  const has = new Set(), out = (Array.isArray(own) ? own : TRADES).map(cleanTrade).filter(t => t && !has.has(t.toLowerCase()) && has.add(t.toLowerCase()));
  for (const t of [...new Set(pins.map(tradeOf).filter(Boolean))].sort()) if (!has.has(t.toLowerCase())) { out.push(t); has.add(t.toLowerCase()); }
  return out;
}
/** Sheet by sheet, then by number: the order one walks them in. */
export const walkOrder = (a, b) => a.page - b.page || a.n - b.n;
