// Two drawings side by side, and there again after a restart: the app is started a second time in a frame, with the same store.
const { wait } = T, bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
const start = async () => {
  const f = Object.assign(document.createElement('iframe'), { src: '/', style: 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99' });
  document.body.append(f);
  for (let i = 0; i < 300; i++) { await wait(50); const a = f.contentWindow.redline; if (a && a.doc && a.split) break; }
  await wait(2500);
  return { f, a: f.contentWindow.redline };
};
await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf')); await app.goPage(4); await app.goPage(1);
const one = app.doc.id;
if (app.look.phone) return window.__errs;
await app.openBytes('Example job rev C.pdf', await bytes('/tests/test-split-c.pdf')); await wait(300);
const two = app.doc.id;
await app.split.beside({ id: one }); await wait(500);
await app.goPage(4); app.split.keepTogether(false); app.split.take(1 - app.split.act); await app.goPage(1);
app.split.swap(); await app.saveNow(); await wait(900);
const mine = app.split.act;
{
  const { f, a } = await start();
  ok(a && a.split && a.split.on, 'after a restart both sides are there');
  if (a.split.on) {
    ok(a.doc.id === two && a.doc.pageIndex === 1 && a.split.act === mine, 'the one that was in hand is in hand, on its side, at its sheet');
    ok(a.split.other.doc.id === one && a.split.other.page === 4, 'and the other one at its own');
  }
  // the drawing of the other side is deleted, then the next start
  await a.removeStored?.(one); await wait(900);
  ok(!a.split.on && a.doc.id === two, 'a drawing that is deleted takes its side with it');
  f.remove();
}
{
  const { f, a } = await start();
  ok(a.doc && a.doc.id === two && !a.split.on, 'and the next start has one sheet');
  f.remove();
}
return window.__errs;
