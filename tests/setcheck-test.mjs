// The reading of title blocks and the rules for a set, on made-up drawings.  Usage: node tests/setcheck-test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import * as L from '../app/vendor/pdf-lib/pdf-lib.esm.min.js';
import { shxItems, readScales } from '../app/js/scales.js';
import { shelve, dateOf, notYet, revOf, markOf } from '../app/js/blockread.js';
import { readSet, checkSet, withoutCopies, whatWasRead, mayStandAlone, saidFirst, saidRead, saidList, dayIn, revIn, saidRevs, numberFromName, revFromName, nameAgainst, gapsIn, titleFromName } from '../app/js/setrules.js';
import { setSheets, dateCell, issues } from '../app/js/setlist.js';
import { xlsx, unzip } from '../app/js/office.js';
import * as made from './made-set.mjs';

const quiet = console.log; console.log = () => {};
const pdfjs = await import('../app/vendor/pdfjs/pdf.min.mjs'), { readSheets } = await import('../app/js/sheets.js');
console.log = quiet;
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
let bad = 0;
const ok = (cond, what, got) => { if (!cond) { bad++; console.log(`FAIL  ${what}${got === undefined ? '' : `: ${JSON.stringify(got)}`}`); } else console.log(`ok    ${what}`); };
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, a);

async function pagesOf(bytes, more = {}) {
  const vps = readScales(L, await L.PDFDocument.load(bytes)), pdf = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise, names = await readSheets(pdf).catch(() => null), out = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const p = await pdf.getPage(i + 1), vp = p.getViewport({ scale: 1 }), items = [];
    for (const it of (await p.getTextContent()).items) { if (!it.str.trim()) continue; const m = pdfjs.Util.transform(vp.transform, it.transform); items.push({ str: it.str, font: it.fontName, x: m[4], y: m[5], w: it.width, size: Math.hypot(m[2], m[3]), ang: Math.atan2(m[1], m[0]) }); }
    const page = { w: vp.width, h: vp.height, items: more.noText ? [] : items, shx: shxItems(await p.getAnnotations({ intent: 'display' }), vp.transform) };
    out.push({ w: page.w, h: page.h, words: items, ready: shelve(page), file: 'Set.pdf', src: 0, single: pdf.numPages === 1, page: i, vps: vps[i], book: names && { code: names.codes[i], name: names.names[i] }, ...more });
  }
  await pdf.destroy?.();
  return out;
}
const setOf = async (sheets, how, more) => readSet(await pagesOf(await made.makeSet(L, sheets, how)), more);
async function folderOf(files) { const all = []; for (const [src, f] of files.entries()) all.push(...await pagesOf(await made.makeSet(L, f.sheets), { file: f.name, src })); const { rows, copies } = withoutCopies(readSet(all)); return { rows, copies, check: checkSet(rows, copies) }; }
const kinds = c => [...new Set(c.flags.map(f => f.kind))].sort(), of = (c, k) => c.flags.filter(f => f.kind === k), said = c => c.flags.map(f => `${f.level[0].toUpperCase()} ${f.text} / ${f.why}`);

{ const rows = await setOf(made.goodSet().map(s => ({ ...s, coded: true }))), want = made.goodSet(); same(rows.map(r => [r.number, r.title, r.rev, r.day]), want.map(s => [s.number, s.title, s.rev, 20261009]), 'a set written with a font that names only a few letters'); }

// ---- blocks of six kinds ----
for (const look of ['strip', 'foot', 'turned', 'under', 'bare', 'edge']) {
  const want = made.goodSet(look), pages = await pagesOf(await made.makeSet(L, want), look === 'foot' ? { noText: true } : {}), rows = readSet(pages), table = !['under', 'bare'].includes(look);
  same(rows.map(r => r.number), want.map(s => s.number), `${look}: numbers`);
  same(rows.map(r => r.title), want.map(s => s.title), `${look}: titles`);
  same(rows.map(r => r.rev), want.map(() => 'C'), `${look}: revisions`);
  same(rows.map(r => r.day), want.map(() => 20261009), `${look}: dates`);
  same([...new Set(rows.map(r => r.rows.length))], [table ? 3 : 0], `${look}: rows of the revision table`);
  if (look !== 'edge' && look !== 'bare') same(rows.map(r => r.status), want.map(() => 'For construction'), `${look}: status`);
  same([...new Set(rows.map(r => JSON.stringify(r.from)))], [JSON.stringify({ number: 'block', title: 'block', rev: look === 'edge' ? 'table' : 'block', date: table ? 'table' : 'block' })], `${look}: where it was read`);
  same(new Set(rows.map(r => r.design)).size, 1, `${look}: one design`);
  // The picture beside "Did Redline read this title block correctly?": without the title in it nobody could say.
  const seen = (r, i, t) => pages[i].words.some(({ str, x, y }) => { const u = x / pages[i].w, v = y / pages[i].h, a = r.area; return str === t && u >= a.x && u <= a.x + a.w && v >= a.y && v <= a.y + a.h; });
  if (look !== 'foot') ok(rows.every((r, i) => seen(r, i, r.number) && seen(r, i, r.title)), `${look}: number and title are in the picture of the block`, rows.map((r, i) => (seen(r, i, r.title) ? '' : r.number)).join(''));
  ok(!/SAMPLE|E10|24117|LAYOUT|ENGINEERS/i.test(rows[0].design), `${look}: and nothing of what the block says is in its name`, rows[0].design);
  same(said(checkSet(rows)), [], `${look}: a set in order has no findings`);
}
{
  const [a, b, c] = await Promise.all([setOf(made.goodSet()), setOf(made.noList().slice(3, 5)), setOf(made.goodSet('foot'))]);
  ok(a[0].design === b[0].design && a[0].design !== c[0].design, 'the same block in another set is the same design, another block is not');
  const mark = markOf(a[0].design), left = await setOf(made.goodSet(), {}, { wrong: { [mark]: ['title', 'date'] } });
  ok(/^[0-9a-z]{8,20}$/.test(mark), 'the mark says nothing', mark);
  ok(left.every(r => !r.title && !r.date && !r.day && r.number && r.rev === 'C'), 'what somebody said is read wrongly is left out', left[1]);
  const none = await setOf(made.goodSet(), {}, { wrong: { [mark]: ['number', 'rev'] } });
  ok(none.every(r => !r.number && !r.rev && r.inBlock === null && !r.rows.length), 'the number and the revision as well', none[1]);
}

// ---- the set of the trial with a mistake of every kind ----
const rows = await setOf(made.badSet()), c = checkSet(rows);
same(kinds(c), ['absent', 'list-rev', 'project', 'scale', 'stamp', 'table', 'twice'], 'a set with mistakes: what is found');
same(said(c), [
  'W E203 is there twice / The titles differ: “Level 1 power layout” and “Level 2 power layout”. “Level 2 power layout” is E204 in the drawing list.',
  'W E103 is not in the set / The drawing list on E001 has it: “Level 1 lighting layout”.',
  'W E104: revision B in the title block, C in the revision table / The last line of the table is C of 9 Oct 2026. The title block was not brought up to date.',
  'W E202: revision B, the drawing list says C / The list is on E001.',
  'L E202: marked Preliminary, but the last line of the revision table says For tender / It says “For tender”.',
  'L E201 has another project name / “16-18 Sample Street, Newtown” instead of “12-14 Sample Street, Newtown”.',
  'L E102: the title block says 1:100, the PDF is drawn at 1:50 / No view there is drawn at the printed scale.',
], 'and how it is said');
same(of(c, 'twice').map(f => f.sheets), [[6, 7]], 'the number that is there twice');
same(c.missing.map(x => x.number), ['E103'], 'missing is only what is there under no number');
same([rows[3].rev, rows[3].day, rows[3].date], ['B', 20260926, '26.09.2026'], 'E104 is shown at B, and with the date of B');

const many = await folderOf(made.badFiles());
same(many.copies.map(x => [x.file, x.count, x.other.length]), [['Combined set.pdf', 10, 1]], 'the same set once more in one PDF is left out');
same(said(many.check), [
  'W E102 in the title block, E105 in the file name / The file is “E105[C] - GROUND FLOOR LIGHTING LAYOUT.pdf”.',
  'W E203: revision C in the title block, B in the file name / The file is “E203[B] - LEVEL 1 POWER LAYOUT.pdf”.',
  'L Combined set.pdf has one sheet at another revision / E301 is C here and B there.',
], 'many files: what is found');

// ---- what it does not know, it says ----
{
  const r = await setOf(made.noRevisions()), k = checkSet(r), read = whatWasRead(r);
  same(read, { sheets: 7, number: 7, title: 7, rev: 0, date: 0, cannot: ['rev', 'date'], other: { bookmark: 0, file: 0 }, lost: 0, failed: 0 }, 'a set without revisions: what was read');
  same([mayStandAlone(read), saidFirst(k.flags, read)], [false, 'Nothing found, but not everything could be read'], '"Nothing found" does not stand alone');
  same(saidRead(read), 'Read: 7 numbers, 7 titles, no revisions, no dates. Revisions and dates could not be checked.', 'and what could not be checked is said');
  same(saidList(r, k.list), 'No drawing list found: only gaps in the numbering can be noticed, not sheets missing at the end or a whole series.', 'there is no drawing list');
  const g = await setOf(made.goodSet()), gk = checkSet(g), gr = whatWasRead(g);
  same([saidFirst(gk.flags, gr), saidRead(gr), saidList(g, gk.list)], ['Nothing found in 10 sheets', 'Read: 10 numbers, 10 titles, 10 revisions, 10 dates.', 'Drawing list on E001: 10 drawings.'], 'a set in order: the three sentences');
  const flagsOf = (wrong, look, unread = 0) => [...Array(wrong).fill({ level: 'wrong' }), ...Array(look).fill({ level: 'look' }), ...Array(unread).fill({ level: 'unread' })];
  same(saidFirst(c.flags, whatWasRead(rows)), '4 things wrong or missing and 3 worth a look in 9 sheets', 'how many of each: what must be mended is the first word');
  same([[2, 0], [1, 0], [0, 5], [0, 1], [1, 1]].map(([a, b]) => saidFirst(flagsOf(a, b), gr)), ['2 things wrong or missing in 10 sheets', '1 thing wrong or missing in 10 sheets', '5 things worth a look in 10 sheets', '1 thing worth a look in 10 sheets', '1 thing wrong or missing and 1 worth a look in 10 sheets'], 'where there are only some of one kind');
  same([saidFirst([], gr, 2), saidFirst([], read, 1), saidFirst(flagsOf(0, 3), gr, 2)], ['Nothing else found in 10 sheets, 2 things are marked as fine', 'Nothing else found, but not everything could be read. 1 thing is marked as fine.', '3 things worth a look in 10 sheets'], 'what was marked as fine was found all the same');
  same([saidFirst(flagsOf(0, 1), whatWasRead(rows.slice(0, 1))), saidRead(whatWasRead(rows.slice(0, 1)))], ['1 thing worth a look in 1 sheet', 'Read: 1 number, 1 title, 1 revision, 1 date.'], 'one');
  same([saidFirst(flagsOf(0, 0, 1), gr), saidFirst(flagsOf(1, 0, 1), gr)], ['Nothing found, but not everything could be read', '1 thing wrong or missing in 10 sheets'], 'a sheet that could not be read is no thing that is wrong, but "Nothing found" does not stand alone with it');
  const cut = (list, n, more) => list.map((x, i) => (i < n ? { ...x, ...more } : x)), noRev = { rev: null, inBlock: null, from: { ...g[1].from, rev: null } };
  same([mayStandAlone(whatWasRead(cut(g, 1, noRev))), mayStandAlone(whatWasRead(cut(g, 2, noRev)))], [true, false], 'nine in ten revisions are enough, eight are not');
  same(saidRead(whatWasRead(cut(g, 6, noRev))), 'Read: 10 numbers, 10 titles, 4 revisions, 10 dates. Revisions could be checked on 4 of 10 sheets.', 'some are missing');
  same([saidFirst([], whatWasRead(g, 0, 1)), saidRead(whatWasRead(g, 0, 1))], ['Nothing found, but not everything could be read', 'Read: 10 numbers, 10 titles, 10 revisions, 10 dates. 1 PDF is no longer there.'], 'nor one that is no longer there');
  same([saidFirst([], whatWasRead(g, 2)), saidRead(whatWasRead(g, 2))], ['Nothing found, but not everything could be read', 'Read: 10 numbers, 10 titles, 10 revisions, 10 dates. 2 PDFs could not be read.'], 'a PDF that could not be read is said there too');

  const lines = await setOf(made.drawnAsLines()), lk = checkSet(lines), lr = whatWasRead(lines);
  same([saidFirst(lk.flags, lr), saidRead(lr)], ['', 'No title blocks could be read here: they are lines or pictures, not text.'], 'drawn as lines: no word of "Nothing found"');
  same(said(lk), [], 'and it is said once');
  const some = [...g, ...lines.map((x, i) => ({ ...x, page: 10 + i }))];
  same(said(checkSet(some)), ['U 7 sheets without a title block to read / There is no text there: a cover, or the block is drawn as lines or is a picture.'], 'some of them drawn as lines');
  same(saidFirst([], whatWasRead(some)), 'Nothing found, but not everything could be read', 'then too it does not stand alone');
}
{ // Numbers from the bookmarks.
  const r = await setOf(made.noNumbers(), { marks: true }), read = whatWasRead(r);
  same(r.map(x => [x.number, x.from.number, x.from.title]), made.noNumbers().map(s => [s.number, 'bookmark', 'block']), 'no number in the block: it comes from the bookmark, and that is noted');
  same([read.number, read.other.bookmark, mayStandAlone(read)], [0, 9, false], 'it does not count as read');
  same(saidRead(read), 'Read: no numbers, 9 titles, 9 revisions, 9 dates. 9 numbers are from the bookmarks.', 'and that is said');
  ok(checkSet(r).flags.every(f => f.level === 'look'), 'nothing that rests on it is "Wrong or missing"', said(checkSet(r)));
  const two = r.map((x, i) => (i === 1 ? { ...x, number: r[0].number } : x)), t = of(checkSet(two), 'twice');
  same(t.map(f => [f.level, f.text]), [['look', 'E101 (from the bookmark) is there twice']], 'a number used twice, from the bookmark');
}

// ---- dates that wait ----
same(['XX.XX.XXXX', 'XX/XX/26', '00/00/0000', 'TBC', 'xx.xx.26', '--/--/----', 'DD/MM/YY', 'XX OCT 2026', '09.10.2026', '26', 'TANK', 'XX', '00.5'].map(notYet), [true, true, true, true, true, true, true, true, false, false, false, false, false], 'a date that is not one yet');
{
  const r = await setOf(made.waiting()), k = checkSet(r);
  same(r.slice(1, 5).map(x => [x.rev, x.rows.length, x.date, x.placeholder]), [['C', 3, null, 'XX.XX.XXXX'], ['C', 3, null, 'XX/XX/26'], ['C', 3, null, '00/00/0000'], ['C', 3, null, 'TBC']], 'the row is a row, and no date is shown');
  same(kinds(k), ['placeholder'], 'no false finding about the table');
  same(said(k)[0], 'W E101: the date of revision C is not filled in / The table says XX.XX.XXXX.', 'how it is said');
  const one = checkSet(r.map((x, i) => (i === 1 ? { ...x, rev: 'B', inBlock: 'B' } : x)));
  same(of(one, 'table').length, 0, 'the row for the next issue is there already: not the title block that was forgotten');
  const u = await setOf(made.undated()), x = u.find(s => s.number === 'E202');
  same([x.rev, x.date, x.day], ['B', null, null], 'the row of the revision that is shown has no date: none is shown, and not that of another');
}

// ---- titles ----
{
  const r = await setOf(made.counted());
  ok(r.every(x => !/SHT/.test(x.title || '')), '"SHT 2 OF 7" is not a title', r.map(x => x.title));
  same(r.map(x => x.title), made.counted().map(s => s.title), 'the title without a caption is found');
  const k = checkSet(await setOf(made.sameTitles()));
  same(said(k), ['L E201 and E202 have the same title / “Basement 1 power layout”. One may have been copied and not changed.'], 'two neighbours with one title, and four that are called Elevations');
}

// ---- folders ----
{
  const m = await folderOf(made.mixedFiles());
  same(said(m.check), ['L 4 sheets belong to another project: 3 Mill Lane, Oldtown / They are checked on their own.'], 'a folder with two projects: one finding, and none across the two');
  same(m.check.others.map(o => [o.project, o.rows.map(i => m.rows[i].number)]), [['3 MILL LANE, OLDTOWN', ['E103', 'E104', 'E105', 'E205']]], 'which sheets they are');
  const g = checkSet(m.rows.map(r => (r.number === 'E105' ? { ...r, number: 'E104' } : r)));
  same(of(g, 'twice').map(f => f.why), ['The titles differ: “Office lighting” and “Yard lighting”.'], 'but on their own they are checked');
  const t = await folderOf(made.twinFiles());
  same([said(t.check), t.check.twins], [[], [{ number: 'E203', files: ['E203[C].pdf', 'Level 1 power.pdf'] }]], 'the same sheet in two files is a note and no finding');
}

// ---- every kind, its words and its level ----
const from = { number: 'block', title: 'block', rev: 'block', date: 'table' }, D = { A: ['14.08.2026', 20260814], B: ['26.09.2026', 20260926], C: ['09.10.2026', 20261009], D: ['30.10.2026', 20261030] };
const table = rev => 'ABCD'.slice(0, 'ABCD'.indexOf(rev) + 1).split('').map(r => ({ rev: r, desc: 'FOR CONSTRUCTION', date: D[r][0], day: D[r][1], wait: '' }));
const FLOOR = { E101: 'GROUND FLOOR LIGHTING', E102: 'LEVEL 1 LIGHTING', E103: 'LEVEL 2 LIGHTING', E104: 'LEVEL 3 LIGHTING', E105: 'LEVEL 4 LIGHTING', E106: 'ROOF LIGHTING', E107: 'BASEMENT 1 LIGHTING', E108: 'BASEMENT 2 LIGHTING', E109: 'PLANT ROOM LIGHTING' };
const T9 = ['LEGEND AND NOTES', 'BASEMENT 2 LIGHTING', 'BASEMENT 1 LIGHTING', 'GROUND FLOOR LIGHTING', 'LEVEL 1 LIGHTING', 'LEVEL 2 LIGHTING', 'ROOF TERRACE LIGHTING', 'RISER DIAGRAM'];
const blocks = (draw, count = T9.length, also = []) => readSet([...T9.slice(0, count).map((t, i) => ({ w: 2384, h: 1684, file: 'Set.pdf', single: false, page: i, items: draw(`E${100 + i}`, t, i).map(([str, x, y, size = 14, font]) => ({ str, x, y, size, w: str.length * size * 0.58, ang: 0, font })) })), ...also]);
const row = (number, rev = 'C', more = {}) => ({ number, title: FLOOR[number] || `PLAN ${number}`, rev, inBlock: rev, date: rev ? D[rev][0] : null, day: rev ? D[rev][1] : null, desc: 'FOR CONSTRUCTION', rows: rev ? table(rev) : [], status: 'For construction', scale: { text: '1:100 @ A1', ratios: [{ ratio: 100, paper: 'A1' }] }, said: [], printed: 'A1', paper: 'A1', project: '12 SAMPLE STREET', job: '24117', group: 0, design: 'x', from, placeholder: '', heads: 9, blank: false, lists: [], file: 'Set.pdf', src: 0, single: false, page: 0, vps: null, ...more });
const set = (change = {}, names = Object.keys(FLOOR)) => names.flatMap((n, i) => { const x = n in change ? change[n] : {}; return x === null ? [] : (Array.isArray(x) ? x : [x]).map(y => row(n, y.at || 'C', { page: i, ...y })); });
const listOn = (l, more = {}) => row('E001', 'C', { title: 'COVER SHEET', lists: [{ named: true, rows: l.map(([number, title, rev = null]) => ({ number, title, rev, date: null })) }], ...more }), LIST = Object.entries(FLOOR).map(([n, t]) => [n, t, 'C']);
const alone = f => ({ single: true, file: f, src: 9 });
const table2 = [
  ['twice', set({ E103: [{}, { title: 'LEVEL 3 LIGHTING' }] }), 'W E103 is there twice / The titles differ: “Level 2 lighting” and “Level 3 lighting”.'],
  ['twice', set({ E103: [{}, { at: 'B' }] }), 'W E103 is there twice / Same title, revisions C and B. An older one may have been left in.'],
  ['list-number', [listOn(LIST), ...set({ E104: { number: 'E114' } })], 'W E114 is E104 in the drawing list / Both are “Level 3 lighting”. The list is on E001.'],
  ['absent', [listOn(LIST), ...set({ E109: null })], 'W E109 is not in the set / The drawing list on E001 has it: “Plant room lighting”.'],
  ['absent', [listOn([...LIST, ['E010', 'SPECIFICATION']]), ...set()], 'W E010 is not in the set / The drawing list on E001 has it: “Specification”.'],
  ['absent', [listOn(LIST), ...set({ E109: { number: null, title: null, from: { ...from, number: null } } })], 'L E109 is not in the set / The drawing list on E001 has it: “Plant room lighting”. It may be the sheet without a number.', ['nonumber']],
  ['unlisted', [listOn(LIST.slice(0, 8)), ...set()], 'W E109 is not in the drawing list / The list is on E001.'],
  ['name', set({ E104: alone('E105 - Level 3.pdf') }), 'W E104 in the title block, E105 in the file name / The file is “E105 - Level 3.pdf”.'],
  ['name-rev', set({ E101: alone('E101[B].pdf') }), 'W E101: revision C in the title block, B in the file name / The file is “E101[B].pdf”.'],
  ['table', set({ E104: { at: 'C', rev: 'B', inBlock: 'B' } }), 'W E104: revision B in the title block, C in the revision table / The last line of the table is C of 9 Oct 2026. The title block was not brought up to date.'],
  ['table', set({ E104: { at: 'C', rows: table('B') } }), 'W E104: revision C in the title block, B in the revision table / The table ends with B of 26 Sep 2026. The line for C was left out.'],
  ['placeholder', set({ E104: { rows: [...table('B'), { rev: 'C', desc: '', date: null, day: null, wait: 'XX.XX.2026' }], date: null, day: null, placeholder: 'XX.XX.2026' } }), 'W E104: the date of revision C is not filled in / The table says XX.XX.2026.'],
  ['list-rev', [listOn(LIST), ...set({ E102: { at: 'B' } })], 'W E102: revision B, the drawing list says C / The list is on E001.'],
  ['list-rev', [listOn(LIST.map(([n, t]) => [n, t, 'B'])), ...set()], 'L The drawing list has other revisions for 9 sheets / On E001 they are at B, the sheets at C.'],
  ['list-rev', [listOn(LIST.map(([n, t], i) => [n, t, i < 5 ? 'B' : i < 8 ? 'A' : 'C'])), ...set()], 'L The drawing list has other revisions for 8 sheets / On E001: B for E101, E102 and 3 more, the sheets C; A for E106, E107 and E108, the sheets C.'],
  ['gap', set({ E103: null }), 'L E103 is not there / The numbers go from E102 to E104.'],
  ['gap', set({ E103: null, E104: null, E109: { number: null, title: null, from: { ...from, number: null } } }), 'L E103 and E104 are not there / The numbers go from E102 to E105. One sheet has no number to read, they may be there.', ['nonumber']],
  ['rev', set({ E104: { at: 'B' } }), 'L E104 is at revision B, the others at C / 8 sheets of this set are at C. Its date is 26 Sep 2026, theirs 9 Oct 2026.'],
  ['same-title', set({ E102: { title: 'GROUND FLOOR LIGHTING' } }), 'L E101 and E102 have the same title / “Ground floor lighting”. One may have been copied and not changed.'],
  ['stamp', set({ E102: { status: 'Preliminary' } }), 'L E102: marked Preliminary, but the last line of the revision table says For construction / It says “For construction”.'],
  ['status', set({ E105: { status: 'For tender', desc: '' } }), 'L E105 is marked For tender / The other 8 are marked For construction.'],
  ['name-title', set({ E103: alone('E103 - Level 1 lighting.pdf') }), 'L E103: the file name says Level 1, the title Level 2 / The title is “Level 2 lighting”, the file “E103 - Level 1 lighting.pdf”.'],
  ['list-title', [listOn(LIST), ...set({ E103: { title: 'SCHEDULE OF BOARDS' } })], 'L E103 has another title in the drawing list / The sheet: “Schedule of boards”. The list on E001: “Level 2 lighting”.'],
  ['others', [...set(), ...['H1', 'H2', 'H3', 'H4'].map(n => row(n, 'A', { project: '7 MILL LANE', job: '25003' }))], 'L 4 sheets belong to another project: 7 Mill Lane / They are checked on their own.'],
  ['project', set({ E103: { project: '14 SAMPLE STREET' } }), 'L E103 has another project name / “14 Sample Street” instead of “12 Sample Street”.'],
  ['scale', set({ E102: { vps: [{ ratio: 50, mpp: 0.01764, box: [0, 0, 1000, 1000] }] } }), 'L E102: the title block says 1:100, the PDF is drawn at 1:50 / No view there is drawn at the printed scale.'],
  ['paper', set(Object.fromEntries(Object.keys(FLOOR).map(n => [n, { paper: 'A3' }]))), 'L 9 sheets: made for A1, the page is A3 / The scale in the title block does not hold on this page.'],
  ['part', [listOn([...LIST, ...LIST.map(([n, t]) => [n.replace('E1', 'E2'), t.replace('LIGHTING', 'POWER')]), ['E301', 'SINGLE LINE DIAGRAM']]), ...set()], 'L Only part of the set is here: 9 of 19 drawings / The drawing list on E001 names 10 more drawings: E201, E202, E203, E204, E205, E206, E207, E208 and 2 more.'],
  ['nonumber', set({ E109: { number: null, from: { ...from, number: null } } }), 'U 1 sheet without a number / There is a title block, but no sheet number was found in it.'],
  ['unread', set({ E107: { number: null, title: null, rev: null, inBlock: null, heads: 0, from: { number: null, title: null, rev: null, date: null } }, E108: { number: null, title: null, rev: null, inBlock: null, heads: 0, from: { number: null, title: null, rev: null, date: null } }, E109: { number: null, title: null, rev: null, inBlock: null, heads: 0, from: { number: null, title: null, rev: null, date: null } } }), 'U 3 sheets without a title block to read / There is no text there: a cover, or the block is drawn as lines or is a picture.'],
];
for (const [kind, list, want, also = []] of table2) {
  const k = checkSet(list), got = k.flags.filter(f => f.kind === kind).map(f => `${f.level[0].toUpperCase()} ${f.text} / ${f.why}`);
  ok(got.length === 1 && got[0] === want && k.flags.every(f => f.kind === kind || also.includes(f.kind)), `${kind}: ${want.slice(0, 70)}`, said(k));
}
same(said(checkSet(set({ E104: { at: 'B', from: { ...from, rev: 'file' } } }))), ['L E104 is at revision B (from the file name), the others at C / 8 sheets of this set are at C. Its date is 26 Sep 2026, theirs 9 Oct 2026.'], 'a revision from the file name says so');
same(said(checkSet([listOn(LIST), ...set({ E102: { at: 'B', from: { ...from, number: 'bookmark' } } })])), ['L E102 (from the bookmark): revision B, the drawing list says C / The list is on E001.'], 'and what rests on a bookmark is only "Worth a look"');
{ // Fine.
  const at = (rev, file) => set(Object.fromEntries(Object.keys(FLOOR).map(n => [n, n === 'E101' ? { at: rev, ...alone(file) } : { at: rev }]))), id = l => checkSet(l).flags.map(f => f.id);
  ok(id(at('C', 'E101[B].pdf')).length === 1 && id(at('C', 'E101[B].pdf'))[0] === id(at('C', 'E101[B].pdf'))[0] && id(at('C', 'E101[B].pdf'))[0] !== id(at('D', 'E101[B].pdf'))[0], '"Fine" at revision C does not hide the same finding at D');
  const pair = t => id(set({ E103: [{}, { title: t }] }))[0];
  ok(pair('LEVEL 3 LIGHTING') !== pair('ROOF LIGHTING'), 'nor another sheet with the same number');
}
{ // The faults of the trial, put into the made-up sets one by one: the trial noticed 9, 10 and 3 of them with a list, 4, 9 and 0 without.
  const flat = x => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), found = list => {
    const n = [0, 0, 0], had = new Set(checkSet(list).flags.map(f => f.text)), news = l => checkSet(l).flags.filter(f => !had.has(f.text)), swap = (i, x) => list.map((r, j) => (j === i ? { ...r, ...x } : r));
    list.forEach((r, i) => {
      if (news(list.filter((_, j) => j !== i)).some(f => /absent|gap/.test(f.kind) && flat(f.text + f.why).includes(flat(r.number)))) n[0]++;
      const p = r.rows[r.rows.length - 2];
      if (news(swap(i, { rows: r.rows.slice(0, -1), rev: p.rev, inBlock: p.rev, date: p.date, day: p.day, desc: p.desc })).some(f => /rev/.test(f.kind) && f.sheets.includes(i))) n[1]++;
      if (i && news(swap(i, { title: list[i - 1].title })).some(f => f.sheets.includes(i))) n[2]++;
    });
    return n;
  };
  const a = found(await setOf(made.goodSet())), b = found(await setOf(made.noList()));
  ok(a[0] >= 9 && a[1] >= 10 && a[2] >= 3 && b[0] >= 4 && b[1] >= 9 && b[2] >= 0, 'faults put in are noticed at least as often as in the trial', [a, b]);
  console.log(`      left out, left at the issue before, title copied: ${a} with a list, ${b} without`);
}

// ---- what else goes wrong in the hour before an issue ----
const says = (l, copies = [], shut = []) => said(checkSet(l, copies, shut)), still = { rev: null, inBlock: '', none: '-', rows: [], date: null, day: null, from: { ...from, rev: null, date: null } }, dated = (rev, date, d = dateOf(date)) => ({ rev, date, day: d, desc: 'FOR CONSTRUCTION', wait: '' });
{ // "-" is a revision as well: the sheet that was left at the first issue.
  same(says(set({ E104: still })), ['L E104 is at revision -, the others at C / 8 sheets of this set are at C.'], 'one sheet still at "-"');
  same(says(set({ E104: { ...still, rows: table('C') } })), ['W E104: revision - in the title block, C in the revision table / The last line of the table is C of 9 Oct 2026. The title block was not brought up to date.'], '"-" in the block, C in its table');
  same(says([listOn(LIST), ...set({ E104: still })]).slice(0, 1), ['W E104: revision -, the drawing list says C / The list is on E001.'], '"-" in the block, C in the list');
  same(says(set({ E104: { ...still, ...alone('E104[C].pdf') } })).slice(0, 1), ['W E104: revision - in the title block, C in the file name / The file is “E104[C].pdf”.'], '"-" in the block, C in the file name');
  same(says(set({ E104: { ...still, none: 'n/a', rows: table('C') } })), ['L E104 is at revision n/a, the others at C / 8 sheets of this set are at C.'], '"n/a" is what some firms always have there: not held against the table');
  same(says(set(Object.fromEntries(Object.keys(FLOOR).map(n => [n, still])))), [], 'all at the first issue');
}
{ // Which row of the table is the last.
  const at = (inBlock, rows) => says(set({ E104: { at: inBlock, rows } })), A = dated('A', '14.08.2026'), B = dated('B', '26.09.2026');
  same(at('C', [dated('C', '09.10.2026'), dated('B', '09.10.2026'), A]), [], 'newest first, two issues on one day');
  same(at('A', [A, dated('P2', '14.08.2026'), dated('P1', '01.08.2026')]).filter(t => /table/.test(t)), [], 'the same where the names do not say which comes later');
  same(at('C', [dated('C', null), dated('B', null), dated('A', null)]), [], 'newest first, no dates');
  same(at('C', [dated('C', null), dated('B', null), dated('A', null), dated('P2', null), dated('P1', null)]), [], 'newest first, no dates, two ways to count: it is at one end');
  same(at('C', [A, B, dated('C', '09.10.2025')]), ['L E104: revision C is dated before revision B / The revision table says 9 Oct 2025 for C and 26 Sep 2026 for B.'], 'last year typed again: that is said, and not that the block is wrong');
  same(at('B', [dated('-', '14.08.2026'), A, dated('B', '01.08.2026')]).slice(0, 1), ['L E104: revision B is dated before revision A / The revision table says 1 Aug 2026 for B and 14 Aug 2026 for A.'], 'the table begins with "-"');
}
{ // A drawing list over two sheets.
  const more = LIST.map(([n, t, r]) => [n.replace('E1', 'E2'), t.replace('LIGHTING', 'POWER'), r]), second = l => row('E002', 'C', { title: 'DRAWING LIST', lists: [{ named: true, rows: l.map(([number, title, rev]) => ({ number, title, rev, date: null })) }] }), E2 = more.map(([n, t]) => row(n, 'C', { title: t }));
  const all = [listOn(LIST), second(more), ...set(), ...E2], k = checkSet(all);
  same([said(k), saidList(all, k.list)], [[], 'Drawing list on E001 and E002: 18 drawings.'], 'a drawing list over two sheets is one list');
  same(says(all.filter(r => r.number !== 'E205')), ['W E205 is not in the set / The drawing list on E002 has it: “Level 4 power”.'], 'a sheet of its second half that is not there');
  same(says([...all, row('E301')]), ['W E301 is not in the drawing list / The list is on E001 and E002.'], 'a sheet that neither half has');
  same(says(all.map(r => (r.number === 'E205' ? { ...r, ...row('E205', 'B', { title: r.title }) } : r))), ['W E205: revision B, the drawing list says C / The list is on E002.'], 'the revision of a sheet of the second half');
  const old = [listOn(LIST), ...set({ E101: { lists: second(LIST.map(([n, t]) => [n, t, 'B'])).lists } })], o = checkSet(old);
  same([said(o), saidList(old, o.list)], [[], 'Drawing list on E001: 9 drawings.'], 'the same list once more on another sheet is not read as well');
  const short = [listOn(LIST.slice(0, 4)), ...set()], h = checkSet(short);
  same([said(h), saidList(short, h.list)], [[], 'Drawing list on E001: 4 drawings. 5 sheets here are not in it.'], 'more sheets that are not in the list than it has itself: no finding, but it is said');
}
{ // Revisions in file names where only the names of the others show what a letter means.
  const inNames = (f, more = {}) => set(Object.fromEntries(Object.keys(FLOOR).map(n => [n, { ...alone(f(n, (more[n] || 'C'), FLOOR[n])), src: +n.slice(1) }])));
  for (const [what, f] of [['26088-E104-B-LEVEL 3 LIGHTING.pdf', (n, r, t) => `26088-${n}-${r}-${t}.pdf`], ['E104 - LEVEL 3 LIGHTING - B.pdf', (n, r, t) => `${n} - ${t} - ${r}.pdf`], ['E104_LEVEL 3 LIGHTING_B.pdf', (n, r, t) => `${n}_${t}_${r}.pdf`]]) {
    same(says(inNames(f)), [], `${what}: all agree`);
    same(says(inNames(f, { E104: 'B' })), [`W E104: revision C in the title block, B in the file name / The file is “${what}”.`], `${what}: one does not`);
  }
  same(says(inNames((n, r, t) => `${n}-${'ABAB'[+n.slice(1) % 4]}-${t}.pdf`)), [], 'wings A and B are no revisions');
  same(says(inNames((n, r, t) => `${n} ${t.replace(/ LIGHTING/, '')}.pdf`)), [], 'nor is the 1 of Level 1');
}
{ // One PDF for each sheet and all of them in one, which has a sheet more.
  const l = Object.keys(FLOOR), { rows: r, copies } = withoutCopies([...l.slice(0, 8).map((n, i) => row(n, 'C', { single: true, file: `${n}.pdf`, src: i })), ...l.map((n, i) => row(n, 'C', { file: 'All.pdf', src: 50, page: i }))]);
  same([r.map(x => x.number).join(), copies], [l.join(), [{ file: 'All.pdf', count: 8, only: ['E109'], other: [] }]], 'a sheet that only the combined PDF has is checked');
  same(says([listOn(LIST, { src: 60 }), ...r]), [], 'and not said to be missing');
}
{ // Not alike, and no finding: said all the same.
  const line = (change, names) => { const l = set(change, names), k = checkSet(l); return [k.flags.length, saidRevs(l, k)]; }, B = { at: 'B' };
  same(line({ E104: B }, ['E101', 'E102', 'E103', 'E104']), [0, 'Revisions: C on 3 sheets, B on E104.'], 'four sheets, one at B');
  same(line({ E104: B, E105: B, E106: B }), [0, 'Revisions: C on 6 sheets, B on 3 sheets.'], 'nine sheets, three at B');
  same(line({ E104: B }), [1, ''], 'where a finding says it already it is not said twice');
  same(line({ E104: { at: 'B', rows: table('C') }, E105: B, E106: B }), [1, 'Revisions: C on 6 sheets, B on 3 sheets.'], 'a finding about one of three is not about the other two');
  same(line({}), [0, ''], 'all alike: nothing');
  same(line({ E104: { date: '02.10.2026', day: 20261002 } }), [0, 'Dates of revision C: 9 Oct 2026 on 8 sheets, 2 Oct 2026 on E104.'], 'one revision, two dates');
}
{ // Marked as fine, and then it is another matter.
  const id = l => checkSet(l).flags.map(f => f.id), other = (a, b, what) => { const A = id(a), B = id(b); ok(A.length && B.length && !B.some(x => A.includes(x)), `"Fine" does not hide it: ${what}`, [A, B]); }, B = { E104: { at: 'B' } }, D = Object.fromEntries(Object.keys(FLOOR).map(n => [n, { at: n === 'E104' ? 'B' : 'D' }]));
  other(set(B), set(D), 'the others went on to D');
  other([listOn(LIST), ...set(B)], [listOn(LIST.map(([n, t]) => [n, t, n === 'E104' ? 'D' : 'C'])), ...set(B)], 'the drawing list went on to D');
  other(set({ E104: alone('E105.pdf') }), set({ E104: alone('E108.pdf') }), 'the file has another wrong number');
  other(set({ E104: alone('E104[B].pdf') }), set({ E104: alone('E104[A].pdf') }), 'the file has another wrong revision');
  other([listOn(LIST), ...set({ E103: { title: 'SCHEDULE OF BOARDS' } })], [listOn(LIST.map(([n, t, r]) => [n, n === 'E103' ? 'RISER DIAGRAM' : t, r])), ...set({ E103: { title: 'SCHEDULE OF BOARDS' } })], 'the list has another title');
  const long = [listOn([...LIST, ...LIST.map(([n, t]) => [n.replace('E1', 'E2'), t.replace('LIGHTING', 'POWER')])]), ...set()];
  other(long.filter(r => r.number !== 'E109'), long.filter(r => r.number !== 'E108'), 'another sheet is missing');
}

// ---- what an office does in a hurry, one mistake at a time ----
const N9 = Object.keys(FLOOR), each = f => Object.fromEntries(N9.map((n, i) => [n, f(n, i)])), days = (rev, ...l) => l.map((d, i) => ({ rev: rev[i], desc: 'FOR CONSTRUCTION', date: d, day: dateOf(d), wait: '' }));
{ // A number typed with a letter for a digit, a space or a dash too many: that is what is said, and not that a sheet is missing and another too many.
  const typed = (n, at = 'E103', list = true) => says([...(list ? [listOn(LIST)] : []), ...set({ [at]: { number: n } })]);
  same(typed('E1O3'), ['W E1O3 has a letter O where the others have a zero / It should be E103, like E102 and E104.'], 'a letter O for a zero');
  same(typed('EI03'), ['W EI03 has a letter I where the others have a one / It should be E103, like E102 and E104.'], 'a letter I for a one');
  same(typed('E1O3', 'E103', false), ['W E1O3 has a letter O where the others have a zero / It should be E103, like E102 and E104.'], 'the same without a drawing list: no gap at E103');
  same(typed('E 103'), ['L E 103 is not written like the other numbers / The others are E102 and E104: this one would be E103.'], 'a space in the number');
  same(typed('E-103'), ['L E-103 is not written like the other numbers / The others are E102 and E104: this one would be E103.'], 'a dash in the number');
  same(says(set(each(n => ({ number: n === 'E103' ? 'EE-1-03' : n.replace('E', 'EE-') })))), ['L EE-1-03 is not written like the other numbers / The others are EE-102 and EE-104: this one would be EE-103.'], 'a dash more than the others have');
  same(says(set({ E103: { number: 'E 103' }, E104: { number: 'E 104' } })), ['L 2 numbers are not written like the others / The others are E101 and E102: E 103 would be E103.'], 'two of them are one finding');
  same(says(set({ E104: [{}, { number: 'E1O4', title: 'LEVEL 3 LIGHTING SHEET 2' }] })).filter(t => /number|letter|twice/.test(t)), ['W E1O4 has a letter O where the others have a zero / It should be E104, like E104 and E105.'], 'where E104 is there as well it is not taken for the same sheet');
  same(says([...set(each(n => ({ number: n.replace('E', 'E-') }))), ...['S101', 'S102'].map((n, i) => row(n, 'C', { title: `SLAB ${'AB'[i]}`, group: 1 }))]), [], 'another firm in the same folder writes its numbers in its own way');
  same(says(set(each((n, i) => (i === 3 ? { number: '10.1' } : { number: String(101 + i) })))).filter(t => /written|letter/.test(t)), [], '10.1 is not 101 written in another way');
}
{ // Rows of the revision table that were forgotten, and what stands in the block.
  const at = (rev, rows, more = {}) => says(set({ E104: { at: 'C', rev, inBlock: rev, rows, day: null, date: null, ...more } })).filter(t => /table/.test(t)), P = l => days(['P1', 'P2', 'P3', 'P4', 'P5'], ...l.split(' ')), five = P('01.06.2026 15.06.2026 01.07.2026 15.07.2026 01.08.2026');
  same(at('P5', five.slice(0, 3)), ['L E104: revision P5 in the title block, P3 in the revision table / The table ends with P3 of 1 Jul 2026. The line for P5 is not there.'], 'two rows forgotten');
  same(says(set(each(n => ({ rev: 'P5', inBlock: 'P5', date: '01.08.2026', day: 20260801, rows: n === 'E104' ? five.slice(0, 3) : five })))).filter(t => /table/.test(t)), ['W E104: revision P5 in the title block, P3 in the revision table / The table ends with P3 of 1 Jul 2026. The line for P5 was left out.'], 'two rows forgotten that the other sheets have');
  same(at('A', table('D').slice(1)), ['W E104: revision A in the title block, D in the revision table / The last line of the table is D of 30 Oct 2026. The title block was not brought up to date.'], 'the block at A, and the table starts with B');
  same(says(set(each(n => ({ at: 'A', rows: n === 'E104' ? [dated('-', '14.08.2026')] : [] })))), ['W E104: revision A in the title block, - in the revision table / The table ends with - of 14 Aug 2026. The line for A was left out.'], 'the first issue in the table, A in the block');
  same(says(set(each(n => ({ at: 'A', rows: [dated('P3', '14.08.2026')], ...(n === 'E104' ? {} : { rev: 'P3', inBlock: 'P3' }) })))).filter(t => /table/.test(t)), [], 'P3 and A are two rows of names: nobody can tell from this sheet alone');
  same(says(set({ E104: { at: 'A', rows: days(['P1', 'P2', 'A'], '01.08.2026', '14.08.2026', '09.10.2025') } })).filter(t => /table|dated/.test(t)), ['L E104: revision A is dated before revision P2 / The revision table says 9 Oct 2025 for A and 14 Aug 2026 for P2.'], 'last year typed where the names do not follow each other: the date is named, not the block');
}
{ // Dates.
  const C = d => [...table('B'), dated('C', d)], one = d => says(set({ E104: { rows: C(d), date: d, day: dateOf(d) } }));
  same(one('26.09.2026'), ['L E104: revision C is dated 26 Sep 2026, the others 9 Oct 2026 / 26 Sep 2026 is the date of revision B as well. 8 sheets have 9 Oct 2026 for C.'], 'the date of the issue before');
  { const l = set({ E104: { rows: C('26.09.2026'), date: '26.09.2026', day: 20260926 } }); same(saidRevs(l, checkSet(l)), '', 'and then it is not said above the list as well'); }
  same(one('02.10.2026'), [], 'a date of its own is no finding, it is said above the list');
  const both = (d, n = 'E104') => says(set(each(x => ({ blockDay: x === n ? d : 20261009 }))));
  same(both(20260926), ['L E104: 26 Sep 2026 in the title block, 9 Oct 2026 in the revision table / On the other sheets the two dates are the same.'], 'the date in the block forgotten');
  same(says(set(each((n, i) => ({ blockDay: i % 2 ? 20260814 : 20261009 })))), [], 'where the date in the block is that of the first issue it is no mistake');
}
{ // The same number twice, and no title was read on either of them: nobody can say that it is the same.
  const none = { title: null, from: { ...from, title: null } }, noRev = { rev: '', inBlock: null, rows: [] }, twice = (...two) => of(checkSet(set({ E103: two })), 'twice').map(f => f.why);
  same(twice(none, { ...none, at: 'B' }), ['Revisions C and B. Their titles could not be read.'], 'a number twice, without titles: two revisions');
  same(twice(none, none), ['The same revision. Their titles could not be read.'], 'and one revision');
  same(twice({ ...none, ...noRev }, { ...none, ...noRev }), ['Their titles and revisions could not be read.'], 'and no revision either');
  same(twice(noRev, noRev), ['Same title. Their revisions could not be read.'], 'where the titles were read, it is said that they are the same');
  same(twice({}, none), ['The titles: “Level 2 lighting” and one that could not be read.'], 'read on one of them only: that they differ is not known either');
}
{ // Left empty. Without a word it would pass for checked.
  const empty = (more, n = 'E104') => says(set({ [n]: more }));
  same(empty({ title: null, from: { ...from, title: null } }), ['L E104: no title in the title block / It is empty there or could not be read.'], 'no title');
  same(empty({ title: 'LEVEL 3', from: { ...from, title: 'file' } }), ['L E104: no title in the title block / It is empty there or could not be read. “Level 3” (from the file name).'], 'no title, and the file name has one');
  same(empty({ inBlock: null, from: { ...from, rev: 'table' } }), ['L E104: no revision in the title block / The revision table ends with C.'], 'no revision in the block');
  same(empty({ date: null, day: null, rows: [...table('B'), dated('C', null)], from: { ...from, date: null } }), ['L E104: no date for the revision / It is empty there or could not be read.'], 'no date');
  same(empty({ status: null }), ['L E104: not marked with a status / The others are marked For construction.'], 'no status');
  same(empty({ from: { ...from, number: 'file' } }), ['L E104 (from the file name): no number in the title block / It is empty there or could not be read.'], 'no number, and the file name has one');
  same(says(set(each((n, i) => (i < 3 ? { status: null } : {})))), [], 'three of nine without it: that is how the set is');
  same(says(set({ E104: { status: null } }, N9.slice(0, 4))), [], 'four sheets do not show what is usual');
}
{ // Titles.
  const listed = (t, l = LIST) => says([listOn(l), ...set({ E104: { title: t } })]);
  same(listed('LEVEL 9 LIGHTING'), ['L E104 has another title in the drawing list / The sheet: “Level 9 lighting”. The list on E001: “Level 3 lighting”.'], 'another floor than in the list');
  same(says([listOn([...LIST, ['E201', 'LIGHTING RISER DIAGRAM', 'C'], ['E202', 'LIGHTING CONTROL DIAGRAM', 'C']]), ...set(), row('E201', 'C', { title: 'LIGHTING CONTROL DIAGRAM' }), row('E202', 'C', { title: 'LIGHTING CONTROL DIAGRAM' })]).filter(t => /list/.test(t)), ['L E201 has another title in the drawing list / The sheet: “Lighting control diagram”. The list on E001: “Lighting riser diagram”.'], 'the title of another drawing of the list');
  same(listed('ELECTRICAL SERVICES LEVEL 3 LIGHTING'), [], 'the trade before the title of the list');
  same(says([listOn([...LIST, ['E201', 'ELEVATION', 'C'], ['E202', 'ELEVATION AND SECTION', 'C']]), ...set(), row('E201', 'C', { title: 'ELEVATION' }), row('E202', 'C', { title: 'ELEVATION' })]).filter(t => /list/.test(t)), [], '"Elevation" on the sheet and "Elevation and section" in the list, which has an "Elevation" as well');
  same(says([listOn(LIST.map(([n, t, r]) => [n, n === 'E104' ? 'MAIN SWBD SCHM' : t, r])), ...set({ E104: { title: 'MAIN SWITCHBOARD SCHEMATIC' } })]), [], '"SWBD SCHM" in the list is the switchboard schematic');
  same(says([...set(), row('E204', 'C', { title: FLOOR.E104 }), row('E205', 'C', { title: 'ROOF POWER' })]), ['L E104 and E204 have the same title / “Level 3 lighting”. One may have been copied and not changed.'], 'E204 made from E104, and its title kept');
  const more = (...l) => says([...set(), row('E205', 'C', { title: 'ROOF POWER' }), ...l.map(([n, t, m]) => row(n, 'C', { title: t, ...m }))]).filter(t => /title/.test(t));
  same(more(['E204', 'DETAILS'], ['E206', 'DETAILS']), ['L E204 and E206 have the same title / “Details”. One may have been copied and not changed.'], 'two sheets called "Details"');
  same(more(['E204', 'DETAILS'], ['E206', 'DETAILS'], ['E208', 'DETAILS']), [], 'three of them may well be called that');
  same(more(['E204', 'NOTES', { group: 1 }], ['E206', 'NOTES']), ['L E204 and E206 have the same title / “Notes”. One may have been copied and not changed.'], 'also where one is on a larger sheet, with another block');
  same(more(['E206', 'SECTIONS'], ['E207', 'SECTIONS']), [], 'and two that follow each other, where the words are general');
  same(more(['E204', 'LEGEND'], ['F204', 'LEGEND']), [], 'each trade has its own legend');
}
{ // What a list has that is no sheet.
  same(says([listOn([...LIST, ['E110', 'SPARE', null], ['E111', 'NOT USED', null]]), ...set()]), [], 'a number kept free in the list is no sheet that is missing');
  const l = [listOn([['01-LIGHTING', null, null], ...LIST, ['02-SMALL POWER', null, null]]), ...set()];
  same([says(l), saidList(l, checkSet(l).list)], [[], 'Drawing list on E001: 9 drawings.'], 'a line over a part of the list is no drawing');
  const part = [listOn(LIST.slice(0, 5)), ...set({ E103: null }), ...['F1', 'F2', 'F3', 'F4', 'F5'].map((n, i) => row(n, 'C', { title: `SPRINKLERS ${'ABCDE'[i]}` }))];
  same(says(part).filter(t => /E103/.test(t)), ['W E103 is not in the set / The drawing list on E001 has it: “Level 2 lighting”.'], 'a sheet that the list has is not named as a gap as well');
}
{ // One cause is one finding, however many sheets it is on.
  same(says([listOn(LIST), ...set({ E101: { at: 'D' }, E102: { at: 'D' }, E103: { at: 'D' }, E104: { at: 'D' } })]).filter(t => /list/.test(t)), ['W 4 sheets: revision D, the drawing list says C / The list is on E001.'], 'four sheets that the list has at the issue before');
  same(says(set(each(n => (n < 'E106' ? alone(`${n}[B].pdf`) : {})))), ['W 5 sheets: revision C in the title block, B in the file names / One of the files is “E101[B].pdf”.'], 'five files with the revision before in their names');
  same(says(set(each(n => (n < 'E104' ? alone(`${n}[B].pdf`) : {})))), ['W E101, E102 and E103: revision C in the title block, B in the file names / One of the files is “E101[B].pdf”.'], 'three of them are named');
  same(says([listOn(LIST), ...set({ E102: { at: 'B' }, E105: { at: 'B' }, E107: { at: 'A' } })]).filter(t => /list/.test(t)), ['W E102 and E105: revision B, the drawing list says C / The list is on E001.', 'W E107: revision A, the drawing list says C / The list is on E001.'], 'two at the same revision, and one at another');
  same(says(set({ E102: { at: 'B' }, E105: { at: 'B' } }, [...Object.keys(FLOOR), 'E110', 'E111', 'E112'])), ['L E102 and E105 are at revision B, the others at C / 10 sheets of this set are at C. Their date is 26 Sep 2026, that of the others 9 Oct 2026.'], 'the same without a list');
  same(says([listOn(LIST), ...set({ E101: { at: 'B' } })]), ['W E101: revision B, the drawing list says C / The list is on E001.'], 'what the list says is not said once more by the others: one sheet');
  same(says([listOn([...LIST, ...LIST.map(([n, t, r]) => [n.replace('E1', 'E2'), t.replace('LIGHTING', 'POWER'), r])]), ...set(each((n, i) => (i < 3 ? { at: 'B' } : {}))), ...LIST.map(([n, t]) => row(n.replace('E1', 'E2'), 'C', { title: t.replace('LIGHTING', 'POWER') }))]), ['W E101, E102 and E103: revision B, the drawing list says C / The list is on E001.'], 'and three');
  same(says([listOn(LIST), ...set({ E103: null, E108: null })]), ['W E103 and E108 are not in the set / The drawing list on E001 has them: “Level 2 lighting” and “Basement 2 lighting”.'], 'two drawings of the list that are not there');
  same(says([listOn(LIST.slice(0, 7)), ...set()]), ['W E108 and E109 are not in the drawing list / The list is on E001.'], 'two that the list does not have');
  same(says([listOn(LIST), ...set({ E104: { number: 'E114' }, E105: { number: 'E115' } })]), ['W E114 and E115 have other numbers in the drawing list / E114 is E104 there and E115 is E105, by their titles. The list is on E001.'], 'two under wrong numbers');
  same(says(set({ E104: alone('E105.pdf'), E105: alone('E104.pdf') })), ['W E104 and E105 have other numbers in their file names / E104 is in “E105.pdf” and E105 in “E104.pdf”.'], 'two files whose names were mixed up');
  same(says(set({ E104: { at: 'B', ...alone('E104[C].pdf') } })), ['W E104: revision B in the title block, C in the file name / The file is “E104[C].pdf”.'], 'what the file name says is not said once more by the others');
  same(says(set({ E104: alone('E105[B].pdf') })), ['W E104 in the title block, E105 in the file name / The file is “E105[B].pdf”.'], 'the revision in the name of another drawing is not held against this one');
  const none = { number: null, title: null, from: { ...from, number: null } };
  same(says([listOn(LIST), ...set({ E107: none, E108: none, E109: none })]).filter(t => /list/.test(t)), ['L 3 drawings of the list were not found / The drawing list on E001 has E107, E108 and E109. They may be there: 3 sheets have no number that could be read.'], 'as many sheets without a number as drawings of the list that are not there');
}
{ // A PDF that needs a password, or that CAD is writing at the moment: it could not be read, but it is not missing.
  const less = (gone, more = []) => [...more, ...set({ [gone]: null })];
  same(says(less('E103', [listOn(LIST)]), [], ['E103[C] - LEVEL 2 LIGHTING.pdf']), [], 'a drawing of the list whose PDF could not be read is not missing');
  same(says(less('E103'), [], ['E103[C].pdf']), [], 'nor is there a gap');
  same(says(less('E103', [listOn(LIST)]), [], ['E1031.pdf', 'Notes.pdf']).length, 1, 'one of another number says nothing about it');
}
{ const { calm } = await import('../app/js/sheets.js'); same(['LEVEL 6 DRY FIRE LAYOUT', 'WET FIRE LAYOUT', 'TV AND MATV LAYOUT'].map(calm), ['Level 6 dry fire layout', 'Wet fire layout', 'TV and MATV layout'], 'DRY and WET are words, no initials'); }
{ // What nobody minds.
  same(says([listOn([...LIST, ['SP24117', 'ELECTRICAL SERVICES SPECIFICATION']]), ...set()]), [], 'the specification stands in the list with a number of its own kind: it is no missing drawing');
  same(says(set(each(n => (n === 'E104' ? { date: null, day: null, rows: [], placeholder: '' } : { rev: null, inBlock: null, date: null, day: null, rows: [], from: { ...from, rev: null, date: null } })))), [], 'no date for the one revision that was read, where no sheet has a date');
  const NEW = [...Object.keys(FLOOR), 'E110', 'E111'], first = { rows: [{ rev: 'A', date: D.C[0], day: D.C[1], desc: 'FOR CONSTRUCTION' }], date: D.C[0], day: D.C[1] };
  same([says(set({ E110: { at: 'A', ...first } }, NEW)), saidRevs(set({ E110: { at: 'A', ...first } }, NEW), checkSet(set({ E110: { at: 'A', ...first } }, NEW)))], [[], 'Revisions: C on 10 sheets, A on E110.'], 'a sheet that is new in this issue begins at A: that stands above the list, and is no finding');
  same(says(set({ E110: { at: 'A' } }, NEW)).length, 1, 'one that is still at the A of last time is one');
  same(says([...set(), row('B03_1', 'C', { title: 'STAINLESS BENCH' }), row('B03_2', 'C', { title: 'STAINLESS BENCH' })]), [], 'B03_1 and B03_2 are two sheets of one thing');
  const bare = { number: null, from: { ...from, number: null } };
  same(says(set(each(() => bare))), [], 'where no sheet has a number that is said once, above the list');
  same(saidRead(whatWasRead(set(each(() => bare)))), 'Read: no numbers, 9 titles, 9 revisions, 9 dates. Numbers could not be checked.', 'there');
}
{ // Numbers of bookmarks and file names.
  const lost = more => ({ number: null, title: null, rev: null, inBlock: null, heads: 0, rows: [], from: { number: null, title: null, rev: null, date: null }, ...more });
  same(says(set({ E104: lost({ ...alone('24117-E104_AS.pdf') }) })), ['U 1 sheet without a title block to read / There is no text there: a cover, or the block is drawn as lines or is a picture.'], 'no gap where the number stands in the name of a file that could not be read');
  same(says([listOn(LIST), ...set({ E104: lost({ ...alone('24117-E104_AS.pdf') }) })]).filter(t => !/^U/.test(t)), [], 'nor is it missing from the list');
  same(says(set({ E104: { number: '05', title: 'PLOT FILE', rev: null, inBlock: null, heads: 0, rows: [], from: { number: 'bookmark', title: 'bookmark', rev: null, date: null } } })).filter(t => /title block|empty/i.test(t)), ['U 1 sheet without a title block to read / There is no text there: a cover, or the block is drawn as lines or is a picture.'], 'a sheet without a block to read is not one whose number was forgotten in it');
  const page = (i, more) => ({ w: 2384, h: 1684, file: 'Set.pdf', single: false, page: i, items: [], ...more }), book = (code, name) => ({ book: { code, name } });
  same(readSet([page(0, book('A-3', 'A-3')), page(1, book('A3', 'A3 PLANS')), page(2, book('E101', 'E101 Lighting'))]).map(r => r.number), [null, null, null], 'where no block could be read, bookmarks are not taken for numbers');
  const some = (l, more) => blocks((n, t) => [['PROJECT', 1464, 1557, 10], ['12 SAMPLE STREET', 1540, 1557, 11], ['DRAWING', 1962, 1557, 10], [t, 2012, 1557, 11], ['DWG', 2217, 1557, 10], [n, 2275, 1559, 20], ['REVISION', 2217, 1609, 10], ['C', 2316, 1611, 20]], 8, l, more).slice(8).map(r => r.number);
  same(some([page(8, book('A-3', 'A-3')), page(9, book('05', '05 Plot file RES-SY001')), page(10, book('E205', 'E205 Lighting'))]), [null, null, 'E205'], 'nor is a size of paper, or a plain "05" among E101 and E102');
  same(readSet(['24117 - EL300 PLAN.pdf', 'JOB5150 - EL300 PLAN.pdf', 'JOB5150 - EL301 PLAN.pdf', 'JOB5150 - EL302 PLAN.pdf'].map((file, i) => page(0, { file, single: true, src: i }))).map(r => r.number), ['EL300', 'EL300', 'EL301', 'EL302'], 'file names that all begin with the number of the job: the next one is that of the sheet');
  const files = (...l) => readSet(l.map((file, i) => page(0, { file, single: true, src: i }))).map(r => r.number);
  same(files('JOB5150 - EL300 PLAN.pdf', 'JOB5150 - EL301 PLAN.pdf', 'M-101 PLAN.pdf', 'M-102 PLAN.pdf', 'M-103 PLAN.pdf', 'M-104 PLAN.pdf'), ['EL300', 'EL301', 'M-101', 'M-102', 'M-103', 'M-104'], 'the same where only two of the files are named like that');
  same(files('E101 LIGHTING.pdf', 'E101 LIGHTING (old).pdf', 'E102 LIGHTING.pdf'), ['E101', 'E101', 'E102'], 'two files of one drawing keep its number');
  same(says(set(each((n, i) => (i < 2 ? { from: { ...from, number: 'bookmark' }, at: 'B' } : {})), [...Object.keys(FLOOR), 'E110', 'E111'])), ['L E101 and E102 (from the bookmarks) are at revision B, the others at C / 9 sheets of this set are at C. Their date is 26 Sep 2026, that of the others 9 Oct 2026.', 'L E101 and E102 (from the bookmarks): no number in the title block / It is empty there or could not be read.'], 'where the numbers of several come from is said once');
}
{ // A specification, a report, a book: their page numbers are no sheet numbers.
  const TEXT = 'The contractor shall supply and install all equipment that is needed for this part of the works.', words = (str, x, y, size = 10) => ({ str, x, y, size, w: str.length * size * 0.5, ang: 0 });
  const page = (w, h, i, n = 20, more = []) => ({ w, h, file: 'Set.pdf', single: false, page: i, items: [...Array.from({ length: n }, (_, k) => words(TEXT, 60, 90 + 18 * k)), words(`${i + 1}`, w - 60, h - 30), ...more] });
  const cover = (w, h, i, no = 'SPEC-26-419') => page(w, h, i, 0, [['PROJECT', '12 SAMPLE STREET', 200], ['CLIENT', 'M. TESTER', 230], ['DOCUMENT NO.', no, 260], ['REVISION', 'B', 290], ['DATE', '26.09.2026', 320], ['DRAWN BY', 'MT', 350]].flatMap(([a, b, y]) => [words(a, 80, y), words(b, 200, y, 12)]));
  const foot = (n, t) => [['PROJECT', 1464, 1557, 10], ['12 SAMPLE STREET', 1540, 1557, 11], ['DRAWING', 1962, 1557, 10], [t, 2012, 1557, 11], ['DWG', 2217, 1557, 10], [n, 2275, 1559, 20], ['REVISION', 2217, 1609, 10], ['C', 2316, 1611, 20]], front = l => blocks(foot, 8, l).map(r => (r.prose ? 'text' : r.number)), nos = T9.map((t, i) => `E${100 + i}`);
  same(front([cover(595, 842, 8), page(595, 842, 9), page(595, 842, 10), page(595, 842, 11)]), [...nos, 'text', 'text', 'text', 'text'], 'a specification in the same PDF, its first page with a frame like a title block');
  same(front([cover(595, 842, 8, 'E201'), page(595, 842, 9), page(595, 842, 10), page(595, 842, 11)]).slice(8, 9), ['E201'], 'an upright schedule with a number like the drawings is one of them, whatever follows it');
  same(front([cover(595, 842, 8, 'LS-01'), cover(595, 842, 9, 'TS-01'), page(595, 842, 10), page(595, 842, 11), page(595, 842, 12)]).slice(8, 10), ['LS-01', 'TS-01'], 'two upright schedules one after the other are no first page of a specification');
  same(front([8, 9, 10, 11].map(i => page(842, 595, i))), [...nos, 'text', 'text', 'text', 'text'], 'one whose pages lie');
  same(front([8, 9, 10, 11, 12].map(i => page(842, 595, i, i === 10 ? 0 : 20))), [...nos, 'text', 'text', 'text', 'text', 'text'], 'and its page with only a picture');
  const book = readSet(Array.from({ length: 12 }, (_, i) => page(768, 1024, i, i % 5 ? 24 : 0)));
  same([book.every(r => r.prose), saidRead(whatWasRead(book))], [true, 'There are no drawings here: the pages look like those of a report.'], 'a book: its pages are not 12 sheets with the numbers 1 to 12');
  same(blocks(foot, 8, [{ ...page(2384, 1684, 8, 60), items: [...page(2384, 1684, 8, 60).items, ...foot('E108', 'GENERAL NOTES').map(([s, x, y, z]) => words(s, x, y, z))] }]).slice(8).map(r => [r.prose, r.number]), [[false, 'E108']], 'a sheet of notes is a drawing');
}
{ // Paper.
  const big = (n, paper, more = {}) => set(each(x => ({ printed: null, letter: 0.02, ...(x === n ? { paper, ...more } : {}) })));
  same(says(big('E104', 'A3')), ['L E104 is on A3, the others are on A1 / The title block has shrunk or grown with it, so the whole sheet was printed to another size and its scale does not hold.'], 'a sheet printed small with its title block');
  same([says(big('E104', 'A0')), saidRevs(big('E104', 'A0'), checkSet(big('E104', 'A0')))], [[], 'Paper: A1 on 8 sheets, A0 on E104.'], 'one size larger is how a large plan is done: that is said above the list');
  same(says(big('E104', 'A3', { letter: 0.04 })), [], 'a block made for A3 is no block that has shrunk');
}
same(gapsIn(['E101', 'E103', 'E201', 'E202', 'E203']).map(g => g.missing), [['E102']], 'E101 and E103 alone, and the next hundred has its 202');
same(['A-3 PLANS.pdf', 'A1.pdf', 'A 101 PLANS.pdf'].map(numberFromName), [null, null, 'A 101'], 'a size of paper at the beginning of a file name is no number');
same(gapsIn(['E101', 'E103', 'E201', 'E203']), [], 'where the next hundred goes in twos as well it is no gap');
same(['24117 E101 K12 SHELF (A).pdf', 'E101_X_SHELF (B).pdf', 'E101 SHELF (2).pdf'].map(f => revFromName(f, 'E101')), ['A', 'B', null], 'a revision in brackets at the very end of a file name');

// ---- blocks of other offices, as bare words on the page ----
{
  const r = blocks((n, t) => [['REV', 1700, 1500, 9], ['DATE', 1760, 1500, 9], ['45 EXAMPLE ROAD, SAMPLETON', 1700, 1530], ['PROJECT', 1700, 1560, 9], ['DRAWING TITLE', 1960, 1560, 9], [t, 1960, 1580], ['DRAWING No.', 2150, 1610, 9], [n, 2150, 1640, 24]]);
  same(r.map(x => [x.number, x.rev]), T9.map((t, i) => [`E${100 + i}`, null]), 'the 45 of an address is no revision');
  const u = blocks((n, t) => [['REV', 1700, 1500, 9], ['DATE', 1760, 1500, 9], ['DESCRIPTION', 1860, 1500, 9], ['-', 1702, 1524], ['14.08.2026', 1760, 1524], ['FIRST ISSUE', 1860, 1524], ['DRAWING TITLE', 1960, 1560, 9], [t, 1960, 1580], ['DRAWING No.', 2150, 1610, 9], [n, 2150, 1640, 24], ['REV', 2300, 1610, 9], ['-', 2300, 1640, 24]]);
  same(u.map(x => [revIn(x), x.rows.length, x.day]), T9.map(() => ['-', 1, 20260814]), 'the first issue is called "-", and its date is that of its row');
}
{
  const two = blocks((n, t, i) => [['ROWAN PARTNERS', 1880, 1440, 20], [t.replace(' LIGHTING', ''), 1880, 1500, 16], ...(/LIGHTING/.test(t) ? [['LIGHTING LAYOUT', 1880, 1522, 16]] : []), ['12 SAMPLE STREET', 1880, 1560, 12], [n, 1880, 1640, 30], ['C', 2230, 1640, 30]]);
  same(two.map(x => x.title), T9.map(t => (/LIGHTING/.test(t) ? `${t} LAYOUT` : t)), 'no captions: the second line of a title, though many sheets have the same one');
  same(two.map(x => x.rev), T9.map(() => 'C'), 'and the revision far to the right of the number, as large as it');
  const dash = blocks((n, t, i) => [[t, 1880, 1500, 16], [n, 1880, 1640, 30], [i === 3 ? '-' : 'B', 2100, 1640, 30]]);
  same(dash.map(revIn), T9.map((t, i) => (i === 3 ? '-' : 'B')), 'one of them at "-"');
  const one = blocks((n, t) => [[t, 1880, 1500, 16], [n, 1880, 1640, 30], ['C', 2100, 1640, 30], ['ROWAN PARTNERS', 1880, 1440], ['12 SAMPLE STREET', 1880, 1560]], 2);
  same(saidRead(whatWasRead(one)), 'No title block could be read here. It is lines or a picture, not text, or it has no captions: then three sheets of the set are needed to tell what is what.', 'two sheets without captions: not said to be lines or pictures');
}
{
  const left = blocks((n, t, i) => [['Birch Electrical Design', 60, 60, 18], ...[['Project:', '45 EXAMPLE ROAD'], ['Title:', t], ['Drawing No:', n], ['Revision:', '-'], ['Date:', 'AUG 2026'], ['Scale:', '1:100 @ A1'], ['Status:', 'PRELIMINARY'], ['Job No:', '26-088']].flatMap(([c, v], k) => [[c, 60, 92 + 24 * k], [v, 180, 92 + 24 * k]]), ['A', 400, 135, 20], ['B', 620, 135, 20], ['1', 215, 269, 20]]);
  same([...new Set(left.map(x => x.project))], ['45 EXAMPLE ROAD'], 'captions beside their values: the firm above them is not the project');
  const foot = blocks((n, t) => [['SHEET NO.', 60, 1600, 9], [n, 60, 1630, 24], ['ISSUE', 300, 1600, 9], ['C', 300, 1630, 24], ['SHEET TITLE', 420, 1600, 9], [t, 420, 1630], ['PROJECT', 1060, 1600, 9], ['12 SAMPLE STREET', 1060, 1630]], 2);
  same(foot.map(x => [x.number, x.title, x.rev]), [['E100', T9[0], 'C'], ['E101', T9[1], 'C']], '"ISSUE" and "SHEET TITLE" side by side are no revision table');
  const cell = blocks((n, t) => [['C', 2112, 1125, 12], ['FOR CONSTRUCTION', 2130, 1125, 12], ['09.10.26', 2290, 1125, 12], ['REV.', 2112, 1142, 10], ['DESCRIPTION', 2130, 1142, 10], ['DATE', 2290, 1142, 10], ['CLIENT', 2112, 1296, 10], ['TITLE', 2112, 1161, 10], [t, 2121, 1174, 13], ['PROJECT', 2112, 1224, 10], ['12 SAMPLE STREET', 2120, 1241, 13], ['DRAWING', 2176, 1529, 10], [`EL-LI-${n.slice(1)}`, 2187, 1547, 12], ['ISSUE', 2278, 1529, 10], ['C', 2286, 1547, 13], ['JOB No.', 2175, 1565, 10], ['B240117', 2198, 1571, 12], ['SHEET', 2239, 1565, 10], ['A1', 2275, 1571, 12]], 1);
  same(cell.map(x => [x.number, x.title, x.rev]), [['EL-LI-100', T9[0], 'C']], '"DRAWING" over the number, "TITLE" elsewhere, and "SHEET A1", which is the size');
  const blank = blocks((n, t) => [['DRAWING TITLE:', 1900, 1560, 9], ['PERMIT#:', 1900, 1578, 9], ['STATE:', 1900, 1590, 9], ['PROJECT No:', 1900, 1605, 9], ['SHEET No.', 1970, 1620, 9], ['REV.', 2100, 1620, 9]], 1);
  same(blank.map(x => x.title), [null], 'an empty title block: captions it does not know are no title');
  const beside = blocks((n, t) => [['SCALE', 2014, 1571, 7], ['1 : 100', 2039, 1566, 10], ['SHEET SIZE', 2241, 1571, 7], ['A1', 2335, 1565, 10], ['PROJECT No.', 2014, 1628, 7], ['24117', 2079, 1622, 10], ['DRAWING No', 2128, 1628, 7], [n, 2209, 1622, 10], ['REV', 2241, 1628, 7], ['C', 2340, 1622, 10], [t, 2046, 1644, 10], ['LAYOUT', 2046, 1656, 10], ['DRAWING', 2014, 1656, 7], ['DISCIPLINE', 2241, 1656, 7]]);
  same(beside.map(x => x.title), T9.map(t => `${t} LAYOUT`), 'a title of two lines beside its caption');
}
{
  const lines = { 'LEGEND AND NOTES': ['COVER', 'SHEET'], 'BASEMENT 2 LIGHTING': ['GENERAL', 'NOTES'], 'BASEMENT 1 LIGHTING': ['LIGHTING', 'DETAILS'] };
  const under = blocks((n, t) => [['DRAWING NUMBER', 1960, 1440, 9], ['SCALE', 2100, 1440, 9], ['REV', 2230, 1440, 9], [n, 1960, 1460, 13], ['1:100', 2100, 1460, 9], ['C', 2230, 1460, 9], ['DRAWING TITLE', 1960, 1486, 9], ...(lines[t] || [t]).map((x, k) => [x, 1963, 1505 + 17 * k, 13]), ['CLIENT', 1960, 1410, 9]]);
  same(under.map(x => [x.number, x.title]), T9.map((t, i) => [`E${100 + i}`, (lines[t] || [t]).join(' ')]), 'a title whose second line is the word of a caption: "SHEET", "NOTES", "DETAILS"');
  const lift = blocks((n, t) => [['Project Name:', 1960, 1440, 9], ['12 SAMPLE STREET', 1990, 1456, 11], ['Project Number:', 1960, 1480, 9], ['Project Title:', 1960, 1500, 9], [t, 1990, 1518, 11], ['Drg No.', 1960, 1540, 9], [n, 1990, 1556, 11], ['REV.', 2140, 1540, 9], ['C', 2150, 1556, 11]]);
  same(lift.map(x => [x.title, x.project]), T9.map(t => [t, '12 SAMPLE STREET']), '"Project Title" beside "Project Name" is the title of the drawing');
}
{ // SHX text is a box with words: whether it reads up or down the page is not in it.
  const words = (n, t) => [['TITLE:', 60, 1500, 12], [t, 90, 1522, 16], ['DESIGNED', 60, 1560, 11], ['MT', 90, 1580, 14], ['DRAWING-NO', 230, 1560, 11], [n, 260, 1584, 26], ['ISSUE', 420, 1560, 11], ['C', 430, 1584, 22], ['SCALE', 60, 1610, 11], ['1:100', 110, 1626, 14], ['JOB-NO', 230, 1610, 11], ['24117', 280, 1626, 14]];
  const read = down => readSet(T9.map((t, i) => ({ w: 1684, h: 2384, file: 'Set.pdf', single: false, page: i, ready: shelve({ w: 1684, h: 2384, shx: words(`DF${100 + i}`, t).map(([str, u, v, size]) => {
    const long = str.length * size * 0.6, one = str.length < 3;                                             // a letter or two are given as if they read across
    const [x0, x1, y0, y1] = down ? [1684 - v, 1684 - v + size, u, u + long] : [v - size, v, 2384 - u - long, 2384 - u];
    return one ? { str, x: x0, y: y1, w: x1 - x0, size: y1 - y0, ang: 0 } : { str, x: x1, y: y1, w: long, size, ang: -Math.PI / 2 };
  }) }) })));
  const want = T9.map((t, i) => [`DF${100 + i}`, t, 'C', '24117']);
  same(read(false).map(x => [x.number, x.title, x.rev, x.job]), want, 'a block in SHX text that reads up the page, with "DRAWING-NO" and "JOB-NO"');
  same(read(true).map(x => [x.number, x.title, x.rev, x.job]), want, 'and one that reads down');
}
{
  const cover = blocks((n, t, i) => [...(i ? [] : [['DRAWING No.', 200, 300, 12], ['TITLE', 400, 300, 12], ['REV', 1000, 300, 12], ['DATE', 1100, 300, 12], ...T9.flatMap((x, k) => [[`E${100 + k}`, 200, 330 + 26 * k], [x, 400, 330 + 26 * k], ['C', 1000, 330 + 26 * k], ['09.10.2026', 1100, 330 + 26 * k]])]), ['DRAWING TITLE', 1960, 1560, 9], [t, 1960, 1580], ['PROJECT', 1700, 1560, 9], ['12 SAMPLE STREET', 1700, 1580], ['DRAWING No.', 2150, 1610, 9], [n, 2150, 1640, 24], ['REV', 2300, 1610, 9], ['C', 2300, 1640, 24]]);
  same([cover.map(x => x.date).filter(Boolean), cover[0].rows], [[], []], 'the dates in a drawing list are not those of the sheet it stands on');
}
{ // What stands near a block and is not of it.
  const block = (n, t, rev = 'C') => [['DRAWING TITLE', 1960, 1560, 9], [t, 1960, 1580], ['PROJECT', 1700, 1560, 9], ['12 SAMPLE STREET', 1700, 1580], ['DRAWING No.', 2150, 1610, 9], [n, 2150, 1640, 24], ...(rev ? [['REV', 2300, 1610, 9], [rev, 2300, 1640, 24]] : [])];
  const heads = (y, l = ['REV', 'DATE', 'DESCRIPTION']) => l.map((c, k) => [c, [1700, 1760, 1860][k], y, 9]), line = (y, a, b, c) => [[a, 1702, y], ...(b ? [[b, 1760, y]] : []), [c, 1860, y]], own = [...heads(1300), ...line(1324, 'A', '14.08.2026', 'FIRST ISSUE'), ...line(1348, 'B', '26.09.2026', 'FOR TENDER'), ...line(1372, 'C', '09.10.2026', 'FOR CONSTRUCTION')];
  const last = l => [...new Set(l.map(x => `${revIn(x)} ${x.date} ${x.rows.length}`))];
  same(blocks((n, t) => block(n, t, 'XX')).map(x => x.rev), T9.map(() => null), '"XX" is the place for a revision, not one');
  const list = [['No.', 2120, 200, 12], ['DESCRIPTION', 2160, 200, 12], ...['A', 'B', 'C', 'D', 'E', 'F'].flatMap((c, k) => [[c, 2120, 224 + 22 * k], [`${['AIR', 'BOARD', 'CABLE', 'DUCT', 'EARTH', 'FAN'][k]} OF A KIND`, 2160, 224 + 22 * k]])];
  same(last(blocks((n, t) => [...block(n, t, ''), ...own, ...list])), ['C 09.10.2026 3'], 'a list of abbreviations with more rows than the revision table');
  same(last(blocks((n, t) => [...block(n, t, '13'), ...heads(1300), ...[...Array(13)].flatMap((_, k) => [[k > 8 ? `1 ${k - 9}` : `${k + 1}`, 1702, 1450 - 10 * k, 7], [`${k + 1}.09.2026 FOR TENDER`, 1760, 1450 - 10 * k, 7]])])), ['13 13.09.2026 13'], '"1 3" with room between, and the date in one piece with the words after it');
  const cables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap(k => line(1290 - 24 * k, String(k), '', `${k} CABLES OF COPPER`));
  same(last(blocks((n, t) => [...block(n, t), ...own, ...cables])), ['C 09.10.2026 3'], 'a cable schedule above the heads of the revision table');
  same(last(blocks((n, t) => [...block(n, t, ''), ...heads(1300), ...line(1324, 'AA', '', 'EXAMPLE ENGINEERS')])), [' null 0'], 'the letters of a firm under REV, DATE and DESCRIPTION are no revision AA');
  same(blocks((n, t) => [...block(n, t, 'XX'), ['REV 03', 2150, 1664, 12]]).map(x => x.rev), T9.map(() => '03'), '"REV 03" under the number says itself what it is');
  same(blocks((n, t) => block(n.replace('E', 'AB ') + ' B', t, '')).map(x => [x.number, x.rev]), T9.map((t, i) => [`AB ${100 + i}`, 'B']), '"AB 101 B" is the number AB 101 at revision B');
  const day = blocks((n, t, i) => [...block(n, t), ...own, ['DATE', 2150, 1560, 9], [i === 3 ? '26.09.2026' : '09.10.2026', 2150, 1580]]);
  same([said(checkSet(day)).filter(t => /26 Sep/.test(t)), day[0].day], [['L E103: 26 Sep 2026 in the title block, 9 Oct 2026 in the revision table / On the other sheets the two dates are the same.'], 20261009], 'the date in the block that was forgotten, as it is read');
  const small = await setOf(made.goodSet().map(s => ({ ...s, scale: s.scale.replace(' @ A1', ''), ...(s.number === 'E203' ? { size: made.A3 } : {}) })));
  same(said(checkSet(small)), ['L E203 is on A3, the others are on A1 / The title block has shrunk or grown with it, so the whole sheet was printed to another size and its scale does not hold.'], 'a sheet printed small, as it is read');
}
{ // The plan of another office as background, with its own title block: nearer to the number than the title of the drawing, and elsewhere on every sheet.
  const back = i => [['Client', 0, 0], ['M. Tester', 0, 12, 12], ['Project Title', 0, 30], ['Mill Lane Homes', 0, 42, 12], ['Drawing Title', 0, 64], [`GA Plan ${i}`, 0, 78, 12], ['Project No.', 130, 100], [`88${i > 4 ? 1 : 2}07`, 140, 114, 12], ['Scale', 0, 100], ['Drawn By', 220, 100], ['Checked By', 220, 64], ['Date', 220, 30], ['Status', 220, 0]].map(([t, x, y, s = 7]) => [t, 1960 + 14 * (i % 5) + x, 1220 + 27 * i + y, s]);
  const foot = (n, t) => [['CLIENT', 620, 1580, 10], ['M. TESTER', 620, 1596, 11], ['PROJECT', 820, 1580, 10], ['12 SAMPLE STREET', 820, 1596, 11], ['DRAWING TITLE', 1020, 1580, 10], [t, 1020, 1596, 11], ['STATUS', 1300, 1580, 10], ['FOR TENDER', 1300, 1596, 11], ['SCALE', 1900, 1640, 10], ['1:100 @ A1', 1900, 1662, 11], ['PROJECT NO', 2010, 1640, 10], ['24117', 2020, 1662, 11], ['DRAWING NO.', 2130, 1640, 10], [n, 2140, 1662, 11], ['REV', 2290, 1640, 10], ['C', 2295, 1662, 11]];
  const r = blocks((n, t, i) => [...foot(n, t), ...back(i)]);
  same(r.map(x => [x.title, x.project, x.job]), T9.map(t => [t, '12 SAMPLE STREET', '24117']), 'the title block of a background is not the one of the drawing');
  same(new Set(r.map(x => x.group)).size, 1, 'and all the sheets are of one design');
}
{ // Read wrongly on real sheets, and then said to be a fault of the drawing.
  const foot = (n, t, more = []) => [['PROJECT', 1464, 1557, 10], ['12 SAMPLE STREET', 1540, 1557, 11], ['DRAWING', 1962, 1557, 10], [t, 2012, 1557, 11], ['DWG', 2217, 1557, 10], [n, 2275, 1559, 20], ['REVISION', 2217, 1609, 10], ['C', 2316, 1611, 20], ['PROJECT No.', 1962, 1583, 10], ['26-419', 2040, 1583, 14], ...more], first = (a, b = a) => t => (t === T9[0] ? a : t === T9[1] ? b : t);
  // Some PDFs name only a part of the letters of a font. The others come as their place in it, 29 less than the letter: "\x14\x13\x14" is 101, "0" is M and ")" is F.
  const coded = (t, own = /[^A-Z ]|[FM]/g) => t.replace(own, c => String.fromCharCode(c.charCodeAt(0) - 29)), scale = [['SCALE', 1962, 1609, 10], ['1:100 @ A1', 2012, 1609, 10]], font = blocks((n, t) => foot(n, t, scale).map(([w, x, y, s]) => [coded(w.toUpperCase()), x, y, s, 'g1']));
  same(font.map(x => [x.number, x.title, x.rev, x.job, x.printed]), T9.map((t, i) => [`E${100 + i}`, t, 'C', '26-419', 'A1']), 'a font of which only a part of the letters has names');
  same(font.map(x => x.project).filter((t, i, l) => l.indexOf(t) === i), ['12 SAMPLE STREET'], 'and the M in SAMPLE, which comes as a zero');
  same(blocks((n, t) => foot(n, t, scale).map(([w, x, y, s]) => [w.replace(/ /g, '\u0003'), x, y, s, 'g1'])).map(x => [x.number, x.title, x.printed]), T9.map((t, i) => [`E${100 + i}`, t, 'A1']), 'where only the space has none, a zero stays a zero');
  same(blocks((n, t) => foot(n, t, scale).map(([w, x, y, s]) => [coded(w.toUpperCase(), /[^A-Z .]|[FM]/g), x, y, s, 'g1'])).map(x => [x.number, x.job]), T9.map((t, i) => [`E${100 + i}`, '26-419']), 'and a full stop that has its name stays one: "PROJECT NO." is a caption');
  const few = blocks((n, t) => [...foot(n, t, scale), ['STRUCTURAL SCREED', 400, 400, 9], ['P&L ROOM, DETAIL', 400, 440, 9]].map(([w, x, y, s]) => [coded(w.toUpperCase(), /[^ABEL&]/g), x, y, s, 'g1']));
  same(few.map(x => [x.number, x.title, x.rev, x.job, x.printed]), T9.map((t, i) => [`E${100 + i}`, t, 'C', '26-419', 'A1']), 'where only A, B, E and L have names, the C that stands alone as the revision too: "&" is one in many words');
  const signs = blocks((n, t) => [...foot(n.replace('E', 'E-'), t.replace('AND', '+'), scale).filter(w => w[0] !== 'PROJECT No.'), ['A+B PANEL', 400, 400, 9], ['SUB-MAIN TO PRE-WIRED RE-ROUTE', 400, 440, 9]].map(([w, x, y, s]) => [coded(w.toUpperCase(), /[^A-Z +-]|J/g), x, y, s, 'g1']));
  same([signs[0].title, signs[0].number], ['LEGEND + NOTES', 'E-100'], 'a "+" that is in one word stays one, and so does the hyphen, which is in many');
  const notes = first('GENERAL NOTES', 'LOCATION PLAN');
  same(blocks((n, t) => foot(n, notes(t))).map(x => x.title), T9.map(notes), 'GENERAL NOTES and LOCATION PLAN beside the caption of the title are titles');
  const under = blocks((n, t) => [...foot(n, t).filter(w => w[0] !== t), ['NOTES', 2100, 1557, 10], [t, 1962, 1580, 11], ['ALL WORK TO THE STANDARDS', 2100, 1570, 6]]);
  same(under.map(x => x.title), T9, 'NOTES beside the caption is none where the title stands under it');
  const strip = first('DETAILS', 'NOTES'), right = (word, more = []) => blocks((n, t) => [['DRAWING NAME / PROJECT', 2100, 1055, 9], [word(t), 2190, 1124, 13], ...more, ['REV', 2100, 1200, 9], ['DATE', 2130, 1200, 9], ['DESCRIPTION', 2170, 1200, 9], ['PAGE NUMBER', 2100, 1346, 9], [n, 2140, 1375, 24], ['SCALE', 2100, 1420, 9]]).map(x => x.title);
  same(right(strip), T9.map(strip), 'DETAILS far under the caption of the title, with nothing else in its field');
  same(right(first('', ''), [['NOTES', 2100, 1124, 13], ['ALL WORK TO THE STANDARDS', 2100, 1145, 9]]).slice(0, 2), [null, null], 'NOTES there with its text under it is none');
  same(right(first('', ''), [['CLIENT', 2100, 1124, 9]]).slice(0, 2), [null, null], 'nor is the caption of the next field, under a title that was left empty');
  // The captions in a strip at the foot, under what they are for. The last line of the project is a word that is a caption elsewhere, and a little larger than those here.
  const below = blocks((n, t, i) => [...(i ? [] : [['THIS DRAWING IS FOR TENDER PURPOSES ONLY', 1440, 1536, 8]]), ['SAMPLE LABORATORY', 840, 1536, 20], ['NEWTOWN RESEARCH', 840, 1586, 12], ['BUILDING', 840, 1602, 12], [t.replace(/ LIGHTING$/, ''), 1120, 1536, 20], ...(/LIGHTING/.test(t) ? [['LIGHTING', 1120, 1562, 20]] : []), ['1 : 100', 2050, 1617, 8], ['24117', 2140, 1617, 8], [n, 2228, 1617, 8], ['P1', 2322, 1617, 8],
    ['PROJECT', 840, 1642, 8], ['DRAWING TITLE', 1120, 1642, 8], ['SCALE @ A1', 2041, 1642, 8], ['PROJECT NUMBER', 2115, 1642, 8], ['DRAWING NUMBER', 2212, 1642, 8], ['REV', 2322, 1642, 8]], 7);
  same(below.map(x => x.title), T9.slice(0, 7), 'BUILDING as the last line of the project is no caption for the title beside it, and a title of one line at the top of its field is one');
  const plain = blocks((n, t, i) => [[notes(t), 620, 1484, 14], ['DRAWING NO.', 620, 1536, 11], [n, 620, 1571, 17], ['REVISION', 736, 1536, 11], ['ISSUE', 824, 1536, 11], ['2', 824, 1571, 17], ['NOTES', 1670, 1480, 11], ['JOB NUMBER:', 338, 1571, 11], ['ADDRESS:', 338, 1603, 11], ['12 SAMPLE STREET', 420, 1603, 11], ['DRAWN BY:', 1670, 1650, 11], ['MT', 1760, 1650, 11]]);
  same(plain.map(x => x.title), T9.map(notes), 'the same where the title has no caption: what stands in its place is the title');
  const record = first('DETAILS'), short = blocks((n, t) => [['Project Address:', 50, 69, 10], ['12 SAMPLE STREET', 160, 69, 10], ['Consent No:', 50, 103, 10], ['Drawing Title:', 40, 131, 10], [record(t), 130, 131, 10], ['Drawing No:', 305, 131, 10], [n, 360, 131, 10], ['Rev', 52, 152, 10], ['Date', 81, 152, 10], ['Description', 138, 152, 10], ['Reg No', 336, 152, 10]]);
  same(short.map(x => x.title), T9.map(record), 'DETAILS between two captions on one line');
  // Two lines in the middle of a field: the first covers the caption, and lies a little under it.
  const centre = (t, x, y, s) => [t, x - t.length * s * 0.29, y, s], mid = blocks((n, t, i) => [centre('Project', 1040, 1557, 12), centre('SAMPLE HALL', 1040, 1580, 24), centre('Title', 1500, 1557, 12), ...(i < 3 ? [centre(`${t} - STAINLESS`, 1500, 1568, 24), centre('PROFILE (2 UNITS)', 1500, 1600, 24)] : [centre(t, 1500, 1580, 24)]), centre('Issue', 1680, 1557, 12), centre('Drawing number', 1880, 1557, 12), centre(n, 1880, 1635, 40), centre('Project No.', 1347, 1611, 12), centre('Drawn by', 1460, 1611, 12), centre('MT', 1460, 1633, 16), centre('Scale', 1530, 1611, 12), centre('1 : 20', 1530, 1633, 16), centre('Revision No.', 1680, 1611, 12), centre('A', 1690, 1633, 16)]);
  same(mid.map(x => x.title), T9.map((t, i) => (i < 3 ? `${t} - STAINLESS PROFILE (2 UNITS)` : t)), 'a title whose first line lies over its caption, and whose second is close to the caption of the next field');
  const over = blocks((n, t, i) => [['DRAWING', 2045, 1258, 9], [t, 2045, 1288, 22], ...(i < 2 ? [['ELEVATIONS', 2045, 1320, 22], [`SHEET ${i + 1}`, 2045, 1352, 22]] : []), ['Project Status', 2045, 1348, 18], ['DRAWING NO.', 2112, 1394, 9], [n, 2112, 1414, 16], ['REVISION', 2224, 1394, 9], ['PROJECT NO.', 2048, 1394, 9], ['26-419', 2048, 1414, 16], ['DATE', 2275, 1394, 9]]);
  same(over.map(x => x.title), T9.map((t, i) => (i < 2 ? `${t} ELEVATIONS SHEET ${i + 1}` : t)), 'a caption printed over the last line of a title is no patch on it');
  const both = blocks((n, t) => foot(n, t, [['SCALE', 1962, 1609, 10], ['As indicated @, 1: 100 @ A3', 2012, 1609, 10], ['A1', 2012, 1621, 10]]));
  same([both.map(x => x.papers.join()).filter((t, i, l) => l.indexOf(t) === i), said(checkSet(both))], [['A3,A1'], []], '"1:100 @ A3" and "A1" in one field: it is made for both, and the page is one of them');
  // "SHEET NO: 03 / 08" in three pieces, on the eighth sheet "08 / 08"; and what is behind the stroke is no revision.
  const of8 = blocks((n, t, i) => [['DATE STARTED:', 1070, 1499, 16], ['10.02.2026', 1206, 1499, 16], ['JOB NO:', 1070, 1576, 16], ['001073', 1140, 1577, 16], ['SHEET TITLE:', 1070, 1620, 20], [t, 1208, 1620, 20], ['SHEET NO:', 1325, 1551, 16], [`0${i + 1}`, 1418, 1552, 16], ['/', 1444, 1551, 14], ['08', 1460, 1552, 16], ['FINAL PLAN ISSUE:', 1325, 1499, 16], ['F', 1490, 1499, 16], ['FINAL PLAN DATE:', 1325, 1524, 16], ['03.08.2026', 1485, 1525, 16]]);
  same(of8.map(x => [x.number, x.rev, x.date]), T9.map((t, i) => [`0${i + 1}`, 'F', '03.08.2026']), '"08 / 08": the eighth sheet has a number as well');
  same(blocks((n, t, i) => [['JOB NO:', 1070, 1576, 16], ['001073', 1140, 1577, 16], ['SHEET TITLE:', 1070, 1620, 20], [t, 1208, 1620, 20], ['SHEET NO:', 1325, 1551, 16], [`0${i + 1}`, 1418, 1552, 16], ['/', 1444, 1551, 14], ['08', 1460, 1552, 16], ['SCALE:', 1325, 1499, 16], ['1:100', 1420, 1499, 16]]).map(x => [x.number, x.rev]), T9.map((t, i) => [`0${i + 1}`, null]), 'and what stands behind the stroke is the count of the sheets, no revision');
  const symbols = blocks((n, t) => foot(n, t, [['DESCRIPTION', 2180, 212, 13], ['No', 2324, 212, 13], ['COMPASS', 2180, 190, 13], ['N', 2326, 190, 13]]).filter(w => !['REVISION', 'C'].includes(w[0])));
  same(symbols.map(x => x.rev), T9.map(() => null), 'a table of symbols, "No" and "DESCRIPTION", is no revision table');
}

// ---- small things ----
// Safari before 16.4 cannot read a file with a look-behind in it: then not one part of Redline would start.
const own = readdirSync(new URL('../app/js/', import.meta.url)).filter(f => f.endsWith('.js'));
same(own.filter(f => /\(\?<[=!]/.test(readFileSync(new URL(`../app/js/${f}`, import.meta.url), 'utf8'))), [], 'no file of the app needs a newer iPad for its patterns');
same(['E101 (C).pdf', 'E101_P2.pdf', 'E101-C.pdf', 'E101C.pdf', 'E101 A WING.pdf'].map(f => revFromName(f, 'E101')), ['C', 'P2', 'C', null, null], 'a revision right after the number');
same(['E101[C].pdf', 'E-101_C.pdf', 'ES101 - Lighting Rev C.pdf', '24117_A.120_WALLS (G).pdf', 'Report.pdf'].map(numberFromName), ['E101', 'E-101', 'ES101', 'A.120', null], 'numbers in file names');
same(['E101[C].pdf', 'E-101_C.pdf', 'ES101 - Lighting Rev C.pdf', 'E101 LEVEL 1.pdf'].map((f, i) => revFromName(f, ['E101', 'E-101', 'ES101', 'E101'][i])), ['C', 'C', 'C', null], 'revisions in file names');
ok(!nameAgainst('E101-Lighting.pdf', 'E101').other && nameAgainst('E102.pdf', 'E101').other === 'E102', 'a file name against the title block');
same(titleFromName('E101[C] - Ground floor.pdf'), 'Ground floor', 'a title in a file name');
same(gapsIn(['E101', 'E102', 'E104', 'E201', 'E202', 'E203']).map(g => g.missing), [['E103']], 'a gap, and none between hundreds');
same(gapsIn(['E100', 'E102', 'E104', 'E106', 'E108']), [], 'numbering in steps of two is no gap');
same([dateOf('9/10/26'), dateOf('2026-10-09'), dateOf('9 OCT 2026'), dateOf('E101')], [20261009, 20261009, 20261009, null], 'dates');
same([dayIn({ day: 20261009, date: '09.10.26' }), dayIn({ day: 20261000, date: 'OCT 2026' }), dayIn({ day: null, date: null })], ['9 Oct 2026', 'Oct 2026', ''], 'dates on the screen');
ok(revOf('C') && !revOf('OF'), 'what may be a revision');

// ---- a set of 150 ----
{ const large = await setOf(made.largeSet()), k = checkSet(large), r = whatWasRead(large);
  same([saidFirst(k.flags, r), saidRead(r), saidList(large, k.list)], ['Nothing found in 150 sheets', 'Read: 150 numbers, 150 titles, 150 revisions, 150 dates.', 'Drawing list on E001: 150 drawings.'], 'a set of 150 in order, its list in three columns up to the title block: the dates of the revision table are not those of the list');
  const behind = made.largeSet(); behind[0] = { ...behind[0], list: behind[0].list.map(l => (['E310', 'E902'].includes(l[0]) ? [l[0], l[1], 'B'] : l)) };
  same(said(checkSet(await setOf(behind))), ['W E310 and E902: revision C, the drawing list says B / The list is on E001.'], 'the revisions of the second and the third column are read as well, each under its own head');
  const noHead = made.largeSet(); noHead[0] = { ...noHead[0], heads: 1 };
  same(checkSet(await setOf(noHead)).list.rows.filter(x => x.rev).length, 100, 'a column without a head for revisions does not take those of the next one');
  const late = made.largeSet().map((x, i) => (i > 19 && i < 60 ? { ...x, rev: 'B' } : x)), lk = checkSet(await setOf(late));
  same(said(lk), ['W 40 sheets: revision B in the title block, C in the revision table / The last line of the table is C of 9 Oct 2026. The title block was not brought up to date.'], 'forty of them left at the revision before: said once, not once more by the list'); }

// ---- the Excel file ----
const scale = of(c, 'scale')[0].id, read = whatWasRead(rows), book = setSheets(rows, c, { source: 'Sample set', day: '2026-12-24', read, fine: id => id === scale, notes: ['A note.'] }), zip = unzip(xlsx(book)), xml = n => new TextDecoder().decode(zip.get(`xl/worksheets/sheet${n}.xml`));
same(book.map(s => s.name), ['Drawings', 'Summary', 'Issues'], 'the Excel file: its sheets');
same(book[0].rows[0], ['Sheet', 'Title', 'Revision', 'Date', 'Last issue', 'Status', 'Scale', 'Size', 'File', 'Page', 'Read from', 'To look at'], 'the columns');
ok(book[0].rows.length === rows.length + 1 && book[0].rows[1][10] === 'Title block', 'one row for each sheet, and where it was read', book[0].rows[1]);
same(setSheets([{ ...rows[1], from: { number: 'bookmark', title: 'block', rev: 'file', date: null } }], checkSet([rows[1]]), { read })[0].rows[1][10], 'Bookmark, Title block, File name', 'read from several places: number, title, revision');
ok(/E104: revision B/.test(xml(1)) && !/the PDF is drawn at/.test(xml(1)), 'the findings in words, without the one marked as fine');
const sum = book[1].rows.map(r => r.map(x => (x && typeof x === 'object' ? x.t : x)).join(' | ')).join('\n');
ok(/Marked as fine/.test(sum) && /E103 is not in the set/.test(sum) && /Read: 9 numbers, 9 titles, 9 revisions, 9 dates\./.test(sum) && /Drawing list on E001: 10 drawings\./.test(sum) && /Checked on/.test(sum) && /A note\./.test(sum), 'the summary', sum);
ok(/Found \| 4 things wrong or missing and 2 worth a look in 9 sheets/.test(sum) && sum.indexOf('Wrong or missing | Why') > 0 && sum.indexOf('Wrong or missing | Why') < sum.indexOf('E202: revision B') && sum.indexOf('E202: revision B') < sum.indexOf('Worth a look | Why') && sum.indexOf('Worth a look | Why') < sum.indexOf('Marked as fine | Why'), 'how many of each, and what is wrong apart from what is only worth a look', sum);
ok(/Nothing else found in 9 sheets, 7 things are marked as fine/.test(JSON.stringify(setSheets(rows, c, { source: 'x', read, fine: () => true })[1].rows)), 'all of them marked as fine: the summary does not say that nothing was found');
const none = await setOf(made.noRevisions()), nk = checkSet(none), text = setSheets(none, nk, { source: 'x', read: whatWasRead(none) });
ok(/Revisions and dates could not be checked/.test(JSON.stringify(text[1].rows)) && /Nothing found, but not everything could be read/.test(JSON.stringify(text[1].rows)) && /No drawing list found/.test(JSON.stringify(text[1].rows)) && text.length === 2, 'the summary says what could not be checked, and there is no sheet of issues');
same([dateCell(20261009, '09.10.2026'), dateCell(20261000, 'OCT 2026'), dateCell(null, null)], [{ day: '2026-10-09' }, 'Oct 2026', ''], 'a date that Excel can sort');
same(issues(rows).days, [20260814, 20260926, 20261009], 'the days of issue');
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
