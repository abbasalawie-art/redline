// The new things of 0.8 on one drawing (tests/together-set.js): a symbol counted on every sheet with places still open, a review stamp on every sheet, pins
// with trade, date and replies, words not sent. All of it has to come through everything that can be done with a drawing.
//   node tests/drive.mjs tests/features/together.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, until, same, says, btn, press, files } = hands({ app, T, hand, ok }), { together } = await import('/tests/together-set.js'), { unpack } = await import('/tests/unpack.js'), store = await import('/js/store.js');
const { ready, go, rich, facts, words, named, revision, DUE, PAST } = together({ app, T, until }), tag = `together-${app.look.name}`, part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.ui.closeSheet(); app.carry.stop(); } };
const wipe = async () => { app.ui.closeSheet(); await app.leaveDoc(); for (const d of await store.listDocs()) await app.removeStored(d.id); }, bytesOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
const open = async (name, bytes) => { app.ui.closeSheet(); await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); }, answer = async (yes, fn) => { const was = window.confirm; window.confirm = () => yes; try { await fn(); } finally { window.confirm = was; } };
let given = null; const { deliver } = app.ui, catching = async fn => { given = null; app.ui.deliver = async (bytes, name) => { given = { name, bytes: bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes) }; }; try { await fn(); await until(() => given); } finally { app.ui.deliver = deliver; } return given; };

/** Sheets pulled out the way the person does it. `asks`: words that were not sent are on one of them, and are asked about first, as by everything else that is handed out. */
const pulled = (pages, asks) => catching(async () => {
  const ask = window.prompt; window.prompt = () => pages; const done = app.pagesTool.extract(); window.prompt = ask;
  await until(() => given || btn('Leave them out')); const box = given ? '' : says(); ok(asks ? /^2 replies are not finished/.test(box) : !box, `sheets ${pages} pulled out: ${asks ? 'it asks about the words on them that were not sent' : 'no question, the words that were not sent are on another sheet'}${box && `: ${box.slice(0, 60)}`}`);
  if (!given) await press('Leave them out'); await done;
});

let SET = null, PDF = null;

await part('What there is', async () => {
  await rich(); SET = facts();
  same(SET.E101, ['count D1 24, by Redline, open E101 5 E109 36, not searched E103 (a scan)', 'pin 1 Downlight not working, Electrical, 2026-01-15, rejected after 2 changes, said A. Colleague: It is the driver, one is on order / M. Tester: When does it come? Tell me the day. (changed)', 'stamp REVIEWED of M. Tester, NH-104 , one of 9'], 'on the first sheet a count with places open, a pin and a stamp');
  same(Object.values(SET).flat().filter(t => /^count/.test(t)).map(t => t.slice(0, 23)), ['count D1 24, by Redline', 'count D1 15, by Redline', 'count D1 5', 'count D1 39, by Redline'], 'counted on every sheet that has some, and by hand on the scan'); same(words(), ['change Is this the right fitting?: Yes, see the schedule on E109', 'reply Exit sign missing: Half a sentence about the exit'], 'two of them not sent'); await shot(`${tag}-1`);
});

await part('Another window clears up', async () => {
  // It finds the picture of a stamp that no stored drawing has yet, and removes it; here it is still in the hand.
  const { sym } = app.markups.find(m => m.rs); await store.deleteAssets([sym]); app.changed(); await app.saveNow(); ok((await store.assetKeys()).includes(sym), 'what is stored has its stamp with it');
});

await part('Something is removed while a drawing with the same pictures opens', async () => {
  const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }); c.getContext('2d').fillRect(5, 5, 20, 20); const photo = await app.assets.put({ id: 'aFOTO', kind: 'img', mime: 'image/png', w: 40, h: 30, alpha: true, bytes: await app.assets.canvasBytes(c, 'image/png') });
  app.markups.find(m => m.n === 1).photos = [photo.id]; app.changed(); await app.saveNow(); const bytes = await app.buildPdf({ photoPages: false }), { credit } = app.me; let n = 0;
  app.me.credit = (...a) => { n++; app.assets.sweep(); return credit(...a); };          // they are on the device already, so they were not taken out of the file; and nothing that is stored has them
  await app.removeStored(app.doc.id); await app.openBytes('Again.pdf', bytes); app.me.credit = credit; await ready(); await T.wait(300);
  const { sym } = app.markups.find(m => m.rs), there = await store.assetKeys(); same([n, app.markups.find(m => m.n === 1).photos, [sym, photo.id].map(id => !!app.assets.get(id) && there.includes(id))], [1, [photo.id], [true, true]], 'stamp and photo are there, on the sheets and on the device');
  await app.removeStored(app.doc.id); await T.wait(300); ok(!(await store.assetKeys()).includes(photo.id), 'and go with the drawing'); await rich();
});

await part('Through a backup', async () => {
  const zip = await catching(() => app.backup.make()); await wipe(); for (const k of ['me', 'jobs', 'trades', 'reviewStamps', 'setFine']) delete app.prefs[k]; app.savePrefs();
  app.ui.alert = () => {}; await app.backup.restore(new File([zip.bytes], 'b.zip')); const [d] = await store.listDocs(); await app.openStored(d.id); await ready();
  same(facts(), SET, 'all of it is there again'); same(words().length, 2, 'and the words not sent'); same([app.job.now, app.job.firms().Electrical && app.job.firms().Electrical.email], [{ number: 'NH-104', address: '45 Example Street', rev: 'A' }, 'dana@emu.example'], 'the job, and who is asked');
});

await part('Through the PDF', async () => {
  PDF = await app.buildPdf({}); const flat = await app.buildPdf({ flatten: true }); await wipe(); await open('Again.pdf', PDF.slice()); same(facts(), SET, 'editable: all of it'); same(app.job.now, { number: 'NH-104', address: '45 Example Street', rev: 'A' }, 'and the job'); same(words(), [], 'without what was not sent');
  const twice = await app.buildPdf({}); await open('Twice.pdf', twice.slice()); same(facts(), SET, 'and once more');
  const f = await unpack(app, flat); ok(f.pages.every(p => p.text.includes('REVIEWED') && p.text.includes('M. Tester')), 'flattened: the stamp stands on every sheet'); ok(!/driver, one is on order|see the schedule/.test(f.text) && !f.names.includes('RedlineInfo') && !f.pages.some(p => p.others.length), 'and nothing of the replies, nor anything that could be moved');
  await open('Flat.pdf', flat.slice()); same([app.markups.length, app.doc.pageCount], [0, 9], 'opened again it is nine pages of paper');
});

/** What `facts` gives when a sheet has gone, the others being called as before. */
const without = (set, ...names) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(set))).filter(([k]) => !names.includes(k)));

await part('A sheet deleted, turned, moved and pulled out', async () => {
  await rich(); await go(0); let said = ''; const ask = window.confirm; window.confirm = t => { said = t; return true; }; app.pagesTool.remove(); await until(() => app.doc.pageCount === 8); await ready(); window.confirm = ask;
  ok(/^Delete E101 \(page 1\) and its 3 markups, with what others replied to them\? This cannot be undone\.$/.test(said), `it is asked: ${said}`);
  const E = without(SET, 'E101', 'E101 again'); E.E102[0] = 'count D1 15, by Redline, open E101 2 E109 36, not searched E103 (a scan)'; for (const l of Object.values(E)) l.forEach((t, i) => { l[i] = t.replace('one of 9', 'one of 8'); });
  const now = () => { const f = facts(); return Object.fromEntries(Object.keys(E).map(k => [k, f[k]])); };          // the E101 that is left is the second one, on the last page but one same(now(), E, 'the next count says what the first one said of the other sheets; eight stamps are left'); same(words().length, 2, 'the words not sent are for sheets that are there');
  // turned: everything stands where it stood on the paper
  await go(0); const shape = m => { const b = app.shapesOf(m).bbox; return [Math.round(b.w), Math.round(b.h)]; }, st = () => app.markups.find(m => m.rs && m.page === 0), before = shape(st()), open0 = app.markups.find(m => m.page === 3 && m.alike).alike.open[0]; await app.pagesTool.turn(1); await ready();
  same(now(), E, 'turned: the same'); same(shape(st()), before.slice().reverse(), 'and the stamp has turned with its sheet'); await go(3); const { h } = app.doc.pageInfo; await app.pagesTool.turn(1); await ready(); const o = app.markups.find(m => m.page === 3 && m.alike).alike.open[0]; same([Math.round(o.x), Math.round(o.y)], [Math.round(h - open0.y), Math.round(open0.x)], 'the open place on E105 turns with it too'); await shot(`${tag}-turned`);
  await go(0); await [...app.pagesTool.toolsFor(0)].find(r => r.title === 'Later').onclick(); await ready(); same(Object.keys(facts()).slice(0, 2), ['E103', 'E102'], 'moved one on'); same(now(), E, 'the same'); same(app.undoStack.length, 0, 'there is no way back over a change of the pages');
  // and what is done after it can be taken back
  await go(1); const n = app.markups.length; app.select(app.markups.find(m => m.rs && m.page === 1).id); await app.deleteSelected(); await T.wait(80); same(app.markups.length, n - 1, 'one stamp taken off'); app.undo(); await T.wait(80); same(now(), E, 'and back with Undo');
  const out = await pulled('2, 8', true); await open('Two sheets.pdf', out.bytes);
  const P = { E102: E.E102, E109: E.E109 }; for (const l of Object.values(P)) l.forEach((t, i) => { l[i] = t.replace('one of 8', 'one of 2').replace('E101 2 ', ''); }); same(facts(), P, 'pulled out: two sheets with what is on them, and what is open on them');
});

await part('The sheets of such a PDF are added to one', async () => {
  await rich(); const mine = facts(), { bytes } = await pulled('1, 9', false);
  const dt = new DataTransfer(), input = $('file-merge'); dt.items.add(new File([bytes], 'Two.pdf', { type: 'application/pdf' })); input.files = dt.files; input.dispatchEvent(new Event('change')); await until(() => app.doc.pageCount === 11); await ready();
  const at = i => app.markups.filter(m => m.page === i), sets = ps => [...new Set(ps.flatMap(at).filter(m => m.rs).map(m => m.rs.set))], here = sets([0, 1, 2, 3, 4, 5, 6, 7, 8]), added = sets([9, 10]);
  ok(here.length === 1 && added.length === 1 && here[0] !== added[0], 'the stamps that were on every sheet of it are a set of their own');
  const c = at(9).find(m => m.type === 'count'), n = {}; for (const o of c.alike.open) n[o.page ?? 9] = (n[o.page ?? 9] || 0) + 1; same(n, { 9: 3, 10: 36 }, 'what is open on its count is open on its own sheets'); same(c.alike.missed, ['E103 (a scan)'], 'and what was not searched goes on being named');
  const p = at(9).find(m => m.type === 'pin'); same([p.trade, p.due, p.status, p.hist.length, app.replies.talk(p).map(r => !!r.edited)], ['Electrical', PAST, 'rejected', 2, [false, true]], 'its pin has all that it had');
  app.reviewStamp.open(app.markups.find(m => m.rs && m.page === 0)); await T.wait(80); app.ui.closeSheet(); same(facts({ only: Object.keys(mine).filter(k => k !== 'E101 again') }), without(mine, 'E101 again'), 'and nothing has changed on those that were here');
});

/** Bring what is on the drawing in view to the next revision, the way the person does. */
async function carry(bytes, name) {
  const dt = new DataTransfer(), input = $('carry-file'); dt.items.add(new File([bytes], name, { type: 'application/pdf' })); input.files = dt.files; input.dispatchEvent(new Event('change')); await until(() => document.querySelector('.carry-row')); await T.wait(100);
  const box = says(), rows = [...document.querySelectorAll('.carry-old')].map(e => e.innerText.replace(/\s+/g, ' ')); [...$('sheet').querySelectorAll('button')].find(b => /^Bring over/.test(b.textContent)).click(); await until(() => app.doc.name === name && app.markups.length && $('busy').hidden); await ready(); return Object.assign(rows, { box });
}

await part('To a new revision', async () => {
  const url = await named(); await rich('Rev A.pdf', { url }); SET = facts(); const D1 = app.markups.filter(m => m.type === 'count').map(m => ({ page: m.page, pts: m.pts.map(p => [...p]), open: ((m.alike || {}).open || []).map(o => ({ ...o })) }));
  // E104, which has nothing but its stamp, is not in the new set; E105 was turned.
  const { box } = await carry(await revision({ without: [3], turn: 4, url }), 'Rev B.pdf'); await shot(`${tag}-revision`); ok(/9 review stamps not brought over: only on the old drawing\./.test(box), 'the stamps stay with the revision they are about, and it is said');
  const want = without(facts({ stamps: false }), 'none'), old = Object.fromEntries(Object.entries(SET).map(([k, l]) => [k, l.filter(t => !/^stamp/.test(t))]));
  delete old.E104; old.E101[0] = 'count D1 24, by Redline, open E101 3 E109 36, not searched E103 (a scan) and E101 (2 places not checked)';          // E101 is there twice, and nothing on the second one says which it is
  same(want, old, 'counts with what is open on them, pins with trade, date, status and what was said, and when that was changed'); same(words(), ['change Is this the right fitting?: Yes, see the schedule on E109', 'reply Exit sign missing: Half a sentence about the exit'], 'the words not sent, also those for a reply that is being changed');
  same(app.job.now, { number: 'NH-104', address: '45 Example Street', rev: '' }, 'the job without its revision');
  // Everything lies 24 further right and 16 further down; E105 is turned as well.
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5, first = app.markups.find(m => m.type === 'count' && m.page === 0), a = D1[1].page === 0 ? D1[1] : D1.find(c => c.page === 0); const at = o => o.page ?? 0;
  ok(first.pts.every((p, i) => near(p, [a.pts[i][0] + 24, a.pts[i][1] + 16])), 'the ticks have gone where the plan went'); ok(first.alike.open.filter(o => at(o) === 0).every((o, i) => { const w = a.open.filter(x => x.page === 0)[i]; return near([o.x, o.y], [w.x + 24, w.y + 16]); }), 'and the places to be looked at');
  const last = app.doc.pageCount - 1, w9 = a.open.filter(o => o.page === 8); same(first.alike.open.filter(o => at(o) === last).length, w9.length, 'those of E109, whose page has another number now'); ok(first.alike.open.filter(o => at(o) === last).every((o, i) => near([o.x, o.y], [w9[i].x + 24, w9[i].y + 16])), 'at their places');
  // They can be looked at there.
  app.carry.stop(); await go(0); app.select(first.id); await T.wait(120); const b = [...document.querySelectorAll('#props .act')].find(e => /^Check the \d+ left$/.test(e.getAttribute('aria-label') || e.textContent.trim())); ok(!!b, 'the bar offers to check them'); if (b) { b.click(); await until(() => app.alike.walk); await T.wait(300); await shot(`${tag}-check`); ok(app.alike.walk && app.alike.walk.list.length === first.alike.open.length, 'one after the other'); app.alike.close(); }
});

await part('To a new revision with nothing marked on the sheet that has them', async () => {
  const url = await named(); await rich('Rev A.pdf', { url }); app.markups = app.markups.filter(m => m.type !== 'pin' || m.page !== 8); app.changed(); const asked = await carry(await revision({ without: [3], url }), 'Rev B2.pdf'); ok(asked.length === 4 && !asked.some(t => t.startsWith('E109')), `it is not asked about a sheet without markups: ${asked.join(', ')}`);
  same(facts({ stamps: false, only: ['E101', 'E109'] }), { E101: ['count D1 24, by Redline, open E101 3 E109 36, not searched E103 (a scan) and E101 (2 places not checked)', SET.E101[1]], E109: [] }, 'its places have come along all the same');
});

await part('To a new revision where one cannot tell how far a sheet has moved', async () => {
  await rich(); await carry(await revision(), 'Rev B3.pdf'); same(facts({ stamps: false, only: ['E101'] }).E101[0], 'count D1 24, by Redline, open E101 3, not searched E103 (a scan) and E109 (36 places not checked) and E101 (2 places not checked)', 'its places are not put anywhere, the sheet is named');
});

await part('To a new revision without a sheet that has places open', async () => {
  await rich(); app.markups = app.markups.filter(m => m.type !== 'pin' || m.page !== 8); app.changed(); await carry(await revision({ without: [8] }), 'Rev C.pdf');
  same(facts({ stamps: false, only: ['E101'] }).E101[0], 'count D1 24, by Redline, open E101 3, not searched E103 (a scan) and E109 (36 places not checked) and E101 (2 places not checked)', 'a sheet that did not come along is named: the number is not sure');
});
