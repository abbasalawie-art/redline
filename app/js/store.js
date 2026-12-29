// What stays on the device: recent documents (with their markups) and preferences.
import { joinJobs } from './jobs.js';

const DB_NAME = 'redline', DB_VERSION = 2;
let dbPromise = null;

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => {
      const d = r.result;
      if (e.oldVersion < 1) {
        d.createObjectStore('docs', { keyPath: 'id' });        // name, pages, markups, last page…
        d.createObjectStore('files');                           // the PDF bytes, by doc id
      }
      if (e.oldVersion < 2) {
        d.createObjectStore('assets', { keyPath: 'id' });      // pictures and symbol drawings that markups use
        d.createObjectStore('library', { keyPath: 'id' });     // the symbols tray: name, group, which asset
      }
    };
    r.onsuccess = () => { r.result.onclose = () => { dbPromise = null; }; resolve(r.result); };          // closed by the browser itself: opened anew for the next one who asks
    r.onerror = () => { dbPromise = null; reject(r.error); };          // the next one to ask tries again
  });
  return dbPromise;
}

/**
 * Something done in one go: `work(transaction, resolve, reject)`. Safari lets go of the storage of a page that was in the background for long, and says so to
 * whoever asks next ("Connection to Indexed Database server lost"). Kept, that connection would let nothing be stored until the app is started again: it is
 * opened anew, and what was asked for is done then.
 */
const LOST = e => !!e && (e.name === 'InvalidStateError' || /connection.*(lost|clos)/i.test(e.message || ''));
async function inOne(stores, mode, work) {
  const once = async () => { const mine = dbPromise || db(), d = await mine; try { return await new Promise((resolve, reject) => work(d.transaction(stores, mode), resolve, reject)); } catch (e) { if (LOST(e) && dbPromise === mine) dbPromise = null; throw e; } };
  try { return await once(); } catch (e) { if (!LOST(e)) throw e; return once(); }
}
/** What went wrong is said by the request first, and only then by the whole: Safari has it there that the device is full, or that the connection was lost. */
const orFails = (t, reject) => { t.onerror = t.onabort = e => reject(t.error || e.target.error); };
const run = (stores, mode, fn) => inOne(stores, mode, (t, resolve, reject) => {
  let out;
  const req = fn(t);
  if (mode === 'readwrite' && t.commit) t.commit();          // written even if the page goes this very moment (a reload, the tab closed)
  if (Array.isArray(req)) req.forEach((r, i) => { r.onsuccess = () => { (out ||= [])[i] = r.result; }; }); else if (req) req.onsuccess = () => { out = req.result; };
  t.oncomplete = () => resolve(out);
  orFails(t, reject);
});

/**
 * What only some drawings have: firms and lists by trade, words not sent (drafts.js), what was said on a drawing that cannot be written to, where it is
 * kept online. 0.7.1 does not know of them: a window of it that is still open after an update leaves them off when it stores the drawing again. So they
 * are kept a second time among the files, under "more.<id>", which it never touches. What is taken off here goes from both places at once.
 */
export const RARE = ['trades', 'drafts', 'lockedTalk', 'cloud'];
const besideOf = id => `more.${id}`, beside = () => IDBKeyRange.bound('more.', 'more/', false, true);
const whole = (d, more) => (d && more ? { ...d, ...Object.fromEntries(RARE.filter(k => !d[k] && more[k]).map(k => [k, more[k]])) } : d);
function putDoc(t, d) {
  const more = Object.fromEntries(RARE.filter(k => d[k]).map(k => [k, d[k]])), files = t.objectStore('files');
  t.objectStore('docs').put(d);
  if (Object.keys(more).length) files.put(more, besideOf(d.id)); else files.delete(besideOf(d.id));
}
function dropRecords(t, id) { t.objectStore('docs').delete(id); t.objectStore('files').delete(id); t.objectStore('files').delete(besideOf(id)); }

/**
 * The last words of a page. The store can be busy for seconds (a large file is on its way into it, from this window or another one, or the disk is slow), and what
 * a page has only asked it for is gone when the page goes. So a drawing that is not written after a moment, or when the page is left, is put here as well, where
 * nothing has to be waited for; whoever looks it up next gets that, and it is stored then. Never one whose pages are not stored themselves: it would come back
 * on the pages from before. In a place of its own for each drawing: `redline.late.<id>`, the time, the time of what was stored then (`after`), and the entry. If
 * something older than that is stored now, somebody has put another copy in its place since (0.7.1 with a backup): that one counts.
 */
const LATE = 'redline.late.', ROOM = 15e5, tooLong = new Set();
export function late(meta, after = 0) {
  if (tooLong.has(meta.id)) return;
  try { const { handle, ...m } = meta, s = JSON.stringify(m); if (s.length > ROOM) tooLong.add(m.id); else localStorage.setItem(LATE + m.id, `${m.updated} ${after || 0} ${s}`); } catch { /* no room there either */ }
}
const lateAt = id => { try { return Number.parseInt(localStorage.getItem(LATE + id), 10) || 0; } catch { return 0; } };
const lateOf = id => { try { const s = localStorage.getItem(LATE + id); const [, after, json] = /^\S+ (\S+) (.*)$/s.exec(s) || []; return json ? { after: Number(after), entry: JSON.parse(json) } : null; } catch { return null; } };
const lateIds = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(LATE)).map(k => k.slice(LATE.length)); } catch { return []; } };
const lateDocs = () => lateIds().map(lateOf).filter(Boolean).map(l => l.entry);
/** What was stored at `time` is at least as new as those words. Without a time: another copy has taken the place of that drawing. */
export function settled(id, time = Infinity) { if (lateAt(id) && lateAt(id) <= time) try { localStorage.removeItem(LATE + id); } catch { /* it is older, and passed over */ } }
/** An entry as it is stored, or as the last words have it. */
async function caught(d) {
  const { after, entry: l } = (d && lateAt(d.id) && lateOf(d.id)) || {};
  if (!l || !(l.updated > d.updated) || d.updated < after) { if (d) settled(d.id); return d; }
  const now = there => (there.updated < l.updated ? { ...l, handle: there.handle } : there);
  await amend(d.id, now).then(() => settled(d.id, l.updated), e => console.warn('still not stored', e));
  return now(d);
}

export const listDocs = async () => {
  const [docs, keys, more] = await run(['docs', 'files'], 'readonly', t => [t.objectStore('docs').getAll(), t.objectStore('files').getAllKeys(beside()), t.objectStore('files').getAll(beside())]);
  const by = new Map(keys.map((k, i) => [k, more[i]]));
  return (await Promise.all(docs.map(d => caught(whole(d, by.get(besideOf(d.id))))))).sort((a, b) => b.updated - a.updated);
};
export const getDoc = async id => caught(whole(...await run(['docs', 'files'], 'readonly', t => [t.objectStore('docs').get(id), t.objectStore('files').get(besideOf(id))])));
/** A link to a file that leads nowhere any more (see `answers` in files.js) cannot be stored a second time. The drawing counts for more than the link. */
const orWithoutLink = (meta, put) => put(meta).catch(err => { if (!meta.handle) throw err; return put({ ...meta, handle: undefined }); });
export const saveDoc = meta => orWithoutLink(meta, m => run(['docs', 'files'], 'readwrite', t => putDoc(t, m))).then(() => settled(meta.id, meta.updated));
export const loadFile = id => run(['files'], 'readonly', t => t.objectStore('files').get(id));
export const hasFile = id => run(['files'], 'readonly', t => t.objectStore('files').count(id)).then(n => n > 0);
export const saveFile = (id, buffer) => run(['files'], 'readwrite', t => { t.objectStore('files').put(buffer, id); });
/** The pages and what is said about them together: never one without the other. `instead`: the older copy whose place they take goes in the same moment. */
export const saveBoth = (meta, buffer, instead = null) => orWithoutLink(meta, m => run(['docs', 'files'], 'readwrite', t => { if (instead) dropRecords(t, instead); t.objectStore('files').put(buffer, m.id); putDoc(t, m); })).then(() => { settled(meta.id, meta.updated); if (instead) settled(instead); });
/**
 * Something is noted with what is stored of a drawing: `change(entry)` gives it as it is to be. Looked up and written in one go, as the drawing may have been
 * stored anew since somebody read it, in another window. `copy`: another drawing that is stored with it, { meta, buffer }, both or neither.
 */
export const amend = async (id, change, copy = null) => {
  const go = link => inOne(['docs', 'files'], 'readwrite', (t, resolve, reject) => {
    const files = t.objectStore('files'), put = d => putDoc(t, link || !d.handle ? d : { ...d, handle: undefined });
    t.objectStore('docs').get(id).onsuccess = e => { if (e.target.result) files.get(besideOf(id)).onsuccess = m => { try { put(change(whole(e.target.result, m.target.result))); } catch (err) { reject(err); try { t.abort(); } catch { /* no room: it is over already */ } } }; };
    if (copy) { files.put(copy.buffer, copy.meta.id); put(copy.meta); }
    t.oncomplete = () => resolve();
    orFails(t, reject);
  });
  // A link that cannot be stored a second time: DataCloneError here and now, DataError once all of it is written (WebView2, a PDF from a mail).
  return go(true).catch(e => { if (e && /^Data(Clone)?Error$/.test(e.name)) return go(false); throw e; });
};
/** The ids of all files, those that are not a drawing (overlay.js) among them. */
export const fileKeys = () => run(['files'], 'readonly', t => t.objectStore('files').getAllKeys());
export const removeDoc = async id => { await run(['docs', 'files'], 'readwrite', t => dropRecords(t, id)); settled(id); await sweep(); };
/** A drawing that a window of 0.7.1 took off has left behind what that did not know of. Looked up and removed in one go, so that none can be stored in between. */
export const sweep = () => inOne(['docs', 'files'], 'readwrite', (t, resolve, reject) => {
  const files = t.objectStore('files');
  t.objectStore('docs').getAllKeys().onsuccess = e => { const there = new Set(e.target.result.map(besideOf)); files.getAllKeys(beside()).onsuccess = k => { for (const key of k.target.result) if (!there.has(key)) files.delete(key); }; for (const id of lateIds()) if (!there.has(besideOf(id))) settled(id); };
  t.oncomplete = () => resolve();
  orFails(t, reject);
});

/** Take a drawing off the device if `may` says so of what is stored of it, and of all drawings: looked up and removed in one go, so that nothing can be stored in between. True if it is gone. */
export const dropDoc = (id, may) => inOne(['docs', 'files'], 'readwrite', (t, resolve, reject) => {
  let gone = false;
  t.objectStore('docs').getAll().onsuccess = e => {
    const there = e.target.result.find(x => x.id === id);
    if (there && !(lateAt(id) > there.updated && lateOf(id).after <= there.updated)) t.objectStore('files').get(besideOf(id)).onsuccess = m => { if (may(whole(there, m.target.result), e.target.result)) { gone = true; dropRecords(t, id); } };
  };
  t.oncomplete = () => resolve(gone);
  orFails(t, reject);
});

/** Remove a file that is not a drawing, unless a drawing `uses` it: looked up and removed in one go, so that none can be stored in between. */
export const dropFile = (key, uses) => inOne(['docs', 'files'], 'readwrite', (t, resolve, reject) => {
  t.objectStore('docs').getAll().onsuccess = e => { if (![...e.target.result, ...lateDocs()].some(uses)) t.objectStore('files').delete(key); };
  t.oncomplete = () => resolve();
  orFails(t, reject);
});

// ---- pictures, symbols and the tray ---------------------------------------
export const getAsset = id => run(['assets'], 'readonly', t => t.objectStore('assets').get(id));
export const putAsset = a => run(['assets'], 'readwrite', t => { t.objectStore('assets').put(a); });
export const assetKeys = () => run(['assets'], 'readonly', t => t.objectStore('assets').getAllKeys());
export const deleteAssets = ids => run(['assets'], 'readwrite', t => { for (const id of ids) t.objectStore('assets').delete(id); });
/** Remove the pictures that no drawing and no entry of the tray uses: looked up and removed in one go, so that no drawing can be stored in between. `used(docs, library)` gives the ids to keep. Gives those that went. */
export const dropAssets = used => inOne(['docs', 'library', 'assets'], 'readwrite', (t, resolve, reject) => {
  const all = t.objectStore('assets');
  let gone = [];
  t.objectStore('docs').getAll().onsuccess = docs => { t.objectStore('library').getAll().onsuccess = tray => { all.getAllKeys().onsuccess = keys => { const keep = used([...docs.target.result, ...lateDocs()], tray.target.result); gone = keys.target.result.filter(id => !keep.has(id)); for (const id of gone) all.delete(id); }; }; };
  t.oncomplete = () => resolve(gone);
  orFails(t, reject);
});
export const listLibrary = async () => (await run(['library'], 'readonly', t => t.objectStore('library').getAll())) || [];
export const putLibrary = entries => run(['library'], 'readwrite', t => { for (const e of entries) t.objectStore('library').put(e); });
export const removeLibrary = ids => run(['library'], 'readwrite', t => { for (const id of ids) t.objectStore('library').delete(id); });

/** Ask the browser not to clear our storage when the device runs low. */
export async function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* optional */ }
}

// What is new since 0.7.1 stands in a place of its own: a window of 0.7.1 that is still open writes redline.prefs whole, with only what it knows of.
const PREFS_KEY = 'redline.prefs', MORE_KEY = 'redline.more', NEW = ['me', 'jobs', 'trades', 'reviewStamps', 'setFine', 'setBlocks'], MORE = [...NEW, 'lists', 'reviewStamp', 'split'];
/** What the person made or typed, against what only says how this window stands. */
const MADE = ['favourites', 'stamps', 'signature', 'author', 'report', ...NEW];
/** Of these the parts are one thing each, by project or field by field; and of the parts these are lists. Anything else is one thing: of two signatures it is the one made last. */
const PARTS = { report: () => false, me: f => f === 'also' || f === 'not', setFine: () => true };
let was = {};                                               // these as this window last read or wrote them
const text = v => JSON.stringify(v), read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } }, kept = () => ({ ...read(PREFS_KEY), ...read(MORE_KEY) });
const only = (p, more) => Object.fromEntries(Object.entries(p).filter(([k, v]) => v !== undefined && MORE.includes(k) === more));
const note = p => { was = Object.fromEntries(MADE.map(k => [k, text(p[k])])); };
const fields = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** Every entry that is new on either side stays, and one taken out in either is out. One with an id that was changed in both is mine. */
function lists(was, mine, theirs) {
  const old = new Set((was || []).map(text)), here = new Set(mine.map(text)), there = new Set(theirs.map(text)), id = x => (x && (x.id || x.mark)) || null;
  const own = mine.filter(x => !old.has(text(x)) || there.has(text(x))), ids = new Set(own.map(id).filter(Boolean));
  return [...own, ...theirs.filter(x => !old.has(text(x)) && !here.has(text(x)) && !ids.has(id(x)))];
}
export function loadPrefs() { const p = kept(); note(p); return p; }
/** Another window of the browser may have kept something since: what this one did not touch is taken from there, and of lists every new entry stays. */
export function savePrefs(p) {
  const there = kept();
  for (const k of MADE) {
    if (!(k in there) || text(there[k]) === was[k]) continue;
    if (text(p[k]) === was[k]) { p[k] = there[k]; continue; }
    const old = was[k] ? JSON.parse(was[k]) : null;
    if (k === 'jobs') p[k] = joinJobs(old, p[k], there[k]);
    else if (Array.isArray(p[k]) && Array.isArray(there[k])) p[k] = lists(old, p[k], there[k]);
    // What only the other window touched is taken, and of a list every new entry stays as well.
    else if (PARTS[k] && fields(p[k]) && fields(there[k])) for (const f of new Set([...Object.keys(p[k]), ...Object.keys(there[k])])) {
      const [w, m, t] = [(old || {})[f], p[k][f], there[k][f]];
      if (text(t) === text(w) || text(t) === text(m)) continue;
      if (text(m) === text(w)) { if (t === undefined) delete p[k][f]; else p[k][f] = t; } else if (PARTS[k](f) && Array.isArray(m) && Array.isArray(t)) p[k][f] = lists(w, m, t);
    }
  }
  // Noted only once it is written: with no room for it, what stands there would look like another window's, and take the place of what was made here.
  try {
    const more = only(p, true);
    if (Object.keys(more).length) localStorage.setItem(MORE_KEY, JSON.stringify(more)); else localStorage.removeItem(MORE_KEY);
    localStorage.setItem(PREFS_KEY, JSON.stringify(only(p, false)));
    note(p);
  } catch { /* private mode, or full */ }
}
