// Sheet names (bookmarks, page labels) and the links between sheets.
const store = await import('/js/store.js');
const { readTitle, calm } = await import('/js/sheets.js');
const { readLink, looseName } = await import('/js/links.js');
const L = app.PDFLib, v = app.viewer, $ = id => document.getElementById(id);
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const sheetText = () => ($('sheet').hidden ? '' : $('sheet').textContent);
const press = (label, root = $('sheet')) => { const b = [...root.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || x.textContent).trim() === label); if (!b) throw new Error(`no button "${label}"`); b.click(); };
const viewNow = () => ({ page: app.doc.pageIndex, scale: v.view.scale, tx: v.view.tx, ty: v.view.ty });
const sameView = (a, b) => a.page === b.page && near(a.scale, b.scale, 1e-9) && near(a.tx, b.tx, 1e-6) && near(a.ty, b.ty, 1e-6);
const backText = () => ($('linkback').hidden ? '' : $('linkback').textContent.trim());
const until = async (test, ms = 8000) => { for (let t = 0; t < ms; t += 40) { if (test()) return true; await T.wait(40); } return false; };
const opened = [];
window.open = (...a) => { opened.push(a); return null; };

/** A PDF made here: pages [{ links: [annotation…], size }], marks (bookmarks), labels, dests. A page number stands for that page. */
async function make({ pages, marks = [], labels = null, dests = {} }) {
  const pdf = await L.PDFDocument.create(), ctx = pdf.context, N = s => L.PDFName.of(s), S = s => L.PDFHexString.fromText(s);
  const font = await pdf.embedFont(L.StandardFonts.Helvetica);
  const all = pages.map((p, i) => { const pg = pdf.addPage(p.size || [842, 595]); pg.drawText(`PAGE ${i + 1}`, { x: 40, y: 40, size: 20, font }); return pg; });
  const dest = d => (typeof d === 'string' ? L.PDFString.of(d) : [typeof d[0] === 'number' && all[d[0]] ? all[d[0]].ref : d[0], N(d[1]), ...d.slice(2)]);
  pages.forEach((p, i) => {
    if (p.links) all[i].node.set(N('Annots'), ctx.obj(p.links.map(l => ctx.register(ctx.obj({
      Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0], Rect: l.rect, ...(l.to ? { Dest: dest(l.to) } : {}), ...(l.uri ? { A: { S: 'URI', URI: L.PDFString.of(l.uri) } } : {}),
      ...(l.file ? { A: { S: 'GoToR', F: L.PDFString.of(l.file), ...(l.at ? { D: [l.at[0], N(l.at[1]), ...l.at.slice(2)] } : {}) } } : {}), ...(l.named ? { A: { S: 'Named', N: N(l.named) } } : {}),
    })))));
  });
  if (labels) pdf.catalog.set(N('PageLabels'), ctx.obj({ Nums: labels.flatMap((t, i) => [i, t == null ? { S: 'D', St: i + 1 } : { P: S(t) }]) }));
  const names = Object.keys(dests).sort();
  if (names.length) pdf.catalog.set(N('Names'), ctx.obj({ Dests: { Names: names.flatMap(k => [L.PDFString.of(k), dest(dests[k])]) } }));
  if (marks.length) {
    const root = ctx.nextRef();
    const hang = (list, up) => {
      const refs = list.map(() => ctx.nextRef());
      list.forEach((m, i) => {
        const kids = m.kids && m.kids.length ? hang(m.kids, refs[i]) : null;
        ctx.assign(refs[i], ctx.obj({ Title: S(m.t), Parent: up, ...(i ? { Prev: refs[i - 1] } : {}), ...(refs[i + 1] ? { Next: refs[i + 1] } : {}), ...(m.to != null ? { Dest: typeof m.to === 'number' ? dest([m.to, 'Fit']) : dest(m.to) } : {}), ...(kids ? { First: kids[0], Last: kids[kids.length - 1], Count: -kids.length } : {}) }));
      });
      return refs;
    };
    const top = hang(marks, root);
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: top[0], Last: top[top.length - 1], Count: top.length }));
    pdf.catalog.set(N('Outlines'), root);
  }
  return new Uint8Array(await pdf.save());
}
const open = async (name, spec) => { await app.openBytes(name, spec instanceof Uint8Array ? spec : await make(spec)); await app.sheets.ready; await T.wait(120); };

// ---- titles -----------------------------------------------------------------
for (const [t, code] of [['E102 - GROUND FLOOR - L', 'E102'], ['A-101 SITE PLAN', 'A-101'], ['DA-12', 'DA-12'], ['A-0-2040 - SITE', 'A-0-2040'], ['2134-E102 - GROUND', 'E102'], ['26-419-A-0-2040', 'A-0-2040'], ['101 - LEVEL L02', '101'], ['E101-20241105', 'E101'], ['H01', 'H01'], ['PLANS-E102', 'E102'], ['ME-2.01A - PLANT', 'ME-2.01A'], ['LEVEL 10 PLAN', ''], ['REV 2', '']]) ok(readTitle(t).code === code, `"${t}" has the number "${code}" (${readTitle(t).code})`);
ok(['Layout1', 'Model', 'Sheets and Views', 'Views', '', '--', '7'].every(t => readTitle(t).score === 0), 'clutter is worth nothing');
ok(calm('E501 - MSB-1 AND DB-GF SCHEMATIC') === 'E501 - MSB-1 and DB-GF schematic', `codes survive the quieter lettering (${calm('E501 - MSB-1 AND DB-GF SCHEMATIC')})`);
ok(calm('E101 - Ground Floor RCP') === 'E101 - Ground Floor RCP', 'a title that is not shouting is left alone');

// ---- the test set: names ----------------------------------------------------
await T.fresh('/tests/test-features.pdf');
ok(/^(Page 1|E101)/.test(app.sheets.nameOf(0)), 'a name is there at once');
await app.sheets.ready; await T.wait(400);
ok(app.sheets.nameOf(0) === 'E101 - Ground floor - Lighting' && app.sheets.nameOf(2) === 'E201 - Riser details', `names: ${[0, 1, 2].map(app.sheets.nameOf).join(' | ')}`);
ok(app.sheets.named && app.sheets.short(1) === 'E102', 'short name');
ok(/^E101 .*1 of 3$/.test($('page-label').textContent.trim()) && $('page-label').querySelector('.num').textContent === 'E101', `top bar: "${$('page-label').textContent}"`);
if (document.documentElement.dataset.look === 'phone') ok(/^" · "$/.test(getComputedStyle($('page-label').querySelector('.q'), '::before').content), 'the phone: a dot between the name of the file and the number, a comma stood by itself behind a name that is cut');
ok(app.sheets.find('e-102') === 1 && app.sheets.find('riser') === 2 && app.sheets.find('Page 3') === 2 && app.sheets.find('E999') === -1 && app.sheets.find('') === -1 && app.sheets.find(null) === -1, 'find by number, name and page');

// ---- links on the page ------------------------------------------------------
await until(() => app.links.list().length === 6);
const links = app.links.list();
ok(links.length === 6 && document.querySelectorAll('#links .lnk').length === 6, `six links on E101 (${links.length})`);
const order = [...app.el.svg.children].map(x => x.id);
ok(order.indexOf('links') >= 0 && order.indexOf('links') < order.indexOf('marks'), 'they lie under the markups');
const mid = l => [l.rect.x + l.rect.w / 2, l.rect.y + l.rect.h / 2];
const pick = test => links.find(test);
const toE102 = pick(l => l.kind === 'page' && Array.isArray(l.dest)), toRiser = pick(l => l.dest === 'riser'), web = pick(l => /example\.com/.test(l.url)), file = pick(l => l.kind === 'file'), next = pick(l => l.action), bad = pick(l => /^javascript/.test(l.url));

// Until tools.js passes taps on (one line, see the hand-over notes), the checks call the module themselves.
T.tap(...mid(toE102));
const wired = await until(() => app.doc.pageIndex === 1, 1200);
if (!wired) log('note  tools.js does not pass taps to app.links.tapAt yet: tapping is checked by calling it');
const tap = async l => {
  const [x, y] = T.c(...mid(l));
  if (wired) T.tap(...mid(l)); else app.links.tapAt({ clientX: x, clientY: y, pointerType: 'mouse' });
  await T.wait(60);
};
if (!wired) { await tap(toE102); await until(() => app.doc.pageIndex === 1); }
ok(app.doc.pageIndex === 1 && near(v.view.scale, v.fitScale, 1e-9), 'a tap goes to E102, whole page');
ok(await until(() => backText() === 'Back to E101'), `the way back is offered ("${backText()}")`);
await until(() => $('landed').childElementCount > 0);
ok($('landed').childElementCount === 1, 'where it landed lights up');
await T.wait(350);
press('Back to E101', $('linkback'));
await until(() => app.doc.pageIndex === 0 && !backText());
ok(app.doc.pageIndex === 0 && !backText(), 'back on E101, and the button is gone');
ok($('btn-pages').getBoundingClientRect().right <= innerWidth && $('btn-export').getBoundingClientRect().right <= innerWidth + 0.5, 'the top bar still fits');

// The exact view, through two links and back twice.
await T.wait(350);
const target = mid(toRiser);
v.setView({ scale: 1.7, tx: 300 - target[0] * 1.7, ty: 260 - target[1] * 1.7 }, { settle: true });
const before = viewNow();
await tap(toRiser);
await until(() => app.doc.pageIndex === 2);
const vp = (await app.doc.pdf.getPage(3)).getViewport({ scale: 1 }), [rx, ry] = vp.convertToViewportPoint(600, 900), at = v.toStage(rx, ry);
ok(near(v.view.scale, (2 * 96) / 72, 1e-6) && near(at.x, 44, 1) && near(at.y, 92, 1), `the riser detail is at the top left, at twice actual size (${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${v.view.scale.toFixed(3)})`);
await until(() => $('landed').childElementCount > 0);
await shot('sheets-landed');
const second = viewNow();
await T.wait(350);
await app.links.back(); await T.wait(350);
ok(sameView(viewNow(), before), 'Back gives exactly the page and view there was');
await app.links.forward(); await T.wait(350);
ok(sameView(viewNow(), second), 'and forward goes there again');
await app.links.back(); await T.wait(350);
v.fit();

// A stack: next sheet, next sheet, back, back.
await tap(next); await until(() => app.doc.pageIndex === 1); await T.wait(350);
ok(app.doc.pageIndex === 1 && app.links.trail === 1, 'a "next page" link');
await app.goPage(2); ok(backText() === 'Back to E101', 'turning one page keeps the way back');
await app.goPage(0); await T.wait(60);
ok(!backText(), 'gone once back there by hand');
await tap(next); await until(() => app.doc.pageIndex === 1); await T.wait(350);
await app.goPage(2); await app.goPage(1); await app.goPage(2);
ok(!backText(), 'gone after a few pages');
await app.goPage(0); await until(() => app.links.list().length === 6);
await tap(next); await until(() => app.doc.pageIndex === 1 && backText()); await T.wait(350);
press('Close', $('linkback'));
ok(!backText() && app.links.trail === 0, 'gone when closed');
await app.goPage(0); await until(() => app.links.list().length === 6); await T.wait(300);

// Web links always ask, show the whole address, and open only after a yes.
await tap(web);
ok(/https:\/\/example\.com\/spec\?item=E101/.test(sheetText()) && !opened.length, 'a web link asks first, with the full address');
await shot('sheets-web');
press('Cancel');
ok(!opened.length && $('sheet').hidden, 'Cancel opens nothing');
await tap(web); press('Open');
ok(opened.length === 1 && opened[0][0] === 'https://example.com/spec?item=E101' && opened[0][1] === '_blank' && opened[0][2] === 'noopener,noreferrer', 'Open opens it apart from Redline');
await tap(bad);
ok(/not opened/.test(sheetText()) && opened.length === 1, `a javascript link is refused: "${$('sheet').querySelector('p').textContent.slice(0, 60)}…"`);
app.ui.closeSheet();
for (const u of ['JavaScript:alert(1)', ' java\tscript:alert(1)', 'data:text/html,<b>x</b>', 'file:///C:/Windows/notes.txt', 'vbscript:x', 'ftp://example.com/x', 'http:']) {
  const l = readLink({ subtype: 'Link', unsafeUrl: u });
  ok(l && l.kind === 'web', `"${u}" is taken for an address, not a drawing`);
}

// Another file: say so when it is not here, offer it when it is.
await tap(file); await until(() => sheetText());
ok(/E900 - DETAILS\.pdf/.test(sheetText()) && /not on this device/.test(sheetText()), 'a drawing that is not here is named');
app.ui.closeSheet();
const read = u => readLink({ subtype: 'Link', unsafeUrl: u });
ok(read('E900 - DETAILS.pdf#riser').dest === 'riser' && read('a/E900.pdf#page=3').dest[0] === 2 && read('E900%20A.pdf').name === 'E900 A.pdf' && read('C:\\Jobs\\E900.pdf').name === 'E900.pdf', 'the place inside another file is read');
ok(read('file:///C:/Jobs/E900.pdf').kind === 'file' && readLink({ dest: 5 }) === null && readLink({}) === null && readLink({ url: 7 }) === null, 'odd values are survived');
ok(looseName('Jobs\\E900%20-%20Details.PDF') === looseName('E900 - DETAILS.pdf') && looseName('E900_details (markup).pdf') === looseName('E900 - DETAILS'), 'file names are compared loosely');

// Other tools take no notice; a drag that starts on a link moves the page; a markup on top wins.
app.setTool('cloud');
ok(getComputedStyle(document.querySelector('.lnk')).pointerEvents === 'none', 'links are out of the way of the other tools');
app.setTool('select');
ok(getComputedStyle(document.querySelector('.lnk')).cursor === 'pointer', 'the pointer shows a link');
{
  // A finger may just miss a small link; a mouse points exactly.
  const [x, y] = T.c(bad.rect.x + bad.rect.w / 2, bad.rect.y + bad.rect.h), at = pointerType => ({ clientX: x, clientY: y + 5, pointerType });
  ok(!app.links.tapAt(at('mouse')) && app.links.tapAt(at('touch')), 'a finger gets a little leeway, a mouse none'); await T.wait(40);
  ok(!app.links.tapAt({ ...at('touch'), clientY: y - 200 }), 'and a tap elsewhere is not a link');
  app.ui.closeSheet();
}
if (wired) {
  const [x, y] = mid(toE102), was = viewNow();
  T.drag(x, y, x + 60, y - 90); await T.wait(300);
  ok(app.doc.pageIndex === 0 && !near(v.view.tx, was.tx, 1), 'a drag that starts on a link moves the page');
  v.fit();
  app.setTool('rect'); T.drag(x - 60, y - 40, x + 60, y + 40); await T.wait(80); app.select(null);
  app.markups[0].fill = '#ffffff'; app.changed();
  T.tap(x, y); await T.wait(250);
  ok(app.doc.pageIndex === 0 && app.sel === app.markups[0].id, 'a markup on top of a link wins the tap');
  T.tap(...mid(web)); await T.wait(250);
  ok(app.doc.pageIndex === 0 && !app.sel && $('sheet').hidden, 'with a markup selected, a tap on a link only lets go of it');
  app.select(app.markups[0].id); app.deleteSelected();
}

// The More list.
$('btn-more').click(); await T.wait(80);
ok(/Show links on this page/.test(sheetText()), 'a line in the More list');
await shot('sheets-more');
[...$('sheet').querySelectorAll('button')].find(b => /Show links/.test(b.textContent)).click(); await T.wait(450);
ok($('links').classList.contains('show') && /^6 links on this page\. Tap one/.test($('hint').textContent), `they light up: "${$('hint').textContent}"`);
await shot('sheets-show');
await app.goPage(1); await T.wait(200);
ok(app.links.list().length === 0 && !$('links').classList.contains('show'), 'E102 has none');
$('btn-more').click(); await T.wait(60);
ok(!/Show links/.test(sheetText()), 'and then the line is not there');
app.ui.closeSheet();

// ---- the Pages sheet --------------------------------------------------------
$('btn-pages').click(); await T.wait(500);
if ($('sheet').querySelector('.pages-find')) {
  const input = $('sheet').querySelector('.pages-find input'), seen = () => [...$('sheet').querySelectorAll('.page-tile')].filter(t => !t.hidden).length;
  await shot('sheets-pages');
  input.value = 'ground pow'; input.dispatchEvent(new Event('input'));
  ok(seen() === 1, 'the filter finds the one sheet');
  input.value = 'zzz'; input.dispatchEvent(new Event('input'));
  ok(seen() === 0 && /No page matches/.test(sheetText()), 'and says when there is none');
  input.value = ''; input.dispatchEvent(new Event('input'));
  press('List'); await T.wait(150);
  ok(app.prefs.pagesView === 'list' && seen() === 3 && getComputedStyle($('sheet').querySelector('canvas')).display === 'none', 'a list of names');
  await shot('sheets-list');
  app.ui.closeSheet(); $('btn-pages').click(); await T.wait(150);
  ok($('sheet').querySelector('.page-list'), 'remembered next time');
  press('Pictures'); await T.wait(500);
  ok([...$('sheet').querySelectorAll('canvas')].every(c => c.width > 4), 'the pictures are drawn when they are wanted');
} else log('note  ui.js does not put app.sheets.pagesHeader(grid) in the Pages sheet yet');
app.ui.closeSheet();

// ---- which bookmark wins ----------------------------------------------------
const four = Array.from({ length: 4 }, () => ({}));
await open('choice.pdf', {
  pages: four, labels: ['E100', null, 'E102', null],
  marks: [{ t: 'Sheets and Views', kids: [
    { t: 'LIGHTING PLANS', to: 0, kids: [{ t: 'E100 - NOTES', to: 0, kids: [{ t: 'Layout1', to: 0 }, { t: 'DB-01 DETAIL', to: 0 }] }, { t: 'E101 - LEVEL 1 - L', to: 1 }] },
    { t: 'PLANS-E102', to: 2 }, { t: 'E102 - LEVEL 2 - L', to: 2 }, { t: 'Model', to: 3 }, { t: 'Layout4', to: 3 }, { t: 'Gone', to: 'no such place' }, { t: 'x'.repeat(5000), to: 'no such place' }] }],
});
ok(['E100 - Notes', 'E101 - Level 1 - L', 'E102 - Level 2 - L', 'Page 4'].every((n, i) => app.sheets.nameOf(i) === n), `the sheet wins over headings and views: ${[0, 1, 2, 3].map(app.sheets.nameOf).join(' | ')}`);
ok(app.sheets.label(3).number === '' && app.sheets.label(3).of === '4 of 4' && app.sheets.short(3) === '4', 'a page with nothing but clutter keeps its number');
await open('labels.pdf', { pages: four, labels: ['E1.01', 'A-102 - ROOF', 'iv', null] });
ok(['E1.01', 'A-102 - Roof', 'Page iv', 'Page 4'].every((n, i) => app.sheets.nameOf(i) === n), `labels alone: ${[0, 1, 2, 3].map(app.sheets.nameOf).join(' | ')}`);
await open('plain.pdf', { pages: four, labels: [null, null, null, null] });
ok(!app.sheets.named && app.sheets.nameOf(2) === 'Page 3' && app.sheets.label(2).number === '' && app.sheets.label(2).name === 'Page 3' && app.sheets.label(2).of === '3 of 4', 'plain numbers are not names');
await open('words.pdf', { pages: four, labels: ['E1', 'E2', 'E3', 'E4'], marks: [{ t: 'PLANS', to: 0, kids: [{ t: 'GROUND FLOOR', to: 0 }, { t: 'LEVEL 1', to: 1 }] }, { t: 'ROOF', to: 2, kids: [{ t: 'DETAIL A', to: 2 }] }] });
ok(app.sheets.nameOf(0) === 'E1 - Ground floor' && app.sheets.nameOf(2) === 'E3 - Roof' && app.sheets.short(2) === 'E3', `a number from the label and a title from the bookmark: ${app.sheets.nameOf(0)} | ${app.sheets.nameOf(2)}`);

// Page labels go by position: they have to move with their pages.
await open('moved.pdf', { pages: four, labels: ['E101', 'E102', 'E103', 'E104'] });
const { loadDoc } = await import('/js/pdf-export.js');
const cut = await loadDoc(L, app.doc.bytes); cut.removePage(1); cut.insertPage(3, [400, 300]);
await app.sheets.carryLabels(cut, i => (i === 1 ? -1 : i > 1 ? i - 1 : i));
await open('moved-2.pdf', new Uint8Array(await cut.save()));
ok([0, 1, 2, 3].map(app.sheets.nameOf).join() === 'E101,E103,E104,Page 4', `after taking a sheet out and adding one: ${[0, 1, 2, 3].map(app.sheets.nameOf).join()}`);

// ---- every kind of destination, and links to a drawing that is here ----------
const R = (i, extra) => ({ rect: [20, 540 - i * 30, 120, 560 - i * 30], ...extra });
await open('Other set.pdf', {
  pages: [{ links: [
    R(0, { to: [1, 'FitR', 400, 300, 600, 400] }), R(1, { to: [1, 'FitH', 300] }), R(2, { to: [1, 'FitV', 500] }), R(3, { to: [1, 'XYZ', null, null, null] }), R(4, { to: [1, 'XYZ', 200, 300, 0] }),
    R(5, { to: 'nowhere' }), R(6, { named: 'GoBack' }), R(7, { named: 'Print' }), R(8, { file: 'sub/LABELS.PDF', at: [1, 'Fit'] }), R(9, { file: 'E101.pdf', at: [0, 'Fit'] }), R(10, { uri: 'mailto:someone@example.com' }), R(11, { to: [0, 'XYZ', 300, 200, 3] }),
    R(12, { uri: 'file:///C:/notes.txt' }), R(13, { uri: 'data:text/html,hello' }), R(14, { uri: 'ftp://example.com/x' }),
    { rect: [0, 0, 0, 0], to: [1, 'Fit'] }, { rect: [NaN, 1, 2, 3], uri: 'https://example.com' },
  ] }, {}, {}, {}], labels: ['E100', 'E101', 'E102', 'E103'],
});
await until(() => app.links.list().length > 0);
let list = app.links.list();
ok(list.length === 14, `fourteen that lead somewhere; Print and broken ones are left out (${list.length})`);
const row = n => list.find(l => near(l.rect.y, 595 - 560 + n * 30, 0.5));
const go = async n => { v.fit(); await T.wait(320); await tap(row(n)); await T.wait(350); };
const home = async () => { app.ui.closeSheet(); if (app.links.trail) await app.links.back(); await until(() => app.doc.pageIndex === 0 && app.links.list().length); list = app.links.list(); await T.wait(320); };
await go(0); { const c = v.toStage(500, 245), st = app.el.stage; ok(app.doc.pageIndex === 1 && near(c.x, st.clientWidth / 2, 1) && near(c.y, st.clientHeight / 2, 1) && v.view.scale > v.fitScale * 1.5, 'FitR fills the screen with the part asked for'); } await home();
await go(1); ok(app.doc.pageIndex === 1 && near(v.view.scale, (app.el.stage.clientWidth - 24) / 842, 1e-6), 'FitH is as wide as the screen'); await home();
await go(2); ok(app.doc.pageIndex === 1 && v.view.scale >= v.fitScale, 'FitV'); await home();
await go(3); ok(app.doc.pageIndex === 1 && near(v.view.scale, v.fitScale, 1e-9), 'XYZ with nothing given shows the page'); await home();
await go(4); ok(app.doc.pageIndex === 1 && near(v.view.scale, v.fitScale, 1e-9), 'XYZ without a zoom keeps the zoom there was'); await home();
await go(5); ok(app.doc.pageIndex === 0 && /not in this drawing/.test($('toast').textContent), `a place that does not exist: "${$('toast').textContent}"`);
await go(6); ok(/nothing to go back to/.test($('toast').textContent), 'Go back with nowhere to go');
await go(11); ok(app.doc.pageIndex === 0 && near(v.view.scale, 4, 1e-6) && backText() === 'Back to the last view', 'a link to a place on the same page'); await home();
ok(near(v.view.scale, v.fitScale, 1e-9), 'and back out again');
await go(10); ok(/mailto:someone@example\.com/.test(sheetText()) && /email/.test(sheetText()), 'an email address asks too'); await home();
for (const n of [12, 13, 14]) { const was = opened.length; await go(n); ok(/not opened/.test(sheetText()) && opened.length === was, `refused: ${row(n).url}`); await home(); }
await go(10); press('Copy address'); await T.wait(200); ok($('sheet').hidden ? /copied/.test($('toast').textContent) : /Could not copy/.test(sheetText()), 'Copy address says how it went'); await home();
await go(9); await until(() => sheetText()); ok(/Go to E101 in this drawing/.test(sheetText()), 'a file that is not here, but its sheet is in this set'); press('Go to the sheet'); ok(await until(() => app.doc.pageIndex === 1), 'goes to the sheet'); await T.wait(350); await home();
const myId = app.doc.id; v.fit(); await T.wait(320); v.zoomAt(1.5, 100, 100); const left = viewNow();
await tap(row(8)); await until(() => sheetText());
ok(/labels\.pdf/.test(sheetText()) && /on this device/.test(sheetText()), 'a drawing that is here is offered');
press('Open it'); await until(() => app.doc.name === 'labels.pdf' && app.doc.pageIndex === 1 && backText());
ok(app.doc.name === 'labels.pdf' && app.doc.pageIndex === 1 && backText() === 'Back to E100', `it opens at the page asked for ("${backText()}")`);
await T.wait(350); await app.links.back(); await T.wait(300);
ok(app.doc.id === myId && sameView(viewNow(), left) && !backText(), 'and Back returns to the first drawing, same view');

// ---- a big set --------------------------------------------------------------
const PAGES = 400, dests = {}, marks = [{ t: 'Sheets and Views', kids: [] }];
for (let i = 0; i < PAGES; i++) {
  const no = `E${1000 + i}`;
  dests[`d${i}`] = [i, 'Fit'];
  if (i % 20 === 0) marks[0].kids.push({ t: `SERIES ${i / 20 + 1}`, to: i, kids: [] });
  marks[0].kids.at(-1).kids.push({ t: `PLANS-${no}`, to: `d${i}` }, { t: `${no} - LEVEL ${i} LIGHTING`, to: i % 2 ? i : `d${i}`, kids: [...Array(5)].map((_, k) => ({ t: k ? `VIEW ${k}` : 'Layout1', to: [i, 'XYZ', 10 * k, 20, 1] })) });
}
const many = Array.from({ length: 800 }, (_, k) => ({ rect: [10 + (k % 40) * 20, 10 + Math.floor(k / 40) * 28, 26 + (k % 40) * 20, 30 + Math.floor(k / 40) * 28], to: [k % PAGES, 'Fit'] }));
const big = await make({ pages: Array.from({ length: PAGES }, (_, i) => (i ? {} : { links: many })), marks, dests });
let worst = 0, last = performance.now(), run = true;
const tick = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if (run) setTimeout(tick); };
let t0 = 0, took = 0;
app.on('doc', () => { if (t0) return; last = t0 = performance.now(); worst = 0; tick(); app.sheets.ready.then(() => { took = performance.now() - t0; }); });
await app.openBytes('big.pdf', big); await app.sheets.ready; run = false;
ok(app.sheets.nameOf(399) === 'E1399 - Level 399 lighting' && app.sheets.nameOf(0) === 'E1000 - Level 0 lighting', `400 pages, 2820 bookmarks: "${app.sheets.nameOf(399)}"`);
ok(took < 5000 && worst < 200, `read in ${Math.round(took)} ms, longest pause ${Math.round(worst)} ms`);
await until(() => app.links.list().length === 800);
/** Frames as they come while the page is dragged and zoomed about: the average and the slowest, in ms. */
const glide = async () => {
  const gaps = []; let was = 0;
  for (let k = 0; k < 90; k++) {
    const now = await new Promise(r => requestAnimationFrame(r));
    if (was) gaps.push(now - was); was = now;
    v.setView({ tx: v.view.tx + (k % 30 < 15 ? 9 : -9), scale: v.view.scale * (k % 30 < 15 ? 1.01 : 1 / 1.01) });
  }
  return { mean: gaps.reduce((a, b) => a + b, 0) / gaps.length, worst: Math.max(...gaps) };
};
v.fit(); await T.wait(600); await glide(); const withLinks = await glide(), g = $('links'), kept = [...g.childNodes];
g.textContent = ''; await glide(); const without = await glide(); g.append(...kept); v.fit();
ok(withLinks.mean < without.mean + 3, `moving with 800 links: ${withLinks.mean.toFixed(1)} ms a frame (slowest ${withLinks.worst.toFixed(0)}), ${without.mean.toFixed(1)} without (slowest ${without.worst.toFixed(0)})`);
$('btn-pages').click(); await T.wait(300); app.ui.closeSheet();
// Changing drawings while the names are still being read must not mix them up.
app.openBytes('big-2.pdf', big.slice()); await app.openBytes('plain.pdf', await make({ pages: four }));
await app.sheets.ready; await T.wait(500);
ok(app.doc.name === 'plain.pdf' && !app.sheets.named && app.sheets.nameOf(1) === 'Page 2', 'names never land on another drawing');
app.prefs.pagesView = 'grid'; app.savePrefs();
