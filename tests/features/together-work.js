// The drawing goes, or its pages change, in the middle of each long job of 0.8 (work.js). Once a PDF is closed pdf.js gives no answer any more: whoever
// waits for one would wait for ever, and with him every long job after him. What goes on under the veil is done first instead, on the drawing it was begun on.
//   node tests/drive.mjs tests/features/together-work.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, until, same, btn, says } = hands({ app, T, hand, ok }), { put } = await import('/tests/defects-set.js'), { together } = await import('/tests/together-set.js'), store = await import('/js/store.js');
const { ready, go } = together({ app, T, until }), bytesOf = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), other = await bytesOf('/tests/test-2page.pdf'), truth = await (await fetch('/tests/test-symbols.json')).json();
const open = async (u, name) => { app.ui.closeSheet(); await T.fresh(u, name); await ready(); }, button = re => [...$('sheet').querySelectorAll('button')].find(b => re.test(b.textContent.trim()));
/** pdf.js answers for no sheet from number `n` on, as it does once its PDF is closed. On a PC the PDF of a drawing that is put aside stays open for a while: then it goes on. */
const mute = n => {
  const { pdf } = app.doc, real = pdf.getPage.bind(pdf), held = []; pdf.getPage = k => (k >= n ? new Promise(done => held.push(() => done(real(k)))) : real(k));
  return { get hit() { return held.length; }, answer() { pdf.getPage = real; if (!pdf.loadingTask.destroyed) for (const f of held) f(); } };
};
const defects = async () => { await put(app, { photos: false }); await ready(); };
const JOBS = {
  'the check of a set': { file: 'test-set.pdf', from: 4, async begin() { app.setcheck.open(); await T.wait(80); const b = app.doc && btn(`Check this drawing, ${app.doc.name}`); if (b) b.click(); await until(() => app.work.on); } },
  'lists for the trades': { file: 'defects.pdf', from: 1, before: defects, async begin() { app.defects.lists(); await T.wait(80); button(/^Make/).click(); } },
  'a count on all sheets': { file: 'test-symbols.pdf', from: 3, async before() { app.setTool('select'); await go(0); app.alike.start(); const [x, y] = truth.E101.D1[7]; app.viewer.setView({ scale: 1.6, tx: 200 - x * 1.6, ty: 200 - y * 1.6 }); await T.wait(80); (app.look.touch ? T.touch : T.tap).call(T, x + 2.8, y); await until(() => app.alike.showing); }, async begin() { document.querySelector('.alike [data-k="all"]').click(); } },
};
/** Under the veil: the drawing waits until it is done. `done` says what is on the old one then. */
const VEILED = {
  'a stamp on every sheet': { file: 'test-set.pdf', async begin() { app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: 'NH-104' }); app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); document.querySelector('.rs-tile').click(); await T.wait(40); button(/^Put on all \d+ sheets$/).click(); }, done: ms => ms.filter(m => m.rs).length === 8, says: '8 stamps' },
  'a legend': { file: 'test-symbols.pdf', async before() { app.markups.push({ id: 'CNTAAAAAAAAAAAAA', type: 'count', page: 0, k: 1.4, color: '#16a34a', size: 1, opacity: 1, label: 'D1', pts: [[300, 300], [330, 300]] }); app.changed(); }, async begin() { await app.legend.add(); }, done: ms => ms.filter(m => m.type === 'legend').length === 1, says: 'the legend' },
};
/** As from the Files panel, a tab or a double click on a file: all of them wait while something goes on under the veil. */
const another = async () => { await app.whenFree(); await app.openBytes('Other.pdf', other); };
const EVENTS = { 'another drawing is opened': another, 'another window takes it over': () => app.handOver(app.doc.id), 'it is closed': () => app.leaveDoc(), 'a sheet is turned': async () => { await app.pagesTool.turn(1); } };
const plain = ms => JSON.stringify((ms || []).map(({ id, made, ...m }) => m));
/** Can the next long job begin? It could not if the last one had never ended. */
const next = async () => { let went = false; await Promise.race([app.work.run('Trying', async () => { went = true; return true; }, { of: null }), T.wait(1500)]); app.ui.closeSheet(); return went; };

for (const [what, j] of Object.entries(JOBS)) for (const [ev, happen] of Object.entries(EVENTS)) {
  log(`--- ${what}, and ${ev}`);
  await open(`/tests/${j.file}`, 'Mine.pdf'); if (j.before) await j.before(); await app.saveNow();
  const { id } = app.doc, had = plain(app.markups), m = mute(j.from); j.begin().catch(e => log(e.stack)); const waits = await until(() => app.work.on && m.hit, 8000);
  let over = false; Promise.resolve(happen()).then(() => { over = true; }); await until(() => over, 10000); m.answer();
  ok(waits && over && await until(() => !app.work.on, 4000), `it ends${waits ? '' : ' (it never began)'}`); await T.wait(150);
  ok($('busy').hidden && $('workbar').hidden && !document.querySelector('#sheet .work-box'), 'nothing of it is left on the screen'); if (ev === 'another drawing is opened') same([app.doc && app.doc.name, app.markups.length], ['Other.pdf', 0], 'and nothing is put on the other one');
  const kept = ev === 'a sheet is turned' ? { markups: app.markups } : await store.getDoc(id); if (ev !== 'a sheet is turned') same(plain(kept.markups), had, 'the drawing is as it was'); else same(app.markups.length, JSON.parse(had).length, 'the drawing has what it had');
  ok(await next(), 'the next long job can begin');
}

for (const [what, j] of Object.entries(VEILED)) for (const [ev, happen] of Object.entries(EVENTS)) {
  if (ev === 'a sheet is turned') continue;          // no key and no button does that while the veil is up
  log(`--- ${what}, and ${ev}`);
  await open(`/tests/${j.file}`, 'Mine.pdf'); if (j.before) await j.before(); await app.saveNow();
  const { id } = app.doc, begun = j.begin(); await until(() => app.work.on || !$('busy').hidden || j.done(app.markups), 4000); let over = false; Promise.resolve(happen()).then(() => { over = true; }); await begun; await until(() => over, 15000); await until(() => !app.work.on && $('busy').hidden, 8000); await T.wait(150);
  const now = app.doc && app.doc.id === id ? app.markups : (await store.getDoc(id)).markups; ok(over && j.done(now), `${j.says} on the drawing it was begun on, all of it${j.done(now) ? '' : ` (${JSON.stringify(now).slice(0, 300)})`}`); if (ev === 'another drawing is opened') same([app.doc.name, app.markups.length], ['Other.pdf', 0], 'and nothing on the other one'); ok(await next(), 'the next long job can begin');
}

log('--- a report, and another drawing is opened');
await open('/tests/defects.pdf', 'Mine.pdf'); await defects(); { const { deliver } = app.ui; let given = null; app.ui.deliver = async (b, name) => { given = name; }; const made = app.report.build('pdf'); await until(() => !$('busy').hidden, 3000); let over = false; another().then(() => { over = true; }); await made; await until(() => over, 15000); await ready(); app.ui.deliver = deliver;
  ok(/^Mine/.test(given || ''), `the report is of the drawing it was asked for (${given})`); same([app.doc.name, app.markups.length], ['Other.pdf', 0], 'then comes the other one'); ok(!says() || !app.ui.boxOpen(), 'no box is left'); ok(await next(), 'the next long job can begin'); }
