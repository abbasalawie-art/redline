// Working by hand on a drawing marked up in Revu: groups of theirs and ours, notes that are only read, what lies over what,
// the eraser, and undo.   node tests/drive.mjs tests/features/hands.js [--phone] [--dark] [--size 844x390]
const L = app.PDFLib, S = L.PDFString, N = L.PDFName, g = id => app.getMarkup(id), pop = document.getElementById('pop');
const ghost = id => app.revu.isGhost(g(id)), ids = () => app.markups.map(m => m.id);
const key = (code, more = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, ...more }));
/** An A4 page with markups the way Revu stores them: [id, 'box' or 'words', [x, y, w, h], { fill, text, group }]. */
const sheet = async list => {
  const pdf = await L.PDFDocument.create(), p = pdf.addPage([842, 595]), c = pdf.context, helv = await pdf.embedFont(L.StandardFonts.Helvetica), refs = {};
  for (const [id, kind, [x, y, w, h], { fill, text, group } = {}] of list) {
    const look = kind === 'box' ? `1 0 0 RG ${(fill || []).join(' ')} ${fill ? 'rg' : ''} 2 w 1 1 ${w - 2} ${h - 2} re ${fill ? 'B' : 'S'}` : `BT /Helv 14 Tf 0 0 1 rg 4 ${h - 17} Td (${text.replace(/\t/g, ' ')}) Tj ET`;
    const ap = c.register(c.stream(look, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h], Resources: { Font: { Helv: helv.ref } } }));
    const own = kind === 'box' ? { Subtype: 'Square', Subj: S.of('Rectangle'), C: [1, 0, 0], ...(fill ? { IC: fill } : {}), BS: { W: 2, S: 'S' } }
      : { Subtype: 'FreeText', IT: 'FreeTextTypeWriter', Subj: S.of('Text Box'), Contents: L.PDFHexString.fromText(text), DA: S.of('0 0 1 rg /Helv 14 Tf'), DS: S.of('font: 14pt Helvetica; color:#0000FF; margin:3pt'), BS: { W: 0, S: 'S' } };
    refs[id] = c.register(c.obj({ Type: 'Annot', F: 4, T: S.of('A. Colleague'), NM: S.of(id), Rect: [x, 595 - y - h, x + w, 595 - y], ...own, ...(group ? { IRT: refs[group], RT: 'Group' } : {}), AP: { N: ap } }));
    p.node.addAnnot(refs[id]);
  }
  return pdf.save();
};
const url = bytes => URL.createObjectURL(new Blob([bytes])), open = async (name, bytes) => { await T.fresh(url(bytes), name); await T.wait(700); };
/** The markups in a file from the bottom one to the top one, and how many point at one that is not there. */
const inFile = async bytes => {
  const pdf = await L.PDFDocument.load(bytes, { updateMetadata: false }), c = pdf.context, out = { order: [], broken: 0 };
  for (const p of pdf.getPages()) for (let an = p.node.Annots(), i = 0; an && i < an.size(); i++) {
    const a = c.lookup(an.get(i)), to = a.get(N.of('IRT'));
    out.order.push(c.lookup(a.get(N.of('NM')))?.decodeText());
    if (to && !c.lookup(to)) out.broken++;
  }
  return out;
};
/** Are the blue words in this part of the page to be seen, when another program draws the file? */
const readable = async (bytes, [x, y, w, h]) => {
  const p = await (await app.loadPdfjs(bytes)).getPage(1), viewport = p.getViewport({ scale: 2 }), cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  cv.width = viewport.width; cv.height = viewport.height; await p.render({ canvas: cv, canvasContext: ctx, viewport }).promise;
  const px = ctx.getImageData(x * 2, y * 2, w * 2, h * 2).data;
  for (let i = 0, n = 0; i < px.length; i += 4) if (px[i + 2] > 150 && px[i] < 90 && px[i + 1] < 90 && ++n > 100) return true;
  return false;
};
/** Is `top` drawn by Redline, and over `under`? What Redline does not draw is in the picture of the page, under everything. */
const over = (top, under) => { const at = id => app.el.marks.querySelector(`[data-id="${id}"]`), a = at(top); return !!a.querySelector('text') && !!(at(under).compareDocumentPosition(a) & 4); };
const filledBox = (x1, y1, x2, y2) => { Object.assign(app.prefs.tools.rect, { fill: '#ffff00', fillOpacity: 1 }); app.setTool('rect'); T.drag(x1, y1, x2, y2); app.setTool('select'); return app.markups.at(-1).id; };

// ---- groups with one of Revu's and one of Redline's ----
const picks = id => { app.select(null); app.select(id); return app.picked().length; };
for (const [what, list, join] of [
  ['a box from Revu and an ellipse drawn here', [['ONE', 'box', [60, 100, 100, 60]]], () => { app.setTool('ellipse'); T.drag(250, 100, 350, 160); app.setTool('select'); app.selectAll(); app.group(); }],
  ['a pair from Revu, one of them recoloured', [['ONE', 'box', [60, 100, 100, 60]], ['TWO', 'box', [250, 100, 100, 60], { group: 'ONE' }]], () => { app.markups.find(m => m.id === 'ONE').color = '#16a34a'; app.changed(); }],
]) {
  await open('group.pdf', await sheet(list)); join();
  ok(app.markups.length === 2 && picks('ONE') === 2, `${what}: a tap picks both`);
  for (const time of ['saved and opened', 'and once more']) {
    await open('group.pdf', await app.buildPdf({}));
    ok(ids().every(id => picks(id) === 2), `${what}, ${time}: a tap on either still picks both (${ids().map(picks)})`);
  }
  const before = app.markups.map(m => app.shapesOf(m).bbox.x); app.nudge(30, 0);
  ok(app.markups.every((m, i) => Math.abs(app.shapesOf(m).bbox.x - before[i] - 30) < 0.1), `${what}: they move together`);
  ok((await inFile(await app.buildPdf({}))).broken === 0, `${what}: nothing in the saved file points at a markup that is gone`);
}

// ---- a note from Revu that is opened to be read ----
const NOTES = { SPACE: 'Check this ', TAB: 'DB-3\tisolate' };
await open('notes.pdf', await sheet(Object.entries(NOTES).map(([id, text], i) => [id, 'words', [100, 100 + 80 * i, 240, 30], { text }])));
for (const id of Object.keys(NOTES)) {
  const r = app.shapesOf(g(id)).bbox; T.tap(r.x + 20, r.y + 12); await T.wait(60); T.tap(r.x + 20, r.y + 12); await T.wait(300);
  ok(app.editing === id, `a second tap opens the note (${id})`);
  T.tap(600, 450); await T.wait(300);
  ok(!app.editing && g(id).text === NOTES[id] && ghost(id), `left as it was, it is still Revu's own, to the letter (${JSON.stringify(g(id).text)})`);
}
ok(!app.undoStack.length && !app.doc.dirty, 'reading notes is not a change to the drawing');

// ---- a box from Revu with a note of Revu's on it ----
const BOX = ['BOX', 'box', [100, 100, 300, 120], { fill: [1, 1, 0.8] }], WORDS = ['WORDS', 'words', [120, 140, 240, 30], { text: 'Isolate DB-3 before work' }], AT = WORDS[2];
await open('stack.pdf', await sheet([BOX, WORDS]));
app.select('BOX'); app.setProp('color', '#16a34a'); await T.wait(500);
ok(over('WORDS', 'BOX') && ghost('WORDS'), 'the box recoloured: its note is still seen on it, and is still as Revu made it');
await shot('hands-stack');
const one = await app.buildPdf({}); ok((await inFile(one)).order.join() === 'BOX,WORDS' && await readable(one, AT), 'and in the saved file');
ok(await readable(await app.buildPdf({ flatten: true }), AT), 'and in a flattened copy');
await open('stack.pdf', one);
const two = await app.buildPdf({}); ok(over('WORDS', 'BOX') && (await inFile(two)).order.join() === 'BOX,WORDS' && await readable(two, AT), 'and when that file is opened and saved again');

// ---- to the back, to the front ----
await open('order.pdf', await sheet([WORDS])); const mine = filledBox(100, 100, 400, 220); await T.wait(300);
app.select(mine); key('BracketLeft', { ctrlKey: true, shiftKey: true }); await T.wait(400);
ok(over('WORDS', mine) && ghost('WORDS'), 'one\'s own filled box sent to the back: the note from Revu shows on it');
let out = await app.buildPdf({}); ok((await inFile(out)).order.join() === `${mine},WORDS` && await readable(out, AT), 'in the file too');
const steps = app.undoStack.length; key('BracketLeft', { ctrlKey: true, shiftKey: true }); ok(app.undoStack.length === steps, 'already at the back: nothing to undo');
app.undo(); await T.wait(300); ok(!over('WORDS', mine) && app.revu.hidden === 0, 'undo puts the box on top again');
app.select('WORDS'); key('BracketRight', { ctrlKey: true, shiftKey: true }); await T.wait(400);
ok(over('WORDS', mine) && await readable(await app.buildPdf({}), AT), 'the note brought to the front shows on the box, here and in the file');
app.undo(); app.select('WORDS'); app.setProp('fontSize', 15); app.reorder('front'); await T.wait(300);
out = await app.buildPdf({}); ok(over('WORDS', mine) && (await inFile(out)).order.join() === `${mine},WORDS`, 'a note that was changed and brought to the front lies on top in the file as well');

// ---- the order stays through the page tools ----
{
  await open('pages.pdf', await sheet([BOX, WORDS])); const low = filledBox(60, 60, 420, 260);
  app.select(low); app.reorder('back'); app.select('BOX'); app.setProp('color', '#16a34a'); await T.wait(300);
  const want = [low, 'BOX', 'WORDS'].join(), stack = await app.buildPdf({}), later = () => [...app.pagesTool.toolbar(() => {}).querySelectorAll('button')].find(b => b.textContent === 'Later').click();
  ok(ids().join() === want, 'own box, Revu\'s box, Revu\'s note');
  await app.pagesTool.turn(1); await T.wait(700); ok(ids().join() === want && ghost('WORDS'), 'page turned: they lie as they did');
  await app.pagesTool.turn(3); await T.wait(700); ok(ids().join() === want && over('WORDS', 'BOX'), 'and turned back');
  await app.pagesTool.blank(); await T.wait(500); await app.goPage(0); later(); await T.wait(900);
  ok(ids().join() === want && app.markups.every(m => m.page === 1), 'a page added, this one moved behind it: the same');
  out = await app.buildPdf({}); ok((await inFile(out)).order.join() === want, 'and saved in that order');
  await open('other.pdf', await sheet([['HERE', 'box', [60, 100, 100, 60]]]));
  await T.choose('file-merge', url(stack), 'stack.pdf', 'application/pdf'); await T.wait(1500);
  ok(ids().join() === `HERE,${want}`, `added to another drawing: the same (${ids().length} markups)`);
  await app.goPage(1); await T.wait(700); ok(over('WORDS', 'BOX'), 'and the note is seen on its box'); await shot('hands-added');
}

// ---- the sample drawing: opacity, the status panel, the eraser, colours, typing ----
await T.fresh('/tests/revu-like.pdf'); await T.wait(1200);
app.selectMany(['STAMPTURNEDXXXXX', 'SQUAREFILLEDXXXX']); app.setProp('opacity', 0.25); await T.wait(300);
ok(g('SQUAREFILLEDXXXX').opacity === 0.25 && (g('STAMPTURNEDXXXXX').opacity ?? 1) === 1 && ghost('STAMPTURNEDXXXXX'), 'opacity for a box and a stamp from Revu: the stamp, which cannot be restyled, stays as it is');
app.select('STAMPTURNEDXXXXX'); ok(app.sharedValue(g('STAMPTURNEDXXXXX'), 'opacity') === undefined, 'nor is it offered for the stamp');

const inside = () => { const r = pop.getBoundingClientRect(); return !pop.hidden && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; };
app.select('CIRCLESTATUSXXXX'); app.setProp('color', '#16a34a'); await T.wait(100);
if (app.look.phone) {                                  // there it brings up the panel with what was said, which has the status as well
  document.querySelector('#props .rv').click(); await T.wait(300); const sheet = document.getElementById('sheet'), pick = document.getElementById('rp-status'), r = pick && pick.getBoundingClientRect();
  ok(!sheet.hidden && r && r.top >= 0 && r.bottom <= innerHeight, 'on the phone the button of the status brings up the replies, with the status on the screen');
  ok(pick.selectedOptions[0] && pick.selectedOptions[0].textContent === 'Closed', `a status of a list of its own is named there (${pick.selectedOptions[0] ? pick.selectedOptions[0].textContent : 'nothing'})`); await shot('hands-status-phone'); app.ui.closeSheet();
  app.selectMany(['CIRCLESTATUSXXXX', 'SQUAREFILLEDXXXX']); await T.wait(200);
} else {
  const was = app.ui.panel; if (was !== 'props') app.ui.togglePanel('props'); await T.wait(300); const b = document.querySelector('#sheet [data-key="review"]'); ok(b && b.getAttribute('aria-label') === 'Status: Closed', `Properties names a status of a list of its own (${b && b.getAttribute('aria-label')})`); if (was !== 'props') app.ui.togglePanel('props'); await T.wait(200);
}
document.querySelector('#props .rv').click(); await T.wait(100);
ok(inside(), `the status panel is on the screen (${Math.round(pop.getBoundingClientRect().top)} to ${Math.round(pop.getBoundingClientRect().bottom)} of ${innerHeight})`); await shot('hands-status'); app.ui.closePop();
for (const less of [40, -200]) {
  const tall = document.createElement('div'); tall.style.cssText = `width:200px;height:${innerHeight - less}px`; app.ui.openPop(document.querySelector('#props .prop'), tall);
  ok(inside(), `a panel ${less > 0 ? 'nearly as high as' : 'higher than'} the screen is on it too`); app.ui.closePop();
}

const ink = g('PENTWOSTROKESXXX'), b = app.shapesOf(ink).bbox, had = app.revu.hidden; app.setTool('eraser');
{
  const [x, y] = T.c(b.x + b.w / 2, b.y - 6), [, end] = T.c(0, b.y + b.h + 6); T.ev('pointerdown', x, y);
  for (let i = 1; i <= 12; i++) T.ev('pointermove', x, y + (end - y) * i / 12);
  ok(app.revu.hidden === had + 1, 'rubbing out a pen stroke from Revu: the gap shows while the finger is still down');
  T.ev('pointerup', x, end); await T.wait(300); app.undo(); await T.wait(300); ok(app.revu.hidden === had && ghost(ink.id), 'and undo gives the stroke back');
}
app.setTool('select'); app.select('TEXTBOXPLAINXXXX'); app.setProp('textColor', '#16a34a');
ok(g('TEXTBOXPLAINXXXX').textColor === '#16a34a' && g('TEXTBOXPLAINXXXX').color === '#ff0000', `blue words in a red box, made green: the box stays red (${g('TEXTBOXPLAINXXXX').color})`);
Object.assign(app.prefs.tools.text, { border: true }); app.setTool('text'); T.tap(700, 230); await T.wait(200);
{
  const ta = document.getElementById('editor'); ta.value = 'New'; ta.dispatchEvent(new Event('input')); app.commitEdit(); const id = app.markups.at(-1).id; app.setTool('select'); app.select(id); app.setProp('textColor', '#16a34a');
  ok(g(id).color === '#16a34a', 'words and border of one colour still change together');
}
const typed = app.revu.hidden; app.select('TYPEWRITERNOTEXX'); app.startEdit(g('TYPEWRITERNOTEXX')); await T.wait(200);
{
  const ta = document.getElementById('editor'); ta.value = 'Something else is written here'; ta.dispatchEvent(new Event('input')); await T.wait(300);
  ok(app.revu.hidden === typed + 1, 'typing in a note from Revu: the old words are out of sight at once'); await shot('hands-typing');
  app.commitEdit(); app.undo(); await T.wait(300); ok(app.revu.hidden === typed && ghost('TYPEWRITERNOTEXX'), 'undone, it is Revu\'s own again');
}

// ---- undo and redo ----
await open('undo.pdf', await sheet([['ONE', 'box', [60, 100, 100, 60]], ['TWO', 'box', [250, 100, 100, 60]], ['NOTE', 'words', [450, 100, 240, 30], { text: 'Read only' }]]));
const x = id => Math.round(g(id).rect.x);
app.select('ONE'); app.setProp('width', 5); const from = x('ONE'), n = app.undoStack.length;
for (let i = 0; i < 110; i++) key('ArrowRight'); const far = x('ONE');
ok(far > from && app.undoStack.length === n + 1, `an arrow key held down is one step to undo (${app.undoStack.length - n})`);
app.undo(); ok(x('ONE') === from, 'one Undo takes the whole move back'); app.redo(); ok(x('ONE') === far, 'and Redo puts it back');
app.undo(); app.undo(); ok(g('ONE').width === 2, 'what was done before it can still be undone'); app.redo();
key('ArrowRight'); const s = app.undoStack.length; app.select('TWO'); key('ArrowRight'); ok(app.undoStack.length === s + 1, 'another markup nudged straight after is a step of its own');
app.setProp('width', 7); key('ArrowRight'); ok(app.undoStack.length === s + 3, 'so is a nudge after another change');
await T.wait(1100); key('ArrowRight'); ok(app.undoStack.length === s + 4, 'and a nudge after a pause');
app.undo(); app.select('TWO'); key('ArrowRight'); ok(app.undoStack.length === s + 4 && !app.redoStack.length, 'and a nudge after Undo');
app.undo();
const nothing = {
  'text left empty': async () => { app.setTool('text'); T.tap(500, 400); await T.wait(200); app.commitEdit(); app.setTool('select'); },
  'a note opened and left': async () => { app.startEdit(g('NOTE')); await T.wait(200); app.commitEdit(); },
  'a move that is called off': async () => { const from = x('TWO'), [a, b] = T.c(from, 130); app.select('TWO'); T.ev('pointerdown', a, b, document.elementFromPoint(a, b)); T.ev('pointermove', a + 40, b); if (x('TWO') === from) ok(false, 'the move had begun'); T.ev('pointercancel', a + 40, b); await T.wait(50); },
};
for (const [what, go] of Object.entries(nothing)) {
  app.select('TWO'); app.setProp('width', 9); app.undo(); await T.wait(50);
  const was = JSON.stringify(app.markups), back = app.undoStack.length, to = app.redoStack.length; await go();
  ok(to > 0 && app.redoStack.length === to && app.undoStack.length === back && JSON.stringify(app.markups) === was, `${what}: nothing to undo, and Redo is still there (${app.redoStack.length} of ${to})`);
  app.redo(); ok(g('TWO').width === 9, 'which still works'); app.undo();
}

// ---- which version this is ----
app.ui.settingsSheet(); await T.wait(200);
const says = /Redline (\d+)\.(\d+)\.(\d+)/.exec(document.getElementById('sheet').textContent) || [];
ok(says[0] === `Redline ${app.version}` && says[1] * 1e4 + says[2] * 100 + +says[3] > 501, `Settings names a version after 0.5.1 (${says[0]})`); app.ui.closeSheet();
