// What a walk of random steps (tests/heavy/walk-test.mjs) does in the page, and how a drawing is read there: in few words, so that they can be put beside
// what should be there. Nothing here knows what that is.
import * as store from '/js/store.js';
import { talkOf, isReply } from '/js/talk.js';
import { tradeOf } from '/js/trades.js';
import { together } from './together-set.js';

const app = window.redline, T = window.T, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)), r1 = v => Math.round(v * 10) / 10;
export const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(15)) if (await f()) return true; throw new Error(`waited in vain for ${String(f).slice(0, 140)}; on the screen: ${(document.getElementById('sheet').hidden ? '' : document.getElementById('sheet').innerText).replace(/\s+/g, ' ').slice(0, 300)} | ${[...document.querySelectorAll('#toast, #workbar')].filter(e => e.offsetParent).map(e => e.innerText).join(' | ')}`); };
export const still = async () => { await until(() => $('busy').hidden && !app.opening() && !app.work.on && app.views.every(v => !v.viewer.turning)); await app.pagesTool.idle(); };
window.confirm = () => true;
// Questions are answered as the walk goes on anyway: the first answer is "yes", unless a step has said otherwise.
let answers = []; app.ui.choose = async (title, says, list) => { asked.push(title); if (title === 'Set the scale') return -1;          // offered to whoever takes a measuring tool, where one is printed on the sheet: not now
  const want = answers.shift(), i = want ? list.findIndex(l => want.test(l)) : 0; if (i < 0) throw new Error(`"${title}" cannot be answered with ${want}: ${list}`); return i; }; app.ui.alert = (t, x) => { asked.push(`${t}: ${x}`); };
export let asked = [];

const mean = l => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length];
function spot(m) { if (m.type === 'count') return mean(m.pts); if (m.type === 'pin') return [m.p.x, m.p.y]; if (m.rect) return [m.rect.x + m.rect.w / 2, m.rect.y + m.rect.h / 2]; const b = app.shapesOf(m).bbox; return [b.x + b.w / 2, b.y + b.h / 2]; }
const words = m => ({ text: m.text, callout: m.text, pin: m.note, count: m.label, stamp: m.rs ? m.rs.title : m.name }[m.type] || m.says || '');
export function put(m, entry = null, me = app.me) {
  const [x, y] = spot(m);
  return { id: m.id, t: m.type, page: m.page, x: r1(x), y: r1(y), says: words(m), n: m.n || 0, trade: m.type === 'pin' ? tradeOf(m) : '', due: m.due || '', status: m.status && m.status !== 'open' ? m.status : '', talk: talkOf(m, entry, me).filter(isReply).map(n => [n.by || '', n.text]), group: m.group || '', set: (m.rs && m.rs.set) || '', pts: m.pts && m.type === 'count' ? m.pts.length : 0, left: ((m.alike && m.alike.open) || []).map(o => o.page ?? m.page).sort((a, b) => a - b), color: m.color || '' };
}
/** Whose a markup is: one made here says nothing, and is of whoever works here. */
export const whose = () => Object.fromEntries(app.markups.map(m => [m.id, m.by || app.me.name || '']));
/** What was said, by whom and in which second: in that order, and by the words where that is the same (a file knows no more than the second). */
export const said = () => Object.fromEntries(app.markups.map(m => [m.id, talkOf(m, app.revu.entryOf(m), app.me).filter(isReply).map(n => [Math.floor(Date.parse(n.made || n.at) / 1000), n.by || '', n.text]).sort((a, b) => a[0] - b[0] || (a[1] + a[2] < b[1] + b[2] ? -1 : 1))]));
/** The drawing in hand. */
export const read = () => (app.doc ? { said: window.__said, odd: app.markups.filter(m => m.mpp && !app.theirScale(m) && (app.scaleFor(m) || m.mpp) !== m.mpp).map(m => `${m.type} ${m.id} on ${m.page}: ${m.mpp}, not ${app.scaleFor(m)}`), split: app.split.on ? app.split.other.doc.id : '', id: app.doc.id, name: app.doc.name, pages: app.doc.pageCount, at: app.doc.pageIndex, marks: app.markups.map(m => put(m, app.revu.entryOf(m))), undo: app.undoStack.length, redo: app.redoStack.length, scale: [app.doc.scale.def || 0, Object.entries(app.doc.scale.pages || {}).filter(([, v]) => v)], drafts: app.drafts.list().map(d => [d.key, d.text]).sort(), over: app.overlay.layers().map(l => l.name), handed: Object.entries(app.doc.trades || {}).filter(([, t]) => t.last).map(([k, t]) => [k, t.last.pins.map(p => p[1])]).sort() } : null);
export const sizes = async () => { await until(() => app.sheets.named, 3000).catch(() => {});          // some have no numbers to be read
  const out = []; for (let i = 0; i < app.doc.pageCount; i++) { const p = await app.viewer.pageInfo(i); out.push({ w: p.w, h: p.h, name: app.sheets.label(i).number || '' }); } return out; };
/** What is stored of all drawings. */
export const docs = async () => (await store.listDocs()).map(d => ({ id: d.id, name: d.name }));
export async function kept() { await app.saveNow(); await app.files.idle(); return (await store.listDocs()).map(d => ({ id: d.id, name: d.name, pages: d.pageCount, marks: d.markups.map(m => put(m, (d.revu || {})[m.id])), drafts: Object.entries(d.drafts || {}).map(([k, x]) => [k, x.text]).sort() })); }

const bytesOf = async url => new Uint8Array(await (await fetch(url)).arrayBuffer()), btn = like => [...$('sheet').querySelectorAll('button')].find(b => !b.disabled && like.test(b.textContent.trim()));
const drag = (x1, y1, x2, y2) => { const s = app.el.stage, [a, b] = T.c(x1, y1), [c, d] = T.c(x2, y2); T.ev('pointerdown', a, b, s); for (let i = 1; i <= 5; i++) T.ev('pointermove', a + ((c - a) * i) / 5, b + ((d - b) * i) / 5, s); T.ev('pointerup', c, d, s); };
const tap = (x, y) => { const s = app.el.stage, [a, b] = T.c(x, y); T.ev('pointerdown', a, b, s); T.ev('pointerup', a, b, s); };
const typed = (e, text) => { e.value = text; e.dispatchEvent(new Event('input', { bubbles: true })); }, seen = e => !!e && e.getClientRects().length > 0;
const calm = async () => { app.ui.closeSheet({ soft: true }); app.ui.closePop(); app.menu.close(); if (app.tool !== 'select') app.setTool('select'); app.snap.toggle(false); await still(); app.viewer.fit(); };

export const STEPS = {
  async draw({ tool, x, y, w, h }) { await calm(); app.snap.toggle(false); app.setTool(tool); drag(x, y, x + w, y + h); app.setTool('select'); },
  async text({ x, y, says }) { await calm(); app.setTool('text'); tap(x, y); await until(() => app.editing); for (let i = 1; i <= says.length; i += 5) { typed(app.el.editor, says.slice(0, i)); await wait(4); } typed(app.el.editor, says); app.commitEdit(); app.setTool('select'); },
  async words({ id, says }) { await calm(); app.startEdit(app.getMarkup(id)); typed(app.el.editor, says); app.commitEdit(); },
  async pin({ x, y }) { await calm(); app.setTool('pin'); tap(x, y); await wait(20); app.ui.closeSheet(); app.setTool('select'); },
  async note({ id, says }) { await calm(); app.pins.open(app.getMarkup(id)); const e = await (async () => { await until(() => seen(document.querySelector('.pin-box .note-in'))); return document.querySelector('.pin-box .note-in'); })(); typed(e, says.slice(0, 3)); await wait(5); typed(e, says); app.ui.closeSheet(); },
  async trade({ ids, what }) { app.defects.change(ids.map(app.getMarkup), what); },
  async say({ id, says, open }) { if (!open) return app.replies.say(app.getMarkup(id), says); await calm(); app.replies.open(app.getMarkup(id)); await until(() => seen($('rp-text')) && app.picked().some(m => m.id === id)); await still(); typed($('rp-text'), says); $('rp-text').parentElement.querySelector('.rp-do .primary').click(); },
  async half({ id, says }) { await calm(); app.replies.open(app.getMarkup(id)); await until(() => seen($('rp-text')) && app.picked().some(m => m.id === id)); await still(); typed($('rp-text'), says); await wait(10); app.select(null); app.ui.closeSheet({ soft: true }); },
  async reword({ id, k, says }) { const l = talkOf(app.getMarkup(id), app.revu.entryOf(app.getMarkup(id)), app.me).filter(isReply); app.replies.reword(id, l[k].key, says); },
  async unsay({ id }) { await calm(); app.replies.open(app.getMarkup(id)); await until(() => seen($('rp-text')) && app.picked().some(m => m.id === id)); await still(); const b = await (async () => { await until(() => document.querySelector('.rp-own .danger')); return [...document.querySelectorAll('.rp-own .danger')].at(-1); })(); b.click(); await wait(10); app.ui.closeSheet({ soft: true }); },
  async pick({ ids }) { await calm(); app.selectMany(ids); return app.picked().map(m => m.id); },
  async del() { await app.deleteSelected(); }, async nudge({ dx, dy }) { app.nudge(dx, dy); }, async twice() { app.duplicateSelected(); }, async group() { app.group(); }, async ungroup() { app.ungroup(); }, async order({ to }) { app.reorder(to); }, async color({ to }) { app.setProp('color', to); },
  async copy() { app.copySelected(); }, async paste({ same }) { await calm(); app.paste(same); },
  async stamps({ which }) { await calm(); app.reviewStamp.open(); await until(() => document.querySelector('.rs-tile')); const t = [...document.querySelectorAll('.rs-tile:not(.add)')]; t[which % t.length].click(); const n = app.markups.length; [...$('sheet').querySelectorAll('.rs-grid ~ .row button')][1].click();
    // Of a drawing without a job, it asks first.
    const asks = () => seen(document.querySelector('.rs-ask')); await until(() => app.markups.length > n || asks()); if (asks()) { for (const [k, v] of [['#rs-job', '2411'], ['#rs-rev', 'A']]) { const i = document.querySelector(`.rs-ask ${k}`); if (i) typed(i, v); } [...$('sheet').querySelectorAll('button')].find(b => /^Done$/.test(b.textContent.trim())).click(); }
    await until(() => app.markups.length > n); await still(); app.ui.closeSheet({ soft: true }); },
  async stampsOff({ id }) { await calm(); app.select(id); answers = [/^Take off all/]; const b = await (async () => { const f = () => [...document.querySelectorAll('#props .act, #props button')].find(e => /^On \d+ sheets$/.test(e.getAttribute('aria-label') || e.textContent.trim())); await until(f); return f(); })(); const n = app.markups.length; b.click(); await until(() => app.markups.length < n); },
  async count({ x, y }) { await calm(); app.alike.start(); app.viewer.setView({ scale: 1.6, tx: 300 - x * 1.6, ty: 300 - y * 1.6 }); await wait(60); tap(x + 2.8, y); await until(() => app.alike.showing); const key = k => document.querySelector(`.alike [data-k="${k}"]`); await until(() => key('all') || key('make')); if (key('all')) { key('all').click(); await until(() => app.alike.run && app.alike.run.all && !app.alike.run.busy, 60000); } await wait(40); key('make').click(); await until(() => !app.alike.showing); app.setTool('select'); await still(); },
  async answer({ id, says }) { await calm(); app.alike.resume(app.getMarkup(id)); await until(() => app.alike.walk); await still(); let n = 0; for (const yes of says) { const b = document.querySelector(`.alike [data-k="${yes ? 'yes' : 'no'}"]`); if (!b || !app.alike.walk) break; b.click(); n++; await still(); } app.alike.close(); await wait(10); if (app.alike.showing) app.alike.close(); await still(); return n; },
  async go({ page }) { await calm(); await app.goPage(page); await still(); },
  async turn({ q }) { await calm(); await app.pagesTool.turn(q); await still(); }, async blank() { await calm(); await app.pagesTool.blank(); await still(); },
  async later() { await calm(); const n = app.doc.pageIndex; app.pagesTool.toolsFor(n).find(r => r.icon === 'right').onclick(); await app.pagesTool.idle(); await still(); },
  async drop() { await calm(); const n = app.doc.pageCount; app.pagesTool.remove(); await until(() => app.doc.pageCount < n); await still(); },
  async add({ url }) { await calm(); const n = app.doc.pageCount; await T.choose('file-merge', url, 'More.pdf', 'application/pdf'); await until(() => app.doc.pageCount > n); await still(); },
  async undo({ n }) { for (let i = 0; i < n; i++) app.undo(); await still(); }, async redo({ n }) { for (let i = 0; i < n; i++) app.redo(); await still(); },
  async scale({ mpp, all }) { const own = Object.values(app.doc.scale.pages).filter(v => v === 0).length; app.setScale(mpp, all); return own; },
  async hand({ trade, undo }) { if (undo) return app.defects.notSent(trade); app.defects.saved(trade, { at: new Date().toISOString(), pins: app.markups.filter(m => m.type === 'pin' && tradeOf(m) === trade).map(m => [m.id, m.n]) }); app.defects.handedOver(trade); },
  async beside(o) { await calm(); await app.split.beside(o); await still(); }, async take() { await calm(); app.split.take(1 - app.split.act); await still(); }, async one() { await calm(); app.split.end(); await still(); }, async across() { app.split.copyOver(); await wait(30); await still(); },
  // The other window may be slow to put it down, on a PC that has a lot to do: then Redline asks. "Open it here all the same" would lose what was done in one of them, as it says; so it is asked for again.
  async cover({ name }) { await calm(); const one = await app.PDFLib.PDFDocument.create(), [p] = await one.copyPages(await app.PDFLib.PDFDocument.load(await bytesOf('/tests/test-2page.pdf')), [0]), n = app.overlay.layers().length; one.addPage(p); one.setTitle(name); app.overlay.add(name, await one.save()); await until(() => app.overlay.layers().length > n); await app.overlay.idle(); await still(); },
  async uncover() { await calm(); app.overlay.remove(app.overlay.layers()[0]); await still(); },
  async backup({ back }) { await calm(); const { deliver } = app.ui; let got = null; app.ui.deliver = async b => { got = b; }; try { await app.backup.make(); await until(() => got); } finally { app.ui.deliver = deliver; } if (back) await app.backup.restore(new File([got], 'b.zip')); await still(); app.ui.closeSheet(); },
  async save() { await calm(); const { doc } = app; if (!doc.handle) { const h = await (await navigator.storage.getDirectory()).getFileHandle(`${doc.id}.pdf`, { create: true }), w = await h.createWritable(); await w.write(doc.bytes); await w.close(); doc.handle = h; doc.fileTime = (await h.getFile()).lastModified; } answers = [/^Leave (it|them) out/, /^Save anyway/]; await app.files.save(); await still(); answers = []; return !app.doc.dirty; },
  async carry() { await calm(); const { revision } = together({ app, T, until }); app.carry.bring('Rev B.pdf', await revision({ turn: 1 }), 1); await until(() => btn(/^Bring over/)); const rows = $('sheet').innerText; btn(/^Bring over/).click(); await until(() => app.carry.active); await still(); app.carry.stop(); await still(); window.__said = rows; },
  async show({ id }) { if (app.doc && app.doc.id === id) return still(); for (let i = 0; i < 40; i++) { await calm(); answers = [/^Cancel/]; const n = asked.length; await app.openStored(id); await still(); answers = []; if (!asked.slice(n).some(a => /open in another window/.test(a))) return; asked.length = n; await wait(500); } throw new Error('the other window does not put it down'); }, async close({ id }) { await calm(); await app.tabs.close(id); await still(); },
  async open({ name, url }) { await calm(); await app.openBytes(name, new Uint8Array(await (await fetch(url)).arrayBuffer())); await still(); app.job.set({ number: '2411', address: '45 Example Street', rev: 'A' }); },
};
/** Everything into a file, and opened from it as somebody else would, on a device with nothing on it. */
const packed = new Map();
export async function pack(id) { if (id) await STEPS.show({ id }); else await calm(); packed.set(id || 'again', await app.buildPdf({ photoPages: false })); }
export async function through(id) { await calm(); if (app.split.on) app.split.end(); await still(); await app.leaveDoc(); for (const d of await store.listDocs()) await app.removeStored(d.id); await app.openBytes('Through.pdf', packed.get(id || 'again')); await still(); return read(); }
