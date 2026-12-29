// Safari closes a page that takes too much memory, and starts it again as if nothing had happened. While Redline is in front it is noted that it runs, and
// the note goes as it goes or steps back. A note that is still there at a start is from a page that never got to take it away: it was closed that way.
//   app.crashed      true if so, from the start until the first drawing has stood for 20 s. Whoever would start something heavy by itself asks here first
// localStorage 'redline.alive' has a note for each window, { id: since when }. A window that lives holds the lock "redline alive <id>", which the browser
// lets go of with the page however that ends: so another window beside this one is not taken for one that died.
import { newId } from './tools.js';

const KEY = 'redline.alive', lockOf = id => `redline alive ${id}`, STANDS = 20000;
const notes = () => { try { const n = JSON.parse(localStorage.getItem(KEY)); return n && typeof n === 'object' ? n : {}; } catch { return {}; } };
const write = n => { try { if (Object.keys(n).length) localStorage.setItem(KEY, JSON.stringify(n)); else localStorage.removeItem(KEY); } catch { /* private mode, or full: then nothing is known */ } };

/** Done when it is known. Until then a note counts, whoever's it is. */
export async function initAlive(app) {
  const me = newId(), { locks } = navigator, found = Object.keys(notes());
  let here = false, away = false;          // here: the note may stand; away: the Windows program is closing
  app.crashed = found.length > 0;

  const note = () => { const n = notes(), on = here && !away && !document.hidden; if (on === me in n) return; if (on) n[me] = Date.now(); else delete n[me]; write(n); };
  document.addEventListener('visibilitychange', note);
  window.addEventListener('pagehide', () => { here = false; note(); });
  window.addEventListener('pageshow', e => { if (e.persisted) { here = true; note(); } });          // back as it was left
  // The Windows program has the page keep everything and closes it then, and the page may not hear of that. If somebody goes on working in it, it was not closed.
  const host = window.redlineProgram && window.chrome && window.chrome.webview;
  if (host) {
    host.addEventListener('message', e => { if (e.data && e.data.type === 'closing') { away = true; note(); } });
    for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, () => { if (away) { away = false; note(); } }, true);
  }

  // The first drawing has stood long enough: whatever took too much is not coming any more.
  let timer = 0;
  app.on('page', () => { if (app.crashed && !timer) timer = setTimeout(() => { app.crashed = false; }, STANDS); });
  app.on('close', () => { clearTimeout(timer); timer = 0; });

  // The lock first: a note without one is what a dead page leaves.
  const held = !locks ? null : new Promise(got => { locks.request(lockOf(me), () => { got(); return new Promise(() => {}); }).catch(got); });
  const living = locks && found.length ? await Promise.race([locks.query().then(q => new Set((q.held || []).map(l => l.name)), () => null), new Promise(r => setTimeout(r, 1500))]) : null;
  const dead = found.filter(id => !living || !living.has(lockOf(id)));
  app.crashed = dead.length > 0;
  if (dead.length) { const n = notes(); for (const id of dead) delete n[id]; write(n); }
  Promise.resolve(held).then(() => { here = true; note(); });
}
