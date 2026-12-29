// Two sheets side by side, and a sheet that takes its time: it is asked for in one half, the other half is taken in hand, and only then it comes. Its
// size, the way it is turned, its scale and its markups belong to the half that asked for it, and the other one keeps its own. This is the worst that
// could go wrong here: a markup on the wrong sheet. Every drawing in here is invented.
//   node tests/drive.mjs tests/features/split-late.js [--size 1680x950 | --ipad] [--dark]
const L = app.PDFLib, $ = s => document.querySelector(s), { wait } = T, near = (a, b, by = 0.01) => Math.abs(a - b) <= by;
if (app.look.phone) { await app.split.beside({ page: 0 }); ok(!app.split.on, 'the phone has one sheet'); return; }
const until = async (f, ms = 10000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await wait(20); } return false; };
const calm = async () => { await until(() => app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working && !v.el.layer.classList.contains('loading'))); await wait(60); };
const { importPdf } = await import('/js/pdf-export.js'), P = await import('/tests/overlay-pair.js');

// Every sheet has a size and a scale of its own, two of them are turned, and one has a form on it: so nothing can be right by chance.
const SHEETS = [[1200, 800, 0], [1000, 700, 0], [900, 640, 90], [700, 500, 270], [1400, 600, 0]], FORM = 4;
const make = async (name, by) => {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica);
  SHEETS.forEach(([w, h, turn], i) => {
    const p = d.addPage([w + by, h + by]); p.drawText(`${name} ${i + 1}`, { x: 40, y: 40, size: 30, font: f }); p.drawRectangle({ x: 100, y: 100, width: w - 200, height: h - 200, borderWidth: 3 });
    if (turn) p.setRotation(L.degrees(turn));
    if (i === FORM) { const t = d.getForm().createTextField(`${name}.room`); t.setText(`Room ${name}`); t.addToPage(p, { x: 120, y: 200, width: 240, height: 30 }); d.getForm().createCheckBox(`${name}.done`).addToPage(p, { x: 120, y: 150, width: 20, height: 20 }); }
  });
  return d.save();
};
const sizeOf = (i, by) => { const [w, h, t] = SHEETS[i]; return t % 180 ? [h + by, w + by] : [w + by, h + by]; };
const mark = (page, id) => ({ id, type: 'rect', page, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 60 + page * 10, y: 60, w: 90, h: 60 } });
const open = async (name, by) => {
  await app.openBytes(`${name}.pdf`, await make(name, by));
  app.markups = SHEETS.flatMap((_, i) => Array.from({ length: i + 1 }, (_, n) => mark(i, `${name}-${i}-${n}`))); app.doc.scale.pages = Object.fromEntries(SHEETS.map((_, i) => [i, 0.01 * (i + 1) + by / 1e5])); app.changed(); await app.saveNow();
  return { name, by, id: app.doc.id };
};
/** From now on this sheet of a PDF comes only when `free` is called. */
function hold(pdf, page) {
  const real = pdf.getPage.bind(pdf); let free; const gate = new Promise(r => { free = r; });
  pdf.getPage = async n => { if (n === page + 1) await gate; return real(n); };
  return () => { delete pdf.getPage; free(); };
}
/** What is wrong with a half that is to show sheet `i` of drawing `d`; '' if nothing is. */
async function wrong(v, d, i, what = '') {
  const said = [], { viewer, el, doc } = v, [W, H] = sizeOf(i, d.by), page = await doc.pdf.getPage(i + 1), t = page.getViewport({ scale: 1 }).transform, is = v.act ? app.doc.pageInfo : v.info;
  const box = (el.svg || el.still).getAttribute('viewBox'), svg = v.act ? $('#overlay') : el.still, r = el.layer.getBoundingClientRect(), ids = [...el.marks.querySelectorAll('g[data-id]')].map(g => g.dataset.id).filter(x => x.startsWith(d.name));
  if (doc.id !== d.id) said.push(`shows ${doc.name}`);
  if (viewer.shown !== i || v.page !== i) said.push(`is at sheet ${viewer.shown + 1}, and says ${v.page + 1}`);
  if (!near(viewer.size.w, W) || !near(viewer.size.h, H)) said.push(`has the size ${viewer.size.w} x ${viewer.size.h}, not ${W} x ${H}`);
  if (svg.getAttribute('viewBox') !== `0 0 ${W} ${H}`) said.push(`its markups lie in ${box}`);
  if (!svg.contains(el.marks) || !el.layer.contains(svg)) said.push('its markups lie in the other half');
  if (!near(r.width / r.height, W / H, 0.01)) said.push(`stands ${Math.round(r.width)} x ${Math.round(r.height)}`);
  const m = is && is.matrix, back = m && [m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
  if (!is || !near(is.w, W) || !near(is.h, H) || !near(back[0], 0, 0.01) || !near(back[1], 0, 0.01) || !near(m[0] * t[0] + m[2] * t[1], 1) || !near(m[1] * t[2] + m[3] * t[3], 1)) said.push(`has the matrix ${m}`);
  if (ids.length !== i + 1 || !ids.every(x => x.startsWith(`${d.name}-${i}-`))) said.push(`has the markups ${ids}`);
  if (v.act && !near(app.scaleOf(i), 0.01 * (i + 1) + d.by / 1e5, 1e-9)) said.push(`has the scale ${app.scaleOf(i)}`);
  return said.length ? `${what} ${said.join(', ')}` : '';
}
/** A line drawn on the sheet in hand, from one point of the sheet to another: where it comes to lie is said by the app. */
async function draw(id) {
  const had = new Set(app.markups.map(m => m.id)), { w, h } = app.viewer.size;
  app.setTool('line'); T.snaps(false); T.drag(w * 0.4, h * 0.5, w * 0.6, h * 0.55); await wait(40); app.setTool('select');
  const m = app.markups.find(x => !had.has(x.id)); if (m) m.id = `${id}`;
  return m && near(m.p1.x, w * 0.4, 3) && near(m.p1.y, h * 0.5, 3) ? m : null;
}

const start = async () => { if (app.split.on) app.split.end(); for (const t of [...app.tabs.list]) await app.removeStored(t.id); };
for (const [what, both] of [['one drawing on both sides', false], ['two drawings', true]]) {
  await start(); const a = await open('Alpha', 0), b = both ? await open('Bravo', 40) : a;
  await app.goPage(0); if (both) await app.split.beside({ id: a.id }); else await app.split.beside({ page: 1 }); await app.goPage(1); await calm();
  // In hand is Alpha at sheet 2, on the other side sheet 1 of the same drawing or of Bravo.
  const mine = app.view, other = app.views.find(v => !v.act), take = v => app.split.take(app.views.indexOf(v)), pdf = app.doc.pdf;
  ok(!(await wrong(mine, a, 1)) && !(await wrong(other, b, 0)), `${what}: to begin with both are right ${await wrong(mine, a, 1)}${await wrong(other, b, 0)}`);
  for (const [to, words] of [[2, 'a sheet that is turned'], [FORM, 'one with a form on it'], [3, 'one that is turned the other way']]) {
    const was = mine.viewer.shown, free = hold(pdf, to), shown = other.viewer.view; void app.goPage(to); await wait(30); const view = { ...shown };
    ok(take(other) && app.view === other && mine.viewer.shown === was, `${what}, ${words}: asked for, and the other half is in hand before it is there`);
    ok(!(await wrong(other, b, 0)), `that one is all right as it is ${await wrong(other, b, 0)}`);
    const m = await draw(`${b.name}-line`), n = other.el.marks.childElementCount; ok(m && m.page === 0, 'a line drawn there meanwhile lies where it was drawn'); app.markups = app.markups.filter(x => x !== m); app.changed();
    void n; free(); await until(() => mine.viewer.shown === to); await calm(); await wait(120);
    const bad = [await wrong(mine, a, to, 'the one that asked'), await wrong(other, b, 0, 'the other one')].filter(Boolean);
    ok(!bad.length && other.viewer.view.scale === view.scale && other.viewer.view.tx === view.tx, `it comes into the half that asked for it, with its size, scale and markups, and the other one stays as it was ${bad.join('; ')}`);
    if (to === FORM) ok(mine.el.answers.querySelectorAll('[data-field]').length === 2 && !app.el.fields.childElementCount, 'the form is seen on its own half, and only there');
    ok(app.sheets.label(app.doc.pageIndex).of === `1 of ${SHEETS.length}` && app.doc.pageIndex === 0, 'and the bars are about the one in hand');
    await shot(`late-${both ? 'two' : 'one'}-${to}`); take(mine); await wait(80);
    const late = [await wrong(mine, a, to, 'taken again'), await wrong(other, b, 0, 'the other one')].filter(Boolean); ok(!late.length, `taken in hand again it is right as well ${late.join('; ')}`);
    const l = await draw(`${a.name}-line`); ok(l && l.page === to && other.el.marks.querySelectorAll('g').length >= 1, 'and a line drawn on it lies on it'); app.markups = app.markups.filter(x => x !== l); app.changed(); await wait(40);
    if (to === FORM) ok(app.el.fields.querySelectorAll('[data-field]').length === 2 && !mine.el.answers.childElementCount, 'with its form');
  }
  // To and fro, several asked for, and the last one counts.
  const f1 = hold(pdf, 0); void app.goPage(0); await wait(20); take(other); await wait(20); take(mine); await wait(20); void app.goPage(2); await until(() => mine.viewer.shown === 2); f1(); await wait(200); await calm();
  ok(!(await wrong(mine, a, 2)) && !(await wrong(other, b, 0)), `asked for one, went over and back and asked for another: that one it is ${await wrong(mine, a, 2)}${await wrong(other, b, 0)}`);
  // Two at once, one in each half.
  { const opdf = other.doc.pdf, x = hold(pdf, 3); void app.goPage(3); await wait(20); take(other); const y = opdf === pdf ? null : hold(opdf, 1); void app.goPage(1); await wait(30); if (y) y(); await until(() => other.viewer.shown === 1); x(); await until(() => mine.viewer.shown === 3); await calm();
    ok(!(await wrong(mine, a, 3)) && !(await wrong(other, b, 1)), `one on its way in each half: each gets its own ${await wrong(mine, a, 3, 'first')}${await wrong(other, b, 1, 'second')}`); await app.goPage(0); await calm(); take(mine); await wait(50); }
  // An export that begins while a sheet is on its way.
  { const free = hold(pdf, 2); void app.goPage(2); await wait(20); const making = app.buildPdf({}); take(other); await wait(20); free(); const back = await importPdf(L, await making); await calm();
    const got = back.markups.map(m => `${m.id}@${m.page}`).sort().join(), want = SHEETS.flatMap((_, i) => Array.from({ length: i + 1 }, (_, n) => `Alpha-${i}-${n}@${i}`)).sort().join(), at = back.markups.find(m => m.id === 'Alpha-2-0');
    ok(got === want && at && near(at.rect.x, 80, 0.5) && near(at.rect.y, 60, 0.5), `an export begun meanwhile has the pages and the markups of the drawing it was begun for (${back.markups.length})`);
    const pages = (await L.PDFDocument.load(back.baseBytes)).getPages().map(p => p.getSize().width).join(); ok(pages.startsWith(SHEETS.map(([w]) => w).join()), `on its own sheets (${pages})`); }
  // Retype has to read the words of its sheet first. Taken over by then, it must not write on the other one.
  { take(mine); await app.goPage(1); await calm(); const free = hold(pdf, 1), had = [mine, other].map(v => (v.act ? app.markups : v.of.markups).length), n = [mine.doc.id, other.doc.id];
    app.setTool('retype'); T.tap(60, 700 - 48); await wait(40); take(other); free(); await wait(400);
    const now = [mine, other].map(v => (v.act ? app.markups : v.of.markups).length); ok(!app.editing && now.join() === had.join() && n.length === 2, `a retype that is still reading when the other half is taken writes nothing there (${had} -> ${now})`);
    if (app.editing) app.commitEdit(); app.setTool('select'); take(mine); await wait(40); app.setTool('retype'); T.tap(60, 700 - 48); await until(() => app.editing, 3000); const m = app.markups.at(-1); ok(app.editing && m.page === 1 && m.text === 'Alpha 2', `and tapped again it is there (${m.text})`);
    if (app.editing) app.commitEdit(); app.markups = app.markups.filter(x => x !== m); app.select(null); app.changed(); app.setTool('select'); await wait(40); }
  // Undo is the drawing's, wherever it was done.
  if (both) { take(mine); await calm(); const n = app.markups.length; app.pushUndo(); app.markups = app.markups.slice(1); app.changed(); take(other); await wait(40); const k = app.undoStack.length; ok(!k || app.undoStack !== mine.of.undo, 'Undo of one is not that of the other'); take(mine); app.undo(); ok(app.markups.length === n && app.markups.every(m => m.id.startsWith('Alpha')), 'and takes back what was done in its own drawing'); }
}

// ---- with another drawing laid over the sheet ------------------------------------------------------------------
{
  await start(); const ov = app.overlay; await app.openBytes('Example lighting.pdf', await P.elec(L)); await app.goPage(1); await calm(); await ov.add('Example architect.pdf', await P.arch(L)); await until(() => ov.layers().length && ov.pics.ready(ov.layers()[0])); await ov.idle(); app.ui.closeSheet({ soft: true });
  const pics = v => [...v.el.over.querySelectorAll('.lay')].filter(b => b.style.display !== 'none' && b.style.visibility !== 'hidden' && [...b.querySelectorAll('canvas')].some(c => c.width > 1)).length, m = JSON.stringify(ov.matrixOf(ov.layers()[0])); await app.goPage(0); await calm(); await app.split.beside({ page: 0 }); await calm(); await app.goPage(2); await calm();
  const mine = app.view, other = app.views.find(v => !v.act), { pdf } = app.doc, free = hold(pdf, 1); ok(!pics(mine) && !pics(other), 'neither sheet has anything over it'); void app.goPage(1); await wait(40); app.split.take(app.views.indexOf(other)); free(); await until(() => mine.viewer.shown === 1 && pics(mine)); await calm(); await wait(300);
  ok(pics(mine) > 0 && !pics(other), 'the drawing over it comes up in the half that asked for the sheet, and not over the other one'); ok(mine.el.layer.contains(mine.el.over) && !$('#overbar') || $('#overbar').hidden || !$('#overbar').getClientRects().length || !ov.placeOf(ov.layers()[0]), 'its bar is not there while the other half is in hand');
  app.split.take(app.views.indexOf(mine)); await wait(300); ok(JSON.stringify(ov.matrixOf(ov.layers()[0])) === m && pics(mine) > 0, 'taken in hand it lies where it lay'); await shot('late-overlay');
  // Lined up again, and the other half taken before that is done: nothing of it goes to the other sheet, and it is done when this one is in hand again.
  const l = ov.layers()[0]; void ov.fitOn(l, 0); await wait(30); app.split.take(app.views.indexOf(other)); await wait(400); ok(!pics(other) && !app.markups.length && other.viewer.shown === 0, 'a lining up that is left half-way does nothing on the other side');
  app.split.take(app.views.indexOf(mine)); await until(() => !ov.layers()[0].next && ov.pics.ready(ov.layers()[0]), 20000); await ov.idle(); const at = ov.placeOf(ov.layers()[0]); ok(at && at.sure > 0 && ov.matrixOf(ov.layers()[0]).every((x, i) => near(x, JSON.parse(m)[i], 1.5)), `and it is done when its half is taken again (${at && at.by})`);
}
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
await start();
return window.__errs;
