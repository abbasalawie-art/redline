// The same thing again and again: nothing of it may stay behind. What listens on a part of the page that is always there keeps everything it knows of,
// two canvases and a hundred parts of a drawing for each time two sheets were side by side, for as long as the app is open.
//   node tests/drive.mjs tests/features/again.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const $ = id => document.getElementById(id), { phone, pc } = app.look, store = await import('/js/store.js'), TIMES = 6;
const until = async (f, ms = 12000) => { for (let t = 0; t < ms; t += 10) { if (await f()) return; await T.wait(10); } throw new Error(`waited in vain: ${f}`); };
const calm = async () => { let still = 0; await until(() => (still = app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working && !v.el.layer.classList.contains('loading')) && $('busy').hidden && !app.opening() ? still + 1 : 0) > 5); };
const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer()), shut = async () => { app.ui.closeSheet(); await T.wait(20); };

// What is added and not taken away again. Asked to listen twice with the same function an element listens once, as here.
const held = new Map(), add = EventTarget.prototype.addEventListener, off = EventTarget.prototype.removeEventListener, on = app.on, every = window.setInterval, clear = window.clearInterval; let told = 0, clocks = 0;
const named = (type, o) => `${type}${(typeof o === 'object' && o ? o.capture : o) ? ' first' : ''}`;
EventTarget.prototype.addEventListener = function (type, fn, o) { if (fn && !(o && (o.once || o.signal))) { const e = this || window; if (!held.has(e)) held.set(e, new Map()); const l = held.get(e), k = named(type, o); if (!l.has(k)) l.set(k, new Set()); l.get(k).add(fn); } return add.call(this || window, type, fn, o); };
EventTarget.prototype.removeEventListener = function (type, fn, o) { const l = held.get(this || window), s = l && l.get(named(type, o)); if (s) s.delete(fn); return off.call(this || window, type, fn, o); };
app.on = (...x) => { told++; return on(...x); }; window.setInterval = (...x) => { clocks++; return every(...x); }; window.clearInterval = x => { if (x) clocks--; return clear(x); };
/** How many listen on what was there from the start and still is: { "#stage scroll": 2 }. */
const always = new Set([window, document, ...document.querySelectorAll('*')]);
const count = () => { const r = {}; for (const [e, l] of held) { if (!always.has(e) && !(e.id && e.isConnected)) continue; for (const [k, s] of l) if (s.size) r[`${e.id ? `#${e.id}` : e === window ? 'window' : e === document ? 'document' : e.className || e.nodeName} ${k}`] = s.size; } return r; };
const kept = async () => (await store.listDocs()).length;

async function again(what, once, before = null) {
  log(`--- ${what}`);
  try {
    if (before) await before();
    for (let i = 0; i < 2; i++) await once();
    const a = count(), docs = await kept(), was = [told, clocks];
    for (let i = 0; i < TIMES; i++) await once();
    const b = count(), more = Object.keys(b).filter(k => b[k] - (a[k] || 0) >= TIMES).map(k => `${k} ${a[k] || 0} > ${b[k]}`);
    ok(!more.length && told === was[0] && clocks <= was[1] && (await kept()) === docs, `${what}: ${TIMES} times more leave nothing behind${more.length ? `, but there listen: ${more.join(', ')}` : ''}${told > was[0] ? `, ${told - was[0]} more wait for news` : ''}${clocks > was[1] ? `, ${clocks - was[1]} clocks go on` : ''}`);
  } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); app.ui.closeSheet(); }
}

await app.openBytes('Example job.pdf', await bytes('/tests/test-set.pdf')); await calm(); await shut();
const { k } = await app.viewer.pageInfo(0);
app.markups.push(...Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, page: i % 3, type: 'pin', k, n: i + 1, p: { x: 200 + i * 30, y: 200 + (i % 4) * 60 }, color: '#e11d2a', size: 1, opacity: 1, note: `Defect ${i + 1}`, trade: ['Electrical', 'Fire'][i % 2] }))); app.changed(); await T.wait(60);

await again('another drawing opened and closed', async () => { await app.openBytes('Other.pdf', await bytes('/tests/test-a1.pdf')); await calm(); await shut(); const { id } = app.doc; await app.tabs.close(id, { quiet: true }); await until(() => app.doc && app.doc.id !== id); await calm(); await app.removeStored(id); });
await again('a sheet turned', async () => { await app.goPage((app.doc.pageIndex + 1) % 4); await calm(); });
await again('the start page', async () => { await app.ui.showHome(true); await T.wait(40); await app.ui.showHome(false); });
await again('the settings', async () => { await app.ui.settingsSheet(); await T.wait(30); await shut(); });
if (!phone) await again('the table', async () => { app.table.toggle(true); await T.wait(20); app.table.toggle(false); });
await again('every panel', async () => { for (const p of ['sheets', 'props', 'symbols', 'layers', 'measure', 'find', 'files']) { await app.ui.togglePanel(p); await T.wait(20); await shut(); } await app.ui.showHome(false); });          // on a phone Files is the start page
await again('replies', async () => { app.replies.open('p3'); await T.wait(20); app.drafts.set('reply:p3', 'Some words'); app.replies.say(app.getMarkup('p3'), 'Agreed'); await T.wait(20); app.undo(); app.drafts.drop('reply:p3'); app.replies.open(); await T.wait(20); await shut(); });
await again('defects, and the box of the lists', async () => { app.defects.open(); await T.wait(20); await shut(); app.defects.lists(); await T.wait(40); await shut(); });
await again('the set check', async () => { app.setcheck.open(); await until(() => app.setcheck.now && document.querySelector('.set-of')); await shut(); });
await again('the review stamps', async () => { await app.reviewStamp.open(); await T.wait(40); await shut(); });
if (!phone) {
  await again('two sheets side by side and one again', async () => { await app.split.beside({ page: app.doc.pageIndex === 1 ? 2 : 1 }); await calm(); app.split.end(); await calm(); });
  await again('the other half taken in hand', async () => { app.split.take(1 - app.split.act); await calm(); }, async () => { await app.split.beside({ page: 3 }); await calm(); });
  // A scroll the browser makes to keep what is typed in sight is still a move of the sheet, for whichever stands there.
  const e = app.el.stage, { tx } = app.viewer.view, wide = document.createElement('div'); wide.style.cssText = 'position:absolute;left:0;top:0;width:300%;height:1px'; e.append(wide); e.scrollLeft = 40; await until(() => e.scrollLeft === 0); wide.remove();
  ok(Math.abs(app.viewer.view.tx - (tx - 40)) < 1, `a frame that is scrolled moves the sheet that stands in it now (${(app.viewer.view.tx - tx).toFixed(1)})`); app.split.end(); await calm();
}
await again('a symbol counted', async () => { app.alike.start(); if (pc) T.tap(203, 141); else T.touch(203, 141); await until(() => app.alike.showing); await until(() => !app.alike.run.busy); app.alike.close(); await T.wait(20); },
  async () => { await app.openBytes('Symbols.pdf', await bytes('/tests/test-symbols.pdf')); await calm(); await shut(); app.viewer.setView({ scale: 1.6, tx: 10, ty: 10 }); await T.wait(60); });
Object.assign(EventTarget.prototype, { addEventListener: add, removeEventListener: off }); app.on = on; window.setInterval = every; window.clearInterval = clear;
