// Two drawings side by side, and what is new in 0.8 on them: a count on all sheets while the other drawing is taken in the middle of it, stamps, a stamp that
// is copied to the other side, pins that are faint, a drawing that goes, comes back from a backup, or gets its next revision while it stands beside. The
// drawings are that of tests/together-set.js and one with eight sheets. With two sheets of one drawing: together-split.js.
//   node tests/drive.mjs tests/features/together-split-two.js [--size 1680x950 | --size 1180x820 | --ipad] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, until, same, says, btn, press, touch } = hands({ app, T, hand, ok }), { together } = await import('/tests/together-set.js'), { halves } = await import('/tests/halves.js'), store = await import('/js/store.js');
const { split } = app, night = matchMedia('(prefers-color-scheme: dark)').matches, tag = `split-two-${app.look.name}${innerWidth > 1500 ? '' : '-mid'}${night ? '-dark' : ''}`; if (app.look.phone) { ok(!split.on, 'the phone has one sheet'); return; }
const { ready, go, rich, count, stamps, facts, words, named, revision } = together({ app, T, until }), { part, calm, to, take, drawn, faint, onSheet, whole, key, begin } = halves({ app, T, hand, ok, log, until, touch }), truth = await (await fetch('/tests/test-symbols.json')).json(), bytesOf = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const wipe = async () => { app.ui.closeSheet(); split.end(); await app.leaveDoc(); for (const d of await store.listDocs()) await app.removeStored(d.id); }, names = () => app.views.map(v => v.doc && v.doc.name), sums = () => app.markups.filter(m => m.type === 'count').map(m => `${app.sheets.label(m.page).number} ${m.label} ${m.pts.length} open ${((m.alike || {}).open || []).length}`).sort();
const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let A = null, B = null;
/** "Rev A.pdf" with everything on it at the left, "Other.pdf", of another job, at the right. */
async function two({ url } = {}) {
  await wipe(); await rich('Rev A.pdf', url ? { url } : {}); A = app.doc.id;          // (it begins with an empty device)
  await app.openBytes('Other.pdf', await bytesOf('/tests/test-set.pdf')); await ready(); app.job.set({ number: '2411', address: '7 Sample Lane', rev: 'C' }); app.markups.push({ id: 'BOXAAAAAAAAAAAAA', type: 'rect', page: 0, k: 1, color: '#2563eb', width: 2, opacity: 1, rect: { x: 200, y: 200, w: 120, h: 60 } }); app.changed(); await app.saveNow(); B = app.doc.id;
  await split.beside({ id: A }); await calm(); split.swap(); await take(0); await calm(); same([names(), app.doc.id], [['Rev A.pdf', 'Other.pdf'], A], 'two drawings side by side');
}
/** The drawing that is not in hand, as it is kept. */
const besideIt = () => app.drawings().find(o => o.doc.id !== app.doc.id && split.holds(o.doc.id));

await part('A count on all sheets, and the other drawing in the middle of it', async () => {
  await two(); app.markups = app.markups.filter(m => m.type !== 'count'); app.changed(); await go(0); await count(truth.E101.D1[7]); const ONE = sums(); app.undo(); await T.wait(60); await begin(truth.E101.D1[7]);
  const { pdf } = app.doc, real = pdf.getPage; pdf.getPage = async function (n) { await T.wait(app.alike.run && app.alike.run.busy ? 150 : 0); return real.call(pdf, n); };
  key('all').click(); await until(() => app.alike.run.busy > 2); const at = app.alike.run.busy, before = JSON.stringify(besideIt().markups); await take(1); ok(app.doc.id === B && !app.alike.showing && !$('alike').childElementCount, 'the other drawing in hand: the count is put away, and none of its marks stay'); await until(() => !app.work.on, 4000); ok(!app.work.on, 'it waits, and nothing goes on for it');
  same(JSON.stringify(app.markups), before, 'nothing has come onto the other drawing'); const others = []; app.on('change', () => { others.push(1); });
  // Meanwhile the same tool is used here: a search of its own.
  app.alike.start(); ok(app.tool === 'alike' && !app.alike.showing, 'here the tool starts from the beginning'); app.setTool('select'); await take(0); await until(() => app.alike.showing); ok(app.doc.id === A && app.alike.showing, 'back at the first one it is there again'); await until(() => app.alike.run.all && !app.alike.run.busy); delete pdf.getPage; ok([...app.alike.run.sheets.keys()].length === 9, `and goes on from sheet ${at} to the last one`);
  await shot(`${tag}-count`); key('make').click(); await until(() => !app.alike.showing); same(sums(), ONE, 'the same number on every sheet as in one go'); ok(whole(0) && JSON.stringify(besideIt().markups) === before, 'and nothing of it on the other side');
});

await part('Stamps on every sheet of one of them', async () => {
  const one = JSON.stringify(app.markups), d0 = drawn(0); await take(1); await go(2); await stamps(); await calm(); const mine = app.markups.filter(m => m.rs); same([mine.length, new Set(mine.map(m => `${m.rs.job} ${m.rs.rev}`)).size, mine[0].rs.job], [8, 1, '2411'], 'eight stamps with the job of this drawing'); ok(JSON.stringify(besideIt().markups) === one && JSON.stringify(drawn(0)) === JSON.stringify(d0) && whole(1), 'the one beside it is as it was, on the sheet too'); await shot(`${tag}-stamps`);
  app.undo(); await T.wait(80); ok(!app.markups.some(m => m.rs) && whole(1), 'Undo takes back those'); await take(0); ok(JSON.stringify(app.markups) === one && app.markups.filter(m => m.rs).length === 9, 'and none of the others');
});

await part('A stamp is copied to the other side', async () => {
  await take(0); await go(1); const own = app.markups.find(m => m.rs && m.page === 1); own.rs = { ...own.rs, date: '2026-03-02', rev: 'A' }; app.changed(); app.select(own.id); await split.copyOver(); await calm();
  const c = app.markups.find(m => m.rs); same([app.doc.id === B, c && c.rs.job, c && c.rs.rev, c && c.rs.date, c && 'set' in c.rs, c && c.page], [true, '2411', 'C', day(new Date()), false, app.views[1].page], 'on the other drawing it says that job, that revision and today'); ok(!!c && c.sym !== own.sym && !!app.assets.get(c.sym) && whole(1), 'and is drawn so'); ok(app.getMarkup(c.id) && [...app.views[1].el.marks.querySelectorAll('text, path')].length > 0, 'with its picture'); await shot(`${tag}-copied`);
  const words1 = app.views[1].el.marks.querySelector(`[data-id="${c.id}"]`); ok(!!words1, 'it is there to be picked'); app.undo(); await T.wait(60); ok(!app.markups.some(m => m.rs), 'Undo takes it off again');
  // The same drawing on both sides: a copy as within one sheet.
  await take(0); app.select(null); split.end(); await calm(); await split.beside({ page: 4 }); await calm(); await take(0); await go(1); app.markups = app.markups.filter(m => !(m.rs && m.page === 4)); app.changed(); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'B' }); const src = app.markups.find(m => m.rs && m.page === 1); app.select(src.id); await split.copyOver(); await calm();
  const w = app.markups.find(m => m.rs && m.page === 4); same([app.doc.id === A, w && w.rs.job, w && w.rs.rev, w && w.rs.date, w && 'set' in w.rs], [true, 'NH-104', 'A', day(new Date()), false], 'within a drawing the copy keeps the revision it was about, and is of today'); ok(whole(0) && whole(1), 'it is on the sheet beside'); app.undo(); await T.wait(60); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'A' });
});

await part('Only some of the pins of one drawing', async () => {
  await two(); await go(0); await take(1); app.markups.push({ id: 'PINBAAAAAAAAAAAA', type: 'pin', page: app.doc.pageIndex, k: 1, n: 1, p: { x: 300, y: 300 }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: 'Loose', trade: 'Electrical' }); app.changed(); await take(0); app.defects.show({ trade: 'Fire', show: 'all' }); await T.wait(120); const chip = () => ($('pinchip').hidden ? '' : $('pinchip').innerText.trim());
  same([faint(0), faint(1), !!chip()], [['PIN1AAAAAAAAAAAA'], [], true], 'the pin of this drawing is faint, that of the other one is not'); await shot(`${tag}-faint`); await take(1); same([faint(0), faint(1), chip()], [[], [], ''], 'the other drawing in hand: all pins of both are there, and nothing says otherwise'); await take(0); same([faint(0), chip()], [[], ''], 'and it stays so');
});

await part('A drawing with stamps and photos goes from the other half', async () => {
  await two(); const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }), g = c.getContext('2d'); g.fillStyle = '#26c'; g.fillRect(5, 5, 40, 20); const photo = await app.assets.put({ id: 'aFOTO', kind: 'img', mime: 'image/png', w: 60, h: 40, alpha: true, bytes: await app.assets.canvasBytes(c, 'image/png') });
  // The same photo and the same stamp are on both drawings; on the one that stays they are taken off, so that only Undo has them.
  const a = app.markups.find(m => m.n === 1); a.photos = [photo.id]; app.changed(); await app.saveNow(); const stamp = app.markups.find(m => m.rs && m.page === 0), { sym } = stamp; await take(1); app.markups.push({ ...JSON.parse(JSON.stringify(stamp)), id: 'STAMPBAAAAAAAAAA', page: 0 }, { ...JSON.parse(JSON.stringify(a)), id: 'PINBAAAAAAAAAAAA', page: 1, talk: undefined, hist: undefined }); app.changed(); await app.saveNow();
  await take(0); await go(0); app.pushUndo(); app.markups = app.markups.filter(m => m !== a && !m.rs); app.changed(); await app.saveNow(); const zipOf = async () => { let z = null; const was = app.ui.deliver; app.ui.deliver = async b => { z = b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : new Uint8Array(b); }; try { await app.backup.make(); await until(() => z); } finally { app.ui.deliver = was; } return z; }, zip = await zipOf();
  await app.removeStored(B); await calm(); same([split.on, names(), (await store.listDocs()).map(d => d.id)], [false, ['Rev A.pdf'], [A]], 'removed: the half goes with it, one sheet is there'); await app.assets.sweep(); await T.wait(200);
  app.undo(); await T.wait(150); await app.saveNow(); await T.wait(100); const kept = await store.assetKeys(); same([!!app.getMarkup(a.id) && app.getMarkup(a.id).photos, !!app.markups.find(m => m.rs), [sym, photo.id].map(id => !!app.assets.get(id) && kept.includes(id))], [[photo.id], true, [true, true]], 'Undo brings pin and stamp back on the one that stayed, with photo and picture'); ok(whole(0), 'on the sheet as well');
  // The backup from before brings the other one back.
  const { alert } = app.ui; app.ui.alert = () => {}; await app.backup.restore(new File([zip], 'b.zip')); app.ui.alert = alert; await calm(); ok((await store.listDocs()).some(d => d.id === B), 'the backup brings the other drawing back'); await split.beside({ id: B }); await calm(); same([names(), app.markups.map(m => m.id), app.markups.find(m => m.type === 'pin').photos], [['Rev A.pdf', 'Other.pdf'], ['BOXAAAAAAAAAAAAA', 'STAMPBAAAAAAAAAA', 'PINBAAAAAAAAAAAA'], [photo.id]], 'beside the first one it has its stamp and its photo'); await go(0); ok(whole(1) && !!app.assets.get(sym), 'and they are drawn');
});

await part('A backup from another device, with more on the drawing of the other half', async () => {
  // As on two devices: a backup from here went to the other one, stamps were put on there, and the backup from there comes in here.
  await two(); await take(1); const packed = async () => { let zip = null; const was = app.ui.deliver; app.ui.deliver = async b => { zip = b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : new Uint8Array(b); }; await app.backup.make(); await until(() => zip); app.ui.deliver = was; return zip; }; await packed(); const at = app.doc.changedAt; await stamps(); await app.saveNow(); const zip = await packed();
  app.undo(); await T.wait(60); Object.assign(app.doc, { changedAt: at, synced: [at] }); delete app.doc.backAt; await app.saveNow(); await take(0); const mine = facts(), { alert } = app.ui; let said = ''; app.ui.alert = (a, b) => { said = b; }; await app.backup.restore(new File([zip], 'b.zip')); app.ui.alert = alert; await calm();
  ok(/1 updated/.test(said), `the backup: ${said}`); same([facts(), names()], [mine, ['Rev A.pdf', 'Other.pdf']], 'the drawing in hand is as it was, and both are there'); await until(() => besideIt().markups.length > 1 && whole(1, besideIt().markups), 6000); same([besideIt().markups.filter(m => m.rs).length, whole(1, besideIt().markups)], [8, true], 'the other half has the stamps at once'); await take(1); same([app.markups.filter(m => m.rs).length, whole(1)], [8, true], 'and has them when it is taken in hand');
});

/** Bring what is on the drawing in hand to the next revision, the way the person does. */
async function carry(bytes, name) {
  const dt = new DataTransfer(), input = $('carry-file'); dt.items.add(new File([bytes], name, { type: 'application/pdf' })); input.files = dt.files; input.dispatchEvent(new Event('change')); await until(() => document.querySelector('.carry-row')); await T.wait(100); [...$('sheet').querySelectorAll('button')].find(b => /^Bring over/.test(b.textContent)).click(); await until(() => app.doc.name === name && app.markups.length && $('busy').hidden); await calm(); await ready();
}

await part('To a new revision, while the drawing is on both sides', async () => {
  const url = await named(); await two({ url }); split.end(); await calm(); await split.beside({ page: 1 }); await calm(); await take(0); const SET = facts({ stamps: false }), next = await revision({ url }); await carry(next, 'Rev B.pdf'); same([names(), split.act], [['Rev B.pdf', 'Rev A.pdf'], 0], 'the new one is in the half in hand, the old one beside it'); await shot(`${tag}-revision`);
  const now = facts({ stamps: false }), T1 = o => Object.values(o).flat().filter(t => !/^count/.test(t)); same(T1(now), T1(SET), 'pins, answers and callouts have come along'); same(words().length, 2, 'and the words not sent'); ok(whole(0) && whole(1, besideIt().markups), 'each half shows its own'); const old = besideIt().markups.length; app.carry.stop(); app.pushUndo(); app.markups = app.markups.filter(m => m.type !== 'pin'); app.changed(); await T.wait(60); await take(1); same([app.markups.length, app.markups.filter(m => m.rs).length, facts({ stamps: false })], [old, 9, SET], 'what is changed on the new one is not changed on the old one');
});

await part('A newer copy of the drawing that is on the other side', async () => {
  await two(); const mine = facts(), sent = await app.buildPdf({}); app.markSaved(sent); await app.saveNow(); await go(1);
  const { PDFDocument, PDFName, PDFString, PDFHexString } = app.PDFLib, pdf = await PDFDocument.load(sent), page = pdf.getPage(1), all = page.node.Annots(), at = all.asArray().find(r => { const nm = pdf.context.lookup(r).get(PDFName.of('NM')); return nm && nm.decodeText() === 'PIN2AAAAAAAAAAAA'; }); all.push(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Text', IRT: at, RT: 'R', NM: PDFString.of('REVUREPLYAAAAAAA'), T: PDFHexString.fromText('B. Builder'), Contents: PDFHexString.fromText('It comes on Monday'), M: PDFString.of("D:20261225090000+00'00'"), Rect: [0, 0, 20, 20], F: 28 })));
  await take(1); await app.openBytes('Rev A.pdf', await pdf.save(), { modified: Date.now() + 60000 }); await calm(); await ready(); const E = JSON.parse(JSON.stringify(mine)); E.E102 = E.E102.map(t => (/^pin 2/.test(t) ? `${t}, said B. Builder: It comes on Monday` : t)); same(facts(), E, 'it is there with the answer, and everything else as it was'); same(words(), ['change Is this the right fitting?: Yes, see the schedule on E109', 'reply Exit sign missing: Half a sentence about the exit'], 'with the words not sent');
  same((await store.listDocs()).map(d => d.name).sort(), ['Other.pdf', 'Rev A.pdf'], 'and it is there once'); same([names(), app.views.map(v => v.doc.id === app.doc.id)], [['Rev A.pdf', 'Rev A.pdf'], [true, true]], 'the half that had the older copy has the newer one, on its sheet'); same([app.views[0].page, whole(0), whole(1), app.views[0].el.marks.querySelector('[data-id="PIN2AAAAAAAAAAAA"]') !== null], [1, true, true, true], 'both show what is on them');
});
await wipe();
