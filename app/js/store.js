// What stays on the device: recent documents (with their markups) and preferences.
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
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { dbPromise = null; reject(r.error); };          // the next one to ask tries again
  });
  return dbPromise;
}

async function run(stores, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    let out;
    const req = fn(t);
    if (mode === 'readwrite' && t.commit) t.commit();          // written even if the page goes this very moment (a reload, the tab closed)
    if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => resolve(out);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

export const listDocs = async () =>
  ((await run(['docs'], 'readonly', t => t.objectStore('docs').getAll())) || []).sort((a, b) => b.updated - a.updated);
export const getDoc = id => run(['docs'], 'readonly', t => t.objectStore('docs').get(id));
/** A link to a file that leads nowhere any more (see `answers` in files.js) cannot be stored a second time. The drawing counts for more than the link. */
const orWithoutLink = (meta, put) => put(meta).catch(err => { if (!meta.handle) throw err; return put({ ...meta, handle: undefined }); });
export const saveDoc = meta => orWithoutLink(meta, m => run(['docs'], 'readwrite', t => { t.objectStore('docs').put(m); }));
export const loadFile = id => run(['files'], 'readonly', t => t.objectStore('files').get(id));
export const hasFile = id => run(['files'], 'readonly', t => t.objectStore('files').count(id)).then(n => n > 0);
export const saveFile = (id, buffer) => run(['files'], 'readwrite', t => { t.objectStore('files').put(buffer, id); });
/** The pages and what is said about them together: never one without the other. */
export const saveBoth = (meta, buffer) => orWithoutLink(meta, m => run(['docs', 'files'], 'readwrite', t => { t.objectStore('files').put(buffer, m.id); t.objectStore('docs').put(m); }));
/** The ids of all files, those that are not a drawing (overlay.js) among them. */
export const fileKeys = () => run(['files'], 'readonly', t => t.objectStore('files').getAllKeys());
export const removeDoc = id => run(['docs', 'files'], 'readwrite', t => {
  t.objectStore('docs').delete(id);
  t.objectStore('files').delete(id);
});

/** Remove a file that is not a drawing, unless a drawing `uses` it: looked up and removed in one go, so that none can be stored in between. */
export const dropFile = async (key, uses) => {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(['docs', 'files'], 'readwrite');
    t.objectStore('docs').getAll().onsuccess = e => { if (!e.target.result.some(uses)) t.objectStore('files').delete(key); };
    t.oncomplete = () => resolve();
    t.onerror = t.onabort = () => reject(t.error);
  });
};

// ---- pictures, symbols and the tray ---------------------------------------
export const getAsset = id => run(['assets'], 'readonly', t => t.objectStore('assets').get(id));
export const putAsset = a => run(['assets'], 'readwrite', t => { t.objectStore('assets').put(a); });
export const assetKeys = () => run(['assets'], 'readonly', t => t.objectStore('assets').getAllKeys());
export const deleteAssets = ids => run(['assets'], 'readwrite', t => { for (const id of ids) t.objectStore('assets').delete(id); });
export const listLibrary = async () => (await run(['library'], 'readonly', t => t.objectStore('library').getAll())) || [];
export const putLibrary = entries => run(['library'], 'readwrite', t => { for (const e of entries) t.objectStore('library').put(e); });
export const removeLibrary = ids => run(['library'], 'readwrite', t => { for (const id of ids) t.objectStore('library').delete(id); });

/** Ask the browser not to clear our storage when the device runs low. */
export async function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch { /* optional */ }
}

const PREFS_KEY = 'redline.prefs';
/** What the person made or typed, against what only says how this window stands. */
const MADE = ['favourites', 'stamps', 'signature', 'author', 'report'];
let was = {};                                               // these as this window last read or wrote them
const text = v => JSON.stringify(v), kept = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; } };
const note = p => { was = Object.fromEntries(MADE.map(k => [k, text(p[k])])); };
export function loadPrefs() { const p = kept(); note(p); return p; }
/** Another window of the browser may have kept something since: what this one did not touch is taken from there, and of lists every new entry stays. */
export function savePrefs(p) {
  const there = kept();
  for (const k of MADE) {
    if (!(k in there) || text(there[k]) === was[k]) continue;
    if (text(p[k]) === was[k]) { p[k] = there[k]; continue; }
    if (!Array.isArray(p[k]) || !Array.isArray(there[k])) continue;
    const old = new Set((JSON.parse(was[k] || '[]') || []).map(text)), mine = new Set(p[k].map(text)), theirs = new Set(there[k].map(text));
    p[k] = [...p[k].filter(x => !old.has(text(x)) || theirs.has(text(x))), ...there[k].filter(x => !old.has(text(x)) && !mine.has(text(x)))];
  }
  // Noted only once it is written: with no room for it, what stands there would look like another window's, and take the place of what was made here.
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); note(p); } catch { /* private mode, or full */ }
}
