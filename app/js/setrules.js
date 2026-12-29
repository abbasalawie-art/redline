// The checks of a drawing set: what does not fit together, said in words with the sheets it is about. DOM-free.
// A flag that cries wolf makes the list worthless, so every rule here first asks whether the set itself is that regular:
// a revision that differs says something only where all the others agree. And what could not be read or compared is said: silence would look
// as if all were well (whatWasRead, saidFirst, saidRead, saidList).
import { readBlocks, sameRev, revKey, nextRev, statusIn, lastRow, runOf, markOf } from './blockread.js';
import { ratiosHere, distinct } from './scales.js';
import { calm } from './sheets.js';
import { dayText } from './days.js';

const flat = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** For comparing numbers: "E-101" is E101, but 10.1 is not 101. */
const keyOf = s => (/[A-Z]/i.test(s || '') ? flat(s) : String(s || '').replace(/\s/g, ''));
const words = s => String(s || '').toUpperCase().replace(/&/g, ' AND ').split(/[^A-Z0-9]+/).filter(Boolean);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** "E101, E102 and E104", cut short after `most`. */
export function listed(names, most = 6) {
  const l = names.length > most + 1 ? [...names.slice(0, most), `${names.length - most} more`] : names;
  return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
}

// ---- the file name ----------------------------------------------------------------
const stem = name => String(name || '').replace(/\.pdf$/i, '').replace(/(?:\s*\(\d\)|\s+-?\s*copy(?:\s*\(?\d+\)?)?)+$/i, '').trim();
const pieces = s => [...s.matchAll(/[A-Z]+\d*|\d+[A-Z]?(?![A-Z])|\d+/gi)].map(m => ({ t: m[0].toUpperCase(), at: m.index, end: m.index + m[0].length }));
/** Where a number stands in a file name, in whole pieces and whatever is between them: [from, to] or null. */
function findIn(s, number) {
  const want = flat(number), p = pieces(s);
  if (!want) return null;
  for (let i = 0; i < p.length; i++) {
    let k = '';
    for (let j = i; j < p.length && k.length < want.length; j++) { k += p[j].t; if (k === want && p[j].end - p[i].at <= want.length + 8) return [p[i].at, p[j].end]; }
  }
  return null;
}
const PAPER_SIZE = /^A[- ]?[0-4]$/i;
/** The sheet number a file name seems to begin with, or null: "12345_A.120_WALLS (G)" → "A.120", "E-101_C" → "E-101". */
export function numberFromName(name) {
  const s = stem(name).replace(/^\d{4,8}[-_ ]+(?=[A-Z]{1,5}[-._ ]?\d)/i, '');
  const m = /^(?:\d{4,8}-)?(?:[A-Z]{1,6}\d*[-.]){0,6}(?:[A-Z]{1,6}[-. ]?)?\d[A-Z0-9]*(?:[-.][A-Z]{0,5}\d[A-Z0-9]*|-[A-Z]{2,4}(?=-\d)){0,5}(?=$|[\s_[(,-])/i.exec(s);
  if (!m || !/[A-Z]/i.test(m[0]) || /^(?:REV|LEVEL|LVL|SHEET|PAGE|UNIT|LOT|STAGE)/i.test(m[0]) || PAPER_SIZE.test(m[0])) return null;
  return m[0].replace(/^(\d{6}-)(?=\d{6}-)/, '');
}
/** The revision in a file name: "E101[C]", "E-101_C", "(G)", "Rev C", "-REV P1". `number` helps to find a letter that follows it. */
export function revFromName(name, number) {
  const s = stem(name);
  let m = /\[\s*([A-Z]{0,2}\d{0,3})\s*\]/i.exec(s);
  if (m && m[1]) return m[1];
  m = /(?:^|[\s_\-.,(])(?:REV(?:ISION)?|ISSUE)[\s._-]*([A-Z]{0,2}\d{1,3}|[A-Z]{1,2})(?=$|[\s_\-.,)])/i.exec(s);
  if (m && !/^(?:TO|OF|NO|AS|ON|IN|BY)$/i.test(m[1])) return m[1];
  const at = number && findIn(s, number), rest = at && s.slice(at[1]);
  // What stands in brackets at the very end is the revision, and "K12" after the number is not: "D-210 K12 SHELF (A)".
  m = /[\s_]\(([A-Z]|[A-Z]?\d{1,2})\)$/.exec(s);
  if (m && rest && !/^[_ -]?\(/.test(rest) && /^[A-Z]/.test(m[1])) return m[1];
  m = rest && /^(?:[_ -]?\(\s*([A-Z]{0,2}\d{1,2}|[A-Z])\s*\)|[_ -]([A-Z]|[A-Z]\d{1,2})(?=$|[_ ](?!-|\w{1,2}$)))/i.exec(rest);
  // A lone letter after a space only counts where the title starts at once after it: "E101 J_LIGHTING", not "E101 A WING".
  if (m && (m[1] || /^[_-]/.test(rest) || /^ [A-Z]\d{0,2}(?:$|_)/i.test(rest))) return m[1] || m[2];
  m = /[\s_]\(([A-Z])\)(?=$|\s*-)/.exec(s);
  return m ? m[1] : null;
}
// "E103-B-GROUND FLOOR" and "E103 GROUND FLOOR B" may give a revision, or a wing. That shows only in the names of the other files.
const FLOORS = /\b(?:LEVELS?|LVL|FLOORS?|BASEMENT|STAGE|PART|ZONE|SHEET|SHT|UNIT|BLOCK|BUILDING|TOWER|TYPE|AREA|CORE|WING|OPTION|NO|PLAN|SECTION|ELEVATION|DETAIL|GRID|PHASE|LOT|TO|AND|OF)[\s_.-]*$/i;
const MAYBE = [
  (s, number) => { const at = number && findIn(s, number), m = at && /^[_ -]([A-Z]{0,2}\d{1,2}|[A-Z])(?=[_ -])/i.exec(s.slice(at[1])); return m ? m[1] : null; },
  (s, number) => { const at = number && findIn(s, number), m = at && /^(.*\p{L}{3}.*)[_ -]([A-Z]{0,2}\d{1,2}|[A-Z])$/iu.exec(s.slice(at[1])); return m && !FLOORS.test(m[1]) ? m[2] : null; },
];
/** The revisions in the names of a set's files: `files` [{ file, number, rev: what the block says }] → one for each, or null. */
export function revsInNames(files) {
  const out = files.map(f => revFromName(f.file, f.number));
  for (const way of MAYBE) {
    const got = files.map((f, i) => (out[i] ? null : way(stem(f.file), f.number))), both = files.filter((f, i) => got[i] && f.rev).length, right = files.filter((f, i) => got[i] && f.rev && sameRev(got[i], f.rev)).length;
    if (right > 2 && right >= 0.7 * both) got.forEach((g, i) => { out[i] ??= g; });
  }
  return out;
}
/** Numbers a file name may be giving, for the reader to look for in the block. */
export function hintsFromName(name) {
  const p = pieces(stem(name)).slice(0, 9), out = new Set(), n = numberFromName(name);
  if (n) out.add(n);
  for (let i = 0; i < Math.min(p.length, 3); i++) { let k = ''; for (let j = i; j < Math.min(p.length, i + 7); j++) { k += p[j].t; if (/\d/.test(k) && /[A-Z]/.test(k) && k.length < 30) out.add(k); } }
  return [...out];
}
/** What a file name says about a sheet whose number is read: { has, other } — `other` a number of the same make that is not this one. */
export function nameAgainst(name, number) {
  const s = stem(name);
  if (findIn(s, number)) return { has: true, other: null };
  const n = numberFromName(name), make = t => keyOf(t).replace(/\d/g, '0');
  return { has: false, other: n && number && make(n) === make(number) ? n : null };
}

/** The title in a file name: what is left without the number, the revision and dates. */
export function titleFromName(name) {
  const s = stem(name), n = numberFromName(name), at = n && findIn(s, n);
  const t = (at ? s.slice(at[1]) : s).replace(/\[[^\]]{0,5}\]|\([A-Z]?\d{0,2}\)/gi, ' ').replace(/[\s_-]*\b(?:REV(?:ISION)?|ISSUE)[\s._-]*[A-Z]{0,2}\d{0,3}\b/gi, ' ').replace(/_/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '').replace(/\s+/g, ' ');
  return /\p{L}{3}/u.test(t) ? t : null;
}
const read = f => f === 'block' || f === 'table';
/** The revision a sheet says it is at, for the rules and in words. "-" is one as well: the sheet that was left there is the one to find. */
export const revIn = r => r.rev || (r.inBlock === '' ? r.none || '-' : '');
/** The same, to be held against the table, the list or the file name: "n/a" says that the block does not give it, not that there is none. */
const revSaid = r => { const t = revIn(r); return /^N/i.test(t) && r.inBlock === '' ? '' : t; };
/**
 * Reads a set: one row per sheet. `pages`: [{ file, single, page, w, h, items, shx, vps, book: { code, name } from bookmarks, lost: it could not
 * be opened }]. `wrong` as for readBlocks. What the title block does not give is taken from the bookmark or the file name, and `from` says so.
 */
export function readSet(pages, { wrong } = {}) {
  const got = readBlocks(pages.map(p => ({ w: p.w, h: p.h, items: p.items, shx: p.shx, ready: p.ready, hints: [...(p.book && p.book.code ? [p.book.code] : []), ...(p.book && p.book.name ? hintsFromName(p.book.name) : []), ...(p.single ? hintsFromName(p.file) : [])] })), { wrong });
  const rows = got.map((r, i) => {
    const p = pages[i], from = { ...r.from }, book = p.book || {}, row = { ...r, from, file: p.file, single: !!p.single, page: p.page, src: p.src || 0, vps: p.vps || null, lost: !!p.lost, bookmark: book.name || '' };
    if (!row.number && !row.prose) {
      const file = p.single ? numberFromName(p.file) : null, n = file || numberFromName(book.name) || book.code || null;
      if (n && !PAPER_SIZE.test(n)) { row.number = n.toUpperCase(); from.number = file ? 'file' : 'bookmark'; }
    }
    if (!row.title) {
      const file = p.single ? titleFromName(p.file) : null;
      row.title = file || (book.name && titleFromName(book.name)) || null; from.title = row.title ? (file ? 'file' : 'bookmark') : null;
    }
    if (row.title && flat(row.title) === flat(row.number)) { row.title = null; from.title = null; }
    if (row.title && !read(from.title) && row.rev) row.title = row.title.replace(new RegExp(`\\s*(?:[-_([]\\s*|[-_([ ]\\s*REV(?:ISION)?[ .]*)${row.rev.replace(/\W/g, '\\$&')}[)\\]]?$`, 'i'), '') || row.title;      // "E14 - Lighting-A" is at A
    if (row.title && row.number && row.title.toUpperCase().startsWith(row.number.toUpperCase())) row.title = row.title.slice(row.number.length).replace(/^[\s\-_:.,]+(?=\S{3})/, '') || row.title;
    if (!row.rev && row.inBlock !== '' && p.single && !row.heads) { row.rev = revFromName(p.file, row.number); from.rev = row.rev ? 'file' : null; }
    return row;
  });
  withTheirText(rows, pages);
  // Names that begin with the job number say nothing about the single sheet: "JOB5150 - EL300", "JOB5150 - EL301". What comes next in them does, if it is another in each.
  const taken = rows.filter(r => r.number && !read(r.from.number)), alike = new Map(), next = r => { const at = r.from.number === 'file' && findIn(stem(r.file), r.number); return (at && numberFromName(stem(r.file).slice(at[1]).replace(/^[^A-Z0-9]+/i, ''))) || ''; };
  for (const r of taken) put(alike, flat(r.number), r);
  for (const l of alike.values()) {
    const after = l.map(next), each = l.length > 1 && after.every(Boolean) && new Set(after.map(flat)).size === l.length;
    if (each || (l.length > 2 && l.length > 0.5 * taken.length)) l.forEach((r, k) => { r.number = each ? after[k].toUpperCase() : null; r.from.number = each ? 'file' : null; });
  }
  // A bookmark is only as good as the blocks beside it: of a report it is a heading, and "05" among E101 and E102 says where the page is.
  const own = rows.filter(r => r.number && read(r.from.number)), letter = own.filter(r => /[A-Z]/i.test(r.number)).length > 0.5 * own.length;
  for (const r of rows) if (r.from.number === 'bookmark' && (nothing(whatWasRead(rows)) || (letter && !/[A-Z]/i.test(r.number)))) { r.number = null; r.from.number = null; }
  return rows;
}

/** A page with only a picture among the pages of a report, and the first page of a specification with its frame, are no drawings either. Pages of that size in the same file show it. */
function withTheirText(rows, pages) {
  const of = (i, j) => rows[i] && rows[j] && rows[i].src === rows[j].src && Math.abs(pages[i].w - pages[j].w) < 3 && Math.abs(pages[i].h - pages[j].h) < 3, sizes = new Map(), letters = r => String(r.number).replace(/[^A-Z]/gi, '').toUpperCase();
  rows.forEach((_, i) => { const g = [...sizes.values()].find(l => of(l[0], i)); if (g) g.push(i); else sizes.set(i, [i]); });
  const gone = [];
  for (const l of sizes.values()) {
    const text = l.filter(i => rows[i].prose).length;
    if (text > 2 && text > 0.5 * l.length) gone.push(...l.filter(i => !rows[i].prose && !rows[i].framed));
  }
  rows.forEach((r, i) => {
    if (r.prose || !r.framed || pages[i].w > 900 || of(i - 1, i) || ![1, 2, 3].every(k => of(i, i + k) && (rows[i + k].prose || gone.includes(i + k)))) return;
    if (!(r.number && rows.some(o => o !== r && !o.prose && o.number && letters(o) === letters(r)))) gone.push(i);
  });
  for (const i of gone) { rows[i].prose = true; rows[i].number = null; rows[i].from.number = null; }
}

// ---- what was read, and what follows from it -----------------------------------------------
const FIELDS = [['number', 'number'], ['title', 'title'], ['rev', 'revision'], ['date', 'date']];
const ENOUGH = 0.9;                // so many of the sheets must have given a number, and a revision, before "Nothing found" may stand alone
/**
 * How much of a set was read out of its title blocks: { sheets, number, title, rev, date: on so many, cannot: what no sheet gave, other: numbers from
 * bookmarks and file names, lost: sheets that could not be opened, failed: PDFs that could not }.
 */
export function whatWasRead(rows, failed = 0, gone = 0) {
  const l = rows.filter(r => !r.prose), has = (r, k) => (r[k] && read(r.from[k])) || (k === 'rev' && r.inBlock === ''), out = { sheets: l.length };
  for (const [k] of FIELDS) out[k] = l.filter(r => has(r, k)).length;
  out.cannot = l.length ? FIELDS.map(f => f[0]).filter(k => (k === 'number' ? !l.some(r => r.number) : !out[k])) : [];
  out.other = { bookmark: l.filter(r => r.number && r.from.number === 'bookmark').length, file: l.filter(r => r.number && r.from.number === 'file').length };
  // With text there and still nothing read, "lines or pictures" would be wrong: one or two sheets are too few to learn a block without captions.
  if (nothing(out) && l.length < 3 && l.some(r => !r.blank && !r.lost)) out.few = true;
  return { ...out, lost: l.filter(r => r.lost).length, failed, ...(gone ? { gone } : {}) };
}
const nothing = r => !(r.number + r.title + r.rev + r.date);
/** May it say "Nothing found" and no more? Only where nearly every sheet gave its number and its revision, and no file was left unread. */
export const mayStandAlone = r => r.sheets > 0 && !r.failed && !r.gone && !r.lost && r.number >= ENOUGH * r.sheets && r.rev >= ENOUGH * r.sheets;
/** What a set still has of each level: { wrong, look, unread }. */
export const byLevel = flags => Object.fromEntries(['wrong', 'look', 'unread'].map(k => [k, flags.filter(f => f.level === k)]));
/**
 * The first line: how much is wrong and how much is only worth a look. `flags` are the findings without the `fine` ones, which it does not pass over. A sheet that could
 * not be read is none of them. '' where nothing could be read, as then there is nothing to say about the set.
 */
export function saidFirst(flags, r, fine = 0) {
  const { wrong, look, unread } = byLevel(flags);
  if (nothing(r)) return '';
  if (wrong.length || look.length) return `${[wrong.length ? `${many(wrong.length, 'thing')} wrong or missing` : '', look.length ? `${wrong.length ? look.length : many(look.length, 'thing')} worth a look` : ''].filter(Boolean).join(' and ')} in ${many(r.sheets, 'sheet')}`;
  const all = mayStandAlone(r) && !unread.length;
  return `Nothing ${fine ? 'else ' : ''}found${all ? ` in ${many(r.sheets, 'sheet')}` : ', but not everything could be read'}${fine ? `${all ? ', ' : '. '}${many(fine, 'thing')} ${fine === 1 ? 'is' : 'are'} marked as fine${all ? '' : '.'}` : ''}`;
}
const start = t => t.charAt(0).toUpperCase() + t.slice(1);
/** The second: what was read, what is missing, and what therefore could not be checked. */
export function saidRead(r) {
  const more = [r.lost ? `${many(r.lost, 'sheet')} could not be opened.` : '', r.failed ? `${many(r.failed, 'PDF')} could not be read.` : '', r.gone ? `${many(r.gone, 'PDF')} ${r.gone === 1 ? 'is' : 'are'} no longer there.` : ''];
  if (!r.sheets) return ['There are no drawings here: the pages look like those of a report.', ...more].filter(Boolean).join(' ');
  if (nothing(r)) return [r.few ? 'No title block could be read here. It is lines or a picture, not text, or it has no captions: then three sheets of the set are needed to tell what is what.' : 'No title blocks could be read here: they are lines or pictures, not text.', ...more].filter(Boolean).join(' ');
  const few = FIELDS.filter(([k]) => k !== 'title' && r[k] && r[k] < ENOUGH * r.sheets), cannot = FIELDS.filter(([k]) => r.cannot.includes(k)).map(f => `${f[1]}s`), names = [r.other.bookmark, r.other.file];
  return [`Read: ${FIELDS.map(([k, one]) => (r[k] ? many(r[k], one) : `no ${one}s`)).join(', ')}.`,
    cannot.length ? `${start(listed(cannot))} could not be checked.` : '',
    few.length ? `${start(few.map(([k, one], i) => (i ? `${one}s on ${r[k]}` : `${one}s could be checked on ${r[k]} of ${many(r.sheets, 'sheet')}`)).join(', '))}.` : '',
    names[0] || names[1] ? `${many(names[0] + names[1], 'number')} ${names[0] + names[1] === 1 ? 'is' : 'are'} from the ${[names[0] ? 'bookmarks' : '', names[1] ? 'file names' : ''].filter(Boolean).join(' and the ')}.` : '', ...more].filter(Boolean).join(' ');
}
/**
 * Where the sheets are at several revisions, one revision has several dates or the sheets several sizes, and no finding says so: which. Whether that is meant nobody can know, but
 * "Nothing found" alone would sound as if they were all alike. '' where they are.
 */
export function saidRevs(rows, check) {
  const away = new Set((check.others || []).flatMap(o => o.rows)), l = rows.map((r, i) => ({ r, i })).filter(({ r, i }) => !r.prose && !away.has(i) && revIn(r)), out = [];
  const groups = (list, key) => { const by = new Map(); for (const x of list) { const k = key(x.r); if (!by.has(k)) by.set(k, []); by.get(k).push(x); } return [...by.values()].sort((a, b) => b.length - a.length); };
  const on = (g, what) => `${what(g[0].r)} on ${g.length < 3 && g.every(x => x.r.number) && new Set(g.map(x => x.r.number)).size === g.length ? listed(g.map(x => x.r.number)) : many(g.length, 'sheet')}`;
  const say = (gs, what) => { const rest = gs.slice(4); return [...gs.slice(0, 4).map(g => on(g, what)), ...(rest.length ? [`${rest.length} more on ${many(rest.flat().length, 'sheet')}`] : [])].join(', '); };
  const revs = groups(l, r => revKey(revIn(r))), told = new Set(check.flags.filter(f => ['rev', 'list-rev', 'table', 'name-rev'].includes(f.kind)).flatMap(f => f.sheets));
  if (revs.slice(1).flat().some(x => !told.has(x.i))) out.push(`Revisions: ${say(revs, revIn)}.`);
  const days = revs.length ? groups(revs[0].filter(x => x.r.day), r => r.day) : [], dated = new Set(check.flags.filter(f => ['dates', 'rev'].includes(f.kind)).flatMap(f => f.sheets));
  if (days.slice(1).flat().some(x => !dated.has(x.i))) out.push(`Dates of revision ${revIn(revs[0][0].r)}: ${say(days, dayIn)}.`);
  const sizes = groups(rows.map((r, i) => ({ r, i })).filter(({ r, i }) => !r.prose && !away.has(i) && r.paper), r => r.paper), shown = new Set(check.flags.filter(f => f.kind === 'paper').flatMap(f => f.sheets));
  if (sizes.slice(1).flat().some(x => !shown.has(x.i))) out.push(`Paper: ${say(sizes, r => r.paper)}.`);
  return out.join(' ');
}
/** The third: is there a list of the drawings, and what cannot be noticed without one. */
export const saidList = (rows, list) => (list ? `Drawing list on ${listed(list.pages.map(i => rows[i].number || `sheet ${i + 1}`))}: ${many(list.rows.length, 'drawing')}.${list.more ? ` ${many(list.more, 'sheet')} here ${list.more === 1 ? 'is' : 'are'} not in it.` : ''}` : 'No drawing list found: only gaps in the numbering can be noticed, not sheets missing at the end or a whole series.');

// ---- numbers in a row ---------------------------------------------------------------
/** "E101" → { head: 'E', n: 101, wide: 3, tail: '' }; "AR02.04" → head 'AR02.', n 4. */
export function splitNumber(number) {
  const m = /^(.*?)(\d+)[.-]?([A-Z]?)$/i.exec(String(number || '').trim());
  return m ? { head: m[1].toUpperCase(), n: +m[2], wide: m[2].length, tail: m[3].toUpperCase() } : null;
}
const joinNumber = (head, n, wide) => head + String(n).padStart(wide, '0');
/** The numbers that seem to be left out: [{ missing: ['E103'], before, after }]. */
export function gapsIn(numbers) {
  const rows = new Map(), out = [];
  for (const x of new Set(numbers)) {
    const s = splitNumber(x);
    if (!s) continue;
    const key = `${s.head}|${s.wide}|${s.wide > 2 ? Math.floor(s.n / 100) : ''}`;                        // a new hundred is a new part of the set
    if (!rows.has(key)) rows.set(key, new Map());
    rows.get(key).set(s.n, { ...s, x });
  }
  for (const [key, row] of rows) {
    const l = [...row.values()].sort((a, b) => a.n - b.n);
    // Of two alone nobody can tell, unless another hundred counts on through the same place: E101, E103 beside E201, E202, E203.
    if (l.length === 2 && l[0].wide > 2 && l[1].n - l[0].n === 2 && [...rows].some(([k, o]) => k !== key && k.split('|', 2).join() === key.split('|', 2).join() && [0, 1, 2].every(d => [...o.keys()].some(n => n % 100 === l[0].n % 100 + d)))) out.push({ missing: [joinNumber(l[0].head, l[0].n + 1, l[0].wide)], before: l[0].x, after: l[1].x });
    if (l.length < 3) continue;
    // Runs of numbers: a jump to a new ten (E105 → E110 or H1-05 → H1-11) starts one, and so does a jump of more than three.
    const runs = [[l[0]]];
    for (const s of l.slice(1)) { const run = runs[runs.length - 1], last = run[run.length - 1], d = s.n - last.n; if (d > 4 || (d > 1 && s.n % 10 < 2 && Math.floor(s.n / 10) > Math.floor(last.n / 10))) runs.push([s]); else run.push(s); }
    for (const run of runs) {
      const first = run[0], end = run[run.length - 1];
      if (run.length < 2 || run.length / (end.n - first.n + 1) < 0.6) continue;                           // only every second or fifth number is used
      if (run.length === 2 && l.length < 4) continue;
      if (run.length > 2 && run.every((s, i) => !i || s.n - run[i - 1].n === run[1].n - first.n)) continue;    // E110, E112, E114: that is how they count
      run.slice(1).forEach((s, i) => { const a = run[i]; if (s.n - a.n > 1) out.push({ missing: Array.from({ length: s.n - a.n - 1 }, (_, k) => joinNumber(a.head, a.n + 1 + k, a.wide)), before: a.x, after: s.x }); });
    }
  }
  return out;
}

// ---- the rules ------------------------------------------------------------------------
const put = (map, k, i) => { if (!map.has(k)) map.set(k, []); map.get(k).push(i); };
/** Is the page of another size than every one the block names? Many blocks give the scale for two: "1:100 @ A1, 1:200 @ A3". */
const otherPaper = r => !!r.printed && !!r.paper && r.printed !== r.paper && !(r.papers || []).includes(r.paper);
/** The value most of them have: { value, count, share } by `key`. */
function usual(list, key) {
  const by = new Map();
  for (const x of list) { const k = key(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const top = [...by.values()].sort((a, b) => b.length - a.length)[0];
  return top ? { value: top[0], count: top.length, share: top.length / list.length, others: by.size - 1 } : null;
}
const LEVELS = /\b(?:(BASEMENT|LOWER BASEMENT|UPPER BASEMENT|LEVEL|LVL|L|B|TOWER|BUILDING|BLOCK|STAGE|ZONE|SHEET)[ -]?(\d{1,3})|(GROUND|ROOF|MEZZANINE|PODIUM|PENTHOUSE))\b/g;
const levels = t => new Set([...String(t || '').toUpperCase().matchAll(LEVELS)].map(m => (m[3] ? m[3] : `${({ LVL: 'LEVEL', L: 'LEVEL', B: 'BASEMENT' })[m[1]] || m[1]} ${+m[2]}`)));
/** Do two titles speak of different floors or buildings? Only what both name can disagree. */
function levelsDiffer(a, b) {
  const A = levels(a), B = levels(b), kind = x => (/^(?:GROUND|ROOF|MEZZANINE|PODIUM|PENTHOUSE|LEVEL|BASEMENT)/.test(x) ? 'floor' : x.split(' ')[0]);
  for (const k of new Set([...A].map(kind))) {
    const x = [...A].filter(t => kind(t) === k), y = [...B].filter(t => kind(t) === k);
    if (x.length && y.length && !x.some(t => y.includes(t))) return [x[0], y[0]];
  }
  return null;
}
// "8 Smith St" and "8 Smith Street - Electrical services" are one project: other house numbers or none of the names are not.
const SHORT = { ST: 'STREET', RD: 'ROAD', AVE: 'AVENUE', AV: 'AVENUE', HWY: 'HIGHWAY', PDE: 'PARADE', DR: 'DRIVE', LN: 'LANE', PL: 'PLACE', CRES: 'CRESCENT', CR: 'CRESCENT', BLVD: 'BOULEVARD', TCE: 'TERRACE', CT: 'COURT' };
function otherProject(a, b) {
  const list = t => words(t).map(w => SHORT[w] || w), A = list(a), B = new Set(list(b)), short = A.length <= B.size ? A : [...B], long = new Set(A.length <= B.size ? B : A);
  const got = short.filter(w => long.has(w)).length, house = t => (/^\D{0,8}?(\d[\dA-Z]*(?:\s?[-/]\s?\d[\dA-Z]*)?)/i.exec(String(t).trim()) || [])[1];
  const bare = l => l.filter(w => !/\d/.test(w)).join(' '), nums = l => l.filter(w => /\d/.test(w)).join(' ');
  if (bare(A) === bare(list(b))) return nums(A) !== nums(list(b));                                        // the same words, another number
  return got < 0.6 * short.length || (house(a) && house(b) && flat(house(a)) !== flat(house(b)));
}
/** Is one of two words the other made short? "SCHM" of SCHEMATIC, "COMMS" of COMMUNICATIONS. */
const shortFor = (a, b) => { const [s, l] = a.length < b.length ? [a, b] : [b, a]; if (s.length < 3 || /\d/.test(s + l) || !l.startsWith(s.slice(0, 3))) return false; let k = 0; for (const c of l) if (c === s[k]) k++; return k === s.length; };
const likeness = (a, b) => { const A = [...new Set(words(a))], B = [...new Set(words(b))]; return A.filter(w => B.some(o => w === o || shortFor(w, o))).length / Math.max(1, Math.min(A.length, B.length)); };
/** How much two titles have in common, 0 to 1. */
const union = (a, b) => { const A = new Set(words(a)), B = new Set(words(b)); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, A.size + B.size - n); };
const sentence = t => t.charAt(0) + t.slice(1).toLowerCase();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The date of a sheet or of a row of its table, as it is said: "9 Oct 2026", "Oct 2026", or as it stands there. */
export function dayIn({ day, date }) {
  if (!day) return date || '';
  const [y, m, d] = [Math.floor(day / 1e4), Math.floor(day / 100) % 100, day % 100];
  return d ? dayText(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`) : `${MON[m - 1]} ${y}`;
}
/** The name of a job without the shouting: "12-14 SAMPLE ST, NEWTOWN NSW" → "12-14 Sample St, Newtown NSW". */
export const named = t => (/\p{Ll}/u.test(t || '') ? t : String(t || '').replace(/\p{L}[\p{L}'’]*/gu, w => (/^(?:AND|OF|THE|FOR|AT|IN|ON)$/.test(w) ? w.toLowerCase() : w.length > 3 || SHORT[w] ? sentence(w) : w)).replace(/^\p{L}/u, x => x.toUpperCase()));
const HARD = new Set(['Preliminary', 'For construction', 'For tender', 'As built', 'Concept', 'Draft', 'Not for construction']);

/**
 * The list of the drawings among the lists found on the sheets `idx`: { page, pages, rows, hits } or null. `pages`: the sheets it stands on, `page` the
 * first of them; each of its rows has the `page` it was read from.
 */
// A number kept free in a list is no sheet that is missing, and "01-LIGHTING" over a part of it is no number.
const SPARE = /^\W*(?:SPARE|NOT (?:USED|ISSUED|IN USE)|DELETED|VOID|OMITTED|CANCELLED|WITHDRAWN|SUPERSEDED|RESERVED)\W*$/i, PARTHEAD = /^\d{1,3}[ -][A-Z][A-Z ]{3,}$/i;
export function drawingList(rows, idx = rows.map((_, i) => i)) {
  const have = new Set(idx.map(i => keyOf(rows[i].number)).filter(Boolean)), hitsOf = l => l.rows.filter(x => have.has(keyOf(x.number))).length, enough = l => hitsOf(l) >= 3 && hitsOf(l) >= 0.3 * l.rows.length;
  let best = null;
  for (const page of idx) for (const l of rows[page].lists || []) { const hits = hitsOf(l); if (enough(l) && (!best || hits > best.hits)) best = { page, rows: l.rows, hits }; }
  if (!best) return null;
  // A long list stands in several columns on the same sheet.
  const all = new Map(), pages = [], alike = l => l.named && l.rows.length > 3 && sameMake(l.rows[0].number, best.rows[0].number);
  const take = (page, l) => { if (!pages.includes(page)) pages.push(page); for (const x of l.rows) if (!all.has(keyOf(x.number)) && !PARTHEAD.test(x.number)) all.set(keyOf(x.number), { ...x, page }); };
  for (const l of rows[best.page].lists) if (hitsOf(l) || alike(l)) take(best.page, l);
  // It may go on on other sheets. One with the same drawings once more is a copy, and may be an old one: not that.
  const at = idx.indexOf(best.page), order = idx.map((page, k) => ({ page, far: Math.abs(k - at) })).filter(o => o.far).sort((a, b) => a.far - b.far);
  for (const { page } of order) for (const l of rows[page].lists || []) {
    const next = pages.some(p => Math.abs(idx.indexOf(p) - idx.indexOf(page)) === 1);
    if ((enough(l) || (alike(l) && next)) && l.rows.filter(x => !all.has(keyOf(x.number))).length > 0.7 * l.rows.length) take(page, l);
  }
  pages.sort((a, b) => a - b);
  return { page: pages[0], pages, rows: [...all.values()], hits: [...all.keys()].filter(k => have.has(k)).length };
}
/** Numbers made alike: "E101", "E-204" and "e 17"; not "B.0000" and "B07.305", which is what other firms do. */
const sameMake = (a, b) => { const make = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]+(?=[A-Z])|([A-Z])[^A-Z0-9]+/g, '$1').replace(/\d+/g, '0'); return make(a) === make(b); };

/**
 * A folder often holds the sheets one by one and the whole set once more in one PDF. Such a copy is not checked with them:
 * every number would be there twice. Gives { rows, copies: [{ file, count, only, other: [{ row, its }] }] }; `only`: the numbers that no other file
 * has, which stay in `rows`; `other`: the sheets whose revision in the copy is another, row being the place in `rows`.
 */
export function withoutCopies(all) {
  const files = new Map();
  for (const r of all) { if (!files.has(r.src)) files.set(r.src, []); files.get(r.src).push(r); }
  if (files.size < 2) return { rows: all, copies: [] };
  const left = new Map(files), out = [], only = new Set();
  for (const [src, list] of [...files].sort((a, b) => b[1].length - a[1].length)) {
    const own = list.filter(r => r.number);
    if (own.length < 3) continue;
    const rest = new Map([...left].filter(([k]) => k !== src).flatMap(([, l]) => l.filter(r => r.number).map(r => [keyOf(r.number), r])));
    const both = own.filter(r => rest.has(keyOf(r.number)));
    if (both.length < 0.8 * own.length) continue;
    left.delete(src);
    const more = own.filter(r => !rest.has(keyOf(r.number)));                                              // in no other file: left out with the rest, nobody would check it
    more.forEach(r => only.add(r));
    out.push({ file: list[0].file, count: both.length, only: more.map(r => r.number), pairs: both.map(r => [rest.get(keyOf(r.number)), r]).filter(([a, b]) => revIn(a) && revIn(b) && !sameRev(revIn(a), revIn(b))) });
  }
  const rows = all.filter(r => left.has(r.src) || only.has(r));
  return { rows, copies: out.map(({ pairs, ...c }) => ({ ...c, other: pairs.map(([a, b]) => ({ row: rows.indexOf(a), its: revIn(b) })).filter(o => o.row >= 0) })) };
}

/** "SITE ADDRESS", "PROJECT NAME": what a block says before somebody fills it in. */
const UNFILLED = /^(?:(?:SITE|PROJECT|JOB|CLIENT|STREET) (?:ADDRESS|NAME|TITLE)\b|(?:ADDRESS|NAME|TITLE)(?: LINE)?(?: \d)?$|X{4})/i;
const ANY_JOB = /^(?:PROPOSED|NEW|DEVELOPMENT|REDEVELOPMENT|RESIDENTIAL|COMMERCIAL|INDUSTRIAL|MIXED|BUILDING|APARTMENTS?|TOWNHOUSES?|HOUSE|HOTEL|SCHOOL|TOWERS?|UPDATE|UPGRADE|FITOUT|ALTERATIONS?|ADDITIONS?|STAGE|LEVEL|ELECTRICAL|MECHANICAL|SERVICES|PROJECT|NORTH|SOUTH|EAST|WEST|STREET|ROAD|AVENUE|PLACE|PARK|LANE)$/;
/** Two sheets of one project? True, false, or null where they do not say enough. Only blocks of one design number their jobs alike. */
function sameProject(a, b) {
  const jobs = a.job && b.job && a.group === b.group ? keyOf(a.job) === keyOf(b.job) : null, says = r => [r.project, r.address].filter(Boolean), pairs = says(a).flatMap(x => says(b).map(y => [x, y]));
  if (jobs) return true;
  if (!a.project || !b.project) return null;
  if (pairs.some(([x, y]) => !otherProject(x, y))) return true;
  // Two firms call one job by two names. A word of its own in both is enough to say nothing.
  const own = t => words(t).filter(w => w.length > 3 && !/\d/.test(w) && !ANY_JOB.test(w)), street = says(a).some(x => /\d/.test(x)) && says(b).some(x => /\d/.test(x));
  return a.group !== b.group && !street && pairs.some(([x, y]) => own(x).some(w => own(y).includes(w))) ? null : false;
}
/**
 * The projects in what was read: { main: [row indexes], others: [{ project, rows }] }. A sheet that has another name in its block but a number that
 * belongs here (the list of the drawings has it, or it stands in the row of the numbers and no other sheet has it) stays: there the name is wrong.
 */
function projectsIn(rows) {
  const all = rows.map((_, i) => i), groups = [], lone = [];
  for (const i of all.filter(i => !rows[i].prose)) {
    if (!rows[i].project || UNFILLED.test(rows[i].project)) { lone.push(i); continue; }
    const g = groups.find(o => sameProject(rows[o[0]], rows[i]));
    if (g) g.push(i); else groups.push([i]);
  }
  if (groups.length < 2) return { main: all, others: [] };
  const main = groups.reduce((a, b) => (b.length > a.length ? b : a)), home = new Map(), numbers = l => l.filter(i => rows[i].number).map(i => rows[i].number);
  const list = drawingList(rows, [...main, ...lone]), listed = new Set(list ? list.rows.map(x => keyOf(x.number)) : []), have = numbers(main), taken = new Set(have.map(keyOf));
  const beside = x => { const a = splitNumber(x); return !!a && have.some(y => { const b = splitNumber(y); return b && b.head === a.head && b.wide === a.wide && Math.abs(b.n - a.n) < 4; }); };
  for (const g of groups) if (g !== main) {
    if (sameProject(rows[main[0]], rows[g[0]]) === null) continue;
    const own = numbers(g), fits = own.filter(x => !taken.has(keyOf(x)) && (list ? listed.has(keyOf(x)) : beside(x))).length;
    if (!(own.length && fits > 0.5 * own.length && !own.some(x => taken.has(keyOf(x)))) && own.length) home.set(g, true);
  }
  const others = groups.filter(g => home.has(g)).map(g => ({ project: usual(g, i => rows[i].project).value, rows: [...g] }));
  // A sheet that does not say its project goes with those of the same design, if they are all of one.
  for (const i of lone) { const kin = groups.filter(g => g.some(j => rows[j].group === rows[i].group)); if (kin.length === 1 && home.has(kin[0])) others.find(o => o.rows[0] === kin[0][0]).rows.push(i); }
  const away = new Set(others.flatMap(o => { o.project = rows[o.project].project; o.rows.sort((a, b) => a - b); return o.rows; }));
  return { main: all.filter(i => !away.has(i)), others };
}

/** How a number is written: "E-101" → "A-000", "e101" → "a000". */
const makeOf = t => String(t).trim().replace(/[A-Z]/g, 'A').replace(/[a-z]/g, 'a').replace(/\d/g, '0');
const SEEMS = { O: '0', I: '1', L: '1', 0: 'O', 1: 'I' }, CALLED = { O: 'a letter O', I: 'a letter I', L: 'a letter L', 0: 'a zero', 1: 'a one' };
/**
 * A number as the others are written (`make`), if it is one of them with a letter for a digit, or with a space or a dash too many or too few: { no, slip:
 * the letter } or null. "10.1" is not 101: without a letter in it a point stays what it is.
 */
function asOthers(number, make) {
  const t = String(number).trim();
  if (t.length === make.length) {
    let slip = '', fits = true;
    const no = [...t].map((c, k) => { const u = c.toUpperCase(), to = SEEMS[u]; if (makeOf(u) === make[k].toUpperCase()) return c; if (slip || !to || makeOf(to) !== make[k].toUpperCase()) fits = false; slip = u; return to; }).join('');
    if (fits && slip) return { no, slip };
  }
  if (flat(makeOf(t)) !== flat(make) || (!/[A-Z]/i.test(t) && (t + make).includes('.'))) return null;
  const rest = [...flat(t)];
  return { no: [...make].map(c => (/[A0]/i.test(c) ? rest.shift() : c)).join(''), slip: '' };
}
/** Is `b` further on in the row of the revisions than `a`? 1 if it is, -1 if it is before it, 0 if they are not of one row: P1 and P3 are, P3 and A are not. */
function further(a, b) {
  const p = r => /^([A-Z]*?)0*(\d+|[A-Z])$/.exec(String(r || '').toUpperCase()), x = p(a), y = p(b);
  if (!x || !y || x[1] !== y[1] || /\d/.test(x[2]) !== /\d/.test(y[2])) return 0;
  return /\d/.test(x[2]) ? Math.sign(y[2] - x[2]) : Math.sign(y[2].charCodeAt(0) - x[2].charCodeAt(0));
}

/** Words that many sheets have for a title without being copies of each other. */
const GENERAL = /^(?:ELEVATIONS?|SECTIONS?|SCHEDULES?|DETAILS?|NOTES?|LEGENDS?|SYMBOLS?|COVER|SHEETS?|PAGES?|GENERAL|TYPICAL|STANDARD|DRAWINGS?|PLANS?|LAYOUTS?|DIAGRAMS?|SCHEMATICS?|LISTS?|INDEX|SPECIFICATIONS?|AND|OF|THE|FOR|TO|ELECTRICAL|MECHANICAL|HYDRAULICS?|ARCHITECTURAL|STRUCTURAL|CIVIL|FIRE|SERVICES?|LIGHTING|POWER|COMMUNICATIONS?|SITE|INTERNAL|EXTERNAL|FLOOR|SINGLE|LINE|\d+|[A-Z])$/;
// A floor, a number at the end ("SCHEMATICS 2"), a cover: there is one of each. "LEVEL02PLAN" is how words come out of a font without spaces.
const ownWords = t => levels(t).size > 0 || /\bCOVER|[A-Z]{3}\d|[A-Z] \d{1,2}$/i.test(t) || words(t).filter(w => !GENERAL.test(w)).length > 1;

// A finding is only as good as what it rests on. What came from a bookmark or a file name may be old or wrong itself.
const RESTS = { twice: ['number'], number: ['number'], 'list-number': ['number', 'title'], unlisted: ['number'], table: ['number'], placeholder: ['number'], 'list-rev': ['number', 'rev'] };
const ORDER = ['twice', 'number', 'list-number', 'absent', 'unlisted', 'name', 'name-rev', 'table', 'placeholder', 'dates', 'list-rev', 'others', 'copy', 'gap', 'rev', 'same-title', 'stamp', 'status', 'name-title', 'list-title', 'project', 'job', 'scale', 'paper', 'part', 'empty', 'nonumber', 'unread'];

/**
 * Checks a set. `rows`: what readSet gives, `copies`: what withoutCopies left out, `shut`: the names of PDFs that are there and could not be read. Gives {
 *   flags: [{ id, kind, level: 'wrong' | 'look' | 'unread', sheets: [row indexes], text, why }], list: the list of the drawings, missing: what only the list has,
 *   twins: [{ number, files }], the same sheet in several files, others: [{ project, rows }], sheets of another project, checked on their own }.
 * `id` is made of the kind, the numbers, what differs, and the revision and title of each sheet: ticking a finding off as fine is kept by it, and a
 * later fault of the same sheet is a new one.
 */
export function checkSet(rows, copies = [], shut = []) {
  const { main, others } = projectsIn(rows), got = [main, ...others.map(o => o.rows)].map((idx, k) => checkPart(rows, idx, k ? [] : copies, shut)), flags = got.flatMap(g => g.flags), add = adder(rows, flags);
  if (others.length) {
    const sheets = others.flatMap(o => o.rows), names = others.map(o => named(o.project));
    add('others', 'look', sheets, `${many(sheets.length, 'sheet')} ${sheets.length === 1 ? 'belongs' : 'belong'} to ${others.length === 1 ? 'another project' : `${others.length} other projects`}: ${listed(names, 4)}`, `${sheets.length === 1 ? 'It is' : 'They are'} checked on ${sheets.length === 1 ? 'its' : 'their'} own.`, others.map(o => keyOf(o.project)).join('+').slice(0, 80));
  }
  // The one place where the level is settled.
  for (const f of flags) if (f.level === 'wrong' && (RESTS[f.kind] || []).some(k => f.sheets.some(i => rows[i][k] && !read(rows[i].from[k])))) f.level = 'look';
  flags.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.sheets[0] - b.sheets[0]);
  return { flags, list: got[0].list, missing: got.flatMap(g => g.missing), twins: got.flatMap(g => g.twins), others };
}
const nameIn = (rows, i) => rows[i].number || (rows[i].single ? stem(rows[i].file) : `sheet ${i + 1}`);
// `id`: what differs, on both sides. "E104 is at B, the others at C" was fine; with the others at D it is another finding.
const adder = (rows, flags) => (kind, level, sheets, text, why, id = '') => {
  const names = sheets.map(i => nameIn(rows, i)).sort().join('+').slice(0, 200), as = sheets.map(i => `${keyOf(nameIn(rows, i))} ${revIn(rows[i]).toUpperCase()} ${flat(rows[i].title)}`).sort().join('|');
  flags.push({ id: `${kind}:${names}:${id.length > 60 ? markOf(id) : id}:${markOf(as)}`, kind, level, sheets, text, why });
};

/** The rules, for the sheets `idx` of one project. */
function checkPart(rows, idx, copies, shut) {
  const flags = [], add = adder(rows, flags), twins = [];
  // What a value was read from is said beside it, unless it is the title block.
  const source = (i, k) => (rows[i][k] && !read(rows[i].from[k]) ? ` (from the ${rows[i].from[k] === 'file' ? 'file name' : 'bookmark'})` : '');
  const name = i => nameIn(rows, i) + source(i, 'number'), rev = i => revIn(rows[i]) + source(i, 'rev'), title = i => (rows[i].title ? `“${calm(rows[i].title)}”${source(i, 'title')}` : 'none'), quoted = t => `“${calm(t)}”`;
  const said = (kind, i) => flags.find(f => f.kind === kind && f.sheets.includes(i)), inBlock = i => read(rows[i].from.number), sheets = l => {
    const all = [...new Set(l.map(i => nameIn(rows, i)))], from = new Set(l.map(i => source(i, 'number')));
    return all.length > 3 ? many(l.length, 'sheet') : all.length > 1 && from.size === 1 ? listed(all) + [...from][0].replace(/(name|bookmark)\)$/, '$1s)') : listed([...new Set(l.map(name))]);
  };
  /** One cause is one finding, on however many sheets: [[i, i], [i], …]. What rests on a bookmark or a file name is not said with what was read. */
  const together = (l, key = () => '') => { const by = new Map(); for (const i of l) put(by, `${key(i)}|${inBlock(i)}|${read(rows[i].from.rev)}`, i); return [...by.values()].sort((x, y) => x[0] - y[0]); };

  // A number that is one of the others but for a slip: "E1O3" with a letter O among E101 and E102, "E-103". What it was meant to be counts from here on, or
  // the next rules would say that E103 is missing while it lies there.
  const parts = new Map(), meant = new Map(), no = i => meant.get(i) || rows[i].number;
  for (const i of idx) put(parts, rows[i].group, i);
  const own = idx.filter(i => rows[i].number && inBlock(i)), makes = new Map(), told = new Map(), letters = t => String(t).replace(/[^A-Z]/gi, '').toUpperCase();
  for (const i of own) put(makes, makeOf(rows[i].number), i);
  const most = [...makes].sort((x, y) => y[1].length - x[1].length);
  for (const [make, few] of makes) for (const i of few) {
    // The others: those with the same letters. "S-101" among E101 and E102 is of another firm, or that is how they number something else.
    const top = most.filter(([m]) => m !== make).map(([m, l]) => ({ like: asOthers(rows[i].number, m), l })).filter(o => o.like).map(({ like, l }) => ({ like, l: l.filter(j => letters(rows[j].number) === letters(like.no)) })).find(o => o.l.length > 3 && few.length <= 0.3 * o.l.length);
    if (!top) continue;
    const { no: as, slip } = top.like, k = `${slip}|${slip ? as : make}`;
    if (!own.some(j => j !== i && keyOf(rows[j].number) === keyOf(as))) meant.set(i, as);
    if (!told.has(k)) told.set(k, { slip, as, l: [], like: top.l.filter((j, n) => top.l.findIndex(o => rows[o].number === rows[j].number) === n).sort((x, y) => Math.abs(x - i) - Math.abs(y - i)).slice(0, 2).sort((x, y) => x - y) });
    told.get(k).l.push(i);
  }
  for (const { slip, as, l, like } of told.values()) {
    const others = listed(like.map(i => rows[i].number));
    if (slip) add('number', 'wrong', l, `${name(l[0])} has ${CALLED[slip]} where the others have ${/\d/.test(SEEMS[slip]) ? CALLED[SEEMS[slip]] : `the letter ${SEEMS[slip]}`}`, `It should be ${as}, like ${others}.`, as);
    else add('number', 'look', l, l.length > 1 ? `${l.length} numbers are not written like the others` : `${name(l[0])} is not written like the other numbers`, `The others are ${others}: ${l.length > 1 ? rows[l[0]].number : 'this one'} would be ${as}.`, as);
  }

  // 1. The same number twice. In different firms' blocks for different jobs it is not the same number. The same sheet in two files is
  // no mistake, it is only said.
  const by = new Map(), again = new Set();
  for (const i of idx) if (rows[i].number) { const k = keyOf(no(i)); if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
  for (const [k, all] of by) {
    if (all.length < 2) continue;
    const l = [], files = new Set();
    for (const i of all) {
      const twin = l.find(j => rows[j].src !== rows[i].src && revIn(rows[i]) && revIn(rows[j]) && sameRev(revIn(rows[i]), revIn(rows[j])) && keyOf(rows[i].title) === keyOf(rows[j].title));
      if (twin === undefined) l.push(i); else { again.add(i); files.add(rows[twin].file).add(rows[i].file); }
    }
    if (files.size) twins.push({ number: rows[all[0]].number, files: [...files] });
    by.set(k, l);
    if (l.length < 2 || (new Set(l.map(i => rows[i].group)).size === l.length && new Set(l.map(i => keyOf(rows[i].job || rows[i].project))).size === l.length)) continue;
    const revs = new Set(l.map(i => revIn(rows[i]).toUpperCase())), titles = new Set(l.map(i => keyOf(rows[i].title))), unsure = titles.size < 2 && l.every(i => !revIn(rows[i]));
    const read = [...new Set(l.filter(i => rows[i].title).map(title))], part = l.some(i => !rows[i].title);
    const why = titles.size > 1 ? `The titles${read.length > 1 ? ' differ' : ''}: ${listed(part ? [...read, 'one that could not be read'] : read, 3)}.`
      : !read.length ? (unsure ? 'Their titles and revisions could not be read.' : `${revs.size > 1 ? `Revisions ${listed([...revs].map(r => r || 'none'), 4)}` : 'The same revision'}. Their titles could not be read.`)
      : unsure ? 'Same title. Their revisions could not be read.' : revs.size > 1 ? `Same title, revisions ${listed([...revs].map(r => r || 'none'), 4)}. An older one may have been left in.` : 'Same title and same revision.';
    add('twice', unsure ? 'look' : 'wrong', l, `${name(l[0])} is there ${l.length === 2 ? 'twice' : `${l.length} times`}`, why);
  }
  idx = idx.filter(i => !again.has(i) || rows[i].single);                                                // in a file of its own the name can still be wrong
  const once = idx.filter(i => !again.has(i)), numbered = once.filter(i => rows[i].number), nameless = once.filter(i => !rows[i].prose && !rows[i].number);

  // A number that stands in the name of a file, or a bookmark, whose block could not be read is there, and so is one in the name of a PDF that could not be opened.
  const seen = [...once.filter(i => !inBlock(i) && !rows[i].prose).flatMap(i => [rows[i].single ? stem(rows[i].file) : '', rows[i].bookmark || '']).filter(Boolean), ...shut.map(stem)], isSeen = n => seen.some(s => findIn(s, n));
  // 6 comes before 2: a list of the drawings knows better than any guess about gaps.
  const notHere = x => !by.has(keyOf(x.number)) && !SPARE.test(x.title || '') && !isSeen(x.number) && !(/\bSPECIFICATION$/i.test(x.title || '') && !numbered.some(i => sameMake(x.number, rows[i].number)));          // the book beside the drawings has a number of its own kind
  const taken = new Set(), misnamed = new Set(), lacking = new Set(), list = drawingList(rows, once), listing = list && new Map(list.rows.map(x => [keyOf(x.number), x]));
  if (list) {
    const on = listed(list.pages.map(name)), missing = list.rows.filter(notHere);
    for (const x of missing) lacking.add(keyOf(x.number));
    const share = missing.length / list.rows.length, unknown = nameless.filter(i => !list.pages.includes(i)).length;
    const perhaps = unknown ? ` It may be ${unknown === 1 ? 'the sheet' : `one of the ${unknown} sheets`} without a number.` : '', unsure = unknown || numbered.some(i => !list.pages.includes(i) && !inBlock(i));
    // A sheet with the title of a missing drawing is that drawing under a wrong number, or the list is wrong.
    const listedAs = i => listing.get(keyOf(no(i))), alike = (a, b) => (!a || !b || levelsDiffer(a, b) ? 0 : flat(a) === flat(b) ? 1 : union(a, b));
    const misled = [];
    for (const x of [...missing]) {
      const fit = numbered.filter(j => !taken.has(j) && !(listedAs(j) && by.get(keyOf(no(j))).length < 2)).map(j => ({ j, by: alike(rows[j].title, x.title), now: listedAs(j) ? alike(rows[j].title, listedAs(j).title) : 0 })).filter(o => o.by >= 0.75 && o.by > o.now + 0.1).sort((a, b) => b.by - a.by);
      if (!fit.length || (fit[1] && fit[1].by === fit[0].by)) continue;
      const i = fit[0].j;
      taken.add(i); missing.splice(missing.indexOf(x), 1); misnamed.add(keyOf(x.number));
      misled.push({ i, x });
    }
    // One that is there twice is said with its twin (below), the others at once.
    const itsX = i => misled.find(o => o.i === i).x, twice = misled.filter(o => said('twice', o.i)).map(o => o.i);
    for (const l of [...twice.map(i => [i]), ...together(misled.map(o => o.i).filter(i => !twice.includes(i)), i => itsX(i).page)]) {
      const x = itsX(l[0]);
      if (l.length < 2) add('list-number', 'wrong', l, `${name(l[0])} is ${x.number} in the drawing list`, `${flat(words(rows[l[0]].title)) === flat(words(x.title)) ? `Both are ${quoted(x.title)}` : `It is ${title(l[0])}, and there ${quoted(x.title)}`}. The list is on ${name(x.page)}.`, keyOf(x.number));
      else add('list-number', 'wrong', l, `${sheets(l)} have other numbers in the drawing list`, `${listed(l.map((i, k) => `${name(i)} is ${itsX(i).number}${k ? '' : ' there'}`), 4)}, by their titles. The list is on ${name(x.page)}.`, l.map(i => keyOf(itsX(i).number)).join('+'));
    }
    if (missing.length > 1 && unknown >= missing.length) add('absent', 'look', list.pages.filter(p => missing.some(x => x.page === p)), `${missing.length} drawings of the list were not found`, `The drawing list on ${on} has ${listed(missing.map(x => x.number), 12)}. They may be there: ${unknown} sheets have no number that could be read.`, missing.map(x => keyOf(x.number)).join('+'));
    else if (missing.length && missing.length <= 3) for (const page of new Set(missing.map(x => x.page))) {
      const l = missing.filter(x => x.page === page), titles = l.map(x => x.title).filter(Boolean);
      add('absent', unsure ? 'look' : 'wrong', [page], `${listed(l.map(x => x.number))} ${l.length > 1 ? 'are' : 'is'} not in the set`, `The drawing list on ${name(page)} has ${l.length > 1 ? 'them' : 'it'}${titles.length === l.length ? `: ${listed(titles.map(quoted))}` : ''}.${l.length > 1 && unknown ? ` ${unknown === 1 ? 'One of them' : 'They'} may be among the sheets without a number.` : perhaps}`, l.map(x => keyOf(x.number)).join('+'));
    }
    else if (missing.length && share <= 0.5) add('absent', unsure ? 'look' : 'wrong', list.pages.filter(p => missing.some(x => x.page === p)), `${missing.length} drawings of the list are not in the set`, `The drawing list on ${on} has ${listed(missing.map(x => x.number), 40)}.`, missing.map(x => keyOf(x.number)).join('+'));
    else if (missing.length) add('part', 'look', list.pages, `Only part of the set is here: ${list.hits} of ${list.rows.length} drawings`, `The drawing list on ${on} names ${many(missing.length, 'more drawing')}: ${listed(missing.map(x => x.number), 8)}.`, missing.map(x => keyOf(x.number)).join('+'));
    const kin = i => list.rows.some(x => sameMake(x.number, rows[i].number)), extra = numbered.filter(i => !list.pages.includes(i) && !taken.has(i) && !listing.has(keyOf(no(i))) && kin(i));
    // Those whose number is only from a bookmark are said on their own, as they are less sure. When there are as many as the list has itself, it was not
    // read to its end, or is one of something else.
    if (extra.length > 3 && extra.length <= Math.min(0.5 * numbered.length, list.hits)) { for (const l of [extra.filter(inBlock), extra.filter(i => !inBlock(i))]) if (l.length) add('unlisted', extra.length > 0.5 * list.hits ? 'look' : 'wrong', l, l.length > 1 ? `${l.length} sheets are not in the drawing list` : `${name(l[0])} is not in the drawing list`, `The list is on ${on}.${l.length > 1 ? ` It does not have ${listed([...new Set(l.map(name))], 12)}.` : ''}`); }
    else if (extra.length <= 3) for (const l of together(extra)) add('unlisted', 'wrong', l, `${sheets(l)} ${l.length > 1 ? 'are' : 'is'} not in the drawing list`, `The list is on ${on}.`);
    else list.more = extra.length;                                                                       // then no finding, but it is said with the list (saidList)
    const titlesIn = new Map(), off = [], late = [], itsLine = i => listing.get(keyOf(no(i))), itsRev = i => itsLine(i).rev, itsPage = i => name(itsLine(i).page);
    for (const x of list.rows) if (x.title) titlesIn.set(flat(x.title), titlesIn.has(flat(x.title)) ? null : x);
    // Another title is one with hardly a word of it, one of another floor, or the very title of another drawing of the list: E204 was made from E202.
    // Many sheets put the trade before it, "ELECTRICAL SERVICES" and then the title the list has.
    const listTitles = [...titlesIn.keys()].filter(k => k.length > 6).sort((a, b) => b.length - a.length), itsTitle = t => titlesIn.get(flat(t)) || titlesIn.get(listTitles.find(k => flat(t).endsWith(k)));
    const otherTitle = (t, x) => { const o = flat(t).endsWith(flat(x.title)) ? x : itsTitle(t); const by = likeness(x.title, t); return by < 0.34 || levelsDiffer(x.title, t) || (by < 1 && o && o !== x); };
    for (const i of numbered) {
      const x = listing.get(keyOf(no(i)));
      if (!x) continue;
      if (x.rev && revSaid(rows[i]) && !sameRev(x.rev, revSaid(rows[i]))) late.push(i);
      if (x.title && rows[i].title && otherTitle(rows[i].title, x)) off.push(i);
    }
    // Most of them the same way round, as after an issue: "On E001 they are at C, the sheets at D."
    const saidLate = l => {
      const by = new Map(); for (const i of l) put(by, `${revKey(itsRev(i))}|${revKey(revIn(rows[i]))}`, i);
      const gs = [...by.values()].sort((a, b) => b.length - a.length), rest = gs.slice(3).flat().length;
      return gs.length < 2 ? `On ${on} they are at ${itsRev(l[0])}, the sheets at ${rev(l[0])}.` : `On ${on}: ${[...gs.slice(0, 3).map(g => `${itsRev(g[0])} for ${listed(g.map(name), 2)}, the sheet${g.length > 1 ? 's' : ''} ${rev(g[0])}`), ...(rest ? [`${rest} more`] : [])].join('; ')}.`;
    };
    // When most of them differ the list has a column of something else, or was not kept up at all: said once.
    if (late.length > 3 && late.length > 0.5 * list.hits) add('list-rev', 'look', late, `The drawing list has other revisions for ${late.length} sheets`, saidLate(late), late.map(itsRev).join('+'));
    else for (const l of together(late, i => `${revKey(revIn(rows[i]))}|${revKey(itsRev(i))}|${itsPage(i)}|${sameRev((lastRow(rows[i].rows || []) || {}).rev, itsRev(i))}`)) add('list-rev', 'wrong', l, `${sheets(l)}: revision ${rev(l[0])}, the drawing list says ${itsRev(l[0])}`, `The list is on ${itsPage(l[0])}.`, itsRev(l[0]));
    if (off.length <= 0.3 * list.hits) for (const i of off) add('list-title', 'look', [i], `${name(i)} has another title in the drawing list`, `The sheet: ${title(i)}. The list on ${itsPage(i)}: ${quoted(itsLine(i).title)}.`, flat(itsLine(i).title));
  }

  // 2. Gaps, unless the list of drawings covers the numbers there.
  const covers = list && list.hits >= 0.6 * numbered.length;
  if (!covers) for (const g of gapsIn(numbered.map(no))) {
    if (g.missing.every(n => lacking.has(keyOf(n)) || isSeen(n))) continue;                              // said already, or there
    const at = [g.before, g.after].map(x => numbered.find(i => no(i) === x));
    add('gap', 'look', at, `${listed(g.missing)} ${g.missing.length === 1 ? 'is' : 'are'} not there`, `The numbers go from ${name(at[0])} to ${name(at[1])}.${nameless.length ? ` ${nameless.length === 1 ? 'One sheet has' : `${nameless.length} sheets have`} no number to read, ${g.missing.length === 1 ? 'it' : 'they'} may be there.` : ''}`, g.missing.join('+'));
  }

  // 3. Revisions. In the block against its own table, then the file name, then the rest of the issue.
  const same = new Map(), wait = new Map(), back = new Map();
  for (const i of once) {
    const r = rows[i], says = r.inBlock === '' ? revSaid(r) : r.inBlock, last = r.rows && r.rows.length ? lastRow(r.rows, says) : null, has = last && (r.inBlock === '' || r.rows.some(x => sameRev(x.rev, says)));
    if (r.placeholder) put(wait, `${last && last.wait ? last.rev : r.rev}|${r.placeholder}`, i);
    // The row for the next issue, still without its date, is no sign of a block that was forgotten.
    if (last && last.wait && r.rows.length > 1 && says && nextRev(says, last.rev)) continue;
    // A block that is ahead by more than one: the rows were forgotten if other sheets have the one for it, else the table may go on elsewhere, in a second
    // column for one. One that is behind what the table has, or is at A where that says "-", is told by the names alone.
    const differs = !!says && !!last && !sameRev(says, last.rev), way = differs ? further(last.rev, says) || (revKey(last.rev) === '-' && /^(?:A|[A-Z]?0*1)$/i.test(says) ? 1 : 0) : 0;
    const others = differs && !has ? once.filter(j => j !== i && rows[j].group === r.group && rows[j].rows.some(x => sameRev(x.rev, says))).length : 0, sure = has || others > 2 || nextRev(last?.rev, says) || revKey(last?.rev) === '-' || way < 0;
    if (differs && (has || way || others > 2)) put(same, `${says}|${last.rev}|${dayIn(last)}|${has || way < 0 ? 1 : 0}|${sure ? 'wrong' : 'look'}`, i);
    const run = last && runOf(r.rows), at = last ? r.rows.indexOf(last) : -1, before = run ? r.rows[run > 0 ? r.rows.length - 2 : 1] : at < 0 || !says || r.rows.length < 3 ? null : at ? r.rows[at - 1] : r.rows[1];
    if (before && last.day && before.day && last.day < before.day && last.day % 100 && before.day % 100) put(back, `${last.rev}|${before.rev}|${dayIn(last)}|${dayIn(before)}`, i);
  }
  for (const [k, l] of same) {
    const [block, last, date, older, level] = k.split('|');
    add('table', level, l, `${sheets(l)}: revision ${block} in the title block, ${last} in the revision table`, older === '1' ? `The last line of the table is ${last}${date ? ` of ${date}` : ''}. The title block was not brought up to date.` : `The table ends with ${last}${date ? ` of ${date}` : ''}. The line for ${block} ${level === 'wrong' ? 'was left out' : 'is not there'}.`, k.slice(0, k.lastIndexOf('|')));
  }
  for (const [k, l] of wait) { const [its, text] = k.split('|'); add('placeholder', 'wrong', l, `${sheets(l)}: the date of revision ${its} is not filled in`, `The table says ${text}.`, k); }
  for (const [k, l] of back) { const [its, one, day, other] = k.split('|'); add('dates', 'look', l, `${sheets(l)}: revision ${its} is dated before revision ${one}`, `The revision table says ${day} for ${its} and ${other} for ${one}.`, k); }
  const wrongName = [], files = idx.filter(i => rows[i].single && rows[i].file), inName = revsInNames(files.map(i => ({ file: rows[i].file, number: rows[i].number, rev: read(rows[i].from.rev) || rows[i].inBlock === '' ? revSaid(rows[i]) : '' })));
  const mixed = new Map(idx.filter(i => rows[i].single && rows[i].file && rows[i].number && inBlock(i)).map(i => [i, nameAgainst(rows[i].file, rows[i].number).other]).filter(x => x[1]));
  for (const l of together([...mixed.keys()])) {
    if (l.length < 2) add('name', 'wrong', l, `${rows[l[0]].number} in the title block, ${mixed.get(l[0])} in the file name`, `The file is “${rows[l[0]].file}”.`, keyOf(mixed.get(l[0])));
    else add('name', 'wrong', l, `${sheets(l)} have other numbers in their file names`, `${listed(l.map((i, k) => `${rows[i].number} ${k ? '' : 'is '}in “${rows[i].file}”`), 3)}.`, l.map(i => keyOf(mixed.get(i))).join('+'));
  }
  for (const i of idx) {
    const r = rows[i];
    if (!r.single || !r.file || mixed.has(i)) continue;                                                   // the name of another drawing says nothing about this one
    const its = inName[files.indexOf(i)], says = read(r.from.rev) || r.inBlock === '' ? revSaid(r) : '';
    if (its && says && !sameRev(its, says)) wrongName.push({ i, its, says });
    const d = r.title && read(r.from.title) && levelsDiffer(stem(r.file), r.title);
    if (d) add('name-title', 'look', [i], `${name(i)}: the file name says ${sentence(d[0])}, the title ${sentence(d[1])}`, `The title is ${title(i)}, the file “${r.file}”.`, d.join('+'));
  }
  const named1 = new Map(wrongName.map(x => [x.i, x]));
  for (const l of together([...named1.keys()], i => `${revKey(named1.get(i).says)}|${revKey(named1.get(i).its)}`)) {
    const { its, says } = named1.get(l[0]);
    add('name-rev', 'wrong', l, `${sheets(l)}: revision ${says} in the title block, ${its} in the file name${l.length > 1 ? 's' : ''}`, l.length > 1 ? `One of the files is “${rows[l[0]].file}”.` : `The file is “${rows[l[0]].file}”.`, revKey(its));
  }
  for (const all of parts.values()) {
    const l = all.filter(i => !again.has(i)), enough = n => l.length > 4 && n >= 0.8 * l.length && n < l.length, behind = [];
    let theirs = null;
    odd(l.filter(i => revIn(rows[i])), i => revKey(revIn(rows[i])), 0.8, (i, u) => {
      theirs = u;
      // A sheet that is new in this issue begins at A or P1, with the date of the others. And not once more what the list, the table or the file name says already; the
      // finding for most of the list, or of two titles, has not named this revision yet.
      const r = rows[i], begins = r.rows.length === 1 && r.day && r.day === rows[u.value].day, told = (kind, test = () => true) => { const f = said(kind, i); return !!f && test(f); };
      if (!begins && !told('table') && !told('name-rev') && !told('twice', f => /^(Same title, r|R)evisions /.test(f.why)) && !told('list-rev', f => !/^The drawing list has/.test(f.text))) behind.push(i);
    });
    for (const g of together(behind, i => `${revKey(revIn(rows[i]))}|${rows[i].day}`)) {
      const u = rows[theirs.value], a = rows[g[0]], when = a.day && u.day && a.day !== u.day ? (g.length > 1 ? ` Their date is ${dayIn(a)}, that of the others ${dayIn(u)}.` : ` Its date is ${dayIn(a)}, theirs ${dayIn(u)}.`) : '';
      add('rev', 'look', g, `${sheets(g)} ${g.length > 1 ? 'are' : 'is'} at revision ${rev(g[0])}, the others at ${revIn(u)}`, `${many(theirs.count, 'sheet')} of this set ${theirs.count === 1 ? 'is' : 'are'} at ${revIn(u)}.${when}`, `${revIn(a)}/${revIn(u)}`);
    }
    // The revision has the date of the one before it, and on the other sheets it has its own: the row was copied and the date not changed. Any other date
    // may be meant (saidRevs).
    const dated = new Map(), days = new Map();
    for (const i of l) if (rows[i].day % 100 && rows[i].rev) put(dated, revKey(rows[i].rev), i);
    for (const g of dated.values()) {
      const u = usual(g, i => rows[i].day), its = i => (rows[i].rows.find(x => x.day === rows[i].day && !sameRev(x.rev, rows[i].rev)) || {}).rev;
      if (g.length > 2 && u.share >= 0.6) for (const i of g) if (rows[i].day < rows[u.value].day && its(i)) put(days, `${revKey(rows[i].rev)}|${rows[i].day}|${dayIn(rows[u.value])}|${u.count}|${its(i)}`, i);
    }
    for (const [k, g] of days) { const [, day, usually, n, its] = k.split('|'); add('dates', 'look', g, `${sheets(g)}: revision ${rows[g[0]].rev} is dated ${dayIn(rows[g[0]])}, the others ${usually}`, `${dayIn(rows[g[0]])} is the date of revision ${its} as well. ${n} sheets have ${usually} for ${rows[g[0]].rev}.`, `${day}/${usually}`); }
    const both = l.filter(i => rows[i].blockDay && rows[i].from.date === 'table'), stale = both.filter(i => rows[i].blockDay !== rows[i].day);
    if (both.length > 4 && stale.length <= 0.2 * both.length) for (const i of stale) add('dates', 'look', [i], `${name(i)}: ${dayIn({ day: rows[i].blockDay })} in the title block, ${dayIn(rows[i])} in the revision table`, `On the other sheets the two dates are the same.`, `${rows[i].blockDay}/${rows[i].day}`);
    // What one block leaves open and nearly all the others say: forgotten, or in a place where it could not be read. Without a word it would pass for checked.
    const tabled = new Set(), says = { number: r => !!r.number && read(r.from.number), title: r => !!r.title && read(r.from.title), rev: r => r.inBlock !== null, status: r => !!r.status, date: (r, i) => !!r.date || !!r.placeholder || !r.rev || tabled.has(i) };
    const empty = (k, text, why) => { const has = l.filter(i => says[k](rows[i], i)), gone = k === 'date' && l.filter(i => rows[i].date).length < 0.5 * l.length ? [] : l.filter(i => !has.includes(i) && !rows[i].blank && !rows[i].lost && rows[i].number && (k === 'number' ? (rows[i].heads || 0) > 2 : inBlock(i))); if (gone.length && enough(has.length)) add('empty', 'look', gone, `${sheets(gone)}: ${text}`, why(gone[0], has), k); };
    empty('number', 'no number in the title block', () => 'It is empty there or could not be read.');
    empty('title', 'no title in the title block', i => `It is empty there or could not be read.${rows[i].title ? ` ${title(i)}.` : ''}`);
    empty('rev', 'no revision in the title block', i => (revIn(rows[i]) ? `The revision table ends with ${revIn(rows[i])}.` : 'It is empty there or could not be read.'));
    l.forEach(i => { if (said('table', i)) tabled.add(i); });
    empty('date', 'no date for the revision', () => 'It is empty there or could not be read.');
    empty('status', 'not marked with a status', (i, has) => `The others are marked ${sentence(rows[usual(has, j => rows[j].status).value].status)}.`);
    // 4. Names. A project that is called something else on a sheet that belongs here.
    const real = l.filter(i => rows[i].project && !UNFILLED.test(rows[i].project)), open = l.filter(i => rows[i].project && !real.includes(i)), most = usual(real, i => keyOf(rows[i].project));
    if (most) for (const i of open) add('project', 'look', [i], `${name(i)} has another project name`, `“${named(rows[i].project)}” instead of “${named(rows[most.value].project)}”.`, keyOf(rows[i].project).slice(0, 30));
    odd(real, i => keyOf(rows[i].project), 0.75, (i, u) => otherProject(rows[i].project, rows[u.value].project) && add('project', 'look', [i], `${name(i)} has another project name`, `“${named(rows[i].project)}” instead of “${named(rows[u.value].project)}”.`, keyOf(rows[i].project).slice(0, 30)));
    odd(l.filter(i => rows[i].job), i => keyOf(rows[i].job), 0.75, (i, u) => add('job', 'look', [i], `${name(i)} has another project number`, `${rows[i].job} instead of ${rows[u.value].job}.`, keyOf(rows[i].job)));
    odd(l.filter(i => rows[i].status), i => rows[i].status, 0.8, (i, u) => add('status', 'look', [i], `${name(i)} is marked ${sentence(rows[i].status)}`, `The other ${u.count} are marked ${sentence(rows[u.value].status)}.`, `${rows[i].status}/${rows[u.value].status}`));
  }
  function odd(l, key, share, tell) {
    const u = usual(l, key);
    if (!u || l.length < 5 || u.share < share || u.share === 1) return;
    for (const i of l) if (key(i) !== key(u.value)) tell(i, u);
  }
  for (const c of copies) {
    const other = c.other.filter(o => idx.includes(o.row));
    if (other.length) add('copy', 'look', other.map(o => o.row), `${c.file} has ${other.length === 1 ? 'one sheet' : `${other.length} sheets`} at another revision`, `${listed(other.map(o => `${name(o.row)} is ${revIn(rows[o.row])} here and ${o.its} there`), 4)}.`, `${c.file}/${other.map(o => o.its).join('+')}`);
  }
  // Two that follow each other and have one title: the second was made from the first. Three or more in a row, or three such pairs, are a way of naming
  // sheets, and where the list of the drawings has them so it is meant.
  const run = [...by].map(([, l]) => l[0]).filter(i => i !== undefined && inBlock(i) && rows[i].title && read(rows[i].from.title)).map(i => ({ i, s: splitNumber(no(i)), t: keyOf(rows[i].title) })).filter(x => x.s).sort((a, b) => (a.s.head < b.s.head ? -1 : a.s.head > b.s.head ? 1 : a.s.n - b.s.n || (a.s.tail < b.s.tail ? -1 : 1)));
  const next = (a, b) => a && b && a.s.head === b.s.head && !/_$/.test(a.s.head) && a.t === b.t && (b.s.n - a.s.n === 1 || (b.s.n === a.s.n && b.s.tail !== a.s.tail));
  const pairs = run.map((b, k) => [run[k - 1], b, k]).filter(([a, b, k]) => next(a, b) && !next(run[k - 2], a) && !next(b, run[k + 1]) && ownWords(rows[b.i].title));
  // The same of two that are not neighbours: E204 made from E104. Only if no third has it, three sheets of details may well be called that; and of one
  // trade, as each has its own legend.
  const alike = new Map(), far = [];
  for (const x of run) put(alike, `${letters(no(x.i))}|${x.t}`, x);
  for (const l of alike.values()) if (l.length === 2 && keyOf(no(l[0].i)) !== keyOf(no(l[1].i)) && !next(l[0], l[1]) && !(l[0].s.head === l[1].s.head && /_$/.test(l[0].s.head))) far.push(l);      // B03_1 and B03_2: two of one thing
  if (pairs.length + far.length < 3) [...pairs, ...far].forEach(([a, b]) => {
    const [x, y] = [a, b].map(o => listing && listing.get(keyOf(no(o.i))));
    if (!(x && y && x.title && y.title && flat(x.title) === flat(y.title))) add('same-title', 'look', [a.i, b.i], `${name(a.i)} and ${name(b.i)} have the same title`, `${title(b.i)}. One may have been copied and not changed.`);
  });
  // The stamp against the last issue: PRELIMINARY across a sheet issued for construction.
  const stamp = new Map();
  for (const i of once) {
    const r = rows[i], said = r.desc && statusIn(r.desc);
    if (r.status && said && r.status !== said && HARD.has(r.status) && HARD.has(said)) put(stamp, `${r.status}|${said}`, i);
  }
  for (const [k, l] of stamp) { const [a, b] = k.split('|'); add('stamp', 'look', l, `${sheets(l)}: marked ${sentence(a)}, but the last line of the revision table says ${sentence(b)}`, `It says ${quoted(rows[l[0]].desc)}.`, k); }

  // 5. Scale and paper.
  const half = new Map(), off = new Map();
  for (const i of once) {
    const r = rows[i];
    if (otherPaper(r)) put(half, `${r.printed}|${r.paper}`, i);
    // A view on the sheet that says the same scale in its own label is right; the views in the PDF of some programs are not.
    if (r.scale && r.scale.ratios.length && r.vps && r.vps.length && !otherPaper(r) && !/\b(?:COVER|LEGEND|NOTES?|SCHEDULES?|SCHEMATICS?|SCHM|DIAGRAM|LIST|INDEX|DETAILS?)\b/i.test(r.title || '')) {
      const seen = r.scale.ratios.some(x => (r.said || []).includes(x.ratio)), here = ratiosHere({ kind: 'scale', list: r.scale.ratios.map(x => ({ ...x, paper: x.paper || r.printed })) }, r.paper), cad = distinct(r.vps);
      if (!seen && here.length && !here.some(a => cad.some(v => Math.abs(v.ratio / a - 1) < 0.02))) put(off, `${r.scale.ratios.map(x => `1:${x.ratio}`).join(' and ')}|${listed(cad.slice(0, 3).map(v => `1:${Math.round(v.ratio)}`))}`, i);
    }
  }
  // A sheet that was printed small with its block and all: A3 among A1. One size apart is how some firms do a large plan, and is said above the list (saidRevs).
  const bySize = new Map(), size = i => +rows[i].paper.slice(1);
  for (const i of once) if (rows[i].paper && rows[i].letter && rows[i].design) put(bySize, rows[i].design, i);
  for (const l of bySize.values()) odd(l, size, 0.8, (i, u) => { const a = rows[i], b = rows[u.value]; if (!a.printed && Math.abs(size(i) - size(u.value)) > 1 && Math.abs(a.letter / b.letter - 1) < 0.06) add('paper', 'look', [i], `${name(i)} is on ${a.paper}, the others are on ${b.paper}`, 'The title block has shrunk or grown with it, so the whole sheet was printed to another size and its scale does not hold.', `${a.paper}/${b.paper}`); });
  for (const [k, l] of half) { const [a, b] = k.split('|'); add('paper', 'look', l, `${sheets(l)}: made for ${a}, the page is ${b}`, 'The scale in the title block does not hold on this page.', k); }
  for (const [k, l] of off) { const [a, b] = k.split('|'); add('scale', 'look', l, `${sheets(l)}: the title block says ${a}, the PDF is drawn at ${b}`, 'No view there is drawn at the printed scale.', k); }

  // One cause, one finding: what another finding says already is not said twice.
  const drop = (kind, when) => { for (let k = flags.length - 1; k >= 0; k--) if (flags[k].kind === kind && (flags[k].sheets.length === 1 || kind === 'same-title') && when(flags[k].sheets[0], flags[k])) flags.splice(k, 1); };
  const dropAll = (kind, when) => { for (let k = flags.length - 1; k >= 0; k--) if (flags[k].kind === kind && flags[k].sheets.every(i => when(i))) flags.splice(k, 1); };
  drop('list-number', (i, f) => { const t = said('twice', i), x = listing.get(f.id.split(':')[2]); if (t && x) t.why += ` ${rows[i].title ? title(i) : name(i)} is ${x.number} in the drawing list.`; return !!(t && x); });
  dropAll('list-rev', i => said('table', i) && sameRev(lastRow(rows[i].rows).rev, (listing.get(keyOf(no(i))) || {}).rev));
  drop('status', i => said('stamp', i));
  drop('list-title', i => said('twice', i));
  drop('empty', (i, f) => f.id.split(':')[2] === 'number' && flags.some(o => o !== f && o.sheets.includes(i) && o.text.includes('(from the ')));     // said there already
  drop('same-title', (_, f) => f.sheets.some(i => said('list-title', i) || said('list-number', i) || said('name-title', i)));

  // What could not be read is said too. A sheet that could not even be opened is said with the files (setcheck.js).
  // A number out of a bookmark is one, but says nothing about the block; how many of those there are stands above the list (saidRead).
  const none = once.filter(i => !rows[i].prose && !rows[i].lost && !(rows[i].number && inBlock(i)) && !(list && list.pages.includes(i)));
  // Where no sheet has a number at all that is said there as well.
  const lines = none.filter(i => rows[i].blank || (rows[i].heads || 0) < 3), rest = none.filter(i => !lines.includes(i) && !rows[i].number);
  if (lines.length && !nothing(whatWasRead(rows))) add('unread', 'unread', lines, `${many(lines.length, 'sheet')} without a title block to read`, 'There is no text there: a cover, or the block is drawn as lines or is a picture.');
  if (rest.length && rows.some(r => r.number)) add('nonumber', 'unread', rest, `${many(rest.length, 'sheet')} without a number`, 'There is a title block, but no sheet number was found in it.');
  return { flags, list, twins, missing: list ? list.rows.filter(x => !misnamed.has(keyOf(x.number)) && notHere(x)) : [] };
}
