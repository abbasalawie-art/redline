// Drawings that are only looked at in passing: the PDFs of a folder, one after another (openBytes with `passing`). The next one takes the tab of the one
// before it, and a PDF that was looked at this way is not kept on the device either.
//   app.dropPassing()      it is over: the last of them goes, and the drawing that was in view before the first one is back
//   app.isPassing(id)      is it one of them, as far as is known?
//
// What must never happen is that a drawing goes that was on the device before, or in which anything was done. So:
//   - only openBytes makes a drawing one that may go, the moment it puts it on the device anew. One that was there is only closed, never removed, and an
//     older copy of the file stays where it is as well (main.js)
//   - whatever changes one, and whoever asks for one by itself (opened again from its file or from Files, its tab closed with the cross, which says that it
//     stays, opened in another window), makes it an ordinary drawing, for good
//   - which they are only this page knows. A mark of this page is stored with each; one left behind by a page that is gone says nothing, and the next save
//     leaves it off: after a restart all are ordinary drawings
//   - before one is removed all that is stored of it is compared with how it came, in the one go that removes it (dropDoc in store.js)
import * as store from './store.js';
import * as assets from './assets.js';
import { newId } from './tools.js';

/** All that is stored of a drawing but for when it was, where one was looking, the link to its file, and the picture of a stamp out of Revu, which Redline makes by itself. */
const stateOf = ({ updated, pageIndex, handle, fileTime, passing, ...rest }) => JSON.stringify({ ...rest, markups: (rest.markups || []).map(m => (m.type === 'ext' ? { ...m, pic: undefined } : m)) });

/** `aside`, `inTurn`, `forget`, `metaOf`, `keepAside`: those of main.js. */
export function initPassing(app, { aside, inTurn, forget, metaOf, keepAside }) {
  const all = new Map(), page = newId();          // id → { state: how it came, own: it came with this, and may be removed }
  let coming = null;                              // { id, own, had: it had a tab before, left: those whose place it takes }
  let before = null, closing = null;              // the drawing in view before the first of them; the one that is being closed because it was one

  const tabbed = id => app.tabs.list.some(t => t.id === id);
  const openHere = id => (app.doc && app.doc.id === id ? { doc: app.doc, markups: app.markups, undo: app.undoStack, redo: app.redoStack } : aside.get(id));
  /** Is it open, and nothing has been done in it, not even something that was taken back since? */
  const untouched = id => { const p = all.get(id), r = openHere(id); return !!p && !!r && !r.undo.length && !r.redo.length && stateOf(metaOf(r)) === p.state; };

  // The new one is app.doc, and nothing is painted yet. The others are behind it, as they were left. This is heard before tabs.js hears it.
  function takePlace() {
    const others = [...all.keys()].filter(id => id !== coming.id);
    for (const id of others) if (!untouched(id) || app.split.holds(id)) all.delete(id);          // it stays, and so does its tab: also if it stands on the other side of two sheets
    coming.left = others.filter(id => all.has(id));
    coming.left.forEach((id, i) => { if (!i && !coming.had) app.tabs.swap(id, coming.id); else app.tabs.gone(id); });
  }
  app.on('doc', doc => { if (coming && coming.id === doc.id && !coming.left) takePlace(); });

  /** One that has no tab any more is let go of, and removed if it came with this. In turn with whatever else opens and closes drawings. */
  async function takeOff(id) {
    const p = all.get(id), r = aside.get(id);
    if (!p || (app.doc && app.doc.id === id) || app.split.holds(id) || tabbed(id)) return;
    if (r) {
      await r.saved;
      await r.doc.writing;
      if (!untouched(id)) { all.delete(id); app.tabs.add(r.doc); return; }
      forget(id);
    }
    all.delete(id);
    if (!p.own || (await app.windows.own(id, { ask: false })) !== true) return;
    // Markups that were brought over from it are still being looked at: that needs its pages (carry.js).
    const asked = d => !!d.carried && d.carried.fromId === id;
    if (app.drawings().some(o => asked(o.doc))) return;
    if (!(await store.dropDoc(id, (there, docs) => there.passing === page && stateOf(there) === p.state && !docs.some(asked)))) return;
    app.emit('tabs');                             // the list of files is read again
    assets.sweep();
    app.overlay.sweep().catch(() => {});
  }

  app.passing = {
    /** For openBytes, in its turn: another one is about to open. */
    begin() { if (app.doc ? !all.has(app.doc.id) : !all.size) before = app.doc ? app.doc.id : null; },
    /** This is it. `own`: it was not on the device. One that has a tab already is not touched by any of this. */
    comes(id, own) { coming = { id, own, had: tabbed(id), left: null }; },
    /** It is about to come into view, just as it was read. */
    arrives(id, r) { if (coming && coming.id === id && !coming.had) all.set(id, { state: stateOf(metaOf(r)), own: coming.own }); },
    /** It is in view: those before it go. */
    async settle() {
      if (coming && app.doc && app.doc.id === coming.id && !coming.left) takePlace();
      const left = (coming && coming.left) || [];
      coming = null;
      for (const id of left) await takeOff(id).catch(e => console.warn('not taken off', e));
    },
    /** It did not come to that. */
    off() { coming = null; },
    /** It is an ordinary drawing from here on. True if it was one of these. */
    stays: id => all.delete(id),
    /** Its tab is being closed. By hand, it stays: stored once more, without the mark. */
    async shut(id) { if (closing === id) return; const p = all.get(id), r = aside.get(id); all.delete(id); if (p && p.own && r) await keepAside(r); },
    /** What metaOf adds to one that may be removed. Any other drawing is stored as ever. */
    mark: id => (all.has(id) && all.get(id).own ? { passing: page } : null),
  };
  app.isPassing = id => all.has(id);

  app.dropPassing = async () => {
    await app.whenFree();
    for (const id of [...all.keys()]) {
      if (!(await app.keepDrawing(id))) continue;                         // no room to store it: it stays open, as any other
      if (!untouched(id) || app.split.holds(id)) { all.delete(id); continue; }          // on the other side of two sheets it stays, as when the next one comes
      // In one of two halves: with its tab its half would go. What was in there before is back in it.
      if (app.split.on && app.doc.id === id && before !== null && tabbed(before) && !app.split.holds(before)) await app.openStored(before, { stay: true });
      closing = id;
      try { await app.tabs.close(id, { quiet: true, to: before === null ? null : tabbed(before) ? before : undefined }); } finally { closing = null; }
      await inTurn(() => takeOff(id)).catch(e => console.warn('not taken off', e));
    }
  };
}
