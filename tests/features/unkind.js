// A PDF, a symbol set and a backup made by somebody unkind: a script in every name and every word, records that make no sense, settings that are none.
// Nothing in them runs, the drawing is shown, what cannot be used is left out or refused with a sentence, and Redline starts again afterwards.
// (tests/unkind-test.mjs asks the same of the parts, without the app.)
const L = app.PDFLib, N = L.PDFName.of, X = s => L.PDFHexString.fromText(s), { importPdf } = await import('/js/pdf-export.js'), { sampleMarkups } = await import('/tests/sample-markups.mjs'), { zip, unzip } = await import('/js/office.js');
const until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return true; await T.wait(50); } return false; }, $ = s => document.querySelector(s), box = $('#sheet'), said = () => (box.hidden ? '' : box.innerText);
const EVIL = '"><img src=x onerror="(window.top.__bad=window.top.__bad||[]).push(1)"><script>window.top.__bad=[2]</script>', short = EVIL.slice(0, 70);
const errors = [], hear = w => { w.addEventListener('error', e => { if (!/ResizeObserver/.test(e.message)) errors.push(e.message); }); w.addEventListener('unhandledrejection', e => errors.push(`rejected ${e.reason && e.reason.message}`)); }; hear(window);
const calm = what => { ok(!window.__bad && !errors.length && !$('img[src="x"]'), `${what}: no script of theirs ran and nothing went wrong ${errors.slice(0, 2)}`); errors.length = 0; window.__bad = undefined; };
app.prefs.author = 'M. Tester';

// ---- a PDF ----
await T.fresh('/tests/test-features.pdf', 'Good.pdf'); await until(() => app.doc && app.doc.name === 'Good.pdf');
const kinds = new Set(), base = sampleMarkups(0).filter(m => m.type !== 'stamp' && !m.photo && !kinds.has(m.type) && kinds.add(m.type)).map((m, i) => ({ ...m, id: `b${i}`, text: EVIL, label: short, note: EVIL, name: EVIL, by: EVIL, trade: m.type === 'pin' ? short : undefined, due: m.type === 'pin' ? '2026-12-01' : undefined, talk: [{ id: `t${i}`, by: EVIL, at: '2026-12-10T09:00:00Z', text: EVIL }] }));
app.markups = base.map(m => JSON.parse(JSON.stringify(m))); app.changed(); await T.wait(200);
{
  const pdf = await L.PDFDocument.load(await app.buildPdf({}), { updateMetadata: false }), ctx = pdf.context, page = pdf.getPages()[0], add = o => { const r = ctx.register(ctx.obj({ Type: 'Annot', Rect: [60, 60, 120, 90], F: 4, T: X(EVIL), Contents: X(EVIL), Subj: X(EVIL), ...o })); page.node.addAnnot(r); return r; };
  const mains = page.node.Annots().asArray().map(r => ctx.lookup(r)).filter(d => d.get(N('RedlineData'))), odd = [null, EVIL, 1e308, {}, [], [[null, 'x']]]; let n = 0;
  for (const d of mains) { const rec = JSON.parse(d.lookup(N('RedlineData')).decodeText()); for (const key of ['rect', 'pts', 'p', 'k', 'color', 'photo', 'type', 'box'].filter(k => k in rec.m || k === 'photo')) { const c = d.clone(), id = `x${n}`; c.delete(N('RedlinePart')); c.set(N('NM'), X(id)); c.set(N('RedlineData'), X(JSON.stringify({ ...rec, m: { ...rec.m, id, [key]: odd[n++ % odd.length] } }))); page.node.addAnnot(ctx.register(c)); } }
  const sq = add({ Subtype: 'Square', C: [1, 0, 0], NM: X(EVIL) }); add({ Subtype: 'Text', IRT: sq, RT: 'R' }); add({ Subtype: 'Text', IRT: sq, StateModel: X('Review'), State: X('Accepted') }); add({ Subtype: 'FreeText', DA: X('/Helv 9 Tf 0 g'), RC: X(`<body><p>${EVIL}</p></body>`) });
  const layer = ctx.register(ctx.obj({ Type: 'OCG', Name: X(EVIL) })); const layers = pdf.catalog.lookup(N('OCProperties')); layers.lookup(N('OCGs')).push(layer); const order = layers.lookup(N('D')).lookup(N('Order')); if (order) order.push(layer); const mark = ctx.register(ctx.obj({ Title: X(EVIL), Dest: [page.ref, N('Fit')] })); pdf.catalog.set(N('Outlines'), ctx.register(ctx.obj({ First: mark, Last: mark, Count: 1 }))); pdf.setTitle(EVIL);
  pdf.catalog.set(N('RedlineInfo'), X(JSON.stringify({ job: { number: EVIL, address: EVIL, rev: EVIL }, trades: { [EVIL]: { firm: EVIL } } })));
  await fetch('/__save?name=unkind.pdf', { method: 'POST', body: await pdf.save() });
  app.markups = []; app.changed(); errors.length = 0;
  await T.fresh('/tests/out/unkind.pdf', `Plan ${short.replace(/["<>/\\]/g, '')}.pdf`); await until(() => app.doc && /^Plan/.test(app.doc.name)); await T.wait(700);
  const mine = app.markups.filter(m => /^b\d/.test(m.id)); ok(mine.length === mains.length && mains.length > 12 && app.markups.length > mains.length + 20, `the drawing opens with all that is sound on it (${mine.length} of ${mains.length}), and the rest as what it is in the file (${app.markups.length} in all)`); calm('opened');
}
const one = app.markups.find(m => m.type === 'pin' && /^b/.test(m.id));
for (const m of app.markups.slice(0, 60)) { app.select(m.id); app.ui.refresh(); } app.replies.open(one); await T.wait(300); ok(document.body.innerText.includes('<img src=x'), 'the words are shown as words'); await shot('unkind-reply'); calm('markups picked, a reply read');
for (const name of ['files', 'sheets', 'layers', 'symbols', 'props', 'measure', 'find', 'defects', 'replies']) { app.ui.closeSheet(); app.ui.togglePanel(name); await T.wait(300); if (['layers', 'defects'].includes(name)) await shot(`unkind-${name}`); }
if (!app.table.open) app.table.toggle(); await T.wait(400); await shot('unkind-table'); app.table.toggle(); calm('every panel and the table opened');
{
  const got = []; const { deliver } = app.ui; app.ui.deliver = (b, name) => got.push([name, b]);
  for (const kind of ['docx', 'xlsx', 'pdf']) { await app.report.build(kind); await until(() => got.some(g => g[0].endsWith(kind))); }
  const back = await importPdf(L, new Uint8Array(await app.buildPdf({}))), flat = await app.buildPdf({ flatten: true }); app.ui.deliver = deliver;
  ok(got.length === 3 && back.markups.filter(m => /^b\d/.test(m.id)).length === base.length && flat.length > 1000, `reports, an editable and a flattened copy are made of it (${got.map(g => g[0].split('.').pop())})`); calm('handed on');
}

// ---- a symbol set ----
await T.fresh('/tests/test-features.pdf', 'Good.pdf'); await until(() => app.doc && app.doc.name === 'Good.pdf'); while (app.ui.boxOpen()) app.ui.closeSheet();
const V = { w: 20, h: 20, items: [{ d: 'M0 0L10 10', s: '#000000' }] }, bring = async symbols => { const log2 = console.error; console.error = () => {}; await app.kit.importFile(new File([JSON.stringify({ name: EVIL, symbols })], 'set.redlinekit')); console.error = log2; await T.wait(150); return said(); };
await bring([{ ...V, name: EVIL, key: 'a', tag: short, group: EVIL }, { ...V, name: 'no colour', items: [{ d: 'M0 0L10 10', s: EVIL }] }, { ...V, name: 'no size', w: 1e300 }, { ...V, name: 'no place', items: [{ t: 'x', x: null, y: 2, z: 3 }] }]);
ok(app.kit.entries().filter(e => e.kit === EVIL).length === 1, 'of a symbol set only what can be drawn comes in'); app.kit.open(); await T.wait(400); await shot('unkind-tray'); calm('the tray opened'); while (app.ui.boxOpen()) app.ui.closeSheet();
ok(/not a symbol set/.test(await bring([{ ...V, w: 1e300 }])), 'and a set with nothing in it that can be drawn is refused with a sentence'); while (app.ui.boxOpen()) app.ui.closeSheet(); calm('refused');

// ---- a backup ----
{
  app.markups = [{ ...base.find(m => m.type === 'rect'), id: 'keep' }]; app.changed(); await app.saveNow(); let given = null; const { deliver, alert } = app.ui; app.ui.deliver = async b => { given = new Uint8Array(await b.arrayBuffer()); }; await app.backup.make(); await until(() => given); app.ui.deliver = deliver;
  const parts = unzip(given), meta = JSON.parse(new TextDecoder().decode(parts.get('backup.json'))), d = meta.docs.find(x => x.id === app.doc.id), was = localStorage.getItem('redline.prefs'), told = []; app.ui.alert = (a, b) => told.push(`${a}. ${b}`);
  const list = [null, 5, EVIL, { id: EVIL, name: EVIL }], theirs = { ...d, id: 'theirs', name: `Theirs ${EVIL}.pdf`, synced: 7, form: EVIL, revu: { a: 5 }, pageIndex: EVIL, markups: [...d.markups, { ...d.markups[0], id: 'q', rect: EVIL }, { ...d.markups[0], id: 'r', page: 99 }, null, 5, { ...d.markups[0], id: 'later', type: 'balloon' }] };
  const prefs = { author: 5, signature: EVIL, favourites: list, stamps: [EVIL, 5], me: { also: 5 }, jobs: list, trades: 5, reviewStamps: list, setFine: list, setBlocks: list, report: { logo: 'https://tracker.example/logo.png', title: {} } };
  for (const k of ['signature', 'favourites', 'reviewStamps', 'trades', 'me', 'jobs']) delete app.prefs[k]; app.prefs.author = ''; app.prefs.report = { title: '' };
  const restore = async m => { told.length = 0; const c = console.error; console.error = () => {}; await app.backup.restore(new File([zip([{ name: 'backup.json', data: typeof m === 'string' ? m : JSON.stringify(m) }, { name: 'drawings/theirs.pdf', data: parts.get(`drawings/${d.id}.pdf`) }])], 'b.zip')); console.error = c; return told.join(' '); };
  const s = await restore({ ...meta, docs: [null, 5, { id: 5 }, theirs], library: [...list, ...meta.library], assets: { a: null, b: { kind: 'vec', w: 1, h: 1, items: EVIL } }, prefs });
  ok(/^Backup restored\. 1 drawing added/.test(s) && /4 markups in it could not be read and were left out\./.test(s), `the drawing in it comes in, and what was left out is said: ${s.slice(0, 150)}`);
  ok(!app.prefs.signature && !app.prefs.favourites.length && !(app.prefs.reviewStamps || []).length && !app.prefs.trades && !(app.prefs.report || {}).logo && app.prefs.author === '', `no setting is taken that is none ${JSON.stringify([app.prefs.favourites, app.prefs.report])}`);
  ok(await app.openStored('theirs').then(() => app.doc.id === 'theirs' && app.markups.map(m => m.id).join() === 'keep,later'), 'it opens, with its markup, and one of a kind that only a later Redline knows is kept'); app.select('later');
  { const back = await importPdf(L, new Uint8Array(await app.buildPdf({}))); ok(back.markups.length === 1 && (await app.buildPdf({ flatten: true })).length > 1000, 'and it can be exported'); }
  app.ui.refresh(); await T.wait(300); calm('restored');
  for (const [m, what] of [['{"redlineBackup":1', 'one that is cut short'], [{ redlineBackup: 2 }, 'one of another kind'], ['[]', 'a list']]) ok(/^That backup would not open\./.test(await restore(m)), `${what} is refused with a sentence`);
  // And once more from the start, on what is stored now.
  await app.saveNow(); const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:700px;z-index:999;border:0;background:#fff'; f.src = '/'; document.body.append(f); await until(() => f.contentWindow.document.readyState !== 'loading' && f.contentWindow.location.href !== 'about:blank'); hear(f.contentWindow);
  const up = await until(() => f.contentWindow.redline && f.contentWindow.redline.kit); const there = f.contentWindow.redline; await there.openBytes('Next.pdf', new Uint8Array(await (await fetch('/tests/test-features.pdf')).arrayBuffer())); await there.kit.open(); await T.wait(500); await shot('unkind-again'); ok(up && [...f.contentWindow.document.querySelectorAll('button')].some(b => /signature/.test(b.innerText)), 'Redline starts again, opens a drawing, and the tray opens'); calm('started again'); f.remove();
  app.ui.alert = alert; localStorage.setItem('redline.prefs', was);
}
