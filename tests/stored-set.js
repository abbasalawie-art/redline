// For tests/last-words-test.mjs: what is stored, looked up as the app looks it up.
import * as store from '/js/store.js';
const app = window.redline, wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id);
window.confirm = () => true; app.ui.alert = () => {}; app.ui.choose = async () => 0;
export const ready = async () => { for (const t = Date.now(); Date.now() - t < 30000; await wait(25)) if (app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.work.on) return true; throw new Error('it does not come to rest'); };
export const docs = async () => (await store.listDocs()).map(d => ({ id: d.id, name: d.name, marks: d.markups.map(m => `${m.id} on ${m.page}`).sort() })), entry = id => store.getDoc(id);
/** The entries of a device with everything on it (tests/old-07.zip, and what 0.8 adds): where they are not the same after JSON. */
export async function lossy() {
  await app.backup.restore(new File([await (await fetch('/tests/old-07.zip')).arrayBuffer()], 'b.zip')); await wait(300); const out = [];
  const look = (a, at) => { if (typeof a === 'number' ? !Number.isFinite(a) : a !== null && typeof a === 'object' && !Array.isArray(a) && Object.getPrototypeOf(a) !== Object.prototype) out.push(`${at}: ${Object.prototype.toString.call(a)} ${a}`); if (a && typeof a === 'object') { if (Array.isArray(a) && a.includes(undefined)) out.push(`${at}: undefined in a list`); for (const [k, v] of Object.entries(a)) look(v, `${at}.${k}`); } };
  const all = await store.listDocs(); if (all.length < 3) out.push('there is nothing to look at'); for (const { handle, ...d } of all) look(d, d.name); return out;
}
