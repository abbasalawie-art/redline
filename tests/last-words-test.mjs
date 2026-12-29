// The store of the browser is busy: a large file is on its way into it, from this window or another one, or the disk is slow. What a page has only asked it for
// is gone when the page goes. Here another window keeps it busy for some seconds while something is done, and the page is loaded anew, closed or killed: what
// was on the screen half a second before is there again, once, and never on the pages of another state.
//   node tests/last-words-test.mjs [--ipad | --phone] [--dark] [--size 1180x820] [-v]
import { begin, report, wait } from './life.mjs';
const args = process.argv.slice(2), has = k => args.includes(k), size = args[args.indexOf('--size') + 1], r = report(has('-v')), { ok } = r;
const life = await begin({ ipad: has('--ipad'), phone: has('--phone'), dark: has('--dark'), ...(has('--size') ? { size: size.split('x').map(Number) } : null) });
/** In the page: what is on the drawing in hand, and what there is to it. */
const now = () => { const a = window.redline; return a.doc && { id: a.doc.id, name: a.doc.name, pages: a.doc.pageCount, marks: a.markups.map(m => `${m.id} on ${m.page}`).sort(), trades: Object.keys(a.doc.trades || {}), drafts: a.drafts.list().map(d => d.text) }; };
const late = () => Object.keys(localStorage).filter(k => k.startsWith('redline.late.')).length, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const draw = page => { const a = window.redline, id = `R${Math.random().toString(36).slice(2, 17).toUpperCase().padEnd(15, 'A')}`; a.pushUndo(); a.markups.push({ id, type: 'rect', page, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 50, y: 50, w: 80, h: 60 } }); a.changed(); };
const busy = ms => new Promise(y => { const q = indexedDB.open('redline'); q.onsuccess = () => { const db = q.result, t = db.transaction(['docs', 'files'], 'readwrite'), o = t.objectStore('docs'), end = Date.now() + ms, on = () => { if (Date.now() < end) o.count().onsuccess = on; else db.close(); }; on(); y(); }; });
const open = async (name, url) => { const a = window.redline; await a.openBytes(name, new Uint8Array(await (await fetch(url)).arrayBuffer())); await window.K.ready(); await a.saveNow(); };
try {
  let p = await life.up(); p.with = { K: 'stored-set.js' }; await p.open(); await p.run(open, 'Rev A.pdf', '/tests/test-symbols.pdf'); const w = await life.another(p); await w.aside(); await p.send('Page.bringToFront');
  for (const how of ['reload', 'close', 'crash', 'crash', 'close']) {
    await w.run(busy, 3500); await p.run(draw, 0); await p.run(() => window.redline.drafts.set('reply:x', `Half ${window.redline.markups.length}`)); const was = await p.run(now); await wait(600);
    if (how === 'reload') await p.again(); else { [p] = await life.dies(p, how); await p.open(); } await p.run(() => window.K.ready()); const is = await p.run(now); ok(same(was, is), `${how} while the store is busy: ${same(was, is) ? 'all of it is there' : `${JSON.stringify(is)}, not ${JSON.stringify(was)}`}`);
    ok((await p.run(late)) === 0, `${how}: and it is stored now, nothing is left beside it`); ok(!p.errors.length, `${how}: no error in the page (${p.errors.splice(0)[0]})`);
  }
  // Two halves with something new on each.
  if (!has('--phone')) {
    await p.run(open, 'Other.pdf', '/tests/test-set.pdf'); const other = await p.run(now); await p.run(async () => { const a = window.redline, id = (await window.K.docs()).find(d => d.name === 'Rev A.pdf').id; await a.split.beside({ id }); await window.K.ready(); });
    await w.run(busy, 4500); const a = await p.run(draw, 0).then(() => p.run(now)); await p.run(async () => { const a = window.redline; a.split.take(1 - a.split.act); await window.K.ready(); }); const b = await p.run(draw, 0).then(() => p.run(now)); await wait(600); ok(a.id !== b.id && [a.id, b.id].includes(other.id), 'two drawings side by side, with something new on each');
    [p] = await life.dies(p, 'close'); await p.open(); const all = await p.run(() => window.K.docs()); for (const x of [a, b]) ok(same(all.find(d => d.id === x.id).marks, x.marks), `${x.name}, one of two halves: all of it is there`); await p.run(async id => { if (window.redline.split.on) window.redline.split.end(); if (window.redline.doc.id !== id) await window.redline.openStored(id); await window.K.ready(); }, a.id);
  }
  // Pages that are not stored yet: the drawing as it was before with what was new on it, or as it was after. Never a mixture.
  await w.run(busy, 3500); await p.run(draw, 1); const before = await p.run(now); await wait(500); await p.run(() => { window.redline.goPage(0).then(() => window.redline.pagesTool.remove()); }); await wait(1500); [p] = await life.dies(p, 'crash'); await p.open(); await p.run(() => window.K.ready());
  const is = await p.run(now), left = before.marks.filter(m => !m.endsWith(' on 0')).map(m => m.replace(/\d+$/, n => n - 1)).sort(); ok(same(is, before) || (is.pages === before.pages - 1 && same(is.marks, left)), `a sheet deleted while the store is busy, and the page is killed: as before or as after (${is.pages} sheets, ${is.marks.length} markups; ${before.pages} and ${before.marks.length} before)`);
  // Words that are older than what is stored are passed over, and so are those of a drawing that somebody has put another copy of in its place since (out of a backup). One that is taken off does not come back.
  const put = async (older, after) => { const d = await p.run(id => window.K.entry(id), is.id); await p.aside(); await p.run((id, d, t, after) => localStorage.setItem(`redline.late.${id}`, `${t} ${after} ${JSON.stringify({ ...d, updated: t, markups: [] })}`), is.id, d, older ? 5 : Date.now() + 9e5, after ? Date.now() + 8e5 : 0); await p.open(); };
  const kept = async () => (await p.run(() => window.K.docs())).find(d => d.id === is.id).marks;
  await put(true, false); await p.run(() => window.K.ready()); ok(same(await kept(), is.marks) && !(await p.run(late)), 'last words that are older than what is stored are passed over');
  await put(false, true); await p.run(() => window.K.ready()); ok(same(await kept(), is.marks) && !(await p.run(late)), 'and so are they when another copy has been put in its place');
  await put(false, false); await p.run(() => window.K.ready()); ok(!(await kept()).length && !(await p.run(late)), 'those that follow it count');
  await p.run(async id => { const a = window.redline, d = await window.K.entry(id); await a.leaveDoc(); localStorage.setItem(`redline.late.${id}`, `${Date.now() + 9} 0 ${JSON.stringify(d)}`); await a.removeStored(id); }, is.id); await p.again(); ok(!(await p.run(() => window.K.docs())).some(d => d.id === is.id) && !(await p.run(late)), 'a drawing that is taken off does not come back');
  // All that can stand in an entry comes through as text.
  await p.aside(); await p.open(); ok(!(await p.run(() => window.K.lossy())).length, 'an entry is the same when it has been written as text');
} catch (e) { ok(false, e.stack || e.message); }
await life.end(); console.log(r.failed ? `${r.failed} of ${r.n} FAILED` : `all ${r.n} good`); process.exit(r.failed ? 1 : 0);
