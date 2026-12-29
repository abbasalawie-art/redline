// The drawing set check on the screen: what the box says of what it read, a title block seen for the first time, what is marked as fine, going to a
// sheet, a result that belongs to another drawing, many PDFs and a folder, Stop, the Excel file. The rules themselves are in tests/setcheck-test.mjs.
const { makeSet, badSet, goodSet, badFiles, noRevisions, drawnAsLines, noNumbers, twinFiles } = await import('/tests/made-set.mjs');
const { unzip } = await import('/app/js/office.js').catch(() => import('/js/office.js')), store = await import('/js/store.js');
const L = app.PDFLib, $ = id => document.getElementById(id), box = () => document.querySelector('.setcheck'), all = (q, root = document) => [...root.querySelectorAll(q)];
const until = async (test, ms = 20000) => { for (let t = 0; t < ms; t += 40) { if (test()) return true; await T.wait(40); } return false; };
const words = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), at = q => words(document.querySelector(q));
const find = (label, root = $('sheet')) => all('button', root).find(x => words(x) === label || x.getAttribute('aria-label') === label);
const press = (label, root) => { const b = find(label, root); if (!b) throw new Error(`no button "${label}" in "${words(root || $('sheet')).slice(0, 200)}"`); b.click(); return b; };
const finding = text => all('.set-flags li').find(li => words(li).includes(text)), sum = () => at('.set-sum'), lines = () => all('.set-of, .set-sum, .set-read').map(words), notes = () => all('.set-notes p').map(words);
const read = () => until(() => box() && document.querySelector('.set-of') && !box().querySelector('.work')), start = async () => { app.setcheck.open(); await read(); };
const same = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}${JSON.stringify(got) === JSON.stringify(want) ? '' : `: ${JSON.stringify(got)}`}`);
const { pc, phone } = app.look, dark = document.documentElement.dataset.theme === 'dark', tag = `setcheck-${app.look.name}${dark ? '-dark' : ''}`;
const wipe = async () => { app.ui.closeSheet(); await app.whenFree(); for (const d of await store.listDocs()) await app.removeStored(d.id); };
/** Every sentence of the bar while it reads, however short it stood there, and whether Stop was beside it. */
const told = []; let stops = 0;
new MutationObserver(() => { const t = at('.setcheck .work-text'); if (t && told[told.length - 1] !== t) { told.push(t); if (find('Stop', box())) stops++; } }).observe(document.body, { subtree: true, childList: true, characterData: true });
/** All of it can be pressed, has a name, and nothing runs out at the side. */
const sound = what => {
  const small = all('button, input, summary', box()).filter(b => { const e = b.closest('label') || b, r = e.getBoundingClientRect(); return r.width && (r.height < (pc ? 24 : 44)); });
  ok(!small.length, `${what}: every button is large enough${small.length ? `, but ${small.map(b => words(b) || b.type).slice(0, 5)}` : ''}`);
  const dumb = all('button', $('sheet')).filter(b => !words(b) && !b.getAttribute('aria-label')), body = box().parentElement;
  ok(!dumb.length && body.scrollWidth <= body.clientWidth + 1, `${what}: all have a name, and nothing runs out at the side (${dumb.length}, ${body.scrollWidth} in ${body.clientWidth})`);
};
await T.fresh('/tests/test-a1.pdf'); await wipe(); await app.openBytes('One sheet.pdf', await makeSet(L, goodSet().slice(3, 4)));

// ---- the way in: a drawing of one sheet is no set -----------------------------------------------------------
app.setcheck.open();
ok(app.setcheck.ready === true && app.setcheck.now === null && /^Reads the title blocks and shows what does not agree: numbers used twice or missing, revisions that differ\. You can save the result as an Excel file\./.test(words(box())), `it says what it does: ${words(box())}`);
same(all('button', box()).map(words), ['Choose PDFs', ...(window.showDirectoryPicker ? ['Choose a folder'] : []), 'Check the open drawing'], 'and asks for the PDFs');
await shot(`${tag}-ask`); sound('the way in');

// ---- one PDF with a set in it ------------------------------------------------------------------------------
await app.openBytes('Sample set.pdf', await makeSet(L, badSet()));
app.ui.closeSheet(); await app.ui.showHome(true); all('.home-link').find(b => words(b) === 'Check a drawing set').click(); await T.wait(60);
ok(app.setcheck.now === null && /^Reads the title block/.test(words(box())), 'from the start page it asks: nobody means the drawing that lies under it'); app.ui.closeSheet(); await app.ui.showHome(false);
let t0 = performance.now();
told.length = stops = 0; app.setcheck.open(); await read();
ok(['Reading sheet 1 of 9', 'Reading sheet 9 of 9'].every(t => told.includes(t)), `the open drawing is read at once, and it says how far it is: ${told}`);
ok(stops && stops === told.length, `and can be stopped all the while (${stops})`);
log(`read ${app.doc.pageCount} sheets in ${Math.round(performance.now() - t0)} ms`);
await until(() => box().querySelector('.set-pic canvas')); await T.wait(100);
await shot(tag); sound('the result');
ok(/^Sample set, checked today at \d+:\d\d [AP]M$/.test(lines()[0]), `the box names its set: ${lines()[0]}`);
const FIRST = '4 things wrong or missing and 3 worth a look in 9 sheets', order = () => all('.setcheck h3').map(words);
same(lines().slice(1), [FIRST, 'Read: 9 numbers, 9 titles, 9 revisions, 9 dates.', 'Drawing list on E001: 10 drawings.'], 'what was found, what was read, the drawing list');
same(all('.set-do button').map(words), ['Excel file', 'Read again', 'Choose other PDFs', ...(window.showDirectoryPicker ? ['Choose a folder'] : [])], 'the four buttons');
ok(finding('E103 is not in the set') && finding('E203 is there twice'), 'the findings are there');
{ const tops = all('.set-to', finding('E203 is there twice')).map(b => Math.round(b.getBoundingClientRect().top)); ok(tops.length === 2 && tops[0] === tops[1], `two sheets of a finding stand beside each other (${tops})`); }
same(order(), ['Wrong or missing', 'Did Redline read this title block correctly?', 'Worth a look', 'Sheets'], 'in their order: what has to be mended before the issue comes before the question about the title block');
same(all('.set-flags').map(l => new Set(all('li', l).map(x => x.dataset.level)).size === 1 && `${all('li', l)[0].dataset.level} ${all('li', l).length}`), ['wrong 4', 'look 3'], 'as many under each as the first line says');
{ const h = all('.setcheck h3')[0].getBoundingClientRect(), b = box().parentElement.getBoundingClientRect(); ok(h.top - b.top < 0.5 * b.height, `what is wrong begins in the upper half of what is in view, though the title block is new (${Math.round(h.top - b.top)} of ${Math.round(b.height)})`); }
same(notes().slice(-1), ['This helps before you issue. It does not replace your own check. It reads drawings plotted from CAD, not scans.'], 'the last word');

// ---- a title block seen for the first time ---------------------------------------------------------------------
const cards = () => all('.set-card'), blocks = () => app.prefs.setBlocks || [];
ok(cards().length === 1 && /^Did Redline read this title block correctly\?Number E\d+ · Title [A-Z][a-z].* · Revision [BC] · Date \d+ [A-Z][a-z]{2} 2026YesSomething is wrong$/.test(words(cards()[0])), `one card, for the one design: ${words(cards()[0])}`);
ok(cards()[0].querySelector('canvas').getBoundingClientRect().width > 60, 'with the picture of the block');
const inCard = label => all('button', cards()[0]).find(b => words(b) === label);
inCard('Something is wrong').click(); await T.wait(50); await shot(`${tag}-wrong`); sound('the ticks');
same([all('label', cards()[0]).length, /Tick what was read wrong\. Redline will not read it from this kind of title block again\./.test(words(cards()[0])), inCard('Leave out').disabled], [4, true, true], 'four to tick, and what that does');
all('input', cards()[0])[1].click(); inCard('Leave out').click(); await T.wait(60);
ok(!cards().length && app.setcheck.now.rows.every(r => !r.title && r.number && r.rev), 'Title: the titles of that design are empty, the rest is as it was');
same(lines()[2], 'Read: 9 numbers, no titles, 9 revisions, 9 dates. Titles could not be checked.', 'and that is said');
ok(blocks().length === 1 && blocks()[0].ok === false && JSON.stringify(blocks()[0].wrong) === '["title"]' && !/SAMPLE|E10/.test(JSON.stringify(blocks())), `kept by the design, with nothing in it of the drawing: ${JSON.stringify(blocks())}`);
ok(notes().some(t => /^Not read from the title block of E001, as you said: title\. Read it again$/.test(t)), `so that nobody wonders a year later: ${notes().find(t => /as you said/.test(t))}`);
// Redline started anew, with the same preferences: it does not ask, and leaves the titles alone.
{ const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`; f.src = '/'; await app.saveNow(); document.body.append(f);
  const A = () => f.contentWindow && f.contentWindow.redline, B = () => f.contentDocument.querySelector('.setcheck');
  try { await until(() => A() && A().setcheck && A().doc && !A().booting, 20000); await A().openBytes('Again.pdf', new f.contentWindow.Uint8Array(await makeSet(L, badSet()))); A().setcheck.open(); await until(() => B() && B().querySelector('.set-of'));
    ok(A().setcheck.now.rows.every(r => !r.title && r.number) && !B().querySelector('.set-card'), 'the same after a restart, in another PDF, and it does not ask again'); A().ui.closeSheet(); await A().tabs.close(A().doc.id).catch(() => {}); } finally { f.remove(); } }
press('Read it again', box()); await T.wait(60);
ok(cards().length === 1 && app.setcheck.now.rows.every(r => r.title) && !blocks().length, 'taken back: read again, and asked again');
inCard('Yes').click(); await T.wait(40);
ok(!cards().length && blocks()[0].ok === true && sum() === FIRST, 'Yes: the card is gone, everything else is as it was');

// ---- the title blocks beside each other ---------------------------------------------------------------------------
const twice = finding('E203 is there twice');
press('Title block: E203 is there twice', twice);
ok(await until(() => all('canvas', twice).length === 2), 'the two title blocks of a number used twice are shown');
twice.scrollIntoView({ block: 'start' }); await T.wait(100); await shot(`${tag}-blocks`); sound('with the blocks');

// ---- to the sheet, and on to the next finding ------------------------------------------------------------------------
all('.set-to', twice)[1].click();
ok(await until(() => $('sheet').hidden && !$('setbar').hidden && app.doc.pageIndex === 7), 'a tap leads to the sheet');
await T.wait(900); await shot(`${tag}-sheet`);
const v = app.viewer.view, r7 = app.setcheck.now.rows[7].at, on = app.viewer.toStage(r7.x * app.viewer.size.w, r7.y * app.viewer.size.h), st = app.el.stage.getBoundingClientRect();
ok(v.scale > app.viewer.fitScale * 1.5 && on.x > 0 && on.x < st.width && on.y > 0 && on.y < st.height - $('setbar').offsetHeight, 'the title block is in view, clear of the bar');
ok(all('#setbar button').every(b => { const r = b.getBoundingClientRect(); return r.height >= (pc ? 24 : 44) && r.right <= innerWidth && r.bottom <= innerHeight; }) && all('#setbar button').every(b => words(b) || b.getAttribute('aria-label')), 'its buttons are large enough and all in view');
{ const say = $('setbar').querySelector('.set-say'), tops = new Set(all('#setbar .set-act button').map(b => Math.round(b.getBoundingClientRect().top))); ok(tops.size === 1 && say.offsetWidth >= 240, `its buttons stand in one row, and what it says has room beside or above them (${tops.size}, ${say.offsetWidth})`); }
press('Next sheet (1 of 2)', $('setbar'));
ok(await until(() => app.doc.pageIndex === 6 && !$('setbar').hidden && find('Next sheet (2 of 2)', $('setbar'))), 'the other sheet of the same finding');
press('Next', $('setbar'));
ok(await until(() => /E103 is not in the set/.test(words($('setbar')))), `on to the next finding: ${words($('setbar'))}`);
press('Mark as fine', $('setbar'));
ok(await until(() => !/E103/.test(words($('setbar')))), 'marked as fine, and on to the next');
press('Back to the list', $('setbar'));
const LESS = '3 things wrong or missing and 3 worth a look in 9 sheets'; ok(await until(() => sum() === LESS), 'back in the list there is one less');
ok(/Marked as fine: 1/.test(words(box())) && !document.querySelector('.set-fine').open, 'and it is kept below, folded');
all('.set-list button, .set-table tbody tr')[2].click();
ok(await until(() => $('sheet').hidden && app.doc.pageIndex === 2), 'a tap on a sheet in the list of all of them goes there');
ok(!$('setbar').hidden && /^E102: the title block says/.test(words($('setbar'))), `and says what is wrong with it: ${words($('setbar'))}`);
if (pc) { await hand.key('Escape'); await T.wait(30); ok($('setbar').hidden, 'Esc closes the bar'); }

// ---- a result belongs to its set -------------------------------------------------------------------------------------------
const first = app.doc.id;
await app.openBytes('Next issue.pdf', await makeSet(L, badSet()));
ok($('setbar').hidden, 'another drawing: the bar is gone');
app.setcheck.open(); await T.wait(60);
ok(/^Sample set, checked today at/.test(lines()[0]) && sum() === LESS, `with another drawing in view the box still names its set: ${lines()[0]}`);
const buttons = all('.set-do button').map(words);
ok(buttons[0] === 'Check this drawingNext issue.pdf' && all('.set-do .primary').length === 1 && document.querySelector('.set-do .primary') === all('.set-do button')[0] && buttons.includes('Read again'), `and offers to check this one first: ${buttons}`);
await shot(`${tag}-other`); sound('another drawing in view');
finding('E203 is there twice').querySelectorAll('.set-to')[1].click();
ok(await until(() => app.doc.id === first && app.doc.pageIndex === 7 && !$('setbar').hidden), 'a tap on one of its sheets goes back to its drawing');
await app.openStored(app.tabs.list.find(t => t.name === 'Next issue.pdf').id); app.setcheck.open(); await T.wait(60);
all('.set-do button')[0].click(); await until(() => /^Next issue, checked/.test(lines()[0] || ''));
ok(sum() === LESS, `what was fine is still fine in the next issue: ${lines().join(' | ')}`);
document.querySelector('.set-fine summary').click(); press('Look at it again: E103 is not in the set', document.querySelector('.set-fine'));
ok(sum() === FIRST && !Object.keys(app.prefs.setFine).length, 'and can be taken back');
ok(all('.set-do button').map(words)[0] === 'Excel file', 'the drawing in view is the one that was checked: nothing to offer');

// ---- the Excel file ---------------------------------------------------------------------------------------------------------
const sheetsOf = async name => { const b = await (await fetch(`/tests/out/${encodeURIComponent(name)}`)).arrayBuffer(), parts = unzip(new Uint8Array(b)); return [1, 2, 3].map(i => { const p = parts.get(`xl/worksheets/sheet${i}.xml`); return p ? new TextDecoder().decode(p) : ''; }); };
press('Excel file');
ok(await until(() => T.saved.some(f => f.name === 'Next issue - drawing set check.xlsx')), 'the Excel file is ready'); await T.wait(300);
const [list, summary, issues] = await sheetsOf('Next issue - drawing set check.xlsx');
ok((list.match(/<row /g) || []).length === 10 && /E203 is there twice/.test(list) && />Read from</.test(list) && (list.match(/>Title block</g) || []).length === 9, 'one row for each sheet, where it was read from, the findings in words');
ok(/Read: 9 numbers, 9 titles, 9 revisions, 9 dates\./.test(summary) && /Drawing list on E001: 10 drawings\./.test(summary) && /It does not replace your own check/.test(summary) && /9 Oct 2026|<v>46304<\/v>/.test(issues), 'the summary says what was read, and there is a sheet with the issues');

// ---- what it could not read is said first ---------------------------------------------------------------------------------------
const check = async (name, sheets, how) => { app.ui.closeSheet(); await app.openBytes(name, await makeSet(L, sheets, how)); app.setcheck.open(); if (find('Check this drawing, ' + name)) press(`Check this drawing, ${name}`); await until(() => (lines()[0] || '').startsWith(name.replace('.pdf', ',')) && !box().querySelector('.work')); };
await check('Good set.pdf', goodSet('foot'));
same(lines().slice(1), ['Nothing found in 10 sheets', 'Read: 10 numbers, 10 titles, 10 revisions, 10 dates.', 'Drawing list on E001: 10 drawings.'], 'a set in order'); await until(() => document.querySelector('.set-pic canvas')); await shot(`${tag}-good`);
// Nothing wrong: what is asked about the title block stands where it always did. A font of which only a few letters have names is read all the same.
same(order(), ['Did Redline read this title block correctly?', 'Sheets'], 'nothing found: the question about the title block comes at once');
await check('Coded.pdf', goodSet().map(s => ({ ...s, coded: true })));
same(lines().slice(1), ['Nothing found in 10 sheets', 'Read: 10 numbers, 10 titles, 10 revisions, 10 dates.', 'Drawing list on E001: 10 drawings.'], 'written with a font that names a few letters only');
// A sheet among them that is only lines is no fault of the set: it has a heading of its own and is not counted.
await check('One of lines.pdf', [...goodSet().slice(1, 9), { ...drawnAsLines()[0], size: [2384, 1684] }]);
same([sum(), order().filter(t => !/correctly/.test(t)), all('.set-flags li').map(x => x.dataset.level)], ['Nothing found, but not everything could be read', ['Could not be read', 'Sheets'], ['unread']], 'one that is only lines'); await shot(`${tag}-unread`); sound('one that is only lines');
await check('No revisions.pdf', noRevisions());
same(lines().slice(1), ['Nothing found, but not everything could be read', 'Read: 7 numbers, 7 titles, no revisions, no dates. Revisions and dates could not be checked.', 'No drawing list found: only gaps in the numbering can be noticed, not sheets missing at the end or a whole series.'], 'no revisions: it does not say that all is well'); await shot(`${tag}-half`);
await check('Lines.pdf', drawnAsLines());
same([lines().slice(1), /Nothing found/.test(words(box()))], [['No title blocks could be read here: they are lines or pictures, not text.'], false], 'drawn as lines: only that nothing could be read');
if (at('.set-list')) same(at('.set-list button'), 'Page 1 A1', 'and a sheet without a number does not say its page twice');
await shot(`${tag}-lines`); sound('nothing read');
await check('Seven.pdf', Array(7).fill(goodSet()[3]));
same(all('.set-to.more', finding('is there 7 times')).map(b => [words(b), b.getAttribute('aria-label')]), [['+ 1', 'Show 1 more sheet']], 'seven sheets of one finding: six, and one more');
await check('Bookmarks.pdf', noNumbers(), { marks: true });
ok(/^Read: no numbers, 9 titles, 9 revisions, 9 dates\..* 9 numbers are from the bookmarks\.$/.test(lines()[2]) && all('.set-sign[aria-label="From the bookmark"]').length === 9 && sum() === 'Nothing found, but not everything could be read', `numbers out of the bookmarks have a sign: ${lines()[2]}`); await until(() => document.querySelector('.set-pic canvas')); await shot(`${tag}-marks`);
// Saved with its markups it is still the set that was read. With other pages it is not.
app.markSaved(new Uint8Array([1, 2, 3])); all('.set-list button, .set-table tbody tr')[1].click();
ok(await until(() => $('sheet').hidden && app.doc.pageIndex === 1), 'saved in the meantime: a tap goes to the sheet, nothing is read again');
await app.replaceBytes(await makeSet(L, noNumbers().slice(0, 5), { marks: true }), [], 0); app.setcheck.open(); await until(() => box() && document.querySelector('.set-of') && !box().querySelector('.work') && / 5 dates/.test(lines()[2] || ''));
ok(/ 5 dates\./.test(lines()[2]), `pages taken out: read again by itself: ${lines()[2]}`);
// A title block that lies along the foot of the sheet: all of it in the pictures, as wide as the box is; on a phone the end with the number on the drawing.
await check('Foot.pdf', badSet('bare'));
await until(() => document.querySelector('.set-pic canvas')); const long = document.querySelector('.set-pic canvas').getBoundingClientRect(), room = box().getBoundingClientRect();
ok(long.width > 0.9 * room.width && long.width <= room.width, `a long title block takes the width of the box (${Math.round(long.width)} of ${Math.round(room.width)})`); await shot(`${tag}-long`); sound('a long title block');
all('.set-to', finding('E203 is there twice'))[0].click(); await until(() => $('sheet').hidden && !$('setbar').hidden && app.doc.pageIndex === 6); await T.wait(600);
{ const r = app.setcheck.now.rows[6].at, p = app.viewer.toStage(r.x * app.viewer.size.w, r.y * app.viewer.size.h), st = app.el.stage.getBoundingClientRect(); ok(p.x > 0 && p.x < st.width - 60 && p.y > 0 && p.y < st.height - $('setbar').offsetHeight, 'and its number is in view on the drawing'); } await shot(`${tag}-long-sheet`);
if (!$('setbar').hidden) $('setbar').lastElementChild.click(); ok($('setbar').hidden, 'the cross closes the bar');
// Pages of a report between the drawings are no sheets, and it is said which they are.
const text = { number: '', title: 'NOTES', project: '', label: ' ', look: 'lines', size: [595, 842] };
await check('With a report.pdf', [text, ...goodSet().slice(1), text, text, text]);
ok(/ in 9 sheets$/.test(sum()) && notes().includes('Not drawings, left out: pages 1 and 11 to 13.'), `pages of a report: ${sum()}, ${notes().join(' | ')}`);
app.ui.closeSheet();
// ---- many PDFs --------------------------------------------------------------------------------------------------------------------
const pdfs = async l => Promise.all(l.map(async f => new File([await makeSet(L, f.sheets)], f.name, { type: 'application/pdf' })));
const files = await pdfs(badFiles()); files.push(new File([new Uint8Array([1, 2, 3])], 'Broken.pdf', { type: 'application/pdf' }));
const choose = l => { const dt = new DataTransfer(); l.forEach(f => dt.items.add(f)); $('file-set').files = dt.files; $('file-set').dispatchEvent(new Event('change')); };
const keep = app.doc.id; t0 = performance.now();
const Threads = window.Worker; let threads = 0; window.Worker = class extends Threads { constructor(...a) { super(...a); threads++; } };
told.length = 0; choose(files); await until(() => /^12 PDFs/.test(lines()[0] || '')); window.Worker = Threads;
same(threads, 1, 'pdf.js is started once for all of them, not for each: that takes longer than the reading');
ok(told.includes('Reading E101[C] - BASEMENT 1 LIGHTING LAYOUT.pdf, 4 of 12') && told.includes('Reading Broken.pdf, 1 of 12'), `it says which PDF it is at: ${told.slice(0, 4)}`);
log(`read ${files.length} PDFs in ${Math.round(performance.now() - t0)} ms`);
ok(app.doc.id === keep && /^12 PDFs, checked today/.test(lines()[0]), 'the open drawing stays open');
ok(finding('E102 in the title block, E105 in the file name') && finding('revision C in the title block, B in the file name') && finding('Combined set.pdf has one sheet at another revision'), `what is found: ${all('.set-what b').map(words).join(' | ')}`);
ok(notes().includes('Combined set.pdf holds the same 10 sheets again, so it was not checked.') && notes().includes('Could not be read: Broken.pdf. It may be damaged or need a password.') && / 1 PDF could not be read\.$/.test(lines()[2]), 'what was left out is said');
await shot(`${tag}-files`); sound('many PDFs'); app.ui.closeSheet(); await app.whenFree();
const offers = async (name, bytes) => { await app.openBytes(name, new Uint8Array(bytes)); app.setcheck.open(); await T.wait(60); const b = words(all('.set-do button')[0]); app.ui.closeSheet(); await app.whenFree(); return b; }, one = badFiles().find(f => f.sheets[0].number === 'E101');
same(await offers(one.name, await files.find(f => f.name === one.name).arrayBuffer()), 'Excel file', 'one of them opened by hand: it was checked');
same(await offers(one.name, await makeSet(L, [{ ...one.sheets[0], title: 'BASEMENT 1 LIGHTING' }])), `Check this drawing${one.name}`, 'the same name from another issue: it was not');
choose(await pdfs(twinFiles())); await until(() => /^10 PDFs/.test(lines()[0] || ''));
ok(sum() === 'Nothing found in 10 sheets' && notes().includes('In two files, the same sheet: E203 in E203[C].pdf and Level 1 power.pdf.'), `the same sheet in two files is said, and is no finding: ${sum()} ${notes().join(' | ')}`);

// The scale is held against the views only in PDFs up to a size. That a larger one was left out there is said, or its silence would pass for a check.
{ const set = await L.PDFDocument.load(await makeSet(L, badSet())); set.context.register(set.context.stream(new Uint8Array(12.1e6))); const big = new File([await set.save()], 'Large set.pdf', { type: 'application/pdf' }), scale = () => app.setcheck.now.check.flags.some(f => f.kind === 'scale'), left = () => notes().filter(t => /^The scale was not/.test(t));
  choose([big]); await until(() => /^Large set\.pdf, checked|^Large set, checked|^1 PDF, checked/.test(lines()[0] || '')); same([scale(), left()], [false, ['The scale was not checked in Large set.pdf, as it is larger than 12 MB. Open that PDF and check it by itself.']], 'a large PDF: what was not checked in it is said');
  choose([new File([await makeSet(L, badSet())], 'Small set.pdf', { type: 'application/pdf' })]); await until(() => app.setcheck.now.files && app.setcheck.now.files[0].name === 'Small set.pdf' && !!document.querySelector('.set-of')); same([scale(), left()], [true, []], 'a small one: the scale is checked, and nothing is said');
  await app.openBytes('Large set.pdf', new Uint8Array(await big.arrayBuffer())); app.setcheck.open(); if (find('Check this drawing, Large set.pdf')) press('Check this drawing, Large set.pdf'); await until(() => app.setcheck.now.doc === app.doc.id && !!document.querySelector('.set-of')); same([scale(), left()], [true, []], 'the large one opened and checked by itself: there it is'); app.ui.closeSheet(); await app.whenFree(); }

// ---- a folder: twelve PDFs gone through one by one, with a drawing in hand ---------------------------------------------------------------
await wipe(); await app.openBytes('In hand.pdf', await makeSet(L, goodSet().slice(0, 1)));
app.setTool('rect'); T.drag(400, 400, 900, 800); app.setTool('select'); app.select(null); await T.wait(60);
const hand1 = app.doc.id, steps = app.undoStack.length;
const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Issue C', { create: true });
const save = async (d, name, bytes) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(bytes); await w.close(); };
const twelve = [...goodSet().slice(1), ...['E302', 'E303', 'E304'].map((number, i) => ({ ...goodSet()[9], number, title: `SECTION ${i + 1}` }))].map((s, i) => ({ ...s, rev: 'BBBAAADDDEEE'[i] })), old = await dir.getDirectoryHandle('Superseded', { create: true });
for (const x of twelve) await save(dir, `${x.number}[C].pdf`, await makeSet(L, [x]));
await save(old, 'E101[A].pdf', await makeSet(L, [{ ...twelve[0], rev: 'A' }])); await save(dir, 'Notes.txt', new Uint8Array([65]));
const folder = window.showDirectoryPicker; window.showDirectoryPicker = async () => dir;
if (folder) {
  app.setcheck.open(); await T.wait(60); press('Choose a folder'); await until(() => /^Issue C, checked/.test(lines()[0] || ''));
  ok(/ in 12 sheets$/.test(sum()) && notes().includes('Folders that were not looked into: Superseded.'), `a folder: ${sum()}, ${notes().join(' | ')}`);
  const list1 = app.setcheck.now.check.flags.filter(f => f.kind === 'name-rev');
  same([list1.length, new Set(list1.flatMap(f => f.sheets)).size], [4, 12], 'four findings, one for each of the revisions, with all twelve sheets');
  let most = 0;
  all('.set-to', finding('E101, E102 and E103: revision B in the title block'))[0].click(); await until(() => app.doc.name === 'E101[C].pdf' && !$('setbar').hidden);
  await T.wait(400); await shot(`${tag}-folder`);
  const seen = new Set([app.doc.name]);
  for (let k = 0; k < 40 && seen.size < 12; k++) { const said = words($('setbar')), other = all('button', $('setbar')).find(b => /^Next sheet \([23] of 3\)$/.test(words(b))); if (other) other.click(); else press('Next', $('setbar')); await until(() => words($('setbar')) !== said && !$('setbar').hidden && !app.opening()); await app.whenFree(); seen.add(app.doc.name); most = Math.max(most, app.tabs.list.length); }
  ok(seen.size === 12 && most === 2, `all twelve were in view, one after the other in one tab beside the drawing in hand (${seen.size}, ${most} tabs)`);
  press('Back to the list', $('setbar')); await T.wait(60); app.ui.closeSheet(); await until(() => app.doc.id === hand1); await app.whenFree(); await T.wait(300);
  same([app.tabs.list.length, (await store.listDocs()).map(d => d.name), app.doc.id === hand1, app.markups.length, app.undoStack.length], [1, ['In hand.pdf'], true, 1, steps], 'closed: one tab, nothing of them in Files, the drawing in hand is back with its undo');
  app.undo(); ok(app.markups.length === 0, 'which works'); app.redo();
  // One of them in which something is drawn is an ordinary drawing.
  app.setcheck.open(); await T.wait(60); all('.set-to', finding('E101, E102 and E103: revision B'))[1].click(); await until(() => app.doc.name === 'E102[C].pdf' && !$('setbar').hidden); await T.wait(300);
  app.setTool('rect'); const b = app.viewer.size; T.drag(b.w * .4, b.h * .4, b.w * .5, b.h * .5); app.setTool('select'); app.select(null); await T.wait(60); const drew = app.markups.length;
  press('Back to the list', $('setbar')); await T.wait(60); app.ui.closeSheet(); await app.whenFree(); await T.wait(400);
  ok(drew === 1 && (await store.listDocs()).some(d => d.name === 'E102[C].pdf') && app.tabs.list.some(t => t.name === 'E102[C].pdf'), 'one that was drawn in stays');
}
window.showDirectoryPicker = folder; await (await navigator.storage.getDirectory()).removeEntry('Issue C', { recursive: true });

// ---- called off half way ----------------------------------------------------------------------------------------------------------------------
app.setcheck.open(); await T.wait(60); const was = lines();
choose(files); await until(() => at('.setcheck .work-text')); press('Stop', box()); await until(() => document.querySelector('.set-of'));
same(lines(), was, 'stopped: the last result is back');
choose(files); await until(() => at('.setcheck .work-text')); app.ui.closeSheet(); await until(() => !app.work.on); await T.wait(60);
ok(!box(), 'closed while it reads: it stops, and the box does not come back'); app.setcheck.open(); await T.wait(60); same(lines(), was, 'and the last result is still there');
app.ui.closeSheet(); await app.whenFree();

// ---- its drawing was removed since -----------------------------------------------------------------------------------------------------------------
await wipe(); await app.openBytes('Removed.pdf', await makeSet(L, badSet())); app.setcheck.open(); if (find('Check this drawing, Removed.pdf')) press('Check this drawing, Removed.pdf'); await until(() => /^Removed, checked/.test(lines()[0] || '')); await wipe();
app.setcheck.open(); await until(() => !!document.querySelector('.set-of')); all('.set-to')[0].click(); await until(() => /no longer/.test(words($('toast'))) && !$('toast').hidden, 4000); await app.whenFree(); await T.wait(60);
same([words($('toast')), words($('sheet')), $('setbar').hidden], ['Removed is no longer on this device', '', true], 'its drawing was removed: said once, in a few words');

// ---- the bar beside a panel, and after another reading ------------------------------------------------------------------------------------------
await wipe(); await app.openBytes('Once more.pdf', await makeSet(L, badSet())); app.setcheck.open(); if (find('Check this drawing, Once more.pdf')) press('Check this drawing, Once more.pdf'); await until(() => /^Once more, checked/.test(lines()[0] || ''));
all('.set-to', finding('E203 is there twice'))[0].click(); await until(() => !$('setbar').hidden && $('sheet').hidden);
{ let end; const boxOf = id => $(id).getBoundingClientRect(), clear = (a, b) => a.width > 0 && b.width > 0 && (a.bottom <= b.top || b.bottom <= a.top); app.ui.toast('Saved in Files');
  ok(clear(boxOf('toast'), boxOf('setbar')), 'a message stands above the bar'); app.work.run('Making the file', async j => { j.say('Making the file', 1, 2); await new Promise(r => { end = r; }); }).catch(() => {});
  await until(() => $('workbar') && !$('workbar').hidden); await T.wait(450); ok(clear(boxOf('workbar'), boxOf('setbar')), `so does the strip of what takes long (${Math.round(boxOf('workbar').bottom)}, ${Math.round(boxOf('setbar').top)})`); await shot(`${tag}-work`); end(); await until(() => !app.work.on);
  // Two issues are laid over each other, or what was brought over is gone through, while the bar is there: those bars stand in the same corner.
  await app.compare.begin(new File([await makeSet(L, goodSet())], 'Before.pdf', { type: 'application/pdf' })); await T.wait(300);
  ok(clear(boxOf('comparebar'), boxOf('setbar')) && clear(boxOf('toast'), boxOf('setbar')), `comparing: its bar has its own place (${Math.round(boxOf('comparebar').top)}, ${Math.round(boxOf('setbar').bottom)})`); await shot(`${tag}-compare`); app.compare.stop();
  const low = boxOf('setbar').bottom, stage = app.el.stage; stage.style.setProperty('--carrybar', '70px'); stage.classList.add('checking'); await T.wait(40); ok(low - boxOf('setbar').bottom === 78, 'and so has the one for markups brought over'); stage.classList.remove('checking'); stage.style.removeProperty('--carrybar'); }
if (pc) { app.ui.togglePanel('sheets'); await T.wait(60); const said = words($('setbar')); press('Next', $('setbar')); await until(() => words($('setbar')) !== said); ok(app.ui.panel === 'sheets', `the panel Sheets stays open when the bar goes on to the next finding (${app.ui.panel})`); app.ui.closeSheet(); }
press('Back to the list', $('setbar')); await T.wait(40); const before = app.setcheck.now; press('Read again'); await until(() => app.setcheck.now !== before && !!document.querySelector('.set-of')); app.ui.closeSheet(); await T.wait(40);
ok(app.setcheck.now !== before && $('setbar').hidden, 'read again: the bar does not go on about the reading before');
// Forty other sets are kept, and the number of this job is only digits: such names always stand first in an object.
app.prefs.setFine = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`JOB${i}`, ['x']])); app.setcheck.open(); await T.wait(40); const many = parseInt(sum(), 10);
press('Mark as fine: E103 is not in the set'); await T.wait(40);
same([parseInt(sum(), 10), Object.keys(app.prefs.setFine).length, 'JOB0' in app.prefs.setFine], [many - 1, 40, false], 'marked as fine with forty other sets kept: the oldest of them goes, not this one'); delete app.prefs.setFine;
// The rules break off, here over a preference that was damaged: said, and the box is not left with a bar that never ends.
const loud = console.error, was2 = app.setcheck.now; let cried = 0; console.error = () => { cried++; };
app.prefs.setBlocks = [null]; press('Read again'); await until(() => document.querySelector('.set-problem'), 6000); console.error = loud;
same([at('.set-problem'), !!document.querySelector('.setcheck .work'), cried, app.setcheck.now === was2], ['The sheets could not be read.', false, 1, true], 'the rules break off: it is said, and the result from before stays'); delete app.prefs.setBlocks; app.ui.closeSheet(); await app.whenFree();

// ---- a PDF that was plotted anew since it was checked -------------------------------------------------------------------------------------------------
await wipe(); await app.openBytes('In hand.pdf', await makeSet(L, goodSet().slice(0, 1)));
{ const bytes = {}, five = goodSet().slice(1, 6); five[2] = { ...five[2], title: five[1].title }; for (const x of five) bytes[`${x.number}.pdf`] = await makeSet(L, [x]);
  const both = five.slice(1, 3).map(x => `${x.number}.pdf`), toast = () => ($('toast').hidden ? '' : words($('toast')));
  app.setcheck.read(Object.keys(bytes).map(name => ({ name, getFile: async () => new File([bytes[name]], name, { type: 'application/pdf' }) })), 'Issue D'); await until(() => /^Issue D, checked/.test(lines()[0] || ''));
  const f = all('.set-flags li').find(li => /have the same title/.test(words(li))); bytes[both[1]] = await makeSet(L, [goodSet()[3]]);
  all('.set-to', f)[0].click(); await until(() => !$('setbar').hidden && app.doc.name === both[0]); await T.wait(60); ok(!/has changed/.test(toast()), 'the PDF as it was read: nothing is said');
  press('Next sheet (2 of 2)', $('setbar')); await until(() => app.doc.name === both[1] && /has changed/.test(toast())); same(toast(), `${both[1]} has changed since it was checkedRead again`, 'plotted anew since: said, with the way to read it again'); await shot(`${tag}-changed`);
  find('Read again', $('toast')).click(); await until(() => box() && document.querySelector('.set-of') && !box().querySelector('.work')); same(sum(), 'Nothing found in 5 sheets', 'and then it is right'); app.ui.closeSheet(); await app.whenFree(); }
// Three PDFs that are there and cannot be read: CAD is writing one at the moment, one is damaged, one has a password, which nobody is asked for in the middle of a
// folder. None is missing, and it is not the same trouble with all of them.
{ const locked = async bytes => { const pdf = await L.PDFDocument.load(bytes); pdf.encrypt({ userPassword: 'sample', ownerPassword: 'owner-example', permissions: {} }); return pdf.save(); };
  const five = goodSet().slice(0, 6), files = await pdfs(five.map(x => ({ name: `${x.number}[C].pdf`, sheets: [{ ...x, list: x.list && x.list.slice(0, 6) }] })));
  const as = { 'E103[C].pdf': async f => { const e = new File([f], f.name); e.arrayBuffer = async () => { throw new DOMException('no', 'NotReadableError'); }; return e; }, 'E104[C].pdf': async f => new File([(await f.arrayBuffer()).slice(0, 500)], f.name), 'E201[C].pdf': async f => new File([await locked(await f.arrayBuffer())], f.name) }, prompt = window.prompt; let asked = 0; window.prompt = () => { asked++; return 'sample'; };
  app.setcheck.read(files.map(f => ({ name: f.name, getFile: async () => (as[f.name] ? as[f.name](f) : f) })), 'Issue F'); await until(() => /^Issue F, checked/.test(lines()[0] || ''));
  same([sum(), all('.set-what b').map(words), / 3 PDFs could not be read\.$/.test(lines()[2]), asked], ['Nothing found, but not everything could be read', [], true, 0], 'three that cannot be read are not called missing, and no password is asked for');
  same(notes().filter(t => /could not be/i.test(t)), ['Could not be read: E104[C].pdf and E201[C].pdf. They may be damaged or need a password.', 'Could not be read just now: E103[C].pdf. Another program may be writing it, or it has changed since it was chosen.'], 'and why is said of each'); await shot(`${tag}-busy`);
  app.setcheck.read([{ name: 'E103[C].pdf', getFile: () => as['E103[C].pdf'](files[3]) }], 'Issue G'); await until(() => at('.set-problem')); same(at('.set-problem'), 'This PDF could not be read just now. Another program may be writing it, or it has changed since it was chosen.', 'the same for one alone'); app.ui.closeSheet(); await app.whenFree();
  // A whole set with a password, open: it was given once, and is not asked for again.
  await app.openBytes('Locked.pdf', await locked(await makeSet(L, badSet()))); app.setcheck.open(); if (find('Check the open drawing')) press('Check the open drawing'); else if (find('Check this drawing, Locked.pdf')) press('Check this drawing, Locked.pdf');
  await until(() => /^Locked, checked/.test(lines()[0] || '')); same([sum(), asked], [FIRST, 1], 'an open drawing with a password'); window.prompt = prompt; app.ui.closeSheet(); await app.whenFree(); }
// Two pages are taken out while the open drawing is read, as with Undo: what was read is not the drawing any more, and it is not taken for it. Once the new pages
// are there before the last sheet is read, once only when the reading is over.
for (const late of [false, true]) {
  await app.openBytes(`While reading ${late}.pdf`, await makeSet(L, goodSet())); const whole = app.doc.pdf, get = whole.getPage.bind(whole), name = app.doc.name, less = await makeSet(L, goodSet().slice(0, 8)); let coming = null;
  whole.getPage = async i => { if (i === 10 && !coming && app.work.on) { coming = app.replaceBytes(less, [], 0); while (!late && app.doc.pdf === whole) await T.wait(1); } return get(i); };
  app.setcheck.open(); if (find('Check the open drawing')) press('Check the open drawing'); else if (find(`Check this drawing, ${name}`)) press(`Check this drawing, ${name}`);
  await until(() => coming && !app.work.on && (late || document.querySelector('.set-of'))); await coming; await app.whenFree(); if (late) { app.setcheck.open(); await until(() => / 8 numbers/.test(lines()[2] || ''), 5000); }
  same([app.doc.pageCount, (app.setcheck.now.rows || []).length, / 8 numbers/.test(lines()[2] || '')], [8, 8, true], `pages taken out while it reads, ${late ? 'gone as it ends: the next look reads again' : 'it begins anew'}`); app.ui.closeSheet(); await app.whenFree(); }
// ---- mended outside, and read again ---------------------------------------------------------------------------------------------------------------
// PDFs of a folder that were plotted anew, that came or went since, PDFs that were chosen one by one, and the open drawing itself.
await wipe(); await app.openBytes('In hand.pdf', await makeSet(L, goodSet().slice(0, 1)));
{ const top = await (await navigator.storage.getDirectory()).getDirectoryHandle('Issue E', { create: true }), was = [window.showDirectoryPicker, window.showOpenFilePicker], put = async x => save(top, `${x.number}[C].pdf`, await makeSet(L, [x]));
  const again = async (label = 'Read again') => { const before = app.setcheck.now; press(label); await until(() => app.setcheck.now !== before && !!document.querySelector('.set-of') && !box().querySelector('.work')); }, texts = () => all('.set-what b').map(words);
  window.showDirectoryPicker = async () => top;
  const good = goodSet(), late = good.slice(0, 8); late[3] = { ...late[3], rev: 'B', table: late[3].table.slice(0, 2) }; for (const x of late) await put(x);
  app.setcheck.open(); await T.wait(60); press('Choose a folder'); await until(() => /^Issue E, checked/.test(lines()[0] || ''));
  ok(texts().some(t => t === 'E204 and E301 are not in the set') && texts().some(t => /^E103: revision B/.test(t)), `a folder with one sheet left behind and two that are missing: ${texts().join(' | ')}`);
  await put(good[3]); await put(good[8]); await put(good[9]); await again();
  same(lines().slice(1, 3), ['Nothing found in 10 sheets', 'Read: 10 numbers, 10 titles, 10 revisions, 10 dates.'], 'plotted anew, and the two put beside it: the folder is looked through again');
  await top.removeEntry('E301[C].pdf'); await again(); same(texts(), ['E301 is not in the set'], 'one taken out: not there any more');
  // The same PDFs chosen one by one. With what the browser gives here they can be read again as they are now.
  const chosen = []; for (const x of good.slice(0, 9)) chosen.push(await top.getFileHandle(`${x.number}[C].pdf`)); await put(late[3]);
  window.showOpenFilePicker = async () => chosen; press('Choose other PDFs'); await until(() => /^9 PDFs, checked/.test(lines()[0] || ''));
  ok(texts().some(t => /^E103: revision B/.test(t)), `chosen one by one: ${texts().join(' | ')}`);
  await put(good[3]); await again(); same(texts(), ['E301 is not in the set'], 'plotted anew: read as it is now');
  await top.removeEntry('E204[C].pdf'); await again();
  ok(/ 1 PDF is no longer there\.$/.test(lines()[2]) && notes().includes('No longer there: E204[C].pdf. If it has another name now, choose the PDFs once more.') && !notes().some(t => /damaged/.test(t)), `one of them renamed or gone: that is said, and not that it is damaged: ${lines()[2]} ${notes().join(' | ')}`); await shot(`${tag}-gone`); sound('one is gone');
  [window.showDirectoryPicker, window.showOpenFilePicker] = was; }
// Without that, as on the iPad, a chosen PDF stays what it was when it was chosen. To read "again" would be to read the old one, or on a PC nothing at all.
choose(await pdfs(twinFiles().slice(0, 4))); await until(() => /^4 PDFs/.test(lines()[0] || ''));
{ const row = all('.set-do button').map(words), was = window.showOpenFilePicker; let asked = 0; window.showOpenFilePicker = async () => { asked++; return []; };
  ok(row.includes('Choose them again') && !row.includes('Read again') && !row.includes('Choose other PDFs'), `it asks for them once more: ${row}`); press('Choose them again'); await T.wait(60); ok(asked === 1 && !!at('.set-of'), 'and nothing is lost where none is chosen'); window.showOpenFilePicker = was; }
app.setcheck.read(twinFiles().slice(0, 4).map((f, i) => ({ name: f.name, getFile: async () => { const file = new File([await makeSet(L, f.sheets)], f.name); if (app.setcheck.now && app.setcheck.now.source === 'Mine') file.arrayBuffer = async () => { throw new DOMException('no', 'NotReadableError'); }; return file; } })), 'Mine'); await until(() => /^Mine, checked/.test(lines()[0] || ''));
all('.set-list button, .set-table tbody tr')[1].click(); await until(() => !$('toast').hidden && /changed/.test(words($('toast'))), 4000);
same(words($('toast')), `${twinFiles()[1].name} has changed since it was checkedRead again`, 'a PDF that the browser no longer gives, as it was written anew: said so'); app.ui.closeSheet(); await app.whenFree();
// The open drawing: what is in view is the one from before, however often it is read.
{ const top = await (await navigator.storage.getDirectory()).getDirectoryHandle('Issue E', { create: true }), bad = goodSet().filter(x => x.number !== 'E103'); await save(top, 'Whole set.pdf', await makeSet(L, bad));
  const handle = await top.getFileHandle('Whole set.pdf'); await app.files.openHandle(handle); app.setcheck.open(); if (find('Check this drawing, Whole set.pdf')) press('Check this drawing, Whole set.pdf'); await until(() => /^Whole set, checked/.test(lines()[0] || ''));
  ok(finding('E103 is not in the set') && !find('Open the new one'), 'the open drawing, as its file is');
  press('Mark as fine: E103 is not in the set'); await T.wait(40); same(sum(), 'Nothing else found in 9 sheets, 1 thing is marked as fine', 'all there is marked as fine: it was found all the same'); await shot(`${tag}-fine`); document.querySelector('.set-fine summary').click(); press('Look at it again: E103 is not in the set');
  await T.wait(20); await save(top, 'Whole set.pdf', await makeSet(L, goodSet())); const before = app.setcheck.now; press('Read again'); await until(() => app.setcheck.now !== before && !!document.querySelector('.set-of') && !box().querySelector('.work'));
  same([lines()[1], !!finding('E103 is not in the set')], ['Whole set.pdf has changed since it was opened here. This is still the one from before.', true], 'its file was plotted anew: it says that it is not that one'); await shot(`${tag}-newer`); sound('plotted anew');
  press('Open the new one'); await until(() => (lines()[1] || '').startsWith('Nothing found'), 8000); same(lines().slice(0, 2).map(t => t.replace(/ today at.*/, '')), ['Whole set, checked', 'Nothing found in 10 sheets'], 'the new one is opened and read'); app.ui.closeSheet(); await app.whenFree(); }
await (await navigator.storage.getDirectory()).removeEntry('Issue E', { recursive: true });
for (const k of ['setFine', 'setBlocks']) delete app.prefs[k]; app.savePrefs();
return { errors: window.__errs };
