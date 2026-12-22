await T.fresh('/tests/test-features.pdf'); await T.wait(400);
const { exportPdf } = await import('/js/pdf-export.js');
const { canon } = await import('/js/revu.js');
const PDFLib = await import('/vendor/pdf-lib/pdf-lib.esm.min.js');
const base = new Uint8Array(await (await fetch('/tests/test-features.pdf')).arrayBuffer());
const box = (id, x, color) => ({ id, page: 0, type: 'rect', k: 1, color, width: 6, opacity: 1, fill: color, fillOpacity: 1, rect: { x, y: 300, w: 100, h: 100 } });
const A = box('a', 300, '#ff0000'), B = box('b', 600, '#00aa00');
// Strip our own data so that they look like somebody else's.
const d = await PDFLib.PDFDocument.load(await exportPdf(PDFLib, base, [A, B], { font: app.font }));
for (const p of d.getPages()) { const an = p.node.Annots(); for (let i = 0; an && i < an.size(); i++) an.lookup(i).delete(PDFLib.PDFName.of('RedlineData')); }
await app.openBytes('ghost.pdf', await d.save()); await T.wait(600);
const refs = (await app.annotsOf(0)).filter(a => a.subtype === 'Square' && a.titleObj.str !== 'AutoCAD SHX Text').map(a => a.id);
app.doc.revu = { a: { ref: refs[0], page: 0, pure: canon(A) }, b: { ref: refs[1], page: 0, pure: canon(B) } };
app.markups = [A, B]; app.changed(); await T.wait(200);
const cv = document.getElementById('base');
const px = (x, y) => { const s = cv.width / app.doc.pageInfo.w; return [...cv.getContext('2d').getImageData(x * s, y * s, 1, 1).data].slice(0, 3).join(); };
const drawn = id => [...document.querySelectorAll(`#marks [data-id="${id}"] path`)].filter(p => !/transparent|none/.test(p.getAttribute('stroke') || '') || (p.getAttribute('fill') || 'none') !== 'none').length;
ok(app.revu.isGhost(A) && px(350, 350) === '255,0,0', 'untouched: the page shows the original');
const v0 = app.viewer.view.tx; T.drag(350, 350, 420, 350); await T.wait(200);
ok(app.markups[0].rect.x === 300 && app.viewer.view.tx !== v0, 'a drag that starts on it moves the page');
app.viewer.fit(); await T.wait(300);
T.tap(350, 350); ok(app.sel === 'a', 'a tap picks it');
T.drag(350, 350, 350, 600); await T.wait(900);
ok(app.markups[0].rect.y > 500 && px(350, 350) !== '255,0,0', 'once moved, the original is gone from the page');
await shot('ghost-moved');
app.undo(); await T.wait(900);
ok(px(350, 350) === '255,0,0' && app.revu.hidden === 0, 'undo brings the original back');
app.select('b'); app.deleteSelected(); await T.wait(900);
log('after delete', px(650,350), px(640,330), px(660,370), 'other', px(350,350), 'hidden', app.revu.hidden, 'left', app.markups.map(m=>m.id)); await shot('ghost-del'); ok(px(660, 370) !== '0,170,0' && px(350, 350) === '255,0,0', 'deleting hides only that one');
