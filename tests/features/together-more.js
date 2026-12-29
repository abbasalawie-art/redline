// The new things of 0.8 looking at one another (the drawing is that of tests/together-set.js): the check of a set reads the sheets and not what was put on
// them; the list for a trade has its defects and nothing of the stamps, the counts and the replies; table and report have all of it; a newer copy of the
// PDF, and another window, leave nothing behind.
//   node tests/drive.mjs tests/features/together-more.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, until, same, says, btn } = hands({ app, T, hand, ok }), { together } = await import('/tests/together-set.js'), { unpack } = await import('/tests/unpack.js'), { makeSet, badSet } = await import('/tests/made-set.mjs'), store = await import('/js/store.js');
const { ready, go, rich, count, stamps, facts, words, DUE, PAST } = together({ app, T, until }), tag = `together-${app.look.name}`, part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closeSheet(); } };
const open = async (name, bytes) => { app.ui.closeSheet(); await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); };
let given = null; const { deliver } = app.ui, catching = async fn => { given = null; app.ui.deliver = async (bytes, name) => { given = { name, bytes: bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes) }; }; try { await fn(); await until(() => given); } finally { app.ui.deliver = deliver; } return given; };

await part('The check of a set reads the sheets, not what is on them', async () => {
  app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); const bytes = await makeSet(app.PDFLib, badSet()); await open('Set.pdf', bytes); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'Z' });
  const plain = n => ({ rows: n.rows.map(({ number, title, rev, date, scale, job, inBlock, last, from }) => ({ number, title, rev, date, scale, job, inBlock, last, from })), flags: n.check.flags || n.check }), whole = n => JSON.parse(JSON.stringify(plain(n)));
  const read = async begin => { const was = app.setcheck.now; await begin(); await until(() => app.setcheck.now && app.setcheck.now !== was && !app.work.on); await T.wait(60); const got = whole(app.setcheck.now); app.ui.closeSheet(); await T.wait(60); return got; };
  const choose = (name, b) => { const dt = new DataTransfer(); dt.items.add(new File([b], name, { type: 'application/pdf' })); $('file-set').files = dt.files; $('file-set').dispatchEvent(new Event('change')); };
  const clean = await read(() => app.setcheck.open()); ok(clean.rows.length > 6 && clean.rows.some(r => r.rev), `the clean set: ${clean.rows.length} sheets, ${clean.rows.map(r => `${r.number} ${r.rev}`).join(', ')}`);
  await stamps(); const { w, h, k } = app.doc.pageInfo, base = { k, color: '#e11d2a', size: 1, opacity: 1 }, n = app.doc.pageCount; app.pushUndo();
  for (let page = 0; page < n; page++) app.markups.push({ ...base, id: `CNT${page}AAAAAAAAAAAA`, type: 'count', page, label: 'D1', pts: [[w - 60 * k, h - 40 * k], [w - 80 * k, h - 60 * k]] }, { ...base, id: `PIN${page}AAAAAAAAAAAA`, type: 'pin', page, n: page + 1, p: { x: w - 50 * k, y: h - 30 * k }, note: 'E999 rev Z', trade: 'Fire', due: DUE, made: Date.now(), talk: [{ id: `REP${page}AAAAAAAAAAAA`, by: 'A. Colleague', at: '2026-12-21T03:00:00.000Z', text: 'REV Q' }] });
  app.changed(); same(await read(() => { app.setcheck.open(); const b = btn(`Check this drawing, ${app.doc.name}`) || btn('Read again'); if (b) b.click(); else throw new Error(says().slice(0, 400)); }), clean, 'with stamps, counts and pins on every sheet, over the title block: the same');
  const alone = await read(() => choose('Set.pdf', bytes)), editable = await app.buildPdf({ photoPages: false }), flat = await app.buildPdf({ photoPages: false, flatten: true });
  same(await read(() => choose('Set.pdf', editable)), alone, 'their PDF, chosen as a file: the same'); same(await read(() => choose('Set.pdf', flat)), alone, 'and the flattened one, where the stamps are part of the sheet');
});

await part('The list for a trade', async () => {
  await rich(); const { buildLists } = await import('/js/trade-lists.js'), job = { stopped: false, say() {}, breath: async () => true }, made = async (o, t = ['Electrical']) => { const { lists, failed } = await buildLists(app, t, o, job); same(failed, [], `${o.kind}, ${o.sheets}: made`); return unpack(app, lists[0].bytes); };
  const NOT = ['reviewed', 'it is the driver', 'when does it come', 'right fitting', 'see the schedule', 'exit sign missing', 'half a sentence', 'd1 ', 'colleague'], OF = ['downlight not working', 'light in the car park flickers', 'emu electrical'];
  const drawing = (await unpack(app, app.doc.bytes)).text, no = NOT.filter(w => !drawing.includes(w));
  for (const o of [{ kind: 'pdf', sheets: 'sheets' }, { kind: 'pdf', sheets: 'pictures' }, { kind: 'docx', sheets: 'pictures' }, { kind: 'xlsx', sheets: 'none' }]) { const { text } = await made(o); same([OF.filter(w => !text.includes(w)), no.filter(w => text.includes(w))], [[], []], `${o.kind}, ${o.sheets}: both its defects, nothing of stamps, counts, replies and of other trades`); }
  const all = (await made({ kind: 'pdf', sheets: 'sheets', others: true })).text; ok(all.includes('right fitting') || all.includes('reviewed'), 'with what else is on the sheets, if that is asked for'); ok(!all.includes('exit sign missing') && !all.includes('half a sentence') && !all.includes('it is the driver'), 'not the defects of others, not what was said');
});

/** Presses it, if it is asked: what was said once about these words is not asked again. */
const answer = async re => { const b = () => [...$('sheet').querySelectorAll('button')].find(b => re.test(b.textContent.trim())); if (await until(b, 700)) b().click(); };
await part('Table and report', async () => {
  await rich(); await go(0);
  if (!app.look.phone) {
    app.table.toggle(true); await T.wait(200); const rows = [...document.querySelectorAll('#table .tl-row')].filter(r => r.offsetParent).map(r => r.innerText.replace(/\s+/g, ' ').trim()); const cut = [...document.querySelectorAll('#table .tl-row [data-col="status"], #table .tl-row .tl-cell')].filter(c => /^(Not accepted|\d\d? days late)$/.test(c.innerText.trim())).map(c => c.querySelector('.tl-t') || c).filter(t => t.scrollWidth > t.clientWidth); if (!app.look.pc || innerWidth > 1300) ok(!cut.length, `the names of the statuses are not cut off (${cut.map(t => t.innerText)})`); await shot(`${tag}-table`); app.table.toggle(false);
    const want = [/^Count E101 D1 24/, /^REVIEWED E101 REVIEWED Example Engineers M\. Tester/, /^Pin 1 E101 Downlight not working 2 (Electrical )?\d+ days late .*Not accepted/]; ok(want.every((re, i) => re.test(rows[i])), `the table: ${rows.slice(0, 3).join(' | ')}`);
  }
  const made = async kind => { const { bytes } = await catching(async () => { const done = app.report.build(kind); await answer(/^Leave them out$/); await done; }); return unpack(app, bytes); };
  const r = (await made('pdf')).text, at = (...l) => l.filter(w => !r.includes(w.toLowerCase()));
  same(at('Downlight not working', 'It is the driver, one is on order', 'When does it come? Tell me the day.', 'A. Colleague', 'Is this the right fitting?', 'Yes, see the schedule', 'Light in the car park flickers', 'NH-104', '45 Example Street', 'Comments and replies'), [], 'the report has the defects, and what was said about them'); same(at('half a sentence', 'on E109'), ['half a sentence', 'on E109'], 'not what was not sent');
  const x = (await made('xlsx')).text, xa = (...l) => l.filter(w => !x.includes(w.toLowerCase())); same(xa('Electrical', 'Fire', 'Trade', 'Days late', 'Found by Redline and by hand, 42 not checked, not searched: E103 (a scan)', 'Is this the right fitting?', 'It is the driver'), [], 'Excel as well, with how it was counted'); ok(!/>reviewed<[^]*symbol|symbol[^]{0,80}>reviewed</.test(x), 'a review stamp is not counted as a symbol');
});

await part('A newer copy of the PDF takes the place of this one', async () => {
  await rich(); const mine = facts(), sent = await app.buildPdf({}); app.markSaved(sent); await app.saveNow();
  // Somebody answers in Revu and saves: the same drawing, with one reply more.
  const { PDFDocument, PDFName, PDFString, PDFHexString } = app.PDFLib, pdf = await PDFDocument.load(sent), page = pdf.getPage(1), all = page.node.Annots(), at = all.asArray().find(r => { const d = pdf.context.lookup(r), nm = d.get(PDFName.of('NM')); return nm && nm.decodeText() === 'PIN2AAAAAAAAAAAA'; });
  all.push(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Text', IRT: at, RT: 'R', NM: PDFString.of('REVUREPLYAAAAAAA'), T: PDFHexString.fromText('B. Builder'), Contents: PDFHexString.fromText('It comes on Monday'), M: PDFString.of("D:20261225090000+00'00'"), Rect: [0, 0, 20, 20], F: 28 })));
  const { id } = app.doc; app.ui.closeSheet(); await app.openBytes('Rev A.pdf', await pdf.save(), { modified: Date.now() + 60000 }); await ready();
  const E = JSON.parse(JSON.stringify(mine)); E.E102 = E.E102.map(t => (/^pin 2/.test(t) ? `${t}, said B. Builder: It comes on Monday` : t));
  ok(app.doc.id !== id && (await store.listDocs()).length === 1, 'the newer copy is there, and only that'); same(facts(), E, 'with the answer, and everything else as it was'); same(words(), ['change Is this the right fitting?: Yes, see the schedule on E109', 'reply Exit sign missing: Half a sentence about the exit'], 'the words not sent are kept'); same([app.job.now, (app.job.firms().Electrical || {}).firm], [{ number: 'NH-104', address: '45 Example Street', rev: 'A' }, 'Emu Electrical'], 'and the job with its firms');
});

await part('Another window takes the drawing over, and it comes back', async () => {
  await rich(); const mine = facts(), { id } = app.doc; app.markups.find(m => m.n === 3).due = PAST; app.changed();          // a moment before: not stored yet
  await app.handOver(id); ok(!app.doc, 'it is put down'); await app.openStored(id); await ready(); mine.E109 = mine.E109.map(t => t.replace(DUE, PAST)); same(facts(), mine, 'everything is there'); same(words().length, 2, 'the words not sent as well'); same(app.job.now.rev, 'A', 'and its job');
  ok(app.markups.filter(m => m.rs).every(m => app.assets.get(m.sym)), 'every stamp has its picture');
});
