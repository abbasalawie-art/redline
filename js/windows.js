// The same drawing open in two windows of the browser: each would store it as it has it, and what was done in one of them would be gone. So a
// drawing is open in one window at a time. Opened in a second one, the first stores it and puts it down (app.handOver in main.js); its tab stays there,
// and brings it back when it is pressed. A window that is busy does that later; if the other one has called it off by then, not at all. The Windows program has a single window and never waits here.
//   app.windows.own(id, { ask })    true if it is this window's, 'handed over' once another window has put it down for it: what is stored has changed then. False
//                                   if not. ask: false = the other one keeps it; a page that was reloaded a moment ago only gets the time to let go
//   app.windows.settle(ids)         these are open here now: the others are let go of
const nameOf = id => `redline drawing ${id}`;

export function initWindows(app) {
  const locks = navigator.locks, air = 'BroadcastChannel' in window ? new BroadcastChannel('redline windows') : null, mine = new Map(), asked = new Map();          // id → what lets go of it; id → its lock, asked for by settle and not here yet
  // Without locks (an old Safari, an address that is not secure), or as a page inside a page, all is as if there were one window.
  if (!locks || !air || window.top !== window) { app.windows = { own: async () => true, settle() {} }; return; }

  /** The lock on a drawing, kept until settle. False if another window has it and does not let go within `ms`. */
  const take = (id, ms) => new Promise(done => {
    const stop = new AbortController(), t = ms ? setTimeout(() => stop.abort(), ms) : 0;
    locks.request(nameOf(id), ms ? { signal: stop.signal } : { ifAvailable: true }, lock => {
      clearTimeout(t);
      if (!lock) return done(false);
      return new Promise(free => { mine.set(id, free); done(true); });
    }).catch(() => done(false));
  });

  async function own(id, { ask = true } = {}) {
    if (mine.has(id) || await asked.get(id) || await take(id, 0)) return true;
    if (!ask) return take(id, 1200);
    const n = Math.random(), off = () => air.postMessage({ off: n });
    window.addEventListener('pagehide', off);
    try {
      air.postMessage({ wants: id, n });
      if (await take(id, 6000)) return 'handed over';
      app.ui.busy(null);
      if ((await app.ui.choose('This drawing is open in another window', 'Close it there first. If it is open in two windows, only the changes of one of them are kept.', ['Open it here all the same', 'Cancel'])) === 0) return 'all the same';
      off();
      return false;
    } finally { window.removeEventListener('pagehide', off); }
  }
  const wanted = new Set();          // what other windows ask for, until it is handed over or called off
  air.onmessage = e => {
    const { wants: id, n = {}, off } = e.data || {};
    if (off) wanted.delete(off);
    if (!id || !mine.has(id)) return;
    wanted.add(n);
    app.handOver(id, () => wanted.has(n)).catch(err => console.warn('not handed over', err)).finally(() => wanted.delete(n));
  };

  function settle(ids) {
    for (const [id, free] of [...mine]) if (!ids.includes(id)) { mine.delete(id); free(); }
    for (const id of ids) if (!mine.has(id) && !asked.has(id)) asked.set(id, take(id, 0).finally(() => asked.delete(id)));
  }
  app.windows = { own, settle };
}
