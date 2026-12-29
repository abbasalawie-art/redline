// The PDF of an overlay is closed while something is about to read in it, because another drawing came into view: pdf.js never answers what it is asked of a
// PDF that is closed, and whoever waits for that waits for good. Lining up goes on all the same when the drawing is back, and no veil stays up. Every drawing
// in here is invented (tests/overlay-pair.js).
//   node tests/drive.mjs tests/features/overlay-closed.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), P = await import('/tests/overlay-pair.js'), $ = id => document.getElementById(id), L = app.PDFLib, ov = app.overlay, bar = $('overbar');
const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && app.viewer.shown === app.doc.pageIndex); await T.wait(80); };
const show = async name => { app.tabs.show(app.tabs.list.find(t => t.name === name).id); await until(() => app.doc && app.doc.name === name); }, words = () => (bar.querySelector('.over-said') || {}).textContent || '';
const within = (p, ms) => Promise.race([p.then(() => true, () => true), T.wait(ms).then(() => false)]), veil = () => ($('busy').hidden ? '' : $('busy').innerText.trim());
const NAME = 'Example lighting.pdf', OTHER = 'Ceiling plan.pdf', OVER = 'Example architect', load = app.loadPdfjs; let hold = false, asked = 0;
// A page of the overlay is asked for at the very moment its PDF is closed. Without help that is a matter of a few milliseconds, once in some tries.
const atClosing = pdf => {
  const get = pdf.getPage.bind(pdf), task = pdf.loadingTask, close = task.destroy.bind(task), held = [];
  pdf.getPage = async n => { if (hold) { asked++; await new Promise(go => held.push(go)); } return get(n); }; task.destroy = () => { const over = close(); for (const go of held) go(); return over; };
  return pdf;
};
app.loadPdfjs = async (bytes, lock, ...more) => { const pdf = await load(bytes, lock, ...more); return lock && lock.of === OVER ? atClosing(pdf) : pdf; };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { hold = false; } };
for (const d of await store.listDocs()) await app.removeStored(d.id);
for (const [name, bytes] of [[OTHER, await P.few(L)], [NAME, await P.elec(L)]]) { await app.openBytes(name, bytes); await until(() => app.doc && app.doc.name === name); await ready(); }
await app.goPage(1); await ready();
/** Its PDF is closed and read anew, so that nothing of it is known. */
const anew = async () => { hold = false; await show(OTHER); await ready(); await show(NAME); await ready(); await within(ov.idle(), 6000); };

await part('lining up', async () => {
  await ov.add(OVER + '.pdf', await P.arch(L)); await ov.idle(); ok(await until(() => words() === 'Lined up by itself'), `lined up (${words()})`); const place = () => { const { s, dx, dy } = ov.layers()[0].pages[1]; return [s * 1000, dx, dy]; }, was = place(); await ready(); await anew();
  hold = true; asked = 0; delete ov.layers()[0].pages[1]; ov.fitOn(ov.layers()[0], 0); await until(() => asked, 3000); ok(asked, 'its page is about to be read');
  await show(OTHER); await ready(); ok(await within(ov.idle(), 4000), 'another drawing comes into view: it does not wait for that page for ever'); hold = false;
  await show(NAME); await ready(); ok(await until(() => words() === 'Lined up by itself'), `back again it goes on by itself (${words()})`); const now = place(); ok(now.every((x, i) => Math.abs(x - was[i]) < 1) && await within(ov.idle(), 4000), `and lies where it lay (${now} for ${was})`);          // to a third of a millimetre: a smaller window reads coarser pictures
});

await part('looking for the sheet that fits', async () => {
  ov.pics.forget(); await app.goPage(2); await ready(); await anew(); delete ov.layers()[0].pages[2]; ov.build(); hold = true; asked = 0;
  const lay = [...bar.querySelectorAll('button')].find(b => /Lay it on this sheet/.test(b.textContent) || b.getAttribute('aria-label') === 'Lay it on this sheet'); ok(lay, 'the button to lay it on this sheet'); lay.click(); await until(() => asked, 3000); ok(veil(), `its pages are looked through (${veil()})`);
  // Meanwhile a PDF is handed over from outside: by Open with, or by the Windows program.
  await app.openBytes('Handed over.pdf', await P.few(L)); await until(() => app.doc.name === 'Handed over.pdf', 6000); await T.wait(1500); hold = false;
  ok(app.doc.name === 'Handed over.pdf' && !veil(), `it opens, and no veil stays over it (${app.doc.name}, "${veil()}")`);
  app.ui.busy(null); await show(NAME); await ready(); ok(await within(ov.idle(), 4000) && ov.layers().length === 1 && !ov.layers()[0].lost, `the overlay is still there and nothing is said to be wrong with it (${words()})`);
});
await part('a sheet of the same set, and the pages are changed meanwhile', async () => {
  for (const l of ov.layers().slice()) ov.remove(l); await app.goPage(1); await ready(); atClosing(app.doc.pdf); const old = app.doc.pdf; hold = true; asked = 0;
  const put = ov.put({ name: NAME, key: 'self', pdf: old }, 2); await until(() => asked, 3000); ok(asked, 'its sheet is about to be read');
  await app.replaceBytes(app.doc.bytes.slice(), app.markups, 1); hold = false; ok(app.doc.pdf !== old && old.loadingTask.destroyed, 'the drawing has other pages now, and the old ones are closed'); await within(put, 6000); await ready();
  ok(await within(ov.idle(), 6000) && await until(() => words() && !/Opening|Lining|usual|Not lined up yet/.test(words()), 9000), `it is lined up with the new ones (${words()})`); ok(!ov.layers()[0].lost, 'and nothing is said to be missing');
});
app.loadPdfjs = load; ok(!window.__errs.length, `no error (${window.__errs.slice(0, 3)})`);
