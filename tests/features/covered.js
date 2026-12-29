// Another window lies over this one while the lists are made or the stamps are placed: the browser gives no frames any more then, and pdf.js waits for one
// before every slice of a picture. The work goes on all the same.
//   node tests/drive.mjs tests/features/covered.js [--ipad | --phone]
const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), until = async (f, ms) => { for (let t = performance.now(); performance.now() - t < ms;) { if (f()) return true; await T.wait(20); } return false; };
await app.openBytes('Example job.pdf', await bytes('/tests/test-set.pdf')); await T.wait(1200); app.ui.closeSheet(); app.prefs.author = 'M. Tester';
for (let k = 0; k < 12; k++) app.markups.push({ id: `cv${k}`, type: 'pin', page: k % 4, n: k + 1, p: { x: 200 + k * 30, y: 200 }, color: '#d92d20', size: 1, opacity: 1, note: 'To be put right', status: 'open', trade: 'Electrical' });
app.changed(); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: '2411', rev: 'A' }); await T.wait(400);
const { buildLists } = await import('/js/trade-lists.js'), frame = window.requestAnimationFrame; let asked = 0;
/** What `work` gives if it comes to an end with no frame at all, else null. Then the window is there again. */
async function covered(work, ms = 25000) {
  let over = false, got = null; asked = 0;
  window.requestAnimationFrame = () => { asked++; return 0; }; Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
  try { work().then(x => { over = true; got = x; }, e => { over = true; log(e.message); }); await until(() => over, ms); return over ? got : null; } finally { window.requestAnimationFrame = frame; delete document.hidden; if (app.work.on) await Promise.race([app.work.stop(), T.wait(1000)]); }
}
const lists = await covered(() => app.work.run('Making the lists', job => buildLists(app, ['Electrical'], { kind: 'pdf', sheets: 'pictures' }, job)));
ok(lists && lists.lists.length === 1 && lists.lists[0].size > 20000, `the lists are made without a frame (${lists ? `${lists.lists[0].size} bytes` : 'they were not'}, asked for ${asked})`);
await app.reviewStamp.open(); await T.wait(200); [...document.querySelectorAll('.rs-tile')].find(t => t.getAttribute('aria-label') === 'REVIEWED').click(); await T.wait(200);
const had = app.markups.length, all = [...document.querySelectorAll('#sheet button')].find(b => /^Put on all/.test(b.textContent) && b.getClientRects().length);
const put = await covered(async () => { all.click(); await until(() => app.markups.length > had, 24000); return app.markups.length - had; }); ok(put === 8, `the stamps are placed without a frame (${put})`);
// The picture is the same as at the pace of the screen, and the hand is heard in between.
const r = { x: 0, y: 0, w: app.viewer.size.w, h: app.viewer.size.h }, sum = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i++) s = (s * 31 + d[i]) >>> 0; return s; };
const one = sum(await app.viewer.renderRegion(0, r, 1, { background: '#ffffff' })), page = await app.doc.pdf.getPage(1), vp = page.getViewport({ scale: 1 }), c = document.createElement('canvas'); c.width = Math.round(r.w); c.height = Math.round(r.h);
await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp, background: '#ffffff', ...app.viewer.options(app.doc.pdf) }).promise; ok(one === sum(c), 'the picture is the one pdf.js makes by itself');
