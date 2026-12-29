// Two sheets side by side, and what they may take: of two heavy ones only one keeps its drawing steps, room is made before the other is read, and never
// are two read at the same time. And what happens after an iPad has closed the page because it took too much. The sheets here only count as heavy (a
// picture that is not there stands among what pdf.js holds of them), so that this costs no memory itself.
//   node tests/drive.mjs tests/features/split-memory.js [--size 1680x950 | --ipad] [--dark]
const $ = s => document.querySelector(s), { wait } = T, bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), touch = matchMedia('(pointer: coarse)').matches;
if (app.look.phone) { ok(!app.split.on, 'the phone has one sheet'); return; }
const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await wait(20); } return false; };
const calm = async () => { let still = 0; await until(() => (still = app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working && !v.el.layer.classList.contains('loading')) ? still + 1 : 0) > 12); };
const steps = p => [...p._intentStates.values()].some(s => s.operatorList && s.operatorList.fnArray.length);
const note = () => { const n = document.querySelector('.still-note'); return n && !n.hidden && n.getBoundingClientRect().width > 0 ? n.textContent.trim() : ''; };

// Every time one of these pages is drawn it counts as `mb` more. Noted is what else was held, or being read, when its steps were asked for.
let slow = 0; const log2 = [], reading = new Set(), HEAVY = 320, all = [];
async function heavy(pdf, i, mb = HEAVY) {
  const p = await pdf.getPage(i + 1), real = p.render.bind(p); all.push(p);
  p.render = how => {
    const read = !steps(p); if (read) { log2.push({ i, with: all.filter(q => q !== p && steps(q) && q.mb > 250).length, busy: [...reading].filter(q => q !== p).length }); reading.add(p); }
    if (!p.objs.has('made-up')) p.objs.resolve('made-up', { width: 1000, height: mb * 250 });
    const task = real(how), promise = task.promise.then(r => (slow ? wait(slow).then(() => r) : r)); promise.catch(() => {}).then(() => reading.delete(p));
    return { promise, cancel: x => task.cancel(x), get separateAnnots() { return task.separateAnnots; }, set onContinue(f) { task.onContinue = f; }, get onContinue() { return task.onContinue; } };
  };
  p.mb = mb; return p;
}
const held = () => all.filter(steps).length;

await app.openBytes('Example job.pdf', await bytes('/tests/test-split.pdf')); const { pdf } = app.doc, A = await heavy(pdf, 1), B = await heavy(pdf, 4), C = await heavy(pdf, 5, 60);
await app.goPage(1); await calm(); ok(steps(A) && app.viewer.weighs > 250, `one heavy sheet keeps its steps, as ever (${Math.round(app.viewer.weighs)} MB)`);
await app.split.beside({ page: 4 }); await calm(); await wait(300);
ok(held() === 1 && steps(B), `with a heavy one beside it only the one that was read last keeps them (${held()})`);
ok(log2.every(x => !x.with && !x.busy), `room was made before it was read, and they were not read together (${JSON.stringify(log2.filter(x => x.with || x.busy))})`);
ok(!note(), 'as long as its picture will do nothing is said');
await shot('memory-picture');

// Zoomed in on, the picture does not go far enough.
const { viewer: far } = app.split.other, near = app.viewer, at = v => { const s = v.fitScale * 5; v.setView({ scale: s, tx: -v.size.w * s * 0.3, ty: -v.size.h * s * 0.3 }, { settle: true }); };
const reads = log2.length; at(far); await wait(1200); await calm(); await wait(200);
if (touch) {
  ok(note() === `Still picture. ${app.look.pc ? 'Click' : 'Tap'} to work on it.` && log2.length === reads && steps(B) && !steps(A), `zoomed in on, the other one stays a picture and says so: "${note()}"`); await shot('memory-note');
  far.setView({ scale: far.fitScale, tx: 20, ty: 20 }, { settle: true }); await wait(400); ok(!note(), 'small again it does not'); at(far); await wait(400); ok(!!note(), 'and close once more it does');
} else ok(!note() && log2.length > reads && held() === 1 && steps(A), `on a PC it is read again, and the other one is the picture then (${held()})`);
app.split.take(1 - app.split.act); await until(() => steps(A)); await calm(); await wait(300);
ok(!note() && steps(A) && held() === 1, 'taken in hand it is read again, and sharp'); ok(app.viewer === far && near !== far, 'the other one is not in hand now');

// To and fro, zooming in on each: what is held does not grow, and nothing hangs.
for (let k = 0; k < 10; k++) { app.split.take(1 - app.split.act); app.viewer.zoomAt(1.1, 200, 200); await wait(k % 3 * 90); }
await calm(); await wait(400); ok(held() === 1, `after ten changes there is one with its steps, as after two (${held()})`);
ok(log2.every(x => !x.with && !x.busy), `never two at once in ${log2.length} readings (${JSON.stringify(log2.filter(x => x.with || x.busy).slice(0, 3))})`);

// Both asked for at the same moment, and both take a while.
{
  await app.goPage(0); app.split.take(1 - app.split.act); await app.goPage(2); await calm(); slow = 500; log2.length = 0;
  void app.goPage(1); await wait(20); app.split.take(1 - app.split.act); void app.goPage(4); const done = await until(() => app.views.every(x => !x.viewer.turning && !x.viewer.working && [1, 4].includes(x.viewer.shown)), 20000); await calm(); slow = 0;
  ok(done && app.doc.pageIndex === 4 && app.split.other.page === 1, 'two that are asked for at the same moment both come, and none waits for ever');
  ok(log2.length >= 2 && log2.every(x => !x.with && !x.busy) && held() === 1, `one after the other (${JSON.stringify(log2)})`);
}

// One of the two is light: both keep them.
await app.goPage(5); await calm(); await wait(300); await app.split.close(1 - app.split.act); await calm(); await app.goPage(1); await calm(); await app.split.beside({ page: 5 }); await calm(); at(app.split.other.viewer); await calm(); await wait(300);
ok(steps(C) && steps(A), 'beside a light one both keep them'); ok(!note(), 'and nothing is a picture');
// The same sheet on both sides is there once.
await app.goPage(1); await calm(); await wait(200); ok(app.split.other.page === 1 && steps(A) && held() <= 2, 'one sheet on both sides is held once');
app.split.end(); await calm(); ok(app.viewer.room.mb === 250 && app.viewer.room.pages === 2 && app.viewer.room.pictures === 3, 'with one sheet again the room is what it was');

// ---- a page that was closed for taking too much ----------------------------------------------------------------
await app.goPage(1); await app.split.beside({ page: 4 }); await calm(); await app.saveNow(); await wait(900); const { id } = app.doc;
const start = async dead => {
  if (dead) { const n = JSON.parse(localStorage.getItem('redline.alive') || '{}'); n.died = Date.now(); localStorage.setItem('redline.alive', JSON.stringify(n)); }
  const f = Object.assign(document.createElement('iframe'), { src: '/', style: 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99' }); document.body.append(f);
  await until(() => { const a = f.contentWindow.redline; return a && a.doc && a.split; }, 15000); await wait(1800); const a = f.contentWindow.redline, d = f.contentDocument, box = () => (a.ui.boxOpen() ? d.querySelector('#sheet').textContent : '');
  return { a, d, box, press: async t => { [...d.querySelectorAll('#sheet button')].find(b => b.textContent.trim() === t).click(); await wait(1600); }, away: async () => { f.remove(); await wait(200); } };
};
{
  const s = await start(true); const b = s.box();
  ok(!s.a.split.on && s.a.doc.id === id && !s.d.querySelector('#sheets'), 'after the page was closed for taking too much there is one sheet');
  ok(b.includes('Two sheets again?') && b.includes(`Redline stopped while two sheets were open. They may be too much for this ${app.look.pc ? 'PC' : 'iPad'} together.`) && b.includes('One sheet') && b.includes('Two sheets again'), 'and it is asked'); await shot('memory-crash');
  await s.press('Two sheets again'); ok(s.a.split.on && [s.a.split.other.page, s.a.doc.pageIndex].sort().join() === '1,4' && !s.a.ui.boxOpen(), '"Two sheets again" has both there again'); await s.away();
}
{
  const s = await start(true); ok(!!s.box(), 'the next time it is asked again'); await s.press('One sheet'); ok(!s.a.split.on && s.a.doc.id === id, '"One sheet" is one sheet'); await s.away();
  const t = await start(false); ok(!t.a.split.on && !t.box(), 'and it stays with one at the next start, and nothing is asked'); await t.away();
  const u = await start(true); ok(!u.a.split.on && !u.box(), 'also after another stop'); await u.away();
}
{
  // `prefs` of this page are older than those: put them right, and start as after closing the window.
  app.split.take(1); app.split.end(); await app.split.beside({ page: 3 }); await calm(); await wait(900); const t = await start(false); ok(t.a.split.on && !t.box(), 'after an ordinary end both are there without a question'); await t.away();
}
ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`); app.split.end();
return window.__errs;
