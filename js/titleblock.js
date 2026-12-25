// Reading sheet numbers and titles off the sheets themselves, for sets whose PDF has no bookmarks or page labels.
// One sheet alone does not say which of its many numbers is its own: a window tag or a board looks just the same. A set
// does. The title block sits in one spot, so the sheet number is what stands in the same place on every sheet and is
// different on each. Everything here works on plain lists of words, { text, x, y, size }, in view units.

const CODE = /^((?:[A-Z]{1,4}[-._ ]?)(?:\d{1,2}[.-]\d{1,5}|\d{1,5}(?:[.-]\d{1,3})?)[A-Z]?|\d{2,4}[A-Z]?)(?: +(?:REV\.? *)?[A-Z0-9]{1,2})?$/i;   // "CD01.01 a": number and revision
const CAPTION = /^(?:(?:SHEET|DRAWING|DRG|DWG)\b[ .]*(?:NUMBER|NO)?|(?:NUMBER|NO)\b)[ .:#-]*/i;
const JOB = /^(?:\d{4,6}|\d{2}-\d{3})[-_](?=[A-Z]{1,4}[-._]?\d)/i;                  // 2134-E102: the job in front is the same on every sheet
const NOT_ONE = /^(?:A[0-5]|(?:DB|MSB|MSSB|FFL|SSL|DN|GPO|RCD|CB|IP|REV|PAGE|PG|UNIT|ROOM|TYPE|ITEM|NSW|VIC|QLD|LOT|DP|SP|RL|AS|NZS)[-. ]?\d.*)$/i;
const REACH = 0.035;          // how far from the usual spot, in parts of the sheet: a sheet may be plotted a little off
const TALLEST = 4000;         // words looked at on one sheet

/** The sheet number in a piece of text that is a number and nothing else, or null. */
export function codeIn(text) {
  if (typeof text !== 'string' || text.length > 32) return null;
  const m = CODE.exec(text.trim().replace(CAPTION, '').replace(JOB, ''));
  return m && !NOT_ONE.test(m[1]) && /\d/.test(m[1]) ? m[1].toUpperCase().replace(/ /g, '') : null;
}
/** Words that could be a sheet's title: "GROUND FLOOR LIGHTING". */
function titleIn(text) {
  const s = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  return s.length >= 5 && s.length <= 90 && /\p{L}{3}/u.test(s) && !/[@:]|www\.|\d{4,}/i.test(s) ? s : null;
}

const edge = (u, v) => u < 0.22 || u > 0.7 || v < 0.12 || v > 0.78;

/** What each page has near its edges that `read` takes: [{ s, u, v, size }] by page. */
function gather(pages, read) {
  return pages.map(p => {
    const out = [];
    for (const w of ((p && p.words) || []).slice(0, TALLEST)) {
      const u = w.x / p.w, v = w.y / p.h;
      if (!(u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02) || !edge(u, v)) continue;
      const s = read(w.text);
      if (s) out.push({ s, u, v, size: w.size || 0 });
    }
    return out;
  });
}

const lettersOf = s => s.replace(/[^A-Z].*$/i, '').toUpperCase();
const nearest = (list, at, like) => {
  let best = null, by = Infinity;
  for (const c of list) {
    const off = Math.hypot(c.u - at.u, c.v - at.v);
    if (off > REACH) continue;
    // The usual letters in front count for more than being a little nearer.
    const score = off + (like && lettersOf(c.s) !== like ? REACH : 0);
    if (score < by) { by = score; best = c; }
  }
  return best;
};

/** The spot where the sheets differ most from each other: { u, v, letters, sheets, different } or null. */
function spotOf(found) {
  const cells = new Map(), C = 0.02;
  found.forEach((list, i) => { for (const c of list) { const k = `${Math.floor(c.u / C)},${Math.floor(c.v / C)}`; if (!cells.has(k)) cells.set(k, { u: 0, v: 0, n: 0, pages: new Set() }); const o = cells.get(k); o.u += c.u; o.v += c.v; o.n++; o.pages.add(i); } });
  let best = null;
  for (const o of [...cells.values()].sort((a, b) => b.pages.size - a.pages.size).slice(0, 60)) {
    const at = { u: o.u / o.n, v: o.v / o.n }, first = found.map(l => nearest(l, at));
    const count = new Map();
    for (const c of first) if (c) count.set(lettersOf(c.s), (count.get(lettersOf(c.s)) || 0) + 1);
    const letters = [...count].sort((a, b) => b[1] - a[1])[0];
    if (!letters) continue;
    const got = found.map(l => nearest(l, at, letters[0])).filter(Boolean), different = new Set(got.map(c => c.s)).size;
    const size = got.reduce((t, c) => t + c.size, 0) / got.length;
    const score = different * 10 - (got.length - different) * 5 + (letters[1] / got.length) * 4 + Math.min(3, size / 10)
      + (at.u > 0.6 && at.v > 0.6 ? 4 : 0) + (letters[0] ? 2 : 0);          // where title blocks are, and with a letter in front
    if (!best || score > best.score) best = { ...at, letters: letters[0], sheets: got.length, different, score };
  }
  return best;
}

/**
 * Where these sheets have their number, from at least three of them: a spot to give to numberAt, or null.
 * `pages` are { words, w, h }, not all of the set if it is long.
 */
export function numberSpot(pages) {
  if (pages.length < 3) return null;
  const s = spotOf(gather(pages, codeIn));
  // Bare numbers (101, 102) are easily something else, a dimension or a level: nearly every sheet must have one there.
  return s && s.different >= 3 && s.different >= s.sheets * 0.7 && s.sheets >= pages.length * (s.letters ? 0.5 : 0.85) ? { u: s.u, v: s.v, letters: s.letters } : null;
}
/** The sheet number of one page, given the spot. Null if there is none there. */
export function numberAt(page, spot) {
  const c = spot && nearest(gather([page], codeIn)[0], spot, spot.letters);
  return c ? c.s : null;
}

/** The same for titles, which are looked for around the number. */
export function titleSpot(pages, number) {
  if (pages.length < 3 || !number) return null;
  const near = gather(pages, titleIn).map(l => l.filter(c => Math.abs(c.u - number.u) < 0.2 && Math.abs(c.v - number.v) < 0.25)), on = new Map();
  for (const l of near) for (const s of new Set(l.map(c => c.s))) on.set(s, (on.get(s) || 0) + 1);
  // The same words on many sheets are the firm's name, the client's, or a caption.
  const common = new Set([...on].filter(([, n]) => n > Math.max(2, pages.length * 0.3)).map(([s]) => s));
  const s = spotOf(near.map(l => l.filter(c => !common.has(c.s))));
  return s && s.different >= 3 && s.different >= s.sheets * 0.6 && s.sheets >= pages.length * 0.6 ? { u: s.u, v: s.v, common } : null;
}
/** The title of one page, given the spot: the line there and the lines that go on from it, above and below. */
export function titleAt(page, spot) {
  if (!spot) return null;
  const c = nearest(gather([page], titleIn)[0].filter(x => !spot.common.has(x.s)), spot);
  if (!c) return null;
  const lines = gather([page], t => { const s = typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : ''; return /\p{L}{2}/u.test(s) && s.length <= 90 && !/:/.test(s) && !codeIn(s) && !spot.common.has(s) ? s : null; })[0];
  const all = [c], next = (from, way) => lines.find(l => {
    const down = (l.v - from.v) * page.h * way;
    return !all.some(x => x.s === l.s) && down > 0.7 * c.size && down < 2.1 * c.size && Math.abs(l.size - c.size) < c.size * 0.12 && Math.abs(l.u - c.u) < 0.05;
  });
  for (let l = c, n = 0; n < 2 && (l = next(l, 1)); n++) all.push(l);
  for (let l = c, n = 0; n < 2 && (l = next(l, -1)); n++) all.unshift(l);
  return all.map(l => l.s).join(' ').slice(0, 90);
}

/** A few pages spread through a set of `count`, `most` at the most. */
export const spread = (count, most = 12) => (count <= most ? Array.from({ length: count }, (_, i) => i) : Array.from({ length: most }, (_, i) => Math.round((i * (count - 1)) / (most - 1))));
