// The Excel file of a set check: one row per sheet, a summary, and which revision went out when. No DOM in here.
import { dayIn, revIn, byLevel, saidFirst, saidRead, saidRevs, saidList } from './setrules.js';

/** Findings about the set as a whole. They hang on the sheet with the drawing list or beside a gap, but say nothing against it. */
export const OF_THE_SET = new Set(['absent', 'part', 'gap', 'copy', 'others', 'nonumber', 'unread']);

const iso = n => `${Math.floor(n / 1e4)}-${String(Math.floor(n / 100) % 100).padStart(2, '0')}-${String(n % 100).padStart(2, '0')}`;
/** A date (yyyymmdd) as Excel keeps it, so that the column sorts; in words where only the month is known. */
export const dateCell = (day, text) => (day && day % 100 ? { day: iso(day) } : dayIn({ day, date: text }));
export const scaleText = r => (!r.scale ? '' : r.scale.nts ? 'NTS' : r.scale.shown ? 'As shown' : r.scale.ratios.map(x => `1:${x.ratio}`).join(', ') + (r.printed ? ` @ ${r.printed}` : ''));
const sentence = t => (t ? t.charAt(0) + t.slice(1).toLowerCase() : '');
const most = (rows, f) => { const n = new Map(); for (const r of rows) { const v = f(r); if (v) n.set(v, (n.get(v) || 0) + 1); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
export const usualOf = rows => ({ project: most(rows, r => r.project), job: most(rows, r => r.job) });

/**
 * Which revision of each sheet is dated when, out of the revision tables: { days: [yyyymmdd…], rows: [[number, title, rev per day…]] },
 * or null where fewer than half of the sheets have a table with dates.
 */
export function issues(rows, atMost = 40) {
  const by = rows.map(r => { const m = new Map(); for (const x of r.rows || []) if (x.day && x.day % 100 && x.rev) m.set(x.day, x.rev); return m; });
  if (by.filter(m => m.size).length < Math.max(2, rows.length / 2)) return null;
  const days = [...new Set(by.flatMap(m => [...m.keys()]))].sort((a, b) => a - b).slice(-atMost);
  return { days, rows: rows.map((r, i) => [r.number || '', r.title || '', ...days.map(d => by[i].get(d) || '')]) };
}

const PLACES = { block: 'Title block', table: 'Title block', bookmark: 'Bookmark', file: 'File name' };
/** Where number, title and revision of a sheet were read: "Title block", "Bookmark, Title block". */
export const readFrom = r => [...new Set(['number', 'title', 'rev'].filter(k => r[k]).map(k => PLACES[r.from[k]]))].join(', ');

/**
 * The sheets for xlsx(). `check`: what checkSet gives; `read`: what whatWasRead gives; `fine(id)`: was this finding ticked off;
 * `source`: the name of the PDF or folder; `notes`: lines to add under the summary; `day`: today, "2026-12-24".
 */
export function setSheets(rows, check, { read, fine = () => false, source = '', notes = [], day = '' } = {}) {
  const open = check.flags.filter(f => !fine(f.id)), done = check.flags.filter(f => fine(f.id)), many = new Set(rows.map(r => r.src)).size > 1;
  const name = i => rows[i].number || (rows[i].single ? rows[i].file : `page ${rows[i].page + 1}`), shown = rows.map((_, i) => i).filter(i => !rows[i].prose), on = i => open.filter(f => !OF_THE_SET.has(f.kind) && f.sheets.includes(i));
  const u = usualOf(rows), issue = issues(shown.map(i => rows[i]));
  const list = {
    name: 'Drawings', wrap: true, filter: true, print: true, widths: [16, 46, 9, 12, 30, 18, 16, 7, many ? 40 : 30, 6, 14, 60],
    rows: [['Sheet', 'Title', 'Revision', 'Date', 'Last issue', 'Status', 'Scale', 'Size', 'File', 'Page', 'Read from', 'To look at'],
      ...shown.map(i => { const r = rows[i], f = on(i); return [f.length ? { t: r.number || '', s: 'flag' } : r.number, r.title, revIn(r), dateCell(r.day, r.date), r.desc, sentence(r.status), scaleText(r), r.paper, r.file, r.page + 1, readFrom(r), f.length ? { t: f.map(x => `${x.text}. ${x.why}`).join('\n'), s: 'flag' } : '']; })],
  };
  const flagRows = l => l.map(f => [f.text, f.why, f.sheets.length > 12 ? `${f.sheets.slice(0, 12).map(name).join(', ')} and ${f.sheets.length - 12} more` : f.sheets.map(name).join(', ')]);
  const head = (...t) => t.map(x => ({ t: x, s: 'bold' })), by = byLevel(open), first = saidFirst(open, read, done.length);
  const summary = {
    name: 'Summary', plain: true, wrap: true, print: true, widths: [60, 80, 40],
    rows: [[{ t: 'Drawing set check', s: 'title' }], ['Set', source], ...(u.project ? [['Project', u.project]] : []), ...(u.job ? [['Project number', u.job]] : []), ...(day ? [['Checked on', { day }]] : []),
      ['Drawings', shown.length], ...(first ? [['Found', first]] : []), ['What was read', saidRead(read)], ...(saidRevs(rows, check) ? [['Not alike', saidRevs(rows, check)]] : []), ['The drawing list', saidList(rows, check.list)], [],
      ...[['Wrong or missing', by.wrong], ['Worth a look', by.look], ['Could not be read', by.unread]].flatMap(([t, l]) => (l.length ? [head(t, 'Why', 'Sheets'), ...flagRows(l), []] : [])),
      ...(check.missing.length ? [head('In the drawing list, not in the set', 'Title', 'Revision in the list'), ...check.missing.map(x => [x.number, x.title || '', x.rev || '']), []] : []),
      ...(done.length ? [head('Marked as fine', 'Why it was shown', 'Sheets'), ...flagRows(done), []] : []),
      ...notes.map(n => [n]), ['Read from the title blocks by Redline. What could not be read is left empty.']],
  };
  const sheets = [list, summary];
  if (issue && issue.days.length) sheets.push({ name: 'Issues', filter: true, print: true, widths: [16, 46, ...issue.days.map(() => 11)], rows: [['Sheet', 'Title', ...issue.days.map(d => ({ day: iso(d), s: 'head' }))], ...issue.rows] });
  return sheets;
}
