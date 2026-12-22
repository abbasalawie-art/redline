await T.fresh('/tests/test-features.pdf');
await T.wait(600);
app.setScale(0.0254 / 72 * 100, false);
if (innerWidth < 500) { app.viewer.setView({ scale: 1, tx: -185, ty: 20 }, { settle: true }); await T.wait(300); } // on a phone the whole sheet leaves these a few pixels wide
for (const [tool, a] of [['rect', [200,200,300,260]], ['cloud', [330,200,430,260]], ['arrow', [460,200,560,260]], ['dim', [200,300,300,300]]]) { app.setTool(tool); T.drag(...a); await T.wait(80); }
app.setTool('select');
ok(app.markups.length === 4, `four markups drawn (${app.markups.map(m => m.type)})`);
const dim = app.markups.find(m => m.type === 'dim');
ok(dim && Math.abs(dim.mpp - 0.0254 / 72 * 100) < 1e-12, 'the length took the page scale');
const before = dim.mpp;
app.setScale(0.0254 / 72 * 50, false);
ok(Math.abs(dim.mpp - before / 2) < 1e-12, 'a new scale re-measures it');
app.undo();
ok(Math.abs(app.markups.find(m => m.type === 'dim').mpp - before) < 1e-12, 'undo gives the old measurement back');
app.viewer.refresh(); await T.wait(500);
const bytes = await app.buildPdf({});
ok(bytes.length > 10000, `exports (${bytes.length} bytes)`);
app.goPage(2); await T.wait(500); app.goPage(0); await T.wait(500);
await shot('spine');
