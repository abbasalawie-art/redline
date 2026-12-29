// Word and Excel files: the calls that 0.7.1 makes give the bytes they gave there, and what the lists of 0.8 ask for is in the file as Word and Excel want it.
// Usage: node tests/office-test.mjs [-v] [folder of an untouched 0.7.1]     (a few of the files land in tests/out/, to be opened and looked at)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as office from '../app/js/office.js';
import { sampleAssets } from './sample-assets.mjs';

let bad = 0, n = 0;
const ok = (yes, what) => { n++; if (!yes) { bad++; console.log('FAIL ', what); } else if (process.argv.includes('-v')) console.log('ok   ', what); };
const a = sampleAssets(), photo = a.get('jPHOTO'), disc = a.get('pDISC');
fs.mkdirSync('tests/out', { recursive: true });
const keep = (name, bytes) => fs.writeFileSync(path.join('tests/out', name), bytes);

// The files carry the time they were made. Here it is always the same one, in every time zone.
const Real = Date;
const frozen = fn => {
  globalThis.Date = class extends Real { constructor(...how) { if (how.length) super(...how); else super(2026, 11, 25, 12, 30, 10); } toISOString() { return '2026-12-25T01:30:10.000Z'; } };
  try { return fn(); } finally { globalThis.Date = Real; }
};

// 1. What 0.7.1 asks for: the report (report.js), the words of a PDF (search.js), and what lies at the edges of both.
const CALLS = {
  'report in Word': o => o.docx([
    { img: photo, width: 4.4 }, { h: 'Site report', level: 0 },
    { table: [[{ p: 'Drawing', muted: true }, 'Level 1 power.pdf'], [{ p: 'Prepared by', muted: true }, 'M. Tester']], widths: [3.5, 13] },
    { p: '3 pins: 2 open, 1 fixed.' }, { h: 'Open · 2', level: 1 }, { h: '1. Exit sign missing above door D12', level: 2 }, { p: 'E101 · Open', muted: true }, { p: 'E101 · Open\nSee the photo\n\nTwice', muted: false },
    { table: [[{ img: photo, width: 8 }, { img: disc, width: 5.2 }]], widths: [8.4, 8.4] }, { img: disc, width: 9 },
    { h: 'Counts', level: 1 }, { table: [['Item', 'How', 'Count', 'Where'], ['Exit sign', 'Symbol placed', 2, 'E101: 2'], ['Spitfire <EM1> & "quotes"', 'Counted', 1, 'E102: 1']], header: true, widths: [6.5, 4, 2, 4] },
    { h: 'Notes on the drawing', level: 1 }, { table: [['Page', 'Markup', 'Note'], ['E101', 'Callout (Accepted)', '=not a formula\u0007'], ['E102', 'Note', undefined]], header: true, widths: [2, 3, 11.5] },
  ], { title: 'Site report', author: 'M. Tester' }),
  'words of a PDF in Word': o => o.docx([{ h: 'Level 1 power', level: 0 }, { p: 'Text copied out of the PDF by Redline. Layout, tables and pictures are not kept.', muted: true }, { h: 'E101', level: 1 }, { p: 'GENERAL NOTES\n1. ALL WORK TO AS/NZS 3000' }, { h: 'page 2', level: 1 }, { p: '(no text on this page)', muted: true }], { title: 'Level 1 power', author: 'Redline' }),
  'Word, the rest of what it can': o => o.docx([{ table: [] }, { table: [['a'], ['b', 'c', null]] }, { table: [[{ p: 'big', bold: true, size: 13 }, { img: disc }]], header: false }, { pageBreak: true }, { p: 'Second page.', bold: true, size: 9 }, { img: photo }, { h: 'no level' }]),
  'report in Excel': o => o.xlsx([
    { name: 'Pins', widths: [6, 14, 14, 6, 60, 8], rows: [['No', 'Status', 'Status date', 'Page', 'Note', 'Photos'], [1, 'Open', '', 'E101', 'Exit sign missing above door D12', 1], [2, 'Fixed', '24 Dec 2026', 2, '', 0]] },
    { name: 'Counts', widths: [36, 22, 8, 9, 9], rows: [['Item', 'How', 'Total', 'E101', '=E102'], ['+1 GPO', 'Counted on the drawing', 3, 2, 1], ['-', 'Symbol placed', 1, 0, 1]] },
    { name: 'Measurements', widths: [12, 12, 8, 14, 18, 12], rows: [['Type', 'Value', 'Unit', 'Perimeter (m)', 'Size', 'Page'], ['Run', 12.345, 'm', '', '', 'E101'], ['Length', 'no scale', '', '', '', 3]] },
    { name: 'Notes', widths: [6, 12, 80], rows: [['Page', 'Markup', 'Note']] },
    { name: 'All markups', widths: [12, 22, 60], rows: [['Page', 'Markup', 'Words'], ['E101', 'Text box', '@site\ntwo lines <b>'], ['E101', 'Callout', NaN]] },
    { name: 'Details / of: [this]?*', widths: [30, 60, 18], rows: [['Detail', 'Value'], ['Drawing', 'Level 1 power.pdf'], ['Lengths, m', 12.345, 'one has no scale']] },
  ]),
  'Excel without widths, many columns': o => o.xlsx([{ name: '', rows: [Array.from({ length: 30 }, (_, i) => `c${i}`), Array.from({ length: 30 }, (_, i) => i)] }]),
};
// As 0.7.1 wrote them (b27ca1a).
const WERE = {
  'report in Word': '2d83f81213fc8a380c21786f278cb287',
  'words of a PDF in Word': '87388a44593f3eac483a2510eb1d2d72',
  'Word, the rest of what it can': '03ae5c5ba556137f6f4600ae754074a7',
  'report in Excel': '74b7185c96a433b5ec6b943427301bf3',
  'Excel without widths, many columns': '8f5226f0524e40f9c40fb242873045d1',
};
const sum = b => createHash('sha256').update(b).digest('hex').slice(0, 32);
const old = process.argv.slice(2).find(x => !x.startsWith('-')), before = old && await import(pathToFileURL(path.join(old, 'app/js/office.js')).href);
for (const [name, call] of Object.entries(CALLS)) {
  const is = frozen(() => call(office)), s = sum(is);
  ok(s === WERE[name], `${name}: the bytes of 0.7.1 (${s})`);
  if (before) ok(Buffer.from(is).equals(Buffer.from(frozen(() => call(before)))), `${name}: the same as from ${old}`);
}
keep('office-test.docx', CALLS['report in Word'](office)); keep('office-test.xlsx', CALLS['report in Excel'](office));

// ---- reading them back ----
const part = (bytes, name) => new TextDecoder().decode(office.unzip(bytes).get(name));
/** Every tag is closed in its turn: Word and Excel refuse a file where one is not. */
function sound(xml) {
  const open = [];
  for (const [, shut, tag, self] of xml.replace(/<\?.*?\?>/g, '').matchAll(/<(\/?)([\w:]+)(?:\s[^<>]*?)?(\/?)>/g)) { if (shut) { if (open.pop() !== tag) return false; } else if (!self) open.push(tag); }
  return !open.length && !/&(?!amp;|lt;|gt;|quot;)/.test(xml);
}
const all = bytes => [...office.unzip(bytes)].filter(([k]) => /\.(xml|rels)$/.test(k)).map(([k, v]) => [k, new TextDecoder().decode(v)]);
const cell = (xml, at) => (new RegExp(`<c r="${at}"[^>]*?(?:/>|>.*?</c>)`, 's').exec(xml) || [''])[0];
const looks = xml => /<cellXfs count="(\d+)">(.*?)<\/cellXfs>/.exec(xml).slice(1);
/** How a cell looks, out of the styles: what its number stands for. */
const lookOf = (styles, c) => { const s = Number((/ s="(\d+)"/.exec(c) || [0, 0])[1]); return [...looks(styles)[1].matchAll(/<xf [^>]*?(?:\/>|>.*?<\/xf>)/g)][s][0]; };

// 2. A list to be read and printed: check of a drawing set, lists for the trades.
{
  const D = '2026-12-31', book = office.xlsx([
    { name: "It's all: drawings", wrap: true, filter: true, print: true, widths: [16, 46, 12], rows: [['Sheet', 'Title', 'Date'], [{ t: 'E101', s: 'flag' }, 'LEVEL 1\nPOWER', { day: D }], [{ t: '', s: 'flag' }, '=SUM(A1)', { day: '' }], [{ t: '+E102', s: 'flag' }, 7, { day: '9 Feb' }], ['E103', '', null]] },
    { name: 'Summary', plain: true, wrap: true, print: true, rows: [[{ t: 'Drawing set check', s: 'title' }], ['Set', 'Sample set'], [{ t: 'Finding', s: 'bold' }, { t: '-', s: 'bold' }]] },
    { name: 'Issues', filter: true, print: true, rows: [['Sheet', { day: '2026-02-28', s: 'head' }, { day: '1900-03-01', s: 'head' }], ['E101', 'A', { t: 3, s: 'bold' }]] },
    { name: 'No rows', filter: true, rows: [['Sheet', 'Title']] },
    { name: 'As ever', rows: [['Sheet'], ['=E1']] },
  ]);
  keep('office-lists.xlsx', book);
  const [one, two, three, four, five] = [1, 2, 3, 4, 5].map(i => part(book, `xl/worksheets/sheet${i}.xml`)), styles = part(book, 'xl/styles.xml'), names = part(book, 'xl/workbook.xml');
  for (const [k, v] of all(book)) ok(sound(v), `lists: ${k} is sound`);
  const at = (sheet, ref) => lookOf(styles, cell(sheet, ref));
  ok(cell(one, 'C2').includes('<v>46387</v>') && /numFmtId="14"/.test(at(one, 'C2')), `a day is a date: ${cell(one, 'C2')} ${at(one, 'C2')}`);
  ok(cell(three, 'B1').includes('<v>46081</v>') && cell(three, 'C1').includes('<v>61</v>') && /numFmtId="14"/.test(at(three, 'B1')) && /fontId="1" fillId="2"/.test(at(three, 'B1')), `in the head of a column too, and looks like a head: ${cell(three, 'B1')}`);
  ok(!cell(one, 'C3') && /9 Feb/.test(cell(one, 'C4')) && !/<v>/.test(cell(one, 'C4')), 'no day: an empty cell; a day that is none: the words, never a wrong date');
  ok(/wrapText="1"/.test(at(one, 'B2')) && !/wrapText/.test(at(one, 'B1')) && !/wrapText/.test(at(four, 'A1')), 'wrap: long texts go on in the next line, the head stays one line');
  ok(/fillId="3"/.test(at(one, 'A2')) && /fillId="3"/.test(at(one, 'A3')) && /<c r="A3" s="\d+"\/>/.test(one) && /FFFFF0CC/.test(styles), 'a finding is amber, with a number or without');
  ok(/quotePrefix="1"/.test(at(one, 'B3')) && /wrapText="1"/.test(at(one, 'B3')) && /quotePrefix="1"/.test(at(one, 'A4')) && /fillId="3"/.test(at(one, 'A4')) && /quotePrefix="1"/.test(at(two, 'B3')) && /quotePrefix="1"/.test(at(five, 'A2')) && !/quotePrefix/.test(at(one, 'B2')), 'words that look like a formula are marked as words in every look');
  ok(/fontId="2"/.test(at(two, 'A1')) && /<sz val="14"\/>/.test(styles) && /fontId="1"/.test(at(two, 'A3')) && !/fillId="2"/.test(at(two, 'A3')) && /<v>3<\/v>/.test(cell(three, 'C2')), 'title and bold; a number stays a number');
  ok(/<autoFilter ref="A1:C5"\/>/.test(one) && /<autoFilter ref="A1:C2"\/>/.test(three) && !/autoFilter/.test(two + four + five), 'filter: arrows over the rows there are; none over a list without a row');
  ok([one, two, three].every(s => /<sheetPr><pageSetUpPr fitToPage="1"\/><\/sheetPr>/.test(s) && /orientation="landscape"/.test(s) && /fitToHeight="0"/.test(s) && /paperSize="9"/.test(s)) && !/pageSetup/.test(four + five), 'print: landscape A4, as wide as the page');
  ok(!/<pane/.test(two) && [one, three, four, five].every(s => /state="frozen"/.test(s)) && !/fillId="2"/.test(at(two, 'A2')), 'plain: no head, and nothing that stands still');
  ok(/Print_Titles" localSheetId="0">'It''s all  drawings'!\$1:\$1</.test(names) && /Print_Titles" localSheetId="2">/.test(names) && !/Print_Titles" localSheetId="1"/.test(names) && /_FilterDatabase" localSheetId="0" hidden="1">'It''s all  drawings'!\$A\$1:\$C\$5</.test(names) && (names.match(/<definedName /g) || []).length === 4, `the head is on every page: ${/<definedNames>.*<\/definedNames>/.exec(names)}`);
  // Only counts were made: the file opens at them, not at an empty list of pins.
  const at1 = office.xlsx([{ name: 'Pins', rows: [['No']] }, { name: 'Counts', rows: [['Item'], ['D1']] }, { name: 'Details', rows: [['Detail'], ['File']] }]), wb = part(at1, 'xl/workbook.xml'), tab = i => part(at1, `xl/worksheets/sheet${i}.xml`);
  ok(/<workbook [^>]*><bookViews><workbookView activeTab="1"\/><\/bookViews><sheets>/.test(wb) && /<sheetView tabSelected="1" workbookViewId="0">/.test(tab(2)) && !/tabSelected/.test(tab(1) + tab(3)), 'a file whose first list is empty opens at the first that is not');
  ok(!/bookViews/.test(names) && !/tabSelected/.test(one + two + three + four + five) && !/bookViews/.test(part(office.xlsx([{ name: 'Pins', rows: [['No']] }, { name: 'Counts', rows: [['Item']] }]), 'xl/workbook.xml')), 'any other opens at its first, as ever');
  // In the order that Excel wants them, or it says the file is damaged.
  const order = s => [...s.matchAll(/<(sheetPr|sheetViews|cols|sheetData|autoFilter|pageMargins|pageSetup|headerFooter)[ >]/g)].map(m => m[1]).join();
  ok(order(one) === 'sheetPr,sheetViews,cols,sheetData,autoFilter,pageMargins,pageSetup,headerFooter', `the parts of a sheet in their order (${order(one)})`);
  ok(Number(looks(styles)[0]) === [...looks(styles)[1].matchAll(/<xf /g)].length && ['font', 'fill'].every(k => { const [, c, in_] = new RegExp(`<${k}s count="(\\d+)">(.*?)</${k}s>`).exec(styles); return Number(c) === (in_.match(new RegExp(`<${k}>`, 'g')) || []).length; }), 'the styles are counted right');
  const slim = office.xlsx([{ name: 'a', filter: true, print: true, rows: [['Sheet'], ['=1']] }]);
  ok(looks(part(slim, 'xl/styles.xml'))[0] === '4', 'a list that needs no more looks has those of 0.7');
}

// 3. Word: a list for a trade.
{
  const doc = office.docx([
    { table: [['No.', 'Where', 'What'],
      [{ p: '1', bold: true, size: 13 }, { img: photo, width: 7.6 }, [{ p: 'Exit sign missing', bold: true }, null, { p: 'Due 24 Dec 2026, 3 days overdue', bold: true, red: true }, 'E101', { imgs: [photo, disc], width: 3.3 }]],
      ['2', [], { p: 'Not accepted', red: true }], ['3', { imgs: [disc] }, '']], header: true, whole: true, widths: [1.4, 8.1, 7.5] },
    { table: [['4', 'no head']], whole: true }, { p: 'late', red: true, muted: true }, { table: [['a', 'b'], ['c', 'd']], header: true },
  ], { title: 'Electrical defects', author: 'M. Tester' });
  keep('office-lists.docx', doc);
  for (const [k, v] of all(doc)) ok(sound(v), `trade: ${k} is sound`);
  const xml = part(doc, 'word/document.xml'), rows = [...xml.matchAll(/<w:tr>.*?<\/w:tr>/g)].map(m => m[0]), cells = r => [...r.matchAll(/<w:tc>.*?<\/w:tc>/g)].map(m => m[0]);
  ok(rows.slice(0, 5).every(r => /^<w:tr><w:trPr><w:cantSplit\/>/.test(r)) && rows.slice(5).every(r => !/trPr/.test(r)), 'whole: no row goes over the end of a page, and only there');
  ok(/<w:tblHeader\/>/.test(rows[0]) && rows.slice(1).every(r => !/tblHeader/.test(r)), 'its head is on every page');
  const what = cells(rows[1])[2];
  ok((what.match(/<w:p>/g) || []).length === 4 && what.indexOf('Exit sign') < what.indexOf('overdue') && what.indexOf('overdue') < what.indexOf('E101') && !/null/.test(what), 'a list in a cell: one under the other');
  ok(/<w:p>(?:(?!<\/w:p>).)*Picture 2(?:(?!<\/w:p>).)*Picture 3(?:(?!<\/w:p>).)*<\/w:p>/.test(what), 'pictures side by side: in one paragraph');
  ok(/B3261E/.test(what) && !/B3261E/.test(cells(rows[1])[0]) && (xml.match(/<w:color /g) || []).length === 3, 'red is red, also where grey was asked for');
  ok(cells(rows[2])[1].includes('<w:p></w:p>') && rows.flatMap(cells).every(c => /<w:p>.*<\/w:p><\/w:tc>$/.test(c)), 'every cell ends with a paragraph, an empty list too: Word refuses the file without one');
}

// 4. Words from anywhere: a PDF or a backup somebody else made can say anything. Word and Excel refuse a whole file for one sign that XML does not have, and
// Excel one with a cell of more than 32,767 characters.
{
  const odd = 'a\uffffb\ufffec\u0000d\u000be\ud83df \ud83d\ude00', long = '\ud83d\ude00'.repeat(20000), note = `=${'x'.repeat(40000)}`;
  const doc = office.docx([{ h: odd, level: 0 }, { p: odd }, { table: [[odd, { p: odd }]] }], { title: odd, author: odd }), book = office.xlsx([{ name: odd, rows: [['Head'], [odd], [{ t: long, s: 'flag' }], [note]] }]);
  for (const [k, v] of [...all(doc), ...all(book)]) ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(v) && sound(v), `odd signs: ${k} has none that XML does not know`);
  ok(part(doc, 'word/document.xml').includes('\ud83d\ude00'), 'and what is a sign stays');
  const cells = [...part(book, 'xl/worksheets/sheet1.xml').matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map(m => m[1]);
  ok(cells.length === 4 && cells.every(c => c.length <= 32767) && cells[3].endsWith('\u2026') && !/[\ud800-\udbff]\u2026$/.test(cells[2]) && !cells[2].includes('\ufffd'), `no cell holds more than Excel takes: ${cells.map(c => c.length)}`);
  // The list for a trade has the trade in the name of its sheet. A ' at either end of that is a damaged file to Excel, also one that is there only after the name was cut.
  const named = name => /<sheet name="([^"]*)"/.exec(part(office.xlsx([{ name, rows: [['Head']] }]), 'xl/workbook.xml'))[1];
  ok(named("'Fire' defects") === "Fire' defects" && named("\u0001'Fire'") === " 'Fire" && named(`${'x'.repeat(30)}'s defects`) === 'x'.repeat(30) && named("Builder's defects") === "Builder's defects" && named("''") === 'Sheet', `the name of a sheet has no ' at either end: ${named("'Fire' defects")}`);
}

console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} good`);
process.exit(bad ? 1 : 0);
