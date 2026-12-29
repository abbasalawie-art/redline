// The new things of 0.8 beside what 0.7.1 has: an overlay, dark drawings, layers, a drawing with a lock against changes and one that cannot be written,
// locked markups, forms. The drawing is that of tests/together-set.js.
//   node tests/drive.mjs tests/features/together-pairs.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark] [--timeout 240]
const { hands } = await import('/tests/hands.js'), { $, until, same, says, btn } = hands({ app, T, hand, ok }), { together } = await import('/tests/together-set.js'), { unpack } = await import('/tests/unpack.js'), store = await import('/js/store.js');
const { ready, go, rich, count, stamps, facts, words, revision, DUE, PAST } = together({ app, T, until }), night = matchMedia('(prefers-color-scheme: dark)').matches, tag = `pairs-${app.look.name}${night ? '-dark' : ''}`, L = app.PDFLib, ov = app.overlay, D = app.darkSheet;
const part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { if (ov.hand.now) ov.hand.stop(false); app.ui.closeSheet(); D.choose(false); await ready().catch(() => {}); } };
const bytesOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer()), open = async (name, bytes) => { app.ui.closeSheet(); await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); };
const wipe = async () => { app.ui.closeSheet(); for (const d of await store.listDocs()) await app.removeStored(d.id); };
const spots = () => app.markups.filter(m => m.rs).sort((a, b) => a.page - b.page).map(m => [m.rect.x, m.rect.y].map(v => Math.round(v))), settled = async () => { await ov.idle(); await until(() => ov.pics.ready(ov.layers()[0])); await T.wait(100); };
const truth = await (await fetch('/tests/test-symbols.json')).json(), D1 = truth.E101.D1.length;
const me = () => { app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'A' }); };
const pin = (page, more = {}) => ({ id: `PIN${page}BBBBBBBBBBBB`, type: 'pin', page, k: 1, n: page + 1, p: { x: 200, y: 200 }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: 'Downlight not working', trade: 'Electrical', due: DUE, talk: [{ id: `REP${page}BBBBBBBBBBBB`, by: 'A. Colleague', at: '2026-12-21T03:00:00.000Z', text: 'One is on order' }], ...more });
let SET = null, PLACES = null;

await part('An overlay on the first sheet', async () => {
  await wipe(); await rich(); SET = facts(); PLACES = spots(); await go(0);
  await ov.add('Architect.pdf', await revision({ without: [1, 2, 3, 4, 5, 6, 7, 8] })); await until(() => ov.layers().length === 1); await settled(); ok(ov.on, 'it lies there');
  same(facts(), SET, 'nothing has changed'); app.markups = app.markups.filter(m => !m.rs && m.type !== 'count'); app.changed(); await count(truth.E101.D1[7]); await stamps(); await go(0);
  same(app.markups.filter(m => m.type === 'count' && m.page === 0)[0].pts.length, D1, 'counted is what is drawn on the sheet, not on the overlay'); same(spots(), PLACES, 'the stamps stand where they stand without it'); await shot(`${tag}-overlay`);
  const bytes = await ov.toFile(), was = facts();          // as Save writes it await wipe(); await open('Both.pdf', bytes); await until(() => ov.layers().length === 1); same(facts(), was, 'its PDF opened again has all of it'); ok(ov.layers().length === 1, 'and the overlay');
  await go(0); await app.pagesTool.turn(1); await ready(); same(Object.values(facts()).flat().length, Object.values(was).flat().length, 'turned: all there'); ok(ov.layers().length === 1, 'the overlay as well');
  // While it is lined up by hand a tap belongs to that. A new tool ends it, and nothing is lost.
  ov.hand.start(ov.layers()[0], 'move'); await T.wait(100); app.alike.start(); await T.wait(150); ok(!(ov.hand.now && app.alike.on), 'lining up and counting are not both in the hand'); app.setTool('select');
});

await part('A dark drawing', async () => {
  await wipe(); await open('Rev A.pdf', await bytesOf('/tests/test-symbols.pdf')); me(); D.choose(true); await until(() => D.on && !!app.viewer.ground); await ready();
  await count(truth.E101.D1[7]); await stamps(); await go(0); same(app.markups.find(m => m.type === 'count' && m.page === 0).pts.length, D1, 'counted as on white paper'); same(spots(), PLACES, 'the stamps stand where they stand on white paper');
  app.pushUndo(); app.markups.push(pin(0, { p: { x: 420, y: 330 } })); app.changed(); app.viewer.fit(); await T.wait(300); await shot(`${tag}-dark-sheet`); const dark = await app.buildPdf({}); D.choose(false); await ready(); const light = await app.buildPdf({}); ok(Math.abs(dark.length - light.length) < 100, `the file is the same, dark or light (${dark.length} and ${light.length} bytes: the times in it differ)`);
});

await part('Layers', async () => {
  // Two kinds of lights on two layers, the second one switched off.
  const pdf = await L.PDFDocument.create(), cx = pdf.context, N = L.PDFName.of, font = await pdf.embedFont(L.StandardFonts.Helvetica), page = pdf.addPage([1190, 842]);
  const ocg = n => cx.register(cx.obj({ Type: 'OCG', Name: L.PDFString.of(n) })), a = ocg('E-LITE'), b = ocg('E-LITE-DEMO'), ring = (x, y) => `${x + 5} ${y} m ${x + 5} ${y + 2.8} ${x + 2.8} ${y + 5} ${x} ${y + 5} c ${x - 2.8} ${y + 5} ${x - 5} ${y + 2.8} ${x - 5} ${y} c ${x - 5} ${y - 2.8} ${x - 2.8} ${y - 5} ${x} ${y - 5} c ${x + 2.8} ${y - 5} ${x + 5} ${y - 2.8} ${x + 5} ${y} c S BT /F1 7 Tf ${x + 7} ${y - 6} Td (D1) Tj ET`;
  page.node.setFontDictionary(N('F1'), font.ref); const res = page.node.Resources(); res.set(N('Properties'), cx.obj({ A: a, B: b })); const some = y => [0, 1, 2, 3, 4].map(i => ring(150 + 90 * i, y)).join('\n');
  page.node.set(N('Contents'), cx.register(cx.flateStream(`0.7 w /OC /A BDC\n${some(600)}\nEMC /OC /B BDC\n${some(450)}\nEMC\n`))); pdf.catalog.set(N('OCProperties'), cx.obj({ OCGs: [a, b], D: { Order: [a, b], ON: [a, b], OFF: [] } }));
  await wipe(); await open('Layers.pdf', await pdf.save()); me(); await app.layers.open(); await until(() => $('layerpanel').querySelectorAll('.lay-one').length > 1, 4000);
  const rows = [...$('layerpanel').querySelectorAll('.lay-one')], demo = rows.find(r => /DEMO/.test(r.textContent) || /DEMO/.test(r.getAttribute('aria-label') || '')); demo.click(); await T.wait(300); app.layers.close(); await ready();
  app.setTool('select'); app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 100, ty: 100 - 242 * 1.6 + 100 }); await T.wait(100); (app.look.touch ? T.touch : T.tap).call(T, 155, 242); await until(() => app.alike.showing, 6000); const key = k => document.querySelector(`.alike [data-k="${k}"]`); await until(() => key('make') && !app.alike.run.busy); key('make').click(); await until(() => app.markups.some(m => m.type === 'count')); app.setTool('select');
  same(app.markups.find(m => m.type === 'count').pts.length, 5, 'only those on the layer that is on are counted'); const list = [...app.markups]; app.layers.reset(); await ready(); same(app.markups.length, list.length, 'switched on again nothing goes');
  app.markups.push(pin(0)); app.changed(); const { lists } = await (await import('/js/trade-lists.js')).buildLists(app, ['Electrical'], { kind: 'pdf', sheets: 'sheets' }, { say() {}, breath: async () => true }); ok(lists.length === 1, 'and a list can be made');
});

await part('A lock against changes, and a file that cannot be written', async () => {
  await wipe(); await open('Secured.pdf', await bytesOf('/tests/test-a1-secured.pdf')); app.ui.closeSheet(); me(); await go(0); const k = app.doc.pageInfo.k; app.pushUndo(); app.markups.push(pin(0, { k, p: { x: 300 * k, y: 300 * k } })); app.changed(); app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); const one = btn('On this sheet') || [...$('sheet').querySelectorAll('button')].find(b => /^(On this sheet|Put on (all|both))/.test(b.textContent.trim())); if (one) { one.click(); await until(() => app.markups.some(m => m.rs)); }
  const was = facts(), bytes = await app.buildPdf({}); ok(app.markups.some(m => m.rs), 'a stamp can be put on it'); await wipe(); await open('Secured.pdf', bytes); app.ui.closeSheet(); same(facts(), was, 'and pin, reply and stamp are in its PDF');
  app.doc.writable = false; app.defects.lists(); await T.wait(100); ok(/^This PDF cannot be written/.test(says()), `lists: ${says().slice(0, 90)}`); app.ui.closeSheet(); app.doc.writable = true;
});

await part('A count over the whole sheet, and stamps', async () => {
  await wipe(); await open('Rev A.pdf', await bytesOf('/tests/test-symbols.pdf')); me(); const { w, h, k } = await app.viewer.pageInfo(0), at = [[60, 60], [w - 60, 60], [60, h - 260], [w - 120, h - 60], [w / 2, h - 60]];
  app.markups = [{ id: 'COUNTAAAAAAAAAAA', type: 'count', page: 0, k, made: 0, color: '#16a34a', size: 1, opacity: 1, label: 'D1', pts: at }, { id: 'RUNAAAAAAAAAAAAA', type: 'path', page: 0, k, made: 0, color: '#2563eb', width: 1.5, opacity: 1, fontSize: 10, pts: [[20, 40], [w - 30, 40], [w - 30, h - 200]] }]; app.changed(); await stamps(); await go(0);
  same(spots(), PLACES, 'it goes where it would go without them'); const s = app.markups.find(m => m.rs && m.page === 0).rect; ok(!at.some(([x, y]) => x > s.x - 6 && x < s.x + s.w + 6 && y > s.y - 6 && y < s.y + s.h + 6), 'and lies on no tick');
});

await part('A form', async () => {
  // Three sheets with fields to be filled in where a stamp likes to stand: in the corners and along the foot.
  const pdf = await L.PDFDocument.create(), form = pdf.getForm(); for (let i = 0; i < 3; i++) { const p = pdf.addPage([842, 595]); p.drawRectangle({ x: 20, y: 20, width: 802, height: 555, borderWidth: 1, borderColor: L.rgb(0.2, 0.2, 0.2) }); [[560, 30, 250, 130], [30, 30, 250, 130], [30, 435, 250, 130], [560, 435, 250, 130]].forEach(([x, y, width, height], n) => { const f = form.createTextField(`f${i}.${n}`); f.enableMultiline(); f.addToPage(p, { x, y, width, height, borderWidth: 0 }); }); }
  await wipe(); await open('Form.pdf', await pdf.save()); me(); await stamps(); app.pushUndo(); app.markups.push(pin(0, { p: { x: 420, y: 300 } })); app.changed(); app.doc.form = { 'f0.0': 'Seen on site' }; app.touch(); await go(0);
  const over = []; for (let i = 0; i < 3; i++) { const p = await app.doc.pdf.getPage(i + 1), vp = p.getViewport({ scale: 1 }), s = app.markups.find(m => m.rs && m.page === i).rect; for (const a of await p.getAnnotations()) if (a.subtype === 'Widget') { const [x0, y0] = vp.convertToViewportPoint(a.rect[0], a.rect[1]), [x1, y1] = vp.convertToViewportPoint(a.rect[2], a.rect[3]), l = Math.min(x0, x1), t = Math.min(y0, y1), r = Math.max(x0, x1), b = Math.max(y0, y1); if (l < s.x + s.w && r > s.x && t < s.y + s.h && b > s.y) over.push(a.fieldName); } }
  same(over, [], 'no stamp lies on a field that is to be filled in'); app.viewer.fit(); await T.wait(300); await shot(`${tag}-form`);
  const was = facts(), bytes = await app.buildPdf({}); await wipe(); await open('Form.pdf', bytes); same(facts(), was, 'its PDF has stamps, pin and reply'); same((await (await app.doc.pdf.getPage(1)).getAnnotations()).filter(a => a.fieldName === 'f0.0').map(a => a.fieldValue), ['Seen on site'], 'and what was filled in');
});
