// More of what comes in from somebody unkind, or is only named oddly (the first round of it is unkind.js): a backup that is sound on the outside, with an
// address on the web or nonsense in what lies beside the markups; a field of a form and a trade that are called like something JavaScript has in every
// table; a trade of forty letters without a gap; a drawing whose name is cut in the middle of an emoji.
//   node tests/drive.mjs tests/features/comes-in.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const { hands } = await import('/tests/hands.js'), { $, sheet, until, same, says, btn, press, files, phone } = hands({ app, T, hand, ok }), { newId } = await import('/js/tools.js'), store = await import('/js/store.js'), { zip, unzip } = await import('/js/office.js'), { arch } = await import('/tests/overlay-pair.js'), L = app.PDFLib;
const bytesOf = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), shut = async () => { while (app.ui.boxOpen()) app.ui.closeSheet(); await app.whenFree(); }, tag = `comes-in-${app.look.name}${document.documentElement.dataset.theme === 'dark' ? '-dark' : ''}`;
const errors = [], went = []; addEventListener('error', e => { if (!/ResizeObserver/.test(e.message)) errors.push(e.message); }); addEventListener('unhandledrejection', e => errors.push(`rejected ${e.reason && e.reason.message}`)); addEventListener('securitypolicyviolation', e => went.push(e.blockedURI));
const web = () => [...performance.getEntriesByType('resource').map(e => e.name).filter(n => /tracker\.example/.test(n))], calm = what => { ok(!errors.length, `${what}: nothing went wrong ${errors.slice(0, 2)}`); errors.length = 0; };
const pin = (n, more) => ({ id: newId(), type: 'pin', page: 0, k: 1, n, p: { x: 200 + 60 * n, y: 300 }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: `Pin ${n}`, ...more });
for (const k of ['trades', 'lists', 'jobs', 'me']) app.prefs[k] = null;

// ---- a backup ----
await T.fresh('/tests/defects.pdf', 'Plan.pdf'); await until(() => app.doc && app.doc.pageCount === 3); app.markups.push(pin(1, { trade: 'Fire', due: '2026-12-01' })); app.changed();
await app.overlay.add('Arch.pdf', await arch(L)); await until(() => app.overlay.layers().length || $('sheet').querySelector('.page-grid button')); if (!app.overlay.layers().length) $('sheet').querySelector('.page-grid button').click(); await until(() => app.overlay.layers().length && !app.overlay.layers()[0].busy); await app.overlay.idle(); await shut(); await app.saveNow();
{
  let given = null; const { deliver, alert } = app.ui, told = []; app.ui.deliver = async b => { given = new Uint8Array(await b.arrayBuffer()); }; await app.backup.make(); await until(() => given); app.ui.deliver = deliver; app.ui.alert = (a, b) => told.push(`${a}. ${b}`);
  const parts = unzip(given), meta = JSON.parse(new TextDecoder().decode(parts.get('backup.json'))), d = meta.docs.find(x => x.id === app.doc.id), pin1 = d.markups[0].id;
  const bring = async (change, prefs = {}) => { const c = structuredClone(d); change(c); c.id = newId(); told.length = 0; const log2 = console.error; console.error = (...a) => { errors.push(String(a[0] && a[0].message || a[0])); }; await app.backup.restore(new File([zip([...[...parts].filter(([n]) => /^overlays/.test(n)).map(([name, data]) => ({ name, data })), { name: 'backup.json', data: JSON.stringify({ ...meta, docs: [c], assets: {}, library: [], prefs }) }, { name: `drawings/${c.id}.pdf`, data: parts.get(`drawings/${d.id}.pdf`) }])], 'b.zip')); console.error = log2; if (/^Backup restored\. 1 drawing added/.test(told.join())) await app.openStored(c.id); await T.wait(150); return app.doc && app.doc.id === c.id; };
  ok(await bring(() => {}) && app.overlay.layers().length === 1 && app.overlay.layers()[0].color === d.over.layers[0].color, 'a backup that is sound brings the drawing with its overlay'); calm('sound');
  ok(await bring(c => { c.over.layers.push({ ...c.over.layers[0], id: newId(), name: 'Theirs.pdf', color: 'red;background-image:url(https://tracker.example/c.png)' }); c.over.cur = c.over.layers[1].id; }) && app.overlay.layers().length === 1, 'an overlay with an address for a colour stays out, the one beside it is there'); await app.overlay.idle(); await T.wait(500); same([...web(), ...went], [], 'and nothing is asked of the web'); await shut(); calm('an address for a colour');
  for (const [what, change] of Object.entries({ 'overlays that are none': c => { c.over.layers = [null, 5, {}]; }, 'a list of overlays that is none': c => { c.over.layers = 5; }, 'words not sent that are none': c => { c.drafts = { [`reply:${pin1}`]: { text: 'Soon', at: 5 }, x: null }; }, 'scales that are none': c => { c.vps = 'x'; } })) {
    ok(await bring(change), `${what}: the drawing comes in, and opens`); if (/words/.test(what)) same(app.drafts.list().map(x => x.text), ['Soon'], 'with the words that are some'); if (/scales/.test(what)) { app.setcheck.open(); ok(await until(() => document.querySelector('.set-sum') && !sheet.querySelector('.work')), 'and its set can be checked'); }
    await shut(); await app.saveNow(); calm(what);
  }
  // A logo that is no picture: with it no report could be made, and it would stay in the settings.
  const { report } = app.prefs, pic = document.createElement('canvas'); pic.width = 60; pic.height = 20; const good = pic.toDataURL('image/png'); for (const [what, logo, is] of [['a logo that is no picture', 'data:image/png;base64,AAAA', null], ['half a logo', good.slice(0, 60), null], ['a logo', good, good]]) { app.prefs.report = null; await bring(() => {}, { report: { title: 'T', logo, logoW: 60, logoH: 20 } }); ok(app.prefs.report.logo === is && app.prefs.report.title === 'T', `${what}: ${is ? 'is taken over' : 'stays out, what stands beside it is taken over'}`); }
  app.prefs.report = report; calm('a logo'); app.ui.alert = alert;
  // And whatever got as far as the page: a picture from the web is not fetched.
  const e = document.createElement('i'); e.style.cssText = 'position:fixed;width:9px;height:9px;background-image:url(https://tracker.example/x.png)'; document.body.append(e); ok(await until(() => went.length, 4000), `the page takes no picture from the web: ${went}`); e.remove();
}
app.drafts.list().forEach(x => app.drafts.drop(x.key));

// ---- a PDF with a cloud that has a corner a thousand kilometres away ----
{
  const doc = await L.PDFDocument.load(await bytesOf('/tests/test-a1.pdf')), page = doc.getPages()[0], ctx = doc.context, add = o => page.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Rect: [60, 60, 400, 300], F: 4, C: [1, 0, 0], BE: { S: 'C', I: 1 }, ...o })));
  add({ Subtype: 'Polygon', IT: 'PolygonCloud', Vertices: [1e39, -1e39, 60, 60, 400, 60, 400, 300] }); add({ Subtype: 'Square', Rect: [60, 60, 3e9, 3e9] }); add({ Subtype: 'Square' }); const log2 = console.warn; console.warn = () => {};
  await app.openBytes('Far.pdf', await doc.save()); ok(await until(() => app.doc.name === 'Far.pdf' && app.markups.length === 3 && !app.el.layer.classList.contains('loading')), 'a damaged cloud: the drawing opens'); for (const m of app.markups) { app.select(m.id); await T.wait(30); } app.select(null); await T.wait(1500);
  const out = await app.buildPdf({ flatten: true }); console.warn = log2; ok(out.length < 1e6, `and goes out again (${out.length} bytes)`); await app.saveNow(); calm('a damaged cloud');
}

// ---- a form, with fields that are called like things of JavaScript ----
{
  const doc = await L.PDFDocument.create(), page = doc.addPage([600, 800]), form = doc.getForm(), names = ['constructor', 'toString', 'Builder']; names.forEach((n, i) => { const f = form.createTextField(n); if (i) f.setText(`Was ${i}`); f.addToPage(page, { x: 50, y: 600 - 60 * i, width: 300, height: 24 }); }); form.createCheckBox('valueOf').addToPage(page, { x: 50, y: 300, width: 20, height: 20 });
  await app.openBytes('Form.pdf', await doc.save()); await until(() => app.doc.name === 'Form.pdf' && app.el.fields.querySelectorAll('.fld').length === 4); await T.wait(150);
  const at = n => app.el.fields.querySelectorAll('.fld')[n].textContent; same([at(0), at(1), at(2), !!app.el.fields.querySelectorAll('.fld')[3].querySelector('.fld-tick')], ['', 'Was 1', 'Was 2', false], 'each field shows what is in it');
  await app.forms.tap('0:0'); await T.wait(80); const i = sheet.querySelector('input'); same(i.value, '', 'and asks for it empty'); i.value = 'x'; i.dispatchEvent(new Event('input', { bubbles: true })); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); app.ui.closeSheet(); await T.wait(60); same(Object.keys(app.doc.form), [], 'typed and taken away again: nothing is kept'); await app.saveNow();
  await app.forms.tap('0:1'); await T.wait(80); sheet.querySelector('input').value = 'M. Tester'; app.ui.closeSheet(); await T.wait(60); const out = await L.PDFDocument.load(await app.buildPdf({})); same(names.map(n => out.getForm().getTextField(n).getText() || ''), ['', 'M. Tester', 'Was 2'], 'and what is typed is in the file, at that field only'); calm('the form');
}

// ---- trades and names ----
await app.openBytes(`${'Northshore '.repeat(8)}A\u{1F3E2} E101.pdf`, await bytesOf('/tests/defects.pdf')); await until(() => /^North/.test(app.doc.name) && app.doc.pageCount === 3); await T.wait(150);
{
  const LONG = 'SWITCHBOARDS_AND_DISTRIBUTION_BOARDS_NEW'; app.markups.push(pin(1, { trade: 'constructor' }), pin(2, { trade: LONG })); app.changed(); app.me.set({ name: 'M. Tester', firm: '', phone: '', email: '' }); app.job.set({ number: '', address: '45 Example Street' }); app.job.setFirm(LONG, { firm: 'Example Electrical Contracting Pty Ltd', email: 'a@example.com' });
  app.prefs.lists = { kind: 'pdf', sheets: 'none' }; app.defects.lists(); await until(() => /Lists for/.test(says())); await T.wait(80); const over = () => [...sheet.querySelectorAll('.send-what')].filter(w => w.scrollWidth > w.clientWidth + 1).length;
  same(over(), 0, 'a trade of forty letters stays in its place'); await shot(`${tag}-lists`); await press('Make 2 lists'); await until(() => /2 lists are ready/.test(says()), 60000); await T.wait(80); same(over(), 0, 'and does not go under the buttons'); await shot(`${tag}-ready`);
  const row = sheet.querySelector('.send-file[data-trade="constructor"]'); files.length = 0; if (app.look.pc) { await press('Mail', row); ok(await until(() => files.length), 'a list for a drawing whose name is cut within an emoji goes into a mail'); const t = new TextDecoder().decode(files[0].bytes); ok(/filename\*=UTF-8''constructor%20defects/.test(t) && !/%EF%BF%BD|\ufffd/.test(t), 'with its name whole'); files.length = 0; }
  await press('Save', sheet.querySelector('.send-file[data-trade="constructor"]')); await until(() => files.length && app.defects.handed('constructor').saved); ok(!/[\ud800-\udfff]/u.test(files[0].name), `the file: ${files[0].name}`); await shut();
  ok(app.doc.trades && Object.hasOwn(app.doc.trades, 'constructor') && !Object.hasOwn(Object, 'saved'), 'what became of it is kept with this drawing'); await app.saveNow(); ok((await store.getDoc(app.doc.id)).trades.constructor.saved.pins.length === 1, 'and stored');
  await app.openBytes('Other.pdf', await bytesOf('/tests/defects.pdf')); await until(() => app.doc.name === 'Other.pdf'); app.markups.push(pin(1, { trade: 'constructor' })); app.changed(); ok(!app.defects.handed('constructor').saved, 'and another drawing knows of no list'); calm('trades');
}
for (const k of ['trades', 'lists', 'jobs', 'me']) app.prefs[k] = null; app.savePrefs(); for (const d of await store.listDocs()) await app.removeStored(d.id);
