// What Safari on an iPad does otherwise than Chrome, played here: what it says when the store fails, and a start without everything it does not have.
//   node tests/drive.mjs tests/features/safari.js [--phone | --ipad] [--dark] [--timeout 240]
const store = await import('/js/store.js'), P = await import('/tests/overlay-pair.js'), L = app.PDFLib, $ = id => document.getElementById(id), sheet = $('sheet');
const until = async (f, ms = 20000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return true; await T.wait(40); } return false; };
const part = async (name, f) => { try { await f(); } catch (e) { ok(false, `${name}: ${e.stack || e}`); } }, words = e => e.textContent.replace(/\s+/g, ' ').trim();

// ---- the store says it with the request, and the whole does not know of it yet ----------------------------------------------------------------------
const { put } = IDBObjectStore.prototype;
/** `f`, while whatever `when(times so far, store, value, key)` is about fails in the way of WebKit: a real failure of the request, with these words. */
async function sick(name, message, when, f) {
  let times = 0; const { warn } = console; console.warn = () => {};
  IDBObjectStore.prototype.put = function (...a) {
    const r = put.apply(this, a); if (!when(times, this.name, ...a)) return r;
    times++; const no = this.add(...a); Object.defineProperty(no, 'error', { get: () => new DOMException(message, name) }); return no;          // it is there already, so this one fails, and all of it with it
  };
  try { await f(); } finally { IDBObjectStore.prototype.put = put; console.warn = warn; }
  return times;
}
await part('the store', async () => {
  await T.fresh('/tests/test-a1.pdf', 'Site plan.pdf'); await app.saveNow(); const { id } = app.doc, there = await store.getDoc(id);
  const n = await sick('UnknownError', 'Connection to Indexed Database server lost. Refresh the page to try again', (n, s) => s === 'docs' && !n, () => store.saveDoc({ ...there, name: 'Kept.pdf' }).catch(e => ok(false, `it gave up: ${e}`)));
  const now = await store.getDoc(id); ok(n === 1 && now.name === 'Kept.pdf', `the connection was lost while a drawing was being stored: it is stored with a new one (${now.name})`); await store.saveDoc(there);
  await sick('QuotaExceededError', 'full', (n, s, v, k) => String(k).startsWith('over.'), async () => { await app.overlay.add('Example architect.pdf', await P.arch(L)); await until(() => !sheet.hidden); });
  ok(/^There is no room left on this device/.test(words(sheet).replace(/^Close\s*/, '')), `a full iPad, and an overlay is chosen: ${words(sheet)}`); app.ui.closeSheet();
});
return window.__errs;
