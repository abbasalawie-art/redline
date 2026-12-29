// What goes out and comes in with the new things of 0.8 on a drawing: the site report and its Excel list, the PDF, copies, pages that are moved and
// taken out, a new revision, a newer copy of the same drawing, and a backup. The things themselves are put there as SPEC 9 has them: what makes
// them has scripts of its own. Every drawing, name, firm and site in here is invented.
//   node tests/drive.mjs tests/features/shared-files.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), { newId } = await import('/js/tools.js'), { unzip } = await import('/js/office.js'), { exportPdf, importPdf, loadDoc } = await import('/js/pdf-export.js'), { dayOf, addDays, dayText } = await import('/js/days.js');
const $ = id => document.getElementById(id), L = app.PDFLib, N = L.PDFName.of, S = s => L.PDFHexString.fromText(s), { pc, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `files-${app.look.name}${pc && innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(60); };
const button = (words, at = $('sheet')) => [...at.querySelectorAll('button')].find(b => b.getClientRects().length && (b.textContent.trim() === words || b.getAttribute('aria-label') === words || (b.querySelector('b') || {}).textContent === words));
const press = async e => { if (!e) throw new Error('nothing there to press'); e.scrollIntoView({ block: 'nearest' }); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(60); };
const sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' ').trim());
const part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (app.editing) app.commitEdit(); app.carry.stop(); if (app.ui.boxOpen()) app.ui.closeSheet({ soft: true }); app.menu.close(); $('toast').hidden = true; } };
const same = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b) ? what : `${what}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`.slice(0, 900));
let file = null; app.ui.deliver = async (bytes, name, mime, note) => { file = { bytes: bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes), name, mime, note }; };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); app.ui.closeSheet({ soft: true }); };
const open = async (name, bytes, how) => { await app.openBytes(name, bytes, how); await until(() => app.doc && app.doc.name === name); await ready(); };
/** Sheets E101, E102, ... with a few words on each. `turn`: the page tree turns every page that does not say otherwise; `crop`: and cuts it down. */
async function drawing({ pages = 3, turn = 0, crop = null, rev = 'A', word = 'POWER' } = {}) {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const p = d.addPage([1190, 842]); p.drawText(`LEVEL ${i + 1} ${word}`, { x: 60, y: 780, size: 26, font: f }); p.drawText(`E10${i + 1}`, { x: 1080, y: 30, size: 22, font: f }); p.drawText(`REVISION ${rev}`, { x: 960, y: 30, size: 9, font: f });
    for (let k = 0; k < 12; k++) p.drawText(`ROOM ${i + 1}.${k + 1}`, { x: 120 + (k % 4) * 240, y: 640 - (k >> 2) * 180, size: 11, font: f });
  }
  if (turn) d.catalog.Pages().set(N('Rotate'), L.PDFNumber.of(turn));
  if (crop) d.catalog.Pages().set(N('CropBox'), d.context.obj(crop));
  return new Uint8Array(await d.save());
}
const base = { k: 1, opacity: 1, width: 2, color: '#e11d2a' }, today = dayOf(), said = (by, text, at = '2026-12-20T01:00:00.000Z') => ({ id: newId(), by, at, text });
const box = (x, page = 0, more = {}) => ({ ...base, id: newId(), page, type: 'rect', rect: { x, y: 150, w: 80, h: 50 }, ...more }), pin = (n, page = 0, more = {}) => ({ ...base, id: newId(), page, type: 'pin', n, p: { x: 100 + n * 60, y: 420 }, note: `Outlet ${n}`, ...more });
const count = (page, n, open, missed = [], more = {}) => ({ ...base, id: newId(), page, type: 'count', label: 'D1', size: 12, pts: Array.from({ length: n }, (_, i) => [140 + i * 30, 300]), ...(open === null ? null : { alike: { by: 'redline', code: 'D1', written: 26, n, open: Array.from({ length: open }, (_, i) => ({ x: 700 + i * 20, y: 300, kind: 'maybe', page })), missed, at: '2026-12-24T01:00:00.000Z' } }), ...more });
const SAYS = 'AS-BUILT\nExample Engineers\nM. Tester 24 Dec 2026';
async function stampOn(page) { const id = 'rTESTSTAMP'; await app.assets.put({ id, kind: 'vec', w: 160, h: 70, items: [{ d: [['M', 1, 1], ['L', 159, 1], ['L', 159, 69], ['L', 1, 69], ['Z']], stroke: '#1d4ed8', fill: '#ffffff', w: 1.8 }, { t: 'text', s: 'AS-BUILT', x: 80, y: 40, size: 20, color: '#1d4ed8', bold: true }] }); return { ...base, id: newId(), page, type: 'stamp', sym: id, name: 'AS-BUILT', says: SAYS, tint: null, rot: 0, rect: { x: 800, y: 500, w: 160, h: 70 }, rs: { title: 'AS-BUILT', color: '#1d4ed8', firm: 'Example Engineers', name: 'M. Tester', date: '2026-12-24', job: 'EX-1', rev: 'C', note: '', sign: null, set: 'SETID' } }; }
const put = async (...list) => { app.markups.push(...list); app.changed(); await T.wait(60); };
/** Redline's own annotations in a PDF, by the id of the markup: what stands in them, and its own record. */
async function written(bytes) { const d = await L.PDFDocument.load(bytes), out = new Map(); for (const [i, p] of d.getPages().entries()) { const a = p.node.Annots(); for (let k = 0; a && k < a.size(); k++) { const x = a.lookup(k, L.PDFDict), t = key => { const v = x.lookup(N(key)); return v && v.decodeText ? v.decodeText() : ''; }; if (x.has(N('RedlineData'))) { const m = JSON.parse(t('RedlineData')).m; out.set(m.id, { m, page: i, subj: t('Subj'), says: t('Contents'), by: t('T') }); } } } return out; }
async function report(kind) {
  file = null; app.report.build(kind); await until(() => file); app.ui.closeSheet({ soft: true }); let t = ''; const dec = b => new TextDecoder().decode(b);
  if (kind === 'docx') t = dec(unzip(file.bytes).get('word/document.xml')).replace(/<\/w:p>/g, ' ¶ ').replace(/<[^>]+>/g, '');
  else if (kind === 'pdf') { const d = await app.loadPdfjs(file.bytes); for (let i = 1; i <= d.numPages; i++) t += ` ${(await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' ')}`; app.closePdf(d); }
  else { const all = unzip(file.bytes), names = [...dec(all.get('xl/workbook.xml')).matchAll(/<sheet name="([^"]+)"/g)].map(x => x[1]); return Object.fromEntries(names.map((n, i) => [n, [...dec(all.get(`xl/worksheets/sheet${i + 1}.xml`)).matchAll(/<row.*?<\/row>/gs)].map(r => { const row = []; for (const c of r[0].matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>(.*?)<\/c>)/gs)) row[c[1].charCodeAt(0) - 65] = (c[2] || '').replace(/<[^>]+>/g, ''); return Array.from(row, v => v || ''); })])); }
  return t.replace(/\s+/g, ' ');
}

app.prefs.author = ''; app.prefs.report.company = '';
await T.fresh('/tests/test-2page.pdf'); await ready(); app.prefs.tabClosed = true; app.me.set({ name: 'M. Tester', firm: 'Example Engineers' });

// ---- the report -----------------------------------------------------------------------------------------------
await part('the report without any of it is as it was', async () => {
  await open('Plain.pdf', await drawing()); await put(box(200), pin(1), count(0, 5, null));
  const doc = await report('docx'), x = await report('xlsx');
  ok(!/Comments and replies|By trade|Trade|with replies|to answer|Found by Redline/.test(doc) && /Counted on the drawing/.test(doc), 'no new heading, column or word');
  same(Object.keys(x), ['Pins', 'Counts', 'Measurements', 'Notes', 'All markups', 'Details'], 'the same sheets in Excel'); ok(!x.Pins[0].some(h => /Trade|Due|late/.test(h)), `and the same columns (${x.Pins[0]})`);
});
let NOTED = null;
await part('the report: answers, trades, what Redline counted', async () => {
  await open('Everything.pdf', await drawing()); app.job.set({ number: 'EX-1', address: '1 Sample Street, Sampletown', rev: 'C' });
  const talked = box(200, 0, { talk: [said('A. Colleague', 'Why so low here?'), said('M. Tester', 'It is lifted to 1100', '2026-12-21T01:00:00.000Z')] }), waits = box(400, 1, { talk: [said('A. Colleague', 'Which board?')] });
  NOTED = { talked, waits, stamp: await stampOn(1), pins: [pin(1, 0, { trade: 'Electrical', due: addDays(today, -6) }), pin(2, 0, { trade: 'Electrical', due: addDays(today, 7), talk: [said('B. Builder', 'Done on Monday')] }), pin(3, 1, { trade: 'Fire', status: 'fixed', statusAt: Date.now() }), pin(4, 1)], counts: [count(0, 24, 3, ['E103 (a scan)']), count(1, 6, 0)] };
  await put(talked, waits, NOTED.stamp, ...NOTED.pins, ...NOTED.counts);
  for (const kind of ['docx', 'pdf']) {
    const t = await report(kind);
    ok(/Comments and replies/.test(t) && /A\. Colleague.{0,40}Why so low here\?.*M\. Tester.{0,40}It is lifted to 1100/.test(t) && /Which board\?/.test(t) && /To answer/.test(t), `${kind}: what was said, who said it, and what is still to be answered`);
    ok(/2 comments with replies/.test(t) && /1 still to answer|2 still to answer/.test(t), `${kind}: the line at the top says how many`);
    ok(/Electrical, due|Electrical/.test(t) && /6 days late/.test(t), `${kind}: whose pin it is, and that it is late`);
    ok(/D1[ ¶]+Found by Redline, 3 not checked, not searched: E103 \(a scan\)[ ¶]+30/.test(t), `${kind}: how the lights were counted, and what is open`);
    ok(!/AS-BUILT.{0,30}Symbols placed/.test(t), `${kind}: a review stamp is no symbol`);
  }
  const x = await report('xlsx');
  same(Object.keys(x), ['Pins', 'Counts', 'Measurements', 'Notes', 'Comments', 'All markups', 'Details'], 'Excel has a sheet more: Comments');
  const cell = (row, col) => x.Pins[row][x.Pins[0].indexOf(col)]; ok(cell(1, 'Trade') === 'Electrical' && Number(cell(1, 'Due')) > 40000 && Number(cell(1, 'Days late')) === 6 && !cell(4, 'Trade'), `the pins have trade, a real date and days late (${x.Pins[1]})`);
  ok(x.Comments.length === 4 && x.Comments.some(r => r.some(c => /Done on Monday/.test(c)) && r.some(c => /^Pin 2/.test(c))), `every comment has a line with all that was said to it, pins too (${x.Comments.map(r => r.join('/')).join(' | ').slice(0, 400)})`);
  ok(x.Counts.some(r => /Found by Redline, 3 not checked/.test(r.join(' '))) && !x.Counts.some(r => /AS-BUILT/.test(r.join(' '))), 'the counts say how, and leave the stamp out');
  ok(!app.legend.rowsFor('page', 1).some(r => /AS-BUILT/.test(r.label)), 'nor is it in the legend');
});

// ---- the PDF --------------------------------------------------------------------------------------------------
await part('the way on from the list of markups', async () => {
  const had = app.replies.ready; app.replies.ready = true; app.report.open(); await T.wait(80); app.replies.ready = had; const line = $('sheet').querySelector('.rp-next'), [say, next] = line ? [...line.children].map(e => e.getBoundingClientRect()) : [];
  ok(line && next.left - say.right >= 8 && Math.abs((say.top + say.bottom) / 2 - (next.top + next.bottom) / 2) < 2, `"${line && line.innerText.replace(/\s+/g, ' ')}" are two things, side by side (${line && Math.round(next.left - say.right)})`); await shot(`${tag}-next`);
});
await part('the PDF', async () => {
  const got = await written(await app.buildPdf()), [a, b] = NOTED.counts.map(m => got.get(m.id));
  ok(a.says === 'D1: 24. Found by Redline, 3 not checked, E103 not searched.', `a count with something open says so to whoever opens it in Revu (${a.says})`); ok(/^D1\s6$/.test(b.says) , `one with nothing open says what it always did (${JSON.stringify(b.says)})`);
  ok(got.get(NOTED.stamp.id).says === SAYS && got.get(NOTED.stamp.id).subj === 'AS-BUILT', 'a review stamp: its title is the subject, and all its words are in the comment');
  ok([...got.values()].every(x => !('talk' in x.m)) && !JSON.stringify([...got.values()]).includes('Why so low'), 'what was said is not in Redline\'s own record: that would be a second copy of it');
  ok(got.get(NOTED.pins[0].id).m.trade === 'Electrical' && !!got.get(NOTED.counts[0].id).m.alike, 'trade, date and what is open on a count are');
  const imp = await importPdf(L, await app.buildPdf()); ok(imp.markups.length === app.markups.length && imp.foreign.markups.length === 0, 'opened again every markup is Redline\'s own, nothing is taken for somebody else\'s');
  const m = imp.markups.find(x => x.id === NOTED.counts[0].id); ok(m && m.label === 'D1' && m.pts.length === 24 && !m.says, 'and the count is the same count');
});
await part('a photo stands upright and whole, whatever the drawing does with its pages', async () => {
  const c = document.createElement('canvas'); c.width = 80; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#16a34a'; x.fillRect(0, 0, 80, 40); const png = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
  for (const [what, how] of [['turns them', { turn: 90 }], ['turns them round and cuts them down', { turn: 180, crop: [100, 100, 700, 500] }], ['does nothing', {}]]) {
    await wipe(); await open('Turned.pdf', await drawing(how)); await app.assets.put({ id: 'pTESTPHOTO', kind: 'img', mime: 'image/png', w: 80, h: 40, bytes: png, alpha: false }); await put(pin(1, 0, { photos: ['pTESTPHOTO'] }));
    const d = await L.PDFDocument.load(await app.buildPdf()), p = d.getPages().at(-1), b = p.getCropBox();
    ok(d.getPageCount() === 4 && p.getRotation().angle === 0 && Math.round(b.width) === 842 && Math.round(b.height) === 595, `a drawing that ${what}: ${p.getRotation().angle}°, ${Math.round(b.width)} x ${Math.round(b.height)}`);
    ok(d.getPages()[0].getRotation().angle === (how.turn || 0), 'its own pages stay as they were');
    const back = await importPdf(L, await app.buildPdf()); ok((await loadDoc(L, back.baseBytes)).getPageCount() === 3, 'and the page of the photo goes again when it is opened');
  }
});
await part('a flattened copy has no replies, and says so before', async () => {
  await wipe(); await open('Everything.pdf', await drawing()); await put(box(200)); app.ui.exportSheet(); await T.wait(80); const words = () => button('Flattened').innerText.replace(/\s+/g, ' ');
  ok(!/repl/.test(words()), `nothing about it without any (${words()})`); app.ui.closeSheet(); app.markups[0].talk = [said('A. Colleague', 'One')]; app.ui.exportSheet(); await T.wait(80); ok(/1 reply is not in a flattened copy\./.test(words()), 'one'); app.ui.closeSheet();
  app.markups[0].talk.push(said('M. Tester', 'Two'), said('A. Colleague', 'Three')); app.ui.exportSheet(); await T.wait(80); ok(/3 replies are not in a flattened copy\./.test(words()) && !/repl/.test(button('Editable markups').innerText.replace('reply to each', '')), 'three, under Flattened only'); await shot(`${tag}-export`);
});

// ---- copies and pages ----------------------------------------------------------------------------------------
await part('a copy is one\'s own', async () => {
  await wipe(); await open('Copies.pdf', await drawing()); app.me.set({ name: 'M. Tester' });
  const s = await stampOn(0); await put(box(200, 0, { by: 'A. Colleague', talk: [said('A. Colleague', 'Mind this')], review: { state: 'Accepted', by: 'A. Colleague', at: '2026-12-20T01:00:00.000Z' } }), s, count(0, 4, 2), pin(1, 0, { trade: 'Fire', due: addDays(today, 3), hist: [[1, 'fixed'], [2, 'open']], status: 'open', statusAt: 2 }));
  const n = app.markups.length; app.setTool('select'); app.setPicked ? app.setPicked(app.markups.map(m => m.id)) : app.pick && app.pick(app.markups.map(m => m.id)); if (app.picked().length !== n) { app.selectAll && app.selectAll(); }
  ok(app.picked().length === n, `all are picked (${app.picked().length})`); app.duplicateSelected(); await T.wait(60);
  const [r, st, c, p] = app.markups.slice(n); ok(app.markups.length === 2 * n && !r.by && !r.talk && !r.review && st.rs && !st.rs.set && s.rs.set === 'SETID' && !c.alike && p.trade === 'Fire' && !!p.due && !p.hist, `no name, no words of others, no status; a stamp by itself, a count without what was open, a pin with its trade (${Object.keys(p)})`);
});
const place = m => (m.alike ? m.alike.open.map(o => [Math.round(o.x), Math.round(o.y), o.page]) : null), lockedAt = () => (app.doc.lockedTalk || []).map(t => [t.ref, t.page, Math.round(t.rect.x), Math.round(t.rect.y), Math.round(t.rect.w)]);
await part('pages that are moved, turned and taken out', async () => {
  await wipe(); await open('Pages.pdf', await drawing()); await put(count(0, 4, 2), count(2, 4, 1), box(300, 1, { talk: [said('A. Colleague', 'Keep this')] }));
  const talkOn = page => ({ ref: `${page + 50}R`, page, rect: { x: 100, y: 200, w: 40, h: 20 }, kind: 'Rectangle', by: 'A. Colleague', made: '', text: 'Locked', notes: [{ ref: '9R', by: 'B. Builder', text: 'Yes' }] });
  app.doc.lockedTalk = [talkOn(0), talkOn(1), talkOn(2)]; await app.goPage(0); app.pagesTool.turn(1); await app.pagesTool.idle(); await ready();
  same(place(app.markups.find(m => m.page === 0)), [[542, 700, 0], [542, 720, 0]], 'turned: the open places turn with their sheet'); same(lockedAt(), [['50R', 0, 622, 100, 20], ['51R', 1, 100, 200, 40], ['52R', 2, 100, 200, 40]], 'so does what was said about locked markups, on that sheet only');
  app.pagesTool.toolsFor(0).find(r => r.title === 'Later').onclick(); await app.pagesTool.idle(); await ready(); same([app.markups.find(m => m.alike && m.alike.open.length === 2).alike.open[0].page, lockedAt().map(t => t.slice(0, 2))], [1, [['50R', 1], ['51R', 0], ['52R', 2]]], 'moved: both go along');
  let asked = ''; const real = window.confirm; window.confirm = q => { asked = q; return true; }; app.pagesTool.remove(0); await app.pagesTool.idle(); await ready(); window.confirm = real;
  ok(/^Delete (E102 \()?page 1\)? and its 1 markup, with what others replied to it\? This cannot be undone\.$/.test(asked), `the question says that replies go with it (${asked})`);
  same([app.doc.pageCount, app.markups.map(m => [m.page, m.alike.open[0].page]), lockedAt().map(t => t.slice(0, 2))], [2, [[0, 0], [1, 1]], [['50R', 0], ['52R', 1]]], 'taken out: the rest is where it belongs'); ok((await store.getDoc(app.doc.id)).lockedTalk.length === 2, 'and it is stored so');
});
await part('a sheet that is deleted takes words along that were not sent: the question says so', async () => {
  await wipe(); await open('Words.pdf', await drawing()); const [a, b, c, stays] = [box(100, 1, { talk: [said('A. Colleague', 'Why this')] }), box(300, 1), box(500, 0), box(700, 2)]; await put(a, b, c, stays);
  for (const [m, t] of [[a, 'So that it fits'], [b, 'Moved to the wall'], [c, 'Fifteen words that took a while'], [stays, 'Of another sheet']]) app.drafts.set(`reply:${m.id}`, t); await app.saveNow();
  const asked = [], real = window.confirm; let answer = false; window.confirm = q => { asked.push(q); return answer; }; app.pagesTool.remove(0); await app.pagesTool.idle(); await ready(); ok(app.doc.pageCount === 3 && app.drafts.list().length === 4, 'told not to: nothing is gone'); answer = true; app.pagesTool.remove(0); await app.pagesTool.idle(); await ready(); app.pagesTool.remove(0); await app.pagesTool.idle(); await ready(); window.confirm = real;
  ok(/ and its 1 markup, with 1 reply not finished\? This cannot be undone\.$/.test(asked[1]), `one (${asked[1]})`); ok(/ and its 2 markups, with what others replied to them and 2 replies not finished\? This cannot be undone\.$/.test(asked[2]), `beside what others said (${asked[2]})`);
  await app.saveNow(); same([app.drafts.list().map(d => d.text), Object.keys((await store.getDoc(app.doc.id)).drafts || {}).length], [['Of another sheet'], 1], 'what was on the sheets is gone with them, the rest is there');
});

await part('something said about a markup out of Revu does not make it another markup', async () => {
  await wipe(); await open('From Revu.pdf', new Uint8Array(await (await fetch('/tests/revu-like.pdf')).arrayBuffer())); const id = 'SQUAREFILLEDXXXX', m = () => app.getMarkup(id), ghosts = () => app.markups.filter(app.revu.isGhost).length, n = ghosts();
  ok(app.revu.isGhost(m()) && app.replies.count(m()) === 1, 'it came with one reply'); m().talk = [said('M. Tester', 'Agreed here too')]; app.changed(); await T.wait(60); ok(app.revu.isGhost(m()) && ghosts() === n && app.replies.count(m()) === 2, 'one more here: it is still drawn by the page, as Revu drew it');
  m().width = 5; app.changed(); await T.wait(40); ok(!app.revu.isGhost(m()) && app.revuPanel.canPutBack([m()]), 'thicker, it is changed'); app.revuPanel.putBack([m()]); await T.wait(60); ok(app.revu.isGhost(m()) && m().talk && m().talk.length === 1, 'put back it is as it was in the file, and what was said stays');
  await app.goPage(m().page); app.pagesTool.turn(1); await app.pagesTool.idle(); await ready(); ok(m() && m().talk && m().talk[0].text === 'Agreed here too' && app.revu.isGhost(m()), 'its page turned: read again from the file, with what was said'); ok(![...(await written(await app.buildPdf())).values()].some(x => 'talk' in x.m), 'saved, it is in no record of Redline\'s');
});

// ---- a new revision, a newer copy, a backup --------------------------------------------------------------------
await part('brought over to a new revision', async () => {
  await wipe(); const name = 'E101 rev A.pdf'; await open(name, await drawing()); app.job.set({ number: 'EX-1', address: '1 Sample Street, Sampletown', rev: 'A' }); app.me.set({ name: 'M. Tester' });
  await put(box(200, 0, { by: 'A. Colleague', talk: [said('A. Colleague', 'Mind this'), said('M. Tester', 'I do', '2026-12-21T01:00:00.000Z')] }), count(0, 4, 2, ['E103 (a scan)']), pin(1, 0, { trade: 'Fire', due: addDays(today, 3), hist: [[1, 'fixed'], [2, 'open']], status: 'open', statusAt: 2 }));
  app.doc.trades = { Fire: { last: { at: 5, pins: [[app.markups[2].id, 1]] } } }; const old = app.markups.map(m => JSON.parse(JSON.stringify(m))), was = app.doc;
  app.carry.bring('E101 rev B.pdf', await drawing({ rev: 'B' })); await until(() => button('Bring them over') || /Bring|bring/.test(sheet()) && !$('sheet').hidden); await T.wait(100);
  ok(!/repl/.test(sheet()), `nothing about replies that stay behind (${sheet().slice(0, 160)})`); await press([...$('sheet').querySelectorAll('button.primary')].find(b => b.getClientRects().length)); await until(() => app.doc && app.doc !== was && app.markups.length === 3 && $('busy').hidden, 15000); await ready();
  const [r, c, p] = ['rect', 'count', 'pin'].map(t => app.markups.find(m => m.type === t)); same(r && (r.talk || []).map(t => [t.by, t.at, t.text]), old[0].talk.map(t => [t.by, t.at, t.text]), 'every reply goes along under its own name and time'); ok(r.by === 'A. Colleague' && r.talk.every((t, i) => /^[A-Z]{16}$/.test(t.id) && t.id !== old[0].talk[i].id), 'as one of its own');
  same(c && [c.pts.length, c.alike && c.alike.open.map(o => [Math.round(o.x - c.pts[0][0]), Math.round(o.y - c.pts[0][1]), o.kind, o.page]), c.alike && c.alike.missed], [4, [[560, 0, 'maybe', 0], [580, 0, 'maybe', 0]], ['E103 (a scan)']], 'the count goes along with what is still open on it, and what was not searched'); ok(p.trade === 'Fire' && p.due === old[2].due && JSON.stringify(p.hist) === JSON.stringify(old[2].hist), 'the pin with trade, date and what it was before');
  same([app.doc.job.number, app.doc.job.rev || '', app.doc.trades.Fire.last.pins[0][0] === p.id], ['EX-1', '', true], 'the job without its revision, and the last list with the new pins'); app.carry.stop();
});
await part('a newer copy of the drawing takes the place of the one that is here', async () => {
  await wipe(); const bytes = await drawing({ word: 'LIGHTING' }), d = await L.PDFDocument.load(bytes); d.context.trailerInfo.ID = d.context.obj([L.PDFHexString.of('00112233445566778899aabbccddeeff'), L.PDFHexString.of('00112233445566778899aabbccddeeff')]); const first = new Uint8Array(await d.save()); await open('E201.pdf', first);
  app.job.set({ number: 'EX-2', address: '2 Sample Street' }); await put(pin(1, 0, { trade: 'Fire' }), box(300, 0)); app.doc.trades = { Fire: { last: { at: 50, pins: [[app.markups[0].id, 1]] } } }; app.job.setFirm('Fire', { firm: 'Example Fire', contact: 'B. Builder' });
  const out = await app.buildPdf(), id = app.doc.id, [thePin, theBox] = app.markups.map(m => m.id); app.drafts.set(`reply:${theBox}`, 'Not sent yet'); app.markSaved(); await app.saveNow();
  await open('E201.pdf', out, { modified: Date.now() + 1e6 }); ok(app.doc.id !== id && !(await store.getDoc(id)), 'the newer one is there in its place');
  same([app.doc.job.number, app.doc.job.address, app.doc.trades && app.doc.trades.Fire.last, app.job.firms().Fire, app.drafts.list().map(x => [x.id, x.text])], ['EX-2', '2 Sample Street', { at: 50, pins: [[thePin, 1]] }, { firm: 'Example Fire', contact: 'B. Builder' }, [[theBox, 'Not sent yet']]], 'job, last list, firms and the words not sent are still there');
  // Now one on which the markup is gone that the words were for.
  const here = app.doc.id, less = await (async () => { const all = app.markups; app.markups = all.filter(m => m.id !== theBox); const b = await app.buildPdf(); app.markups = all; return b; })(); app.markSaved(); await app.saveNow(); await app.openBytes('E201.pdf', less, { modified: Date.now() + 2e6 }); await until(() => app.doc.id !== here); await ready();
  ok(!!(await store.getDoc(here)) && Object.keys((await store.getDoc(here)).drafts || {}).length === 1 && /The older one stays as well: a reply on it was not finished/.test($('toast').innerText), `the markup is not on this one: the older one stays, with the words (${$('toast').innerText.replace(/\s+/g, ' ')})`);
});
await part('a newer copy of a file that gives its notes no names: words not sent stay with the markup they are for', async () => {
  // Two notes by two people without /NM. A program that writes its objects in another order gives each the number that the other had.
  const S2 = s => L.PDFHexString.fromText(s), file = async ({ turn = false, x = 200, rev = 'A' } = {}) => {
    const d = await L.PDFDocument.load(await drawing({ pages: 1, rev })), ctx = d.context, note = (by, words, x) => ctx.obj({ Type: 'Annot', Subtype: 'Square', Rect: [x, 400, x + 120, 470], C: [1, 0, 0], F: 4, T: S2(by), Contents: S2(words), M: L.PDFString.of('D:20261220100000Z') });
    const a = note('A. Colleague', 'Is this outlet at 300?', x), b = note('B. Builder', 'Bulkhead here', 700), [q, r] = turn ? [b, a].map(o => ctx.register(o)) : [a, b].map(o => ctx.register(o)); d.getPage(0).node.set(N('Annots'), ctx.obj(turn ? [r, q] : [q, r]));
    const id = L.PDFHexString.of('00112233445566778899aabbccddee01'); ctx.trailerInfo.ID = ctx.obj([id, id]); return new Uint8Array(await d.save());
  };
  await wipe(); await open('E203.pdf', await file(), { modified: Date.now() - 1e6 }); const first = app.markups.find(m => m.by === 'A. Colleague'), id = app.doc.id; ok(/^a\.\d+$/.test(first.id), `it goes by its number in the file (${first.id})`); app.drafts.set(`reply:${first.id}`, 'Yes, 300 above the floor'); await app.saveNow();
  await open('E203.pdf', await file({ turn: true, rev: 'B' }), { modified: Date.now() + 1e6 }); const now = () => app.drafts.list().map(d => `${app.getMarkup(d.id).by}: ${d.text}`); ok(app.doc.id !== id && app.getMarkup(first.id).by === 'B. Builder', 'in the newer copy that number is another one\'s'); same(now(), ['A. Colleague: Yes, 300 above the floor'], 'the words are for A. Colleague still'); ok(!(await store.getDoc(id)), 'and the older copy is not needed any more');
  // Moved meanwhile, nobody can say which one it was.
  const there = app.doc.id; await open('E203.pdf', await file({ x: 320, rev: 'C' }), { modified: Date.now() + 2e6 }); ok(app.doc.id !== there && !now().length && Object.keys((await store.getDoc(there)).drafts || {}).length === 1 && /The older one stays as well: a reply on it was not finished/.test($('toast').innerText), `not found again: the older one stays, with the words (${$('toast').innerText.replace(/\s+/g, ' ')})`);
});
await part('what the file itself says of the job', async () => {
  // Task 5 writes it and reads it back; here exportPdf is only looked at for what it is handed.
  await wipe(); await open('E301.pdf', await drawing({ word: 'DATA' })); app.job.set({ number: 'EX-3', address: '3 Sample Street', rev: 'D' }); app.job.setFirm('Lift', { firm: 'Example Lifts', contact: 'A. Colleague', phone: '0400 000 000', email: 'a@example.test' }); await put(box(200));
  const { infoOf } = await import('/js/info.js'), now = () => infoOf({ doc: app.doc, markups: app.markups, firms: app.job.firms() }); ok(now() === null, 'nothing without a trade or a date'); await put(pin(1, 0, { trade: 'Lift' })); same(now(), { job: { number: 'EX-3', address: '3 Sample Street', rev: 'D' }, trades: { Lift: { firm: 'Example Lifts' } } }, 'job, site, revision and the names of firms, nobody\'s number');
  const b = new TextDecoder('latin1').decode(await app.buildPdf()); ok(!/0400 000 000|a@example\.test/.test(b), 'and neither is in the PDF');
});
await part('a backup takes stamps, answers about sets and title blocks along', async () => {
  await wipe(); await open('E401.pdf', await drawing({ word: 'SECURITY' })); await put(box(200, 0, { talk: [said('A. Colleague', 'Hm')] }), await stampOn(0)); const mine = { id: 'S1', title: 'AS-BUILT', color: '#1d4ed8' };
  Object.assign(app.prefs, { reviewStamps: [mine, { id: 'S3', title: 'FOR TENDER', color: '#1d4ed8' }], setFine: { 'sample building': ['a', 'b'] }, setBlocks: [{ mark: 'EXAMPLE', ok: 3, wrong: [], at: '2026-12-01T00:00:00.000Z' }, { mark: 'OTHER', ok: 7, wrong: [], at: '2026-12-22T00:00:00.000Z' }], split: { on: true, halves: [] } }); app.savePrefs(); const doc = app.doc.id, list = JSON.stringify(app.markups); app.doc.cloud = { drive: 'd', id: 'x', wait: 1, there: { a: 1 }, was: { b: 1 } }; app.markSaved(); await app.saveNow();
  file = null; await app.backup.make(); await until(() => file); const zip = file.bytes, meta = JSON.parse(new TextDecoder().decode(unzip(zip).get('backup.json')));
  ok(!('split' in meta.prefs) && meta.prefs.reviewStamps.length === 2, 'the screen of this device is not in it'); const c = meta.docs.find(d => d.id === doc); ok(JSON.stringify(c.cloud) === '{"drive":"d","id":"x"}' && c.dirty === true, 'nor what was on its way: that drawing is one with changes');
  await wipe(); Object.assign(app.prefs, { reviewStamps: [{ id: 'S1', title: 'MINE', color: '#111111' }, { id: 'S2', title: 'CHECKED', color: '#111111' }], setFine: { 'sample building': ['c'], other: ['z'] }, setBlocks: [{ mark: 'EXAMPLE', ok: 9, wrong: [], at: '2026-12-20T00:00:00.000Z' }, { mark: 'OTHER', ok: 1, wrong: [], at: '2026-12-02T00:00:00.000Z' }] }); app.savePrefs(); const alert = app.ui.alert; app.ui.alert = () => {}; await app.backup.restore(new File([zip], 'b.zip')); await T.wait(60); app.ui.alert = alert;
  same([app.prefs.reviewStamps.map(s => `${s.id} ${s.title}`), app.prefs.setFine, app.prefs.setBlocks.map(b => [b.mark, b.ok])], [['S1 MINE', 'S2 CHECKED', 'S3 FOR TENDER'], { 'sample building': ['c', 'a', 'b'], other: ['z'] }, [['OTHER', 7], ['EXAMPLE', 9]]], 'what is here stays, what is missing comes in, and of a title block what was learnt last');
  ok(JSON.stringify((await store.getDoc(doc)).markups) === list, 'and the markups with all that is new on them');
});
await part('two windows at a time: neither loses what the other kept', async () => {
  // What is new since 0.7.1 stands under redline.more: a window of 0.7.1 writes redline.prefs whole.
  const at = o => ('report' in o ? 'redline.prefs' : 'redline.more'), stands = key => JSON.parse(localStorage.getItem(key) || '{}'), other = () => ({ ...stands('redline.prefs'), ...stands('redline.more') }), write = o => localStorage.setItem(at(o), JSON.stringify({ ...stands(at(o)), ...o })); Object.assign(app.prefs, { setFine: { a: ['1'] }, reviewStamps: [{ id: 'S1' }], setBlocks: [] }); app.savePrefs();
  write({ setFine: { a: ['1', '2'], b: ['9'] }, reviewStamps: [{ id: 'S1' }, { id: 'S3' }] }); app.prefs.setFine = { a: ['1', '3'] }; app.prefs.reviewStamps = [{ id: 'S1' }, { id: 'S4' }]; app.savePrefs();
  same([other().setFine, other().reviewStamps.map(s => s.id)], [{ a: ['1', '3', '2'], b: ['9'] }, ['S1', 'S4', 'S3']], 'every answer and every stamp of both');
  write({ report: { ...other().report, project: 'Theirs' } }); app.prefs.report.company = 'Mine'; app.savePrefs(); ok(other().report.project === 'Theirs' && other().report.company === 'Mine', 'and field by field in the details of the report');
});
await part('a window of 0.7.1 that is still open stores a drawing again, with only what it knows of', async () => {
  await wipe(); await open('E402.pdf', await drawing({ word: 'HYDRANT' })); const here = app.doc.id, one = box(200); await put(one); await app.saveNow();
  const db = await new Promise((res, rej) => { const r = indexedDB.open('redline'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const raw = (mode, fn) => new Promise((res, rej) => { const t = db.transaction(['docs', 'files'], mode), r = fn(t); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }), names = async () => (await raw('readonly', t => t.objectStore('files').getAllKeys())).filter(k => k !== here);
  const old = async more => { const { trades, drafts, lockedTalk, cloud, ...knows } = await raw('readonly', t => t.objectStore('docs').get(here)); await raw('readwrite', t => { t.objectStore('docs').put({ ...knows, ...more, updated: Date.now() + 1 }); }); };
  ok(!(await names()).length, 'a drawing without any of it has one record, as ever');
  app.doc.trades = { Fire: { last: { at: 50, pins: [['P', 1]] } } }; app.drafts.set(`reply:${one.id}`, 'Not sent yet'); await app.saveNow(); await open('Another.pdf', await drawing({ word: 'ANOTHER' })); await old({ pageIndex: 1 });
  await app.openStored(here); await ready(); same([app.doc.pageIndex, app.doc.trades, app.drafts.list().map(d => d.text)], [1, { Fire: { last: { at: 50, pins: [['P', 1]] } } }, ['Not sent yet']], 'what it did counts, and the words not sent and the last lists are still there');
  await old({}); const d = (await store.listDocs()).find(x => x.id === here); ok(Object.keys(d.drafts || {}).length === 1, 'for the list of files as well');
  app.drafts.drop(`reply:${one.id}`); app.doc.trades = null; await app.saveNow(); await old({}); const gone = await store.getDoc(here); ok(!gone.drafts && !gone.trades && !(await names()).filter(k => String(k).includes(here)).length, 'emptied here they are gone, and do not come back');
  app.drafts.set(`reply:${one.id}`, 'Once more'); await app.saveNow(); const beside = (await names()).filter(k => String(k).includes(here)); ok(beside.length === 1, `beside it (${beside})`);
  await raw('readwrite', t => { t.objectStore('docs').delete('nobody'); t.objectStore('files').put({ drafts: { 'reply:X': { text: 'Of a drawing that 0.7.1 took off', at: 1 } } }, 'more.nobody'); }); await app.removeStored(here); ok(!(await names()).some(k => String(k).startsWith('more.')), 'a drawing that is removed takes all of it along');
  // At the next start as well: nobody would see those words again.
  await raw('readwrite', t => { t.objectStore('files').put({ drafts: { 'reply:X': { text: 'Of a drawing that 0.7.1 took off', at: 1 } } }, 'more.nobody'); }); const f = document.createElement('iframe'); f.src = '/'; document.body.append(f); let left = 1; for (let i = 0; i < 60 && left; i++) { await T.wait(100); left = (await names()).filter(k => k === 'more.nobody').length; } ok(!left, 'and what 0.7.1 left behind goes when Redline starts'); f.remove(); db.close();
});
for (const k of ['reviewStamps', 'setFine', 'setBlocks', 'split']) delete app.prefs[k];
app.savePrefs(); await wipe();
