// What a count that Redline found by itself (find-count.js) says of itself in the legend, the report and the PDF: the places nobody
// has looked at yet, and the sheets that could not be searched. Until that is done its number is not sure, and whoever reads it has to know.
//   m.alike = { by: 'redline', code, written, n, open: [{ x, y, kind, page }], missed: ['E103 (a scan)'], at }      on each sheet's count, `missed` on the first one
//     part    'lines' | 'picture': not all of the sheet that this one stands on was searched
//     only    this sheet alone was searched, of so many
// No DOM in here: it runs the same in the browser and in Node tests.
const NAMED = 6;             // sheets named one by one in a line of text; a set can have hundreds
const OTHERS = 'other sheets not searched', PART = { __proto__: null, lines: 'not all of it', picture: 'its picture' };
const alikeOf = m => (m && m.type === 'count' && m.alike && typeof m.alike === 'object' ? m.alike : null);
/** How a sheet of which only a part was searched stands under `missed`: "E103 (not all of it)". */
export const inPart = (name, part) => `${name} (${PART[part]})`;
const isPart = t => Object.values(PART).some(w => t.endsWith(` (${w})`));

/**
 * These counts of one name together: { found: how many of them Redline made, open: places not checked, missed: ['E103 (a scan)'],
 * only: each of them was made on one sheet alone, and there are more sheets than they stand on }.
 */
export function foundOf(counts) {
  const all = counts.map(alikeOf).filter(Boolean), pages = new Set(counts.map(m => m.page)).size;
  return {
    found: all.length,
    open: all.reduce((n, a) => n + (Array.isArray(a.open) ? a.open.length : 0), 0),
    missed: [...new Set(all.flatMap(a => (Array.isArray(a.missed) ? a.missed : [])).filter(t => typeof t === 'string' && t.trim()).map(t => t.trim()))],
    only: all.length > 0 && all.every(a => a.only > pages),
  };
}
/** What a count says in the legend of one sheet: what is open there, and whether all of that sheet was searched. Of the other sheets nothing. */
export function onSheet(m, page) {
  const a = alikeOf(m); if (!a) return m;
  return { ...m, alike: { ...a, only: 0, missed: m.page === page && PART[a.part] ? [inPart('this sheet', a.part)] : [], open: (a.open || []).filter(o => (o.page ?? m.page) === page) } };
}
/** What is still open, in words: ['3 not checked', 'E103 not searched', 'not all of E105 searched', 'other sheets not searched']. Why a sheet was not searched stands in the Excel file. */
export function openWords(counts) {
  const { open, missed, only } = foundOf(counts), bare = l => l.map(t => t.replace(/\s*\([^()]*\)$/, '')), none = bare(missed.filter(t => !isPart(t))), part = bare(missed.filter(isPart));
  const some = names => { const more = names.length - NAMED; return `${names.slice(0, more > 1 ? NAMED : NAMED + 1).join(', ')}${more > 1 ? ` and ${more} more sheets` : ''}`; };
  return [open ? `${open} not checked` : '', none.length ? `${some(none)} not searched` : '', part.length ? `not all of ${some(part)} searched` : '', only ? OTHERS : ''].filter(Boolean);
}
/** How they were counted, for the column How. */
export function howCounted(counts) {
  const { found, open, missed, only } = foundOf(counts);
  if (!found) return 'Counted on the drawing';
  return [`Found by Redline${found < counts.length ? ' and by hand' : ''}`, open ? `${open} not checked` : '', missed.length ? `not searched: ${missed.join(', ')}` : '', only ? OTHERS : ''].filter(Boolean).join(', ');
}
/** What the PDF says of one count while something is open: "D1: 24. Found by Redline, 3 not checked, E103 not searched." Else ''. It is the number of its sheet: that the others were not searched is said where they are added up. */
export function countWords(m) {
  const a = alikeOf(m); if (!a) return '';
  const missed = a.missed && a.missed.length || !PART[a.part] ? a.missed : [inPart('this sheet', a.part)], open = openWords([{ ...m, alike: { ...a, only: 0, missed } }]);
  return open.length ? `${String(m.label || '').replace(/\s+/g, ' ').trim() || 'Count'}: ${m.pts.length}. Found by Redline, ${open.join(', ')}.` : '';
}
