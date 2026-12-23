// Measurements, a sketch and a count drawn in the app, saved, and opened again as if Revu had made them.
await T.fresh('/tests/test-features.pdf'); await T.wait(600);
const { PDFDocument, PDFName, PDFDict } = app.PDFLib, N = PDFName.of, PT = 0.0254 / 72;
app.setScale(PT * 100, false);
app.doc.scale.settled = { [app.doc.pageIndex]: 'hand 1:100 / 1:100 and 1:20' };      // the sheet has a detail at 1:20: asked and answered

// Drawn by hand where one gesture does it, put in as records where it takes several taps.
const s = 1 / (PT * 100), base = { k: app.doc.pageInfo.k, page: app.doc.pageIndex, opacity: 1, width: 1.5, fontSize: 10, mpp: PT * 100 };
app.setTool('dim'); T.drag(150, 200, 150 + 5 * s, 200); await T.wait(100);
app.setTool('sketch'); T.tap(420, 200); await T.wait(100);
app.setTool('count'); for (const [x, y] of [[200, 480], [240, 495], [280, 480]]) { T.tap(x, y); await T.wait(80); }
app.setTool('select'); await T.wait(80);
app.markups.push(
  { ...base, id: 'run', type: 'path', color: '#0891b2', dash: 'centre', pts: [[150, 260], [150 + 4 * s, 260], [150 + 4 * s, 260 + 1.5 * s], [150 + 2 * s, 260 + 1.5 * s]] },
  { ...base, id: 'room', type: 'area', color: '#15803d', fill: null, fillOpacity: 0.15, pts: [[150, 350], [150 + 4 * s, 350], [150 + 4 * s, 350 + 3 * s], [150, 350 + 3 * s]] },
);
const turned = app.markups.find(m => m.type === 'sketch'), count = app.markups.find(m => m.type === 'count');
turned.rot = 30; count.label = 'Döner & Café';
app.changed(); app.select(null); await T.wait(200);
ok(app.markups.map(m => m.type).sort().join() === 'area,count,dim,path,sketch' && count.pts.length === 3, `drawn: ${app.markups.map(m => m.type)}`);
await shot('native-before');

// What is in the saved file.
const pdf = await PDFDocument.load(await app.buildPdf({}), { updateMetadata: false }), ctx = pdf.context, found = {};
for (const page of pdf.getPages()) {
  const annots = page.node.Annots();
  for (let i = 0; annots && i < annots.size(); i++) {
    const d = annots.lookup(i, PDFDict), it = d.lookup(N('IT')), k = it ? it.decodeText() : 'none', say = key => { const v = d.lookup(N(key)); return v && v.decodeText ? v.decodeText() : v && String(v); };
    if (d.has(N('RedlineData')) || d.has(N('RedlinePart'))) (found[k] = found[k] || []).push({ d, says: say('Contents'), subj: say('Subj'), sums: say('NumCounts') });
  }
}
const f = k => (found[k] || [])[0] || {};
if (!found.PolygonCount) log('the exporter does not write measurements the way Revu does yet: see pdf-export.js');
ok(f('LineDimension').says === '5.00 m' && f('LineDimension').d.lookup(N('Measure'), PDFDict).lookup(N('X')).lookup(0).lookup(N('C')).asNumber() === 0.03527778, `a length: ${f('LineDimension').says}, with its scale`);
ok(f('PolyLineDimension').says === '7.50 m' && f('PolygonDimension').says === '12 sq m', `a run: ${f('PolyLineDimension').says}, an area: ${f('PolygonDimension').says}`);
ok(/^A = 0\.36 sq m\rW = 600\.00 mm\rH = 600\.00 mm$/.test(f('RectangleSketchToScale').says) && String(f('RectangleSketchToScale').d.get(N('Rotation'))) === '30', 'a sketch, turned 30');
ok((found.PolygonCount || []).length === 3 && found.PolygonCount.every(c => c.sums === '3' && c.subj === 'Döner & Café'), 'a count: three ticks that know they are three');

// Take Redline's own notes out, so that nothing but Revu's keys is left to go by, and open that.
const was = Object.fromEntries(app.markups.map(m => [m.type, JSON.parse(JSON.stringify(m))]));
for (const list of Object.values(found)) for (const { d } of list) for (const key of ['RedlineData', 'RedlinePart']) d.delete(N(key));
await app.openBytes('from-revu.pdf', await pdf.save()); await T.wait(1500);
const now = Object.fromEntries(app.markups.map(m => [m.type, m]));
ok(app.markups.length === 5 && Object.keys(now).sort().join() === 'area,count,dim,path,sketch', `read back without its own notes: ${app.markups.map(m => m.type)}`);
for (const t of ['dim', 'path', 'area', 'sketch']) ok(now[t] && Math.abs(now[t].mpp / was[t].mpp - 1) < 1e-6 && now[t].color === was[t].color && now[t].dash === was[t].dash, `${t}: same scale and look`);
ok(now.sketch.mm.w === 600 && now.sketch.mm.h === 600 && now.sketch.rot === 30 && Math.abs(now.sketch.rect.x - was.sketch.rect.x) < 0.01, 'the sketch: same size, turn and place');
ok(now.count.pts.length === 3 && now.count.label === 'Döner & Café' && now.count.pts.every((p, i) => Math.hypot(p[0] - was.count.pts[i][0], p[1] - was.count.pts[i][1]) < 0.02), 'the count is one markup again, with its name');
ok(app.markups.every(m => app.revu.isGhost(m)), 'and all of it is left as it was in the file');
app.select(null); await T.wait(200); await shot('native-after');

// Change one, and save again.
app.select(now.count.id); app.setProp('label', 'GPO'); await T.wait(900);
app.select(null); await T.wait(200); await shot('native-changed');
const { importPdf } = await import('/js/pdf-export.js');
const back = await importPdf(app.PDFLib, await app.buildPdf({}));
ok(back.markups.length === 1 && back.markups[0].type === 'count' && back.markups[0].label === 'GPO' && back.markups[0].pts.length === 3 && back.foreign.markups.length === 4, `renamed and saved: ${back.markups.length} written anew, ${back.foreign.markups.length} left alone`);
