// Stop is heard while a sheet is being drawn, not only when it is done: a dense one takes an iPad many seconds. Here a sheet takes for ever.
//   node tests/drive.mjs tests/features/stop-soon.js [--ipad | --phone]
const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), until = async (f, ms) => { for (let t = 0; t < ms; t += 20) { if (f()) return true; await T.wait(20); } return false; };
await app.openBytes('Example job.pdf', await bytes('/tests/test-set.pdf')); await T.wait(800); app.ui.closeSheet(); app.prefs.author = 'M. Tester';
for (let k = 0; k < 4; k++) app.markups.push({ id: `st${k}`, type: 'pin', page: k, n: k + 1, p: { x: 200, y: 200 }, color: '#d92d20', size: 1, opacity: 1, note: 'To be put right', status: 'open', trade: 'Electrical' });
app.changed();
const page = Object.getPrototypeOf(await app.doc.pdf.getPage(1)), { render } = page; let begun = 0, off = 0;
const slow = () => { begun = off = 0; page.render = function (o) { const t = render.call(this, o); t.promise.catch(() => {}); let no; begun++; return { promise: new Promise((_, bad) => { no = bad; }), cancel() { off++; t.cancel(); no(new Error('broken off')); }, get separateAnnots() { return t.separateAnnots; } }; }; };
const bar = () => [...document.querySelectorAll('.work')].find(e => e.getClientRects().length);

async function stops(what, start) {
  slow();
  try {
    const its = start(); let over = false, got; its.then(x => { over = true; got = x; }, e => { over = true; got = e; });
    if (!(await until(() => begun && bar(), 8000))) return ok(false, `${what}: a sheet is being drawn (${begun}, ${app.work.on})`);
    await T.wait(100); const still = !over; bar().querySelector('button').click();
    await until(() => over, 3000); ok(still && over && got === null && off === 1 && !app.work.on && !bar(), `${what}: Stop breaks off the sheet that is being drawn, and it is over (over ${over}, gave ${got}, broken off ${off}, at work ${app.work.on})`);
  } finally { page.render = render; if (app.work.on) await Promise.race([app.work.stop(), T.wait(500)]); }
}
const had = app.markups.length, { buildLists } = await import('/js/trade-lists.js');
const lists = () => app.work.run('Making the lists', job => buildLists(app, ['Electrical'], { kind: 'pdf', sheets: 'sheets' }, job));
await stops('the lists', lists);
app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: '2411', rev: 'A' }); await app.reviewStamp.open(); await T.wait(150);
const press = re => [...document.querySelectorAll('#sheet button')].find(b => re.test(b.textContent) && b.getClientRects().length).click();
[...document.querySelectorAll('.rs-tile')].find(t => t.getAttribute('aria-label') === 'REVIEWED').click(); await T.wait(150); await stops('the stamps', async () => { press(/^Put on all/); await until(() => app.work.on, 3000); await until(() => !app.work.on, 60000); return null; });
ok(app.markups.length === had && document.getElementById('busy').hidden, 'nothing was put down, and the drawing can be used again');
const got = await lists(); ok(got && got.lists.length === 1 && got.lists[0].size > 5000, 'the same again without Stop: the list is made');
// What programs write beside their lines is taken out sheet by sheet, and between two of them one is heard as well: six dense ones took a slowed iPad 5.6 seconds.
const { bareSheets } = await import('/js/bare-sheets.js'), all = [...Array(app.doc.pageCount).keys()]; let asked = 0;
const whole = await bareSheets(app, all, { breath: async () => { asked++; return true; } }); ok(whole.length > 5000 && asked >= all.length + 4, `between the sheets it is asked whether to go on (${asked} times, ${all.length} sheets)`);
let k = 0; const last = asked, none = await bareSheets(app, all, { breath: async () => ++k < last }); ok(none === null && k === last, `told to stop at the last of them nothing comes out (${k})`);
// The search on one sheet: of the densest it takes a slowed iPad ten seconds to read it. It says so and can be stopped as well.
await app.goPage(3); await T.wait(1200); app.ui.closeSheet(); await T.wait(200); const { annotsOf } = app, spot = { x: 277, y: 249 }, busy = document.getElementById('busy');
if (app.look.phone) { const { w, h } = app.viewer.frame; app.viewer.setView({ scale: 1.5, tx: w / 2 - spot.x * 1.5, ty: h / 2 - spot.y * 1.5 }, { settle: true }); await T.wait(400); }          // on so small a sheet a finger is on the words as well
let go; app.annotsOf = async (...of) => { await new Promise(r => { go = r; }); return annotsOf(...of); };
try {
  app.alike.start(); app.alike.tap(spot); ok(await until(() => !busy.hidden && bar(), 3000) && /^Reading/.test(bar().textContent), 'one sheet is searched: it is said, with Stop'); await shot('stop-soon'); if (!bar()) return;
  bar().querySelector('button').click(); await T.wait(60); ok(busy.hidden && !bar() && app.tool === 'alike', 'stopped: at once nothing lies over the sheet, and another symbol can be tapped');
  go(); await T.wait(500); ok(!app.alike.showing && busy.hidden, 'what was still being read shows nothing any more');
} finally { app.annotsOf = annotsOf; }
app.alike.tap(spot); ok(await until(() => app.alike.showing, 5000) && app.alike.run.sum.counted > 20 && busy.hidden && !bar(), `tapped again it counts (${app.alike.run && app.alike.run.sum.counted})`); app.alike.close();
