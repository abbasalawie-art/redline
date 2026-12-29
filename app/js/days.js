// Days and moments, written one way everywhere: "24 Dec 2026", with the hour "24 Dec 2026, 1:37 PM".
// No DOM in here: it runs the same in the browser and in Node tests.
//
// A day that somebody chooses (when a defect is due, the date on a stamp) is text, "2026-12-24", and never a moment: no time zone can move it.
// The words are the same on every device, whatever its language: Redline reads them again when a file comes back from Revu.
const DAY = /^(\d{4})-(\d\d)-(\d\d)$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const two = n => String(n).padStart(2, '0');

const partsOf = day => { const t = DAY.exec(day || ''); return t ? [Number(t[1]), Number(t[2]), Number(t[3])] : null; };
const utc = day => { const p = partsOf(day); return p ? Date.UTC(p[0], p[1] - 1, p[2]) : NaN; };
const dayAt = ms => new Date(ms).toISOString().slice(0, 10);
/** A moment as it is found in files and in the store: a Date, milliseconds or ISO. Null if it is none. */
const moment = at => { const d = new Date(typeof at === 'number' || at instanceof Date || (at && typeof at === 'string') ? at : NaN); return Number.isNaN(d.getTime()) ? null : d; };

/** The day of a moment, by the clock on the wall here. '' if it is none. */
export const dayOf = (at = Date.now()) => { const d = moment(at); return d ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` : ''; };
export const today = () => dayOf();
/** Is it one the calendar has? */
export const isDay = day => { const t = utc(day); return Number.isFinite(t) && dayAt(t) === day; };
export const addDays = (day, n) => dayAt(utc(day) + n * 864e5);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);

/** "24 Dec 2026". `week`: "Thu 24 Dec 2026". `year: false` leaves this year out, and no other. '' if it is not a day. */
export function dayText(day, { year = true, week = false } = {}) {
  const p = partsOf(day);
  if (!p) return '';
  return `${week ? `${WEEK[new Date(utc(day)).getUTCDay()]} ` : ''}${p[2]} ${MONTHS[p[1] - 1]}${year || p[0] !== new Date().getFullYear() ? ` ${p[0]}` : ''}`;
}
/** The day of a moment, in words. '' if there is none. */
export const dateText = at => (moment(at) ? dayText(dayOf(at)) : '');
/** "1:37 PM", with `seconds` "1:37:05 PM". */
export const clockText = (at, seconds = false) => { const d = moment(at); return d ? `${d.getHours() % 12 || 12}:${two(d.getMinutes())}${seconds ? `:${two(d.getSeconds())}` : ''} ${d.getHours() < 12 ? 'AM' : 'PM'}` : ''; };
/** "24 Dec 2026, 1:37 PM". '' if it is not a moment. */
export const timeText = at => (moment(at) ? `${dayText(dayOf(at))}, ${clockText(at)}` : '');
/** When something was saved or read: "today at 1:37 PM", "yesterday at 9:05 AM", else the day. */
export function ago(at, now = Date.now()) {
  const day = dayOf(at), n = daysBetween(day, dayOf(now));
  return n === 0 ? `today at ${clockText(at)}` : n === 1 ? `yesterday at ${clockText(at)}` : dayText(day);
}

/**
 * A day somebody typed, here or in Revu: 2026-12-31, 31/12/2026 (day first, as here), 31 Dec 2026, or 31 Dec without a year: then it is the
 * next one from `from` on. '' if it is none.
 */
export function readDay(text, from = today()) {
  const s = String(text || '').trim();
  let t = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), day = '';
  if (t) day = `${t[1]}-${two(t[2])}-${two(t[3])}`;
  else if ((t = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d\d)$/.exec(s))) day = `${t[3].length === 2 ? `20${t[3]}` : t[3]}-${two(t[2])}-${two(t[1])}`;
  else if ((t = /^(?:[a-z]{3,9}\.?,?\s+)?(\d{1,2})\s+([a-z]{3})[a-z]*\.?(?:,?\s+(\d{4}))?$/i.exec(s))) {
    const rest = `${two(MONTHS.findIndex(m => m.toLowerCase() === t[2].toLowerCase()) + 1)}-${two(t[1])}`, y = Number(from.slice(0, 4));
    day = t[3] ? `${t[3]}-${rest}` : `${from.slice(5) > rest ? y + 1 : y}-${rest}`;
  }
  return isDay(day) ? day : '';
}
