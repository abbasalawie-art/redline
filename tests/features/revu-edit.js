// A drawing marked up in Revu, opened in the app: pick, change, undo, delete, save, turn the page, add another PDF.
await T.fresh('/tests/revu-like.pdf'); await T.wait(1500);
const theirs = () => app.markups.filter(m => app.revu.isGhost(m)).length;
ok(app.markups.length === 46 && theirs() === 46, `read ${app.markups.length} markups, all of them as they were`);
ok(!app.doc.dirty, 'opening it does not count as a change');
const g = id => app.markups.find(m => m.id === id);
await shot('revu-open');
const n0 = document.querySelectorAll('#marks [data-id]').length;
const r = g('SQUAREFILLEDXXXX').rect;
T.tap(r.x + r.w / 2, r.y + r.h / 2); await T.wait(150);
ok(app.sel === 'SQUAREFILLEDXXXX', 'a tap picks a rectangle made in Revu');
app.setProp('color', '#ff00ff'); await T.wait(900);
ok(!app.revu.isGhost(g('SQUAREFILLEDXXXX')) && app.revu.hidden === 1, 'recoloured: its original is hidden');
app.select('CALLOUTCLOSEDXXX'); app.nudge(0, 12); await T.wait(700);
app.select('TEXTBOXCENTREDXX'); app.setProp('bold', true); app.setProp('fontSize', 14); await T.wait(700);
await shot('revu-changed');
app.undo(); app.undo(); await T.wait(700);
ok(app.revu.isGhost(g('TEXTBOXCENTREDXX')) && app.revu.hidden === 2, 'undo gives the text box back');
app.select('CLOUDPLUSTEXTXXX'); app.deleteSelected(); await T.wait(700);
ok(!g('CLOUDPLUSTEXTXXX') && app.revu.hidden === 4, 'a Cloud+ goes with both its halves');
const { importPdf } = await import('/js/pdf-export.js');
let back = await importPdf(app.PDFLib, await app.buildPdf({}));
ok(back.markups.length === 1 && back.foreign.markups.length === 44 && back.foreign.markups.some(m => m.id === 'CALLOUTCLOSEDXXX'), `saved: ${back.markups.length} written anew, ${back.foreign.markups.length} kept as Revu's own`);
// Stored and opened again.
const id = app.doc.id; app.saveNow(); await T.wait(500);
await app.openStored(id); await T.wait(1500);
ok(app.markups.length === 45 && app.revu.hidden === 4, 'opened again from the device: the same');
// From before Redline could read them.
const store = await import('/js/store.js'), meta = await store.getDoc(id);
const old = { ...meta, id: 'older', markups: [{ id: 'mine', page: 0, type: 'rect', rect: { x: 500, y: 520, w: 30, h: 30 }, color: '#ff0000', width: 1, opacity: 1, k: 1, fill: null }] }; delete old.revu;
await store.saveDoc(old); await store.saveFile('older', await (await fetch('/tests/revu-like.pdf')).arrayBuffer());
await app.openStored('older'); app.select('mine'); app.nudge(1, 0); await T.wait(3200);
ok(app.markups.length === 47 && theirs() === 46, `a drawing stored earlier gets its markups read (${app.markups.length})`);
app.undo(); await T.wait(300);
ok(app.markups.length === 47, 'and undo does not take them away');
// Turning a page.
await app.goPage(0); await T.wait(300);
app.select('SQUAREFILLEDXXXX'); app.setProp('color', '#ff00ff'); await T.wait(500);
await app.pagesTool.turn(1); await T.wait(1500);
const turned = g('CIRCLESTATUSXXXX');
ok(app.markups.length === 47 && turned.rect.w === 62 && turned.rect.h === 88 && app.revu.isGhost(turned), `page turned: shapes turn with it (${app.markups.length} markups, ${theirs()} untouched)`);
ok(g('TEXTBOXPLAINXXXX').type === 'ext', 'page turned: lettering that now runs sideways is kept as a picture');
ok(!app.revu.isGhost(g('SQUAREFILLEDXXXX')) && app.revu.hidden >= 1, 'page turned: what was changed stays changed');
await shot('revu-turned');
back = await importPdf(app.PDFLib, await app.buildPdf({}));
ok(back.markups.length === 2 && back.foreign.markups.length === 45, `saved after turning: ${back.markups.length} + ${back.foreign.markups.length}`);
// The list.
await app.ui.openList?.(); await T.wait(300); await shot('revu-list');
