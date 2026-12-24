// The report on a drawing that came from Revu, and the small things around a day's work: messages that go in time and stay
// clear of the bars, Esc, Undo after a new revision is checked, and backups. Every drawing and name in here is invented.
//   node tests/drive.mjs tests/features/report-more.js [--phone] [--dark]
const store = await import('/js/store.js'), { unzip } = await import('/js/office.js'), L = app.PDFLib, N = L.PDFName.of, S = s => L.PDFString.of(s);
const $ = id => document.getElementById(id), phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `report-more${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const words = id => ($(id).hidden ? '' : $(id).innerText.replace(/\s+/g, ' ').trim()), sheet = () => words('sheet'), toast = () => words('toast'), hint = () => words('hint');
// With nothing to say the line shows the first step of the tool in hand; on a phone Select has none.
const { PROMPT } = await import('/js/tooldefs.js'), resting = () => hint() === (innerWidth < 720 ? '' : PROMPT.select[matchMedia('(pointer: coarse)').matches ? 'tap' : 'click']);
const button = (label, root = document) => [...root.querySelectorAll('button')].find(b => b.getClientRects().length && [b.textContent.trim(), b.getAttribute('aria-label')].includes(label));
const press = async (label, root) => { const b = button(label, root); if (!b) return ok(false, `there is a button "${label}"; the sheet says: ${sheet().slice(0, 200)}`); b.click(); await T.wait(100); };
const more = async line => { $('btn-more').click(); await T.wait(80); const b = [...$('sheet').querySelectorAll('.choice')].find(x => x.querySelector('b').textContent === line); if (b) b.click(); else ok(false, `the menu has "${line}"`); await T.wait(80); };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.message}`); } app.carry.stop(); app.compare.stop(); app.ui.closeSheet(); app.setTool('select'); };
const wipe = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading')); await T.wait(300); };
const open = async (name, bytes) => { app.ui.closeSheet(); await wipe(); await app.openBytes(name, typeof bytes === 'string' ? new Uint8Array(await (await fetch(bytes)).arrayBuffer()) : bytes); await ready(); };
const box = async (x, y = 850) => { app.setTool('rect'); T.drag(x, y, x + 100, y + 80); await T.wait(60); app.setTool('select'); return app.markups.at(-1); };
window.confirm = () => true;
let file = null;
app.ui.deliver = async (bytes, name, mime, note) => { const b = bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : new Uint8Array(bytes); file = { bytes: b, name, mime, note }; };

/** What the Word and the PDF report say, as one line each. */
async function report(kind) {
  file = null; app.report.open(); await T.wait(80); await press(kind, $('sheet')); await until(() => file); app.ui.closeSheet();
  let t = '';
  if (kind === 'Word report') t = new TextDecoder().decode(unzip(file.bytes).get('word/document.xml')).replace(/<[^>]+>/g, ' ');
  else { const d = await app.loadPdfjs(file.bytes); for (let i = 1; i <= d.numPages; i++) t += ` ${(await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' ')}`; app.closePdf(d); }
  return t.replace(/\s+/g, ' ');
}
/** A sheet a colleague marked up in Revu: four symbols and two boxes, of which one was given a status already. With `level2`, a second sheet with two more symbols. */
async function colleagues(level2 = false) {
  const pdf = await L.PDFDocument.create(), ctx = pdf.context, p = pdf.addPage([1190, 842]); let refs = [];
  const put = (Subtype, id, x, y, w, h, o) => { const r = ctx.register(ctx.obj({ Type: 'Annot', Subtype, Rect: [x, y, x + w, y + h], F: 4, T: S('A. Colleague'), C: [1, 0, 0], NM: S(id.padEnd(16, 'X')), M: S("D:20261101090000+11'00'"), ...o })); refs.push(r); return r; };
  const light = (id, x) => put('Stamp', id, x, 500, 40, 40, { Subj: S('Downlight'), AP: { N: ctx.register(ctx.stream('1 0 0 rg 0 0 40 40 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 40] })) } });
  if (level2) { const q = pdf.addPage([1190, 842]); q.drawText('LEVEL 2 LIGHTING', { x: 300, y: 760, size: 24 }); light('UPPER0', 200); light('UPPER1', 320); q.node.set(N('Annots'), ctx.obj(refs)); refs = []; }
  p.drawText('LEVEL 1 LIGHTING', { x: 300, y: 760, size: 24 });
  for (let i = 0; i < 4; i++) light(`STAMP${i}`, 200 + i * 120);
  put('Square', 'RACK', 200, 300, 100, 60, { Subj: S('Rectangle'), Contents: S('Move this rack'), BS: { W: 2, S: 'S' } });
  const pit = put('Square', 'PIT', 400, 300, 100, 60, { Subj: S('Rectangle'), Contents: S('Pit clashes with footing'), BS: { W: 2, S: 'S' } });
  put('Text', 'STATE', 400, 300, 20, 20, { F: 30, T: S('B. Checker'), Contents: S('Accepted set by B. Checker'), State: S('Accepted'), StateModel: S('Review'), IRT: pit });
  p.node.set(N('Annots'), ctx.obj(refs));
  return new Uint8Array(await pdf.save());
}
const at = id => app.markups.find(m => m.id.startsWith(id));

// ---- the report on a drawing from Revu -------------------------------------------------------------
await part('the report', async () => {
  const author = app.prefs.author, was = { ...app.prefs.report };
  await open('E101.pdf', await colleagues());
  app.prefs.author = 'Sam Sample';
  const row = app.report.gather().counts.find(c => c.name === 'Downlight');
  const legend = app.legend.rowsFor('page').find(r => /Downlight/.test(r.label));
  ok(row && legend && row.total === 4 && legend.n === 4, `four symbols placed in Revu: ${row ? row.total : 'none'} in the list, ${legend ? legend.n : 'none'} in the legend`);
  app.report.open(); await T.wait(80);
  ok(/Downlight/.test(sheet()), 'the markups list names them'); app.ui.closeSheet();
  ok((at('PIT').review || {}).state === 'Accepted', `the checker's status is read (${JSON.stringify(at('PIT').review)})`);

  let t = await report('Word report');
  ok(!/Move this rack|Pit clashes/.test(t) && /6 markups that came with the PDF are not in this report/.test(t), 'nothing was done to them here: the report says how many it leaves out');
  app.revuPanel.setStatus([at('RACK')], 'Rejected'); await T.wait(60);
  for (const kind of ['Word report', 'PDF report']) {
    t = await report(kind);
    ok(/Move this rack\s+Rejected\s+Sam Sample/.test(t), `${kind}: a markup rejected here is in it, with its words and who said so`);
    ok(/1 markup from the PDF given a status/.test(t) && /5 markups that came with the PDF are not in this report/.test(t), `${kind}: and the others are counted right`);
    ok(!/Pit clashes/.test(t), `${kind}: a status that came with the file is not passed off as today's`);
  }
  app.undo(); await T.wait(60); t = await report('Word report');
  ok(!/Move this rack/.test(t) && /6 markups that came with the PDF/.test(t), 'undo takes it out of the report again');

  // The picture in Report details.
  app.prefs.report.logo = null; app.report.details(); await T.wait(150);
  ok(!/\bnull\b|undefined/.test(sheet()) && !!button('Choose logo', $('sheet')) && !button('Remove', $('sheet')), `Report details without a logo: "${words('sheet').split('Logo').pop().trim()}"`);
  app.ui.closeSheet();
  const c = document.createElement('canvas'); c.width = 60; c.height = 20; Object.assign(app.prefs.report, { logo: c.toDataURL('image/png'), logoW: 60, logoH: 20 });
  app.report.details(); await T.wait(150);
  ok(!!$('sheet').querySelector('.logo-box img') && !!button('Change logo', $('sheet')), 'with one it shows it');
  await press('Remove', $('sheet'));
  ok(!$('sheet').querySelector('.logo-box img') && !app.prefs.report.logo && !/\bnull\b/.test(sheet()), 'and Remove takes it away');
  app.ui.closeSheet(); app.prefs.author = author; app.prefs.report = was;
});

// ---- how many there are ----------------------------------------------------------------------------
const nudge = async id => { app.select(at(id).id); app.nudge(5, 0); app.select(null); await T.wait(60); };
await part('the figures', async () => {
  await open('E101.pdf', await colleagues(true));
  /** One line of the counts, as the list has it and as each report has it; a line that is not there is ''. */
  const same = async (name, how, want, what) => {
    const c = app.report.gather().counts.find(x => x.name === name && x.kind === how.split(' ')[0]), says = { list: c ? `${c.total} ${[...c.pages].sort().map(([p, k]) => `p${p + 1}: ${k}`).join(', ')}` : '' };
    for (const kind of ['Word report', 'PDF report']) says[kind] = ((await report(kind)).match(new RegExp(`${name} ${how} (\\d+ p1: \\d+(?:, p2: \\d+)?)`)) || [])[1] || '';
    ok(Object.values(says).every(x => x === want), `${what}: ${JSON.stringify(says)}`);
  };
  const excel = async () => { file = null; app.report.open(); await T.wait(80); await press('Excel', $('sheet')); await until(() => file); app.ui.closeSheet(); return [...new TextDecoder().decode(unzip(file.bytes).get('xl/worksheets/sheet2.xml')).matchAll(/<row.*?<\/row>/gs)].slice(1).map(r => r[0].replace(/<\/c>|<c [^>]*\/>/g, ' ').replace(/<[^>]+>/g, '').trim()).join(' | '); };
  await nudge('STAMP1'); await same('Downlight', 'Symbol placed', '6 p1: 4, p2: 2', 'one of six symbols from Revu moved, all six are counted');
  ok(/6 symbols/.test(file.note) && /2 markups that came with the PDF are not in this report/.test(file.note), `and none of them is also left out: "${file.note}"`);
  await app.extPics.ready(app.markups); app.select(at('STAMP2').id); app.copySelected(); await app.goPage(1); app.paste(true); app.select(null); await T.wait(60);
  await same('Downlight', 'Symbol placed', '7 p1: 4, p2: 3', 'one copied to the other sheet');
  const tick = async (label, ...xs) => { app.setTool('count'); app.prefs.tools.count.label = label; for (const x of xs) { T.tap(x, 600); await T.wait(40); } app.setTool('select'); };
  const label = app.prefs.tools.count.label; await tick('Data outlet', 300, 400); await tick('', 500); await app.goPage(0); await tick('Data outlet', 300); await tick('', 500, 600, 700); app.prefs.tools.count.label = label;
  await same('Data outlet', 'Counted on the drawing', '3 p1: 1, p2: 2', 'ticked off under a name on two sheets');
  await same('Counted', 'Counted on the drawing', '4 p1: 3, p2: 1', 'and without a name');
  app.select(at('UPPER0').id); app.deleteSelected(); await T.wait(60); await same('Downlight', 'Symbol placed', '6 p1: 4, p2: 2', 'one deleted');
  const x = await excel(), legend = app.legend.rowsFor('all').map(r => `${r.label} ${r.n}`).sort().join(', ');
  ok(/Downlight Symbol placed 6 4 2/.test(x) && /Counted Counted on the drawing 4 3 1/.test(x) && /Data outlet Counted on the drawing 3 1 2/.test(x), `Excel says the same: ${x}`);
  ok(legend === 'Count 4, Data outlet 3, Downlight 6', `and the legend: ${legend}`);
  app.select(at('RACK').id); app.copySelected();          // lets go of the symbol that was copied, and its picture
});

// ---- what it comes to, with a measurement that has no scale ----------------------------------------
await part('totals', async () => {
  await open('Set.pdf', '/tests/test-features-b.pdf');           // its first sheet has no scale of its own
  const mpp = 0.0254 / 72 * 100, base = { page: 0, k: 1, color: '#1d4ed8', width: 1.5, opacity: 1, fill: null, fontSize: 14 }, mk = (id, o) => ({ id, ...base, ...o }), square = (x, w) => [[x, 900], [x + w, 900], [x + w, 900 + w], [x, 900 + w]];
  const put = async list => { app.markups = list; app.changed(); await T.wait(80); }, dot = n => Array.from({ length: n }, (_, i) => [600 + i * 40, 700]);
  const ALL = [
    mk('dim', { type: 'dim', p1: { x: 200, y: 300 }, p2: { x: 400, y: 300 }, mpp }), mk('lost', { type: 'dim', p1: { x: 200, y: 340 }, p2: { x: 500, y: 340 }, mpp: null }), mk('run', { type: 'path', pts: [[200, 400], [400, 400]], mpp }),
    mk('area', { type: 'area', pts: square(200, 100), mpp }), mk('bare', { type: 'area', pts: square(400, 100), mpp: null }), mk('light', { type: 'count', label: 'Downlight', size: 1, pts: dot(4) }), mk('power', { type: 'count', label: 'Power outlet', size: 1, pts: dot(3) }),
  ];
  const excel = async () => { file = null; app.report.build('xlsx'); await until(() => file); const all = unzip(file.bytes), names = [...new TextDecoder().decode(all.get('xl/workbook.xml')).matchAll(/<sheet name="([^"]+)"/g)].map(x => x[1]); app.ui.closeSheet();
    return Object.fromEntries(names.map((n, i) => [n, [...new TextDecoder().decode(all.get(`xl/worksheets/sheet${i + 1}.xml`)).matchAll(/<row [^>]*>([^]*?)<\/row>/g)].map(r => [...r[1].matchAll(/<c r="[A-Z]+\d+"[^>]*>(?:<v>([^<]*)<\/v>|<is><t[^>]*>([^<]*)<\/t><\/is>)<\/c>/g)].map(c => (c[1] !== undefined ? Number(c[1]) : c[2])))])); };
  const panel = async () => { if (app.ui.panel !== 'measure') await app.ui.togglePanel('measure'); await T.wait(150); return [...$('sheet').querySelectorAll('.ms-row')].map(b => [b.querySelector('.ms-name').firstChild, b.querySelector('small'), b.querySelector('.num')].filter(Boolean).map(e => e.textContent).join(' ')); };
  const two = +(400 * mpp).toFixed(3), one = (200 * mpp).toFixed(2), flat = (100 * 100 * mpp * mpp).toFixed(2);

  await put(ALL); let x = await excel(), t = '';
  const line = (name, first) => x[name].find(r => r[0] === first) || [];
  ok(!/NaN|\? m/.test(JSON.stringify(x)), 'Excel: NaN stands nowhere, nor "? m"');
  ok(x.Measurements.filter(r => r[1] === 'no scale').length === 2 && x.Measurements.filter(r => typeof r[1] === 'number').length === 3, `Excel, Measurements: "no scale" where there is none (${JSON.stringify(x.Measurements.slice(1))})`);
  ok(line('Details', 'Lengths, m').join() === `Lengths, m,${two},1 without scale` && /^Areas, m²,[\d.]+,1 without scale$/.test(line('Details', 'Areas, m²').join()), `Excel, Details: the sum, and that one is not in it (${JSON.stringify(x.Details.slice(-4))})`);
  ok(!x.Details.some(r => r[1] === 7) && x.Details.some(r => /Downlight/.test(r[0]) && r[1] === 4) && x.Details.some(r => /Power outlet/.test(r[0]) && r[1] === 3), 'and four lights and three outlets are not seven of anything');
  for (const kind of ['Word report', 'PDF report']) { t = await report(kind); ok(!/NaN|\? m/.test(t) && /Length no scale/.test(t) && t.includes(`Total length ${two.toFixed(2)} m, 1 without scale`) && t.includes(`Total area ${flat} m², 1 without scale`), `${kind}: the same (${(/Total length.{0,60}/.exec(t) || ['no total'])[0]})`); }
  let rows = await panel(); ok(rows.join(' | ') === `Runs 1 ${one} m | Lengths 2, 1 without scale ${one} m | Areas 2, 1 without scale ${flat} m² | Downlight 4 | Power outlet 3`, `Measurements: ${rows.join(' | ')}`); await shot(`${tag}-totals`); app.ui.closeSheet();

  // None of them has one, and all of them have.
  await put(ALL.filter(m => ['lost', 'bare'].includes(m.id))); x = await excel(); rows = await panel(); app.ui.closeSheet();
  ok(line('Details', 'Lengths, m').join() === 'Lengths, m,no scale' && line('Details', 'Areas, m²').join() === 'Areas, m²,no scale' && rows.join(' | ') === 'Lengths 1 no scale | Areas 1 no scale', `none with a scale: no figure, and no nought (${JSON.stringify(x.Details.slice(-2))}; ${rows.join(' | ')})`);
  await put(ALL.filter(m => m.mpp)); x = await excel(); t = await report('Word report'); ok(line('Details', 'Lengths, m').join() === `Lengths, m,${two}` && !/without scale|no scale/.test(t + JSON.stringify(x)), 'all with one: not a word about it');
});

// ---- the statuses given here -----------------------------------------------------------------------
await part('statuses', async () => {
  const author = app.prefs.author, both = async (re, what) => { for (const kind of ['Word report', 'PDF report']) { const t = await report(kind); ok(re.test(t), `${kind}: ${what}${re.test(t) ? '' : `, not "${t.slice(-260)}"`}`); } };
  app.prefs.author = 'Sam Sample'; await open('E101.pdf', await colleagues());
  app.revuPanel.setStatus([at('RACK')], 'Rejected'); await nudge('RACK');
  await both(/Move this rack\s+Rejected\s+Sam Sample/, 'a markup from Revu that was rejected and then moved keeps its status');
  await nudge('PIT'); ok(!/Pit clashes with footing\s+Accepted/.test(await report('Word report')), 'a status that came with the file is not passed off as given here, also when its box is moved');
  // Brought to the next revision, checked, saved and opened again.
  const plain = await L.PDFDocument.create(); plain.addPage([1190, 842]).drawText('LEVEL 1 LIGHTING   REV B', { x: 300, y: 760, size: 24 });
  await T.choose('carry-file', URL.createObjectURL(new Blob([await plain.save()])), 'E101 rev B.pdf', 'application/pdf'); await until(() => /Bring over 6/.test(sheet())); await press('Bring over 6 markups');
  await until(() => app.carry.active); await T.wait(300); for (let i = 0; i < 12 && !button('Done', $('carrybar')); i++) { button('Keep', $('carrybar')).click(); await T.wait(200); } await press('Done', $('carrybar'));
  ok(app.doc.name === 'E101 rev B.pdf' && app.markups.length === 6, 'the markups are on revision B now'); await both(/Move this rack\s+Rejected\s+Sam Sample/, 'the status is in the report on revision B');
  await open('E101 rev B.pdf', await app.buildPdf()); ok(/Move this rack\s+Rejected\s+Sam Sample/.test(await report('Word report')), 'and after revision B was saved and opened again');
  // Nobody typed a name in Settings.
  app.prefs.author = ''; await open('E101.pdf', await colleagues()); app.revuPanel.setStatus([at('RACK')], 'Completed'); await open('E101.pdf', await app.buildPdf());
  await both(/Move this rack\s+Completed\s+Redline/, 'a status given without a name is still there after saving and opening again');
  app.prefs.author = 'Sam Sample'; ok(/Move this rack\s+Completed/.test(await report('Word report')), 'and when a name is typed in after that'); app.prefs.author = author;
});

// ---- the picture at the top of the PDF -------------------------------------------------------------
await part('the logo', async () => {
  const was = { ...app.prefs.report }, c = document.createElement('canvas'); c.width = 600; c.height = 180; c.getContext('2d').fillRect(0, 0, 600, 180);
  Object.assign(app.prefs.report, { logo: c.toDataURL('image/png'), logoW: 600, logoH: 180 });
  await open('ES0001-E101 Example Apartments Electrical Services Level 1 Power and Lighting Tender Issue.pdf', await colleagues()); await report('PDF report'); Object.assign(app.prefs.report, was);
  // 150 wide and 45 high, in the top right corner inside a margin of 42.
  const d = await app.loadPdfjs(file.bytes), words = (await (await d.getPage(1)).getTextContent()).items.filter(i => i.str.trim()), over = words.filter(i => i.transform[4] + i.width > 595.28 - 42 - 150 && i.transform[5] + i.height > 841.89 - 42 - 45).map(i => i.str); app.closePdf(d);
  ok(words.some(i => /Tender Issue/.test(i.str)) && !over.length, `a long drawing name is not printed across the logo${over.length ? `: "${over.join('" "')}"` : ''}`);
});

// ---- "6 links on this page" ------------------------------------------------------------------------
await part('the message about links', async () => {
  await open('Set.pdf', '/tests/test-features.pdf'); await T.wait(400);
  await more('Show links on this page'); await until(() => /links on this page/.test(hint()));
  ok(/^6 links/.test(hint()), `the message says "${hint()}"`);
  await app.goPage(1); await ready();
  ok(resting(), `turning the page takes it away (then: "${hint()}")`);
  await app.goPage(0); await ready(); await more('Show links on this page'); await until(() => /links on this page/.test(hint()));
  T.tap(150, 1634); await until(() => app.doc.pageIndex === 1); await ready();
  ok(app.doc.pageIndex === 1 && resting(), `following a link does too (then: "${hint()}")`);
  await app.goPage(0); await ready(); await more('Show links on this page'); await until(() => /links on this page/.test(hint()));
  app.ui.hint('Tap where it goes'); await app.goPage(1); await ready();
  ok(hint() === 'Tap where it goes', 'but another message that has taken its place stays'); app.ui.hint(null);
});

// ---- comparing two drawings ------------------------------------------------------------------------
await part('comparing', async () => {
  await open('Set.pdf', '/tests/test-features.pdf');
  const other = new File([await (await fetch('/tests/test-features-b.pdf')).blob()], 'Example Apartments - Electrical Services - Revision B.pdf', { type: 'application/pdf' });
  const R = id => $(id).getBoundingClientRect(), clear = id => !$(id).hidden && !$('comparebar').hidden && R(id).bottom <= R('comparebar').top;
  /** A run of two points, finished by pressing Done where a finger would. */
  const run = async () => {
    const n = app.markups.length; app.setTool('path'); await T.wait(100); app.ui.closeSheet(); T.tap(700, 700); await T.wait(450); T.tap(1300, 700); await T.wait(150);
    const d = button('Done', $('polybar')), r = d.getBoundingClientRect(), up = clear('polybar'), over = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (over) over.click(); await T.wait(100);
    const made = app.markups.length === n + 1 && !app.tools.tapping; app.tools.cancel && app.tools.cancel(); app.setTool('select');
    return { up, made };
  };
  await app.compare.begin(other); await until(() => !$('comparebar').hidden); await T.wait(200);
  ok(!!toast() && clear('toast'), `the message "${toast().slice(0, 40)}…" is clear of the bar`);
  let r = await run(); await shot(`${tag}-comparing`);
  ok(r.up && r.made, `Done is clear of the bar (${r.up}) and finishes the run (${r.made})`);
  $('comparebar').style.maxWidth = '230px'; await T.wait(150); app.ui.toast('A message'); await T.wait(60);
  ok(R('comparebar').height > 70 && clear('toast'), `also when the bar needs more lines (${Math.round(R('comparebar').height)} px high)`);
  $('comparebar').style.maxWidth = ''; const high = R('toast').bottom;
  app.compare.stop(); await T.wait(100); app.ui.toast('A message'); await T.wait(60);
  ok(R('toast').bottom > high + 20, 'and when comparing stops, messages go back down'); app.ui.toast('');
});

// ---- Esc -------------------------------------------------------------------------------------------
await part('Esc', async () => {
  await open('Set.pdf', '/tests/test-features.pdf');
  const esc = async () => { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); await T.wait(80); };
  const type = (el, v) => { el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  app.search.open(); await T.wait(150); const q = $('sheet').querySelector('input'); type(q, 'ROOM'); await esc();
  ok(!!sheet(), 'Esc in a search field with words in it leaves the sheet open'); if (q.value) type(q, ''); await esc();
  ok(!sheet(), 'and with nothing in it closes the sheet'); app.ui.closeSheet();
  app.report.details(); await T.wait(150); type($('rep-job'), 'JOB-7'); await esc();
  ok(!sheet() && (app.doc.job || {}).number === 'JOB-7', `Report details close and keep the job number (${JSON.stringify(app.doc.job)})`); app.ui.closeSheet();
  app.setTool('pin'); T.tap(600, 700); await until(() => /Pin/.test(sheet())); type($('sheet').querySelector('textarea'), 'Tray sags'); await esc();
  ok(!sheet() && app.markups.at(-1).note === 'Tray sags', 'a pin closes and keeps its note'); app.ui.closeSheet();
  app.setTool('cloud'); if (document.activeElement) document.activeElement.blur(); await esc();
  ok(app.tool === 'select', 'on the drawing Esc still puts the tool down');
});

// ---- Undo after the markups brought over were checked ----------------------------------------------
await part('undo after Done', async () => {
  await open('set A.pdf', '/tests/test-features.pdf'); for (const x of [300, 500, 700]) await box(x);
  await T.choose('carry-file', '/tests/test-features-b.pdf', 'set B.pdf', 'application/pdf'); await until(() => /Bring over 3/.test(sheet())); await press('Bring over 3 markups');
  await until(() => app.carry.active); await T.wait(400);
  for (let i = 0; i < 9 && !button('Done', $('carrybar')); i++) { button('Keep', $('carrybar')).click(); await T.wait(250); }
  await press('Done', $('carrybar')); app.ui.toast(''); await T.wait(100);
  ok(!app.carry.active && app.markups.length === 3, `three markups checked and done (${app.markups.length})`);
  $('btn-undo').click(); await T.wait(200);
  ok(app.markups.length === 0 && /all 3 markups brought over/.test(toast()) && /Redo/.test(toast()), `one Undo takes them all off, and says so: "${toast()}"`);
  app.ui.toast(''); $('btn-redo').click(); await T.wait(200);
  ok(app.markups.length === 3 && !/Undo took/.test(toast()), 'Redo puts them back, without a word about Undo');
  const extra = await box(900); app.ui.toast(''); $('btn-undo').click(); await T.wait(200);
  ok(!app.getMarkup(extra.id) && app.markups.length === 3 && !toast(), 'and Undo of something drawn later says nothing about them');
});

// ---- backups ---------------------------------------------------------------------------------------
await part('backups', async () => {
  const alert0 = app.ui.alert, Clock = Date; let told = ''; app.ui.alert = (a, b) => { told = `${a}: ${b}`; };
  const pack = async () => { file = null; await app.backup.make(); await until(() => file); return new File([file.bytes], file.name, { type: file.mime }); };
  const first = async () => { await app.openStored((await store.listDocs())[0].id); await ready(); }, names = async () => (await store.listDocs()).map(d => d.name).sort().join(' | ');
  await open('Site plan.pdf', '/tests/test-features.pdf'); await box(300); await app.saveNow();
  // Half past midnight east of Greenwich, half past eleven at night west of it: there it is another day.
  const east = new Clock().getTimezoneOffset() <= 0, now = new Clock(2026, 6, 15, east ? 0 : 23, 30).getTime();
  window.Date = class extends Clock { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  let start; try { start = await pack(); } finally { window.Date = Clock; }
  ok(/2026-07-15/.test(start.name), `the name has the date on the wall: ${start.name}`);
  ok(/^1 drawing with its markups, 0 photos and pictures, 0 tray symbols/.test(file.note), `what is in it: "${file.note}"`);

  // The same drawing goes on at the office, and two backups come from there. Here it was changed as well.
  await first(); await box(500); await app.saveNow(); const one = await pack(); await box(600); await app.saveNow(); const two = await pack();
  await wipe(); await app.backup.restore(start); await first(); await box(400); await app.saveNow();
  await app.backup.restore(one); await app.backup.restore(two);
  const three = 'Site plan (from the backup) 2.pdf | Site plan (from the backup).pdf | Site plan.pdf';
  ok(await names() === three, `two copies that came in have names of their own: ${await names()}`);
  await app.backup.restore(two);
  ok(await names() === three && /1 already up to date/.test(told), `the same backup again adds nothing: "${told}"`);

  // The list of files is showing, with another drawing open behind it.
  await open('Other.pdf', '/tests/test-features-b.pdf'); app.ui.showHome(true); await T.wait(250);
  await app.backup.restore(start); await T.wait(300);
  ok(/Other\.pdf/.test(words('home')) && /Site plan\.pdf/.test(words('home')), 'Files lists what came in, without leaving it first');
  await shot(`${tag}-files`); app.ui.showHome(false); app.ui.alert = alert0;
});
await wipe();
