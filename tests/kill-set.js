// What a person can be in the middle of when the page dies, for tests/heavy/kill-test.mjs: drawings to begin with, everything that is done to them step by
// step, and what has to be there afterwards. Runs in the page. The people, the firms and the site are made up.
import { together } from './together-set.js';
import * as store from '/js/store.js';
import { madeNow } from '/js/shapes.js';

const app = window.redline, T = window.T, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(25)) if (await f()) return true; return false; }, must = async (f, ms) => { if (!(await until(f, ms))) throw new Error(`waited in vain for ${String(f).slice(0, 140)}`); };
const { ready, go, rich, count, stamps, revision } = together({ app, T, until }), sheet = $('sheet'), touch = matchMedia('(pointer: coarse)').matches, writeAt = () => (touch ? T.touch : T.tap).call(T, Math.min(400, innerWidth - 90), 300);
const seen = e => !!e && e.getClientRects().length > 0, btn = (like, root = document) => [...root.querySelectorAll('button')].find(b => seen(b) && !b.disabled && (like.test(b.textContent.trim()) || like.test(b.getAttribute('aria-label') || '')));
const press = async (like, root = sheet) => { await must(() => btn(like, root)); btn(like, root).click(); await wait(30); }, key = async (k, root = document) => { await must(() => seen(root.querySelector(`[data-key="${k}"]`))); root.querySelector(`[data-key="${k}"]`).click(); await wait(30); };
const bytesOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer()), pinsOf = () => app.markups.filter(m => m.type === 'pin');
const rect = (page, x, y) => ({ id: `R${Math.random().toString(36).slice(2, 12)}`, type: 'rect', page, k: app.doc.pageInfo.k, color: '#e11d2a', width: 2, opacity: 1, rect: { x, y, w: 60, h: 40 } });
const draw = (page, x, y) => { app.pushUndo(); app.markups.push(rect(page, x, y)); app.changed(); };
const pin = (n, page, x, y, more) => ({ id: `PIN${String(n).padStart(2, '0')}BBBBBBBBBBB`, type: 'pin', page, k: 1, n, p: { x, y }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: `Defect ${n}`, made: madeNow(new Date(Date.parse('2026-12-20T01:00:00Z'))), ...more });
window.confirm = () => true;

/** What there is of a drawing, on the screen or on the device, in the same words. */
const wordless = m => ['text', 'callout', 'note'].includes(m.type) && !(m.text || '').trim();
const say = (d, markups, size) => JSON.stringify({ name: d.name, pages: d.pageCount, size, markups: markups.filter(m => !wordless(m)), scale: d.scale, form: d.form, drafts: Object.entries(d.drafts || {}).map(([k, x]) => [k, x.text]), trades: d.trades || null, locked: d.lockedTalk || null, job: d.job || null, carried: d.carried ? d.carried.ids : null, over: d.over && d.over.layers && d.over.layers.length ? d.over.layers.map(l => [l.key, l.name]) : null });
/** Of every drawing that is up: { id: words }. What stands in the box of a pin counts as its note. */
export function onScreen() {
  const out = {}, note = document.querySelector('.pin-box .note-in'), typing = m => (note && m.id === noteOf ? { ...m, note: note.value.trimEnd() } : m);
  for (const r of app.views.map(v => v.of)) if (r && r.doc && r.doc.bytes) out[r.doc.id] = say(r.doc, r.markups.map(typing), r.doc.bytes.length); return out;
}
let noteOf = null;          // the pin whose box is open
/** All that is stored at one moment, read past the app: { docs, files: Map, assets: Set }. */
const get = q => new Promise((y, n) => { q.onsuccess = () => y(q.result); q.onerror = () => n(q.error); });
let side = null; const base = async () => (side ??= await get(indexedDB.open('redline')));
function read(db) {
  const t = plainTx.call(db, ['docs', 'files', 'assets']), o = k => t.objectStore(k);
  return Promise.all([get(o('docs').getAll()), get(o('files').getAllKeys()), get(o('files').getAll()), get(o('assets').getAllKeys())]).then(([docs, keys, files, assets]) => { const all = new Map(keys.map((k, i) => [String(k), files[i]])); return { docs: docs.map(d => { const m = all.get(`more.${d.id}`) || {}; return { ...m, ...JSON.parse(JSON.stringify({ ...d, handle: undefined })) }; }), files: all, assets: new Set(assets) }; });
}
const plainTx = IDBDatabase.prototype.transaction;
export const now = async () => read(await base());
export const listed = async () => (await now()).docs.map(d => d.id);
export async function onDevice(at) { const { docs, files } = at || await now(), out = {}; for (const d of docs) { const f = files.get(d.id); out[d.id] = say(d, d.markups, f ? f.byteLength : 0); } return out; }
/**
 * Every state that is ever stored from here on, one after each transaction that wrote something: a page can die at any of them, and that is then what is found.
 * Gives what stops it, and gives them.
 */
export async function between() {
  const db = await base(), all = [];
  IDBDatabase.prototype.transaction = function (stores, mode, ...x) { const t = plainTx.call(this, stores, mode, ...x); if (mode === 'readwrite' && this.name === 'redline') all.push(read(db)); return t; };          // asked for at once, it comes right after this one and before the next
  return async () => { IDBDatabase.prototype.transaction = plainTx; return Promise.all(all); };
}
const counted = new Map();          // how many pages these bytes have
async function pagesIn(f) { const b = new Uint8Array(f), key = `${b.length} ${b.reduce((x, y) => (Math.imul(x, 31) + y) | 0, 7)}`; if (!counted.has(key)) { const job = app.pdfjs.getDocument({ data: b.slice() }), pdf = await job.promise; counted.set(key, pdf.numPages); await job.destroy(); } return counted.get(key); }
/** What does not go together in what is stored. */
export async function broken(at) {
  const { docs, files, assets } = at || await now(), out = [], names = new Set();
  for (const d of docs) {
    const ids = d.markups.map(m => m.id), f = files.get(d.id);
    if (names.has(d.name)) out.push(`${d.name} is there twice`); names.add(d.name);
    if (!f) { out.push(`${d.name} has no pages`); continue; }
    const n = await pagesIn(f); if (n !== d.pageCount) out.push(`${d.name}: ${n} pages in the file, ${d.pageCount} in the entry`);
    if (new Set(ids).size !== ids.length) out.push(`${d.name}: markups twice`);
    for (const m of d.markups) { if (!(m.page >= 0 && m.page < d.pageCount)) out.push(`${d.name}: a ${m.type} on page ${m.page}`); for (const a of [m.sym, m.photo, ...(m.photos || [])]) if (typeof a === 'string' && !assets.has(a)) out.push(`${d.name}: ${m.type} without its picture`); }
    for (const p of [...Object.keys(d.scale.pages || {}), ...(d.lockedTalk || []).map(t => t.page)]) if (Number(p) >= d.pageCount) out.push(`${d.name}: something is said of page ${p}`);
    if (d.markups.some(wordless)) out.push(`${d.name}: a note without words`);
    const pins = d.markups.filter(m => m.type === 'pin').map(m => m.n); if (new Set(pins).size !== pins.length) out.push(`${d.name}: two pins with one number`);
    for (const l of (d.over && d.over.layers) || []) if (!files.has(l.key)) out.push(`${d.name}: what lies over it is not there`);
    // What came out of a backup as a second copy is noted on the first: else the same backup brings it once more.
    const first = /^(.*) \(from the backup( \d+)?\)\.pdf$/.exec(d.name); if (first) { const o = docs.find(x => x.name === `${first[1]}.pdf`); if (o && !(d.synced || []).every(s => (o.synced || []).includes(s))) out.push(`${o.name} does not know of its second copy`); }
  }
  for (const k of files.keys()) if (!/^(more|over)\./.test(k) && !docs.some(d => d.id === k)) out.push('pages of a drawing that is not there');
  for (const k of files.keys()) if (k.startsWith('more.') && !docs.some(d => `more.${d.id}` === k)) out.push('what is said of a drawing that is not there');
  return out;
}

// ---- to begin with --------------------------------------------------------------------------------------
export const BEGIN = {
  async rich() { await rich('Rev A.pdf'); app.doc.scale.pages[1] = 0.0176389; app.doc.scale.pages[8] = 0.0352778; app.changed(); await app.saveNow(); },
  async bare() { await T.fresh('/tests/test-symbols.pdf', 'Rev A.pdf'); await ready(); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: '2411', address: '45 Example Street', rev: 'A' }); app.pushUndo(); app.markups.push(pin(1, 0, 300, 420), pin(2, 1, 420, 300), pin(3, 8, 500, 400)); app.changed(); await app.saveNow(); },
  async pins() { await T.fresh('/tests/test-symbols.pdf', 'Rev A.pdf'); await ready(); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.pushUndo(); for (let i = 0; i < 30; i++) app.markups.push(pin(i + 1, i % 9, 200 + 30 * (i % 7), 300 + 20 * i)); app.changed(); await app.saveNow(); },
  async empty() { await T.fresh('/tests/test-2page.pdf', 'Other.pdf'); await ready(); draw(0, 100, 100); await app.saveNow(); },
};
/** Files that some of it needs: made once, from the drawing `rich`. */
export const FILES = {
  revision: async () => revision({ turn: 1 }),
  backup: async () => { let got = null; const { deliver } = app.ui; app.ui.deliver = async b => { got = b; }; try { await app.backup.make(); await must(() => got); } finally { app.ui.deliver = deliver; } return got instanceof Blob ? new Uint8Array(await got.arrayBuffer()) : new Uint8Array(got); },
  // the same drawing as somebody else has gone on with it: neither has what is new on the other
  other: async () => { const { id } = app.doc, was = await store.getDoc(id); draw(0, 900, 300); await app.saveNow(); const b = await FILES.backup(); await app.leaveDoc(); await store.saveDoc(was); await app.openStored(id); await ready(); return b; },
  set: async () => { const l = pinsOf(); for (const m of l) m.n += 10; const b = await app.buildPdf({ photoPages: false }); for (const m of l) m.n -= 10; const pdf = await app.PDFLib.PDFDocument.load(b);          // (pins on added sheets keep their numbers, also where one here has the same)
    for (let i = pdf.getPageCount() - 1; i > 1; i--) pdf.removePage(i); return pdf.save(); },
};
const fileOf = name => new File([window.__files[name]], name, { type: 'application/pdf' });

// ---- what is done -----------------------------------------------------------------------------------------
// from: the drawing it begins with. ready(): what comes before, and is over when the clock starts. act(): the thing itself. whole: it is there altogether or
// not at all, so what is found afterwards is either what was before or what a run that nothing disturbed leaves. opened: a drawing may be there that has only been opened.
// shut: none is up when it is done.
const typed = async (field, text, gap = 90) => { field.focus(); field.setSelectionRange(field.value.length, field.value.length); for (const ch of text) { field.setRangeText(ch, field.value.length, field.value.length, 'end'); field.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' })); await wait(gap); } };
export const ACTS = {
  'a stamp on every sheet': { from: 'bare', whole: true, act: () => stamps() },
  'the stamps taken off again': { from: 'rich', whole: true, ready: async () => { await go(0); app.select(app.markups.find(m => m.rs && m.page === 0).id); await wait(80); }, act: async () => { const b = btn(/^On \d+ sheets$/, document); b.click(); await press(/^Take off all/); await must(() => !app.markups.some(m => m.rs)); } },
  'a symbol counted on all sheets': { from: 'bare', whole: true, act: async () => count((await (await fetch('/tests/test-symbols.json')).json()).E101.D1[7]) },
  'answers to what is left': { from: 'rich', ready: () => go(0), act: async () => { const m = app.markups.find(x => x.alike && x.alike.open.length); app.alike.resume(m); await must(() => app.alike.walk); for (let i = 0; i < 14; i++) { const b = document.querySelector(`.alike [data-k="${i % 3 === 2 ? 'no' : 'yes'}"]`); if (!b) break; b.click(); await wait(110); } } },
  'lists made and marked as sent': { from: 'rich', act: async () => {
    app.ui.saveFile = async () => true; app.defects.lists(); await key('make', sheet); await press(/^Leave them out/); await must(() => sheet.querySelector('.send-file')); await wait(100);
    for (const t of ['Electrical', 'Fire']) { app.defects.saved(t, { at: new Date().toISOString(), pins: pinsOf().filter(m => m.trade === t).map(m => [m.id, m.n]) }); await wait(150); app.defects.handedOver(t); await wait(150); }
    app.defects.notSent('Fire'); await wait(100); } },
  'a trade for 30 pins': { from: 'pins', whole: true, act: async () => { app.defects.open(); await key('ticking'); await key('tick-all'); await key('tick-trade'); await press(/^Electrical$/, $('pop')); } },
  'one trade after the other': { from: 'pins', act: async () => { for (const [i, m] of pinsOf().entries()) { app.defects.change([app.getMarkup(m.id)], { trade: ['Fire', 'Electrical', 'Hydraulic'][i % 3] }); await wait(70); } } },
  'a reply typed': { from: 'rich', ready: async () => { app.replies.open(app.getMarkup('PIN1AAAAAAAAAAAA')); await must(() => seen($('rp-text'))); }, act: async () => { await typed($('rp-text'), 'The driver came this morning and was fitted at ten, it works'); } },
  'a reply changed': { from: 'rich', ready: async () => { app.replies.open(app.getMarkup('PIN1AAAAAAAAAAAA')); await must(() => btn(/^Change this reply$/)); btn(/^Change this reply$/).click(); await must(() => seen($('rp-change'))); }, act: async () => { const t = $('rp-change'), box = t.closest('.rv-note'); await typed(t, ' It is Thursday now.'); await wait(80); box.querySelector('.rp-do .primary').click(); } },
  'words in a text box': { from: 'bare', ready: async () => { await go(0); app.setTool('text'); await wait(50); writeAt(); await must(() => app.editing); await wait(50); }, act: async () => { await typed(app.el.editor.matches('textarea') ? app.el.editor : app.el.editor.querySelector('textarea') || document.querySelector('textarea'), 'Move this light 300 to the left of the beam'); await wait(100); app.commitEdit(); } },
  'a text box with nothing in it yet': { from: 'bare', act: async () => { await go(0); app.setTool('text'); await wait(50); writeAt(); await must(() => app.editing); draw(0, 640, 640); await wait(900); app.commitEdit(); await wait(30); app.setTool('callout'); await wait(50); if (touch) await T.slide([[500, 500], [620, 420]]); else T.drag(500, 500, 620, 420); await wait(900); if (app.editing) app.commitEdit(); } },
  'the note of a pin': { from: 'bare', ready: async () => { await go(0); noteOf = 'PIN01BBBBBBBBBBB'; app.pins.open(app.getMarkup(noteOf)); await must(() => [...document.querySelectorAll('textarea')].some(seen)); await wait(100); }, act: async () => { await typed([...document.querySelectorAll('textarea')].find(seen), ', the tube is broken and the cover is gone'); await wait(100); app.ui.closeSheet(); } },
  'markups brought to a new revision': { from: 'rich', whole: true, opened: true, act: async () => { app.carry.bring('Rev B.pdf', window.__files.revision, 1); await press(/^Bring over/); await must(() => app.carry.active); } },
  'a backup restored': { from: 'empty', act: async () => { app.ui.alert = () => {}; await app.backup.restore(new File([window.__files.backup], 'b.zip')); } },
  'a backup restored beside newer work': { from: 'rich', ready: async () => { await go(0); draw(0, 700, 700); await app.saveNow(); }, act: async () => { app.ui.alert = () => {}; app.ui.choose = async (t, x, l) => Math.max(0, l.findIndex(b => /both/i.test(b))); await app.backup.restore(new File([window.__files.other], 'b.zip')); } },
  'saved into its file': { from: 'rich', ready: async () => { const h = await (await navigator.storage.getDirectory()).getFileHandle('Rev A.pdf', { create: true }), w = await h.createWritable(); await w.write(app.doc.bytes); await w.close(); app.doc.handle = h; app.doc.fileTime = (await h.getFile()).lastModified; app.drafts.list().forEach(d => app.drafts.drop(d.key)); draw(0, 640, 640); await app.saveNow(); }, act: async () => { await app.files.save(); } },
  'a drawing opened': { from: 'bare', act: async () => { await app.openBytes('Other.pdf', await bytesOf('/tests/test-2page.pdf')); await ready(); } },
  'the newer copy of a drawing opened': { from: 'bare', goes: true, ready: async () => { app.drafts.set('reply:PIN02BBBBBBBBBBB', 'Not sent yet'); const pdf = await app.PDFLib.PDFDocument.load(await app.buildPdf({ photoPages: false })); pdf.setTitle('Again'); window.__files.newer = await pdf.save(); app.markSaved(); app.doc.changedAt = 1e12; await app.saveNow(); }, act: async () => { await app.openBytes('Rev A.pdf', window.__files.newer); await ready(); } },
  'a drawing taken off': { from: 'rich', shut: true, goes: true, ready: async () => { await app.openBytes('Other.pdf', await bytesOf('/tests/test-2page.pdf')); await ready(); draw(0, 100, 100); await app.saveNow(); }, act: async () => { draw(0, 200, 200); await app.removeStored(app.doc.id); } },
  'an overlay laid over': { from: 'bare', act: async () => { const one = await app.PDFLib.PDFDocument.create(), [p] = await one.copyPages(await app.PDFLib.PDFDocument.load(await bytesOf('/tests/test-2page.pdf')), [0]); one.addPage(p); app.overlay.add('Plan.pdf', await one.save()); await must(() => app.overlay.layers().length); await app.overlay.idle(); await wait(300); } },
  'sheets added': { from: 'rich', whole: true, act: async () => { const dt = new DataTransfer(), i = $('file-merge'), n = app.doc.pageCount; dt.items.add(fileOf('set')); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); await must(() => app.doc.pageCount > n); await app.pagesTool.idle(); } },
  'a sheet deleted': { from: 'rich', whole: true, ready: () => go(0), act: async () => { app.pagesTool.remove(); await must(() => app.doc.pageCount === 8); await app.pagesTool.idle(); } },
  'a sheet deleted right after a change': { from: 'rich', ready: () => go(0), act: async () => { draw(3, 200, 200); await wait(120); app.pagesTool.remove(); await must(() => app.doc.pageCount === 8); await app.pagesTool.idle(); } },
  'a sheet turned': { from: 'rich', whole: true, ready: () => go(1), act: async () => { const was = app.doc.bytes; app.pagesTool.turn(1); await must(() => app.doc.bytes !== was); await app.pagesTool.idle(); } },
  'the other half taken': { from: 'rich', pc: true, ready: async () => { await app.split.beside({ page: 1 }); await ready(); }, act: async () => { for (let i = 0; i < 12; i++) { draw(app.doc.pageIndex, 100 + 40 * i, 640); await wait(40); app.split.take(1 - app.split.act); await wait(70); } } },
  'the other half with another drawing': { from: 'rich', pc: true, ready: async () => { await app.openBytes('Other.pdf', await bytesOf('/tests/test-2page.pdf')); await ready(); await app.split.beside({ id: (await store.listDocs()).find(d => d.name === 'Rev A.pdf').id }); await ready(); }, act: async () => { for (let i = 0; i < 12; i++) { draw(app.doc.pageIndex, 100 + 40 * i, 300); await wait(40); app.split.take(1 - app.split.act); await wait(70); } } },
  'copied to the other side': { from: 'rich', pc: true, whole: true, ready: async () => { await go(0); await app.split.beside({ page: 1 }); await ready(); app.split.take(0); await wait(100); app.select(app.markups.find(m => m.page === app.doc.pageIndex && m.type === 'pin').id); await wait(80); }, act: async () => { const n = app.markups.length; app.split.copyOver(); await must(() => app.markups.length > n); } },
  'undo and redo': { from: 'rich', act: async () => { await go(0); for (let i = 0; i < 6; i++) { draw(0, 100 + 50 * i, 640); await wait(60); } for (let i = 0; i < 9; i++) { app.undo(); await wait(60); } for (let i = 0; i < 9; i++) { app.redo(); await wait(60); } } },
};
/** It begins: every state that is seen from here on is told, with the time. */
export function watch(tell) {
  const last = {}; const look = () => { const now = onScreen(); for (const [id, text] of Object.entries(now)) if (last[id] !== text) { last[id] = text; tell({ id, text, t: Date.now() }); }
    for (const id of Object.keys(last)) if (!(id in now) && last[id]) { last[id] = null; tell({ id, text: null, t: Date.now() }); } };
  look(); setInterval(look, 8); addEventListener('pagehide', look, true); addEventListener('visibilitychange', look, true);
}
export { wait, must as until };
