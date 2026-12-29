// For tests/heavy/update-test.mjs: runs in the page, in 0.7.1 as well as in 0.8, so nothing is taken from modules that only one of them has.
const app = window.redline, T = window.T, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
export const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(25)) if (await f()) return true; throw new Error(`waited in vain for ${String(f).slice(0, 140)}`); };
export const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.el.layer.classList.contains('loading') && !(app.opening && app.opening())); await wait(80); };
window.confirm = () => true; app.ui.alert = () => {}; app.ui.choose = async () => 0;
const bytesOf = async f => new Uint8Array(await (await fetch(`/tests/${f}`)).arrayBuffer()), open = async (name, f) => { await app.openBytes(name, await bytesOf(f)); await ready(); app.ui.closeSheet(); };
const drag = async (tool, ...at) => { const n = app.markups.length; app.setTool(tool); T.drag(...at); await wait(60); app.setTool('select'); if (app.markups.length === n) throw new Error(`no ${tool} was drawn`); return app.markups.at(-1).id; };
const text = async (x, y, says) => { app.setTool('text'); T.tap(x, y); await until(() => app.editing); app.el.editor.value = says; app.el.editor.dispatchEvent(new Event('input', { bubbles: true })); app.commitEdit(); app.setTool('select'); };
const pin = async (x, y, more = {}) => { app.setTool('pin'); T.tap(x, y); await wait(60); app.ui.closeSheet(); app.setTool('select'); const m = app.markups.at(-1); if (m.type !== 'pin') throw new Error('no pin was put down'); app.pushUndo(); Object.assign(m, more); app.changed(); return m.id; };
const sum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');

/** What is on the device, read past the app: { docs: { id: entry }, more: { id: … }, files: { key: sum }, assets, library, prefs, news }. */
export async function dump() {
  const get = r => new Promise((y, n) => { r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }), db = await get(indexedDB.open('redline')), t = db.transaction(['docs', 'files', 'assets', 'library']);
  const [docs, keys, files, assets, library] = await Promise.all([get(t.objectStore('docs').getAll()), get(t.objectStore('files').getAllKeys()), get(t.objectStore('files').getAll()), get(t.objectStore('assets').getAllKeys()), get(t.objectStore('library').getAll())]); db.close();
  const out = { docs: Object.fromEntries(docs.map(({ handle, ...d }) => [d.id, JSON.parse(JSON.stringify(d))])), more: {}, files: {}, assets: assets.sort(), library: library.map(e => e.id).sort(), prefs: JSON.parse(localStorage.getItem('redline.prefs') || '{}'), news: JSON.parse(localStorage.getItem('redline.more') || '{}') };
  for (const [i, k] of keys.entries()) if (String(k).startsWith('more.')) out.more[k.slice(5)] = files[i]; else out.files[k] = await sum(files[i]);
  return out;
}

/** The device of somebody who has worked with 0.7.1. Also what that makes a PDF of. */
export async function fill() {
  app.prefs.author = 'M. Tester'; app.prefs.signature = { d: 'M0 0 L40 20 L80 5', aspect: 0.4 }; app.savePrefs();
  await app.backup.restore(new File([await bytesOf('old-07.zip')], 'b.zip')); await until(() => $('busy').hidden); app.ui.closeSheet();
  await app.toolsets.importFile(new File([await bytesOf('sample.btx')], 'sample.btx')); while (app.ui.boxOpen()) app.ui.closeSheet();
  await open('Lighting.pdf', 'test-2page.pdf'); app.doc.scale.pages[0] = 0.0176389; app.changed();
  await drag('rect', 200, 200, 300, 260); await drag('cloud', 330, 200, 430, 260); await drag('arrow', 460, 200, 560, 260); await drag('dim', 200, 300, 300, 300); await text(420, 420, 'Move this light\n300 to the left');
  app.setTool('count'); for (const [x, y] of [[100, 500], [140, 500], [180, 500]]) { T.tap(x, y); await wait(30); } app.setTool('select');
  await pin(500, 480, { note: 'Exit sign missing', status: 'fixed' }); await pin(560, 480, { note: 'Tube is broken' }); await pin(620, 480, { note: 'Cover plate is gone' }); await app.saveNow();
  await open('Checklist.pdf', 'test-form.pdf'); app.doc.form = { 'site.address': '45 Example Street' }; await drag('rect', 100, 100, 180, 160); await app.saveNow();
  await open('From Revu.pdf', 'revu-reply.pdf'); await drag('cloud', 330, 300, 430, 360); await app.saveNow();
  await open('Symbols.pdf', 'test-symbols.pdf'); await pin(300, 420, { note: 'Downlight not working' }); await pin(360, 420, { note: 'Second one' }); await app.saveNow();
  const out = {}; for (const id of Object.keys((await dump()).docs)) { await app.openStored(id); await ready(); out[id] = [...await app.buildPdf({ photoPages: false })].length; }
  await app.saveNow(); await wait(500); return out;
}
/** Every drawing is brought up once, and stored as it stands: gives what is in the hand of the app, by id. */
export async function round() {
  const out = {};
  for (const id of Object.keys((await dump()).docs)) {
    await app.openStored(id); await ready(); for (let i = 0; i < app.doc.pageCount; i++) { await app.goPage(i); await ready(); } await app.goPage(0); await ready(); const drawn = new Set([...document.querySelectorAll('#marks [data-id]')].map(g => g.dataset.id));
    out[id] = { name: app.doc.name, markups: JSON.parse(JSON.stringify(app.markups)), missing: app.markups.filter(m => m.page === 0 && !drawn.has(m.id)).map(m => m.type), dirty: !!app.doc.dirty, form: app.doc.form, scale: app.doc.scale, pages: app.doc.pageCount, size: [...await app.buildPdf({ photoPages: false })].length }; await app.saveNow();
  }
  return out;
}
const byName = async n => { const d = Object.values((await dump()).docs).find(x => x.name === n); await app.openStored(d.id); await ready(); return d.id; };
/** What is new in 0.8, done to the drawings of 0.7.1. */
export async function news() {
  const pressed = async (sel, like) => { await until(() => [...document.querySelectorAll(sel)].some(b => like.test(b.textContent.trim()) || like.test(b.getAttribute('aria-label') || ''))); [...document.querySelectorAll(sel)].find(b => like.test(b.textContent.trim()) || like.test(b.getAttribute('aria-label') || '')).click(); await wait(60); };
  app.me.set({ name: 'M. Tester', firm: 'Example Engineers', phone: '02 5550 0100', email: 'tester@engineers.example' });
  await byName('Lighting.pdf'); app.job.set({ number: '2411', address: '45 Example Street', rev: 'A' }); app.job.setFirm('Electrical', { firm: 'Emu Electrical', contact: 'Dana Example', email: 'dana@emu.example' });
  const pins = app.markups.filter(m => m.type === 'pin'); app.defects.change([pins[0], pins[1]], { trade: 'Electrical' }); app.defects.change([pins[2]], { trade: 'Fire', due: '2031-03-04' });
  app.replies.say(app.getMarkup(pins[0].id), 'It is the driver, one is on order'); app.drafts.set(`reply:${pins[1].id}`, 'Half a sentence about the tube');
  app.defects.saved('Electrical', { at: '2026-12-20T03:00:00.000Z', pins: [[pins[0].id, 1], [pins[1].id, 2]] }); app.defects.handedOver('Electrical'); await app.saveNow();
  await byName('From Revu.pdf'); const theirs = app.markups.find(m => app.replies.talk(m).length); app.replies.say(theirs, 'Seen, thank you'); await app.saveNow();
  await byName('Symbols.pdf'); await until(() => app.sheets.named); app.job.set({ number: '2411', address: '45 Example Street', rev: 'A' });
  app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); document.querySelectorAll('.rs-tile')[0].click(); await pressed('#sheet .rs-grid ~ .row button', /^Put on all \d+ sheets$/); await until(() => app.markups.some(m => m.rs)); app.ui.closeSheet();
  const at = (await (await fetch('/tests/test-symbols.json')).json()).E101.D1[7]; await app.goPage(0); await ready(); app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 200 - at[0] * 1.6, ty: 200 - at[1] * 1.6 }); await wait(80); T.tap(at[0] + 2.8, at[1]);
  const key = k => document.querySelector(`.alike [data-k="${k}"]`); await until(() => key('all')); key('all').click(); await until(() => app.alike.run && app.alike.run.all && !app.alike.run.busy, 60000); key('make').click(); await until(() => app.markups.some(m => m.type === 'count')); app.setTool('select');
  app.savePrefs(); await app.saveNow(); await wait(300); return Object.fromEntries(app.markups.map(m => [m.id, m.type]));
}
/** Somebody goes on in 0.7.1: gives what they did. */
export async function goOn() {
  const did = {};
  await byName('Lighting.pdf'); did.drawn = await drag('rect', 500, 200, 560, 260); const pins = app.markups.filter(m => m.type === 'pin'); did.status = pins[1].id; app.pushUndo(); pins[1].status = 'fixed'; app.changed(); app.pushUndo(); pins[2].note = 'Cover plate is gone, and the screws'; did.note = pins[2].id; app.changed(); app.select(pins[0].id); app.nudge(5, 5); did.moved = pins[0].id; app.select(null); await app.saveNow();
  await byName('Symbols.pdf'); did.deleted = app.markups.find(m => m.type === 'pin' && m.note === 'Second one').id; app.select(did.deleted); app.deleteSelected(); await wait(60); did.pin = await pin(420, 420, { note: 'A third one' }); await app.saveNow();
  app.prefs.fingerDraws = !app.prefs.fingerDraws; did.finger = app.prefs.fingerDraws; app.savePrefs(); await wait(300); return did;
}
export async function backup() { let got = null; app.ui.deliver = async b => { got = b; }; await app.backup.make(); await until(() => got); const b = new Uint8Array(await got.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 3e4) s += String.fromCharCode(...b.subarray(i, i + 3e4)); return btoa(s); }
export async function restore(s) { await app.backup.restore(new File([Uint8Array.from(atob(s), c => c.charCodeAt(0))], 'b.zip')); await until(() => $('busy').hidden); app.ui.closeSheet(); await wait(200); }
export async function clear() { for (const id of Object.keys((await dump()).docs)) await app.removeStored(id); }
export { byName, drag };
