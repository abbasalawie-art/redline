// On a PC (Chrome or Edge): open a PDF from its folder and save straight back into the same file.
// Browsers without this (Safari on the iPad) keep using the file picker and Export.

import { isLocked } from './pdf-export.js';

const TYPES = [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }];

export function initFiles(app) {
  const canPick = typeof window.showOpenFilePicker === 'function' && typeof window.showSaveFilePicker === 'function';
  const picker = () => document.getElementById('file').click();

  /** Open the file behind a handle, remembering the handle so Save can write to it. `how`: as openBytes has it. */
  async function openHandle(handle, how) {
    const file = await handle.getFile(), bytes = new Uint8Array(await file.arrayBuffer());
    return openFile(file, bytes, { ...how, handle });
  }
  async function openFile(file, bytes, how) {
    if (!how.behind) await app.whenFree();
    const opened = await app.openBytes(file.name, bytes, { ...how, modified: file.lastModified });
    if (!how.behind) app.sawFile(how.handle, bytes, file.lastModified);
    return opened;
  }

  /**
   * Open files that were picked or dropped, a tab each. The first is in view, the others wait behind it. `list`: [{ name, handle, file }], with a
   * handle, a file or both. What would not open is named at the end; the others open all the same.
   */
  async function openAll(list) {
    const bad = [], many = list.length > 1;
    let shown = 0;
    for (const [i, x] of list.entries()) {
      try {
        const how = { behind: shown > 0, quiet: many, says: many ? `Opening ${i + 1} of ${list.length}…` : undefined }, handle = await x.handle;
        const opened = x.file ? await openFile(x.file, new Uint8Array(await x.file.arrayBuffer()), { ...how, handle }) : await openHandle(handle, how);
        if (opened === false) bad.push(x.name); else if (opened !== null) shown++;
      } catch (e) {
        console.error(e);
        if (!many) return app.ui.alert('That file would not open', 'It may have been moved, or Redline was not allowed to read it.');
        bad.push(x.name);
      }
    }
    if (shown > 1) app.ui.toast(`The first of ${shown} is in view${app.look.phone ? ', the others are under Files' : ''}`);
    if (many && bad.length) app.ui.alert(bad.length === 1 ? 'One file would not open' : `${bad.length} files would not open`, `${bad.join(', ')}. ${bad.length === 1 ? 'It' : 'They'} may be damaged, not a PDF, or locked with a password.`);
  }

  async function openPicker() {
    if (!canPick) return picker();
    let handles;
    try { handles = await window.showOpenFilePicker({ types: TYPES, multiple: true }); }
    catch (e) { if (e && e.name === 'AbortError') return; return picker(); }
    return openAll(handles.map(handle => ({ name: handle.name, handle })));
  }

  /** May we write to this file? The browser asks the first time, and again after a restart. */
  async function allowed(handle) {
    if (!handle.queryPermission) return true;
    const opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    return (await handle.requestPermission(opts)) === 'granted';
  }

  /**
   * Does a link to a file, kept from the last time, still lead anywhere? Chrome, Edge and WebView2 give none back for a file under AppData, such as a
   * PDF opened from a mail: the link then never answers, and a drawing that holds it can no longer be stored.
   */
  const answers = handle => Promise.race([
    handle.queryPermission ? handle.queryPermission().then(() => true, () => true) : true,
    new Promise(res => setTimeout(res, 1500, false)),
  ]);

  /** Where to write a drawing that has no file, or is to have another. Null if that was called off. */
  const askWhere = doc => window.showSaveFilePicker({ suggestedName: doc.name, types: TYPES }).catch(e => { if (e && e.name === 'AbortError') return null; throw e; });
  const askOver = handle => app.ui.choose('The file has changed since you opened it',
    `${handle.name} was changed somewhere else, perhaps on another device. Saving now replaces that version with yours.`,
    ['Save over it', 'Save as a new file', 'Cancel']);

  const askWithout = (handle, names) => app.ui.choose(`Saving takes ${names.length === 1 ? 'an overlay' : 'overlays'} out of this file`,
    `${handle.name} has ${names.join(' and ')} over it, and Redline cannot get at ${names.length === 1 ? 'that' : 'those'} on this device. Once it is saved, ${names.length === 1 ? 'the overlay is' : 'they are'} gone for everyone who opens the file.`,
    ['Save as a new file', 'Save without the overlay', 'Cancel']);
  /** The same before the window of Windows, where that very file may be chosen: it is emptied then at once, and a Cancel after it would leave it so. */
  const askLacking = (doc, names) => app.ui.choose(`The ${names.length === 1 ? 'overlay' : 'overlays'} will not be in it`,
    `${doc.name} came with ${names.join(' and ')} over it, and Redline cannot get at ${names.length === 1 ? 'that' : 'those'} on this device. If you choose the file it came from, ${names.length === 1 ? 'the overlay is' : 'they are'} gone for everyone who opens it.`,
    ['Choose where to save', 'Cancel']);

  /**
   * Has another drawing come into view since Save was asked for? It should not: Save and what brings one in wait for each other. If it has,
   * whatever is built is made of its sheets: they must never go into this file.
   */
  const left = doc => app.doc !== doc && (app.ui.toast(`${doc.name} is not saved: another drawing was opening. Go back to it and save again.`), true);

  let saving = false, writing = Promise.resolve();
  // Pressed while another drawing comes, it waits and saves that one: it would build the one that comes and write it into the file of the one that goes.
  const save = how => (saving ? writing : app.opening() ? app.whenFree().then(() => save(how)) : (writing = write(how)));
  /** Write the drawing, with its markups still editable, into its own file. `as` asks where. True once it is in a file. */
  async function write({ as = false } = {}) {
    const doc = app.doc;
    if (!doc) return;
    if (app.editing) app.commitEdit();
    app.tools.cancelPending();
    if (!canPick) return app.ui.exportSheet();
    if (!doc.writable) return app.ui.alert('This PDF cannot be saved to', 'Redline can show this file but cannot write markups into it. Try re-saving it from Revu or printing it to a new PDF first.');
    saving = true;
    try {
      if (!(await app.drafts.settle('save')) || left(doc)) return;
      const own = as ? null : doc.handle;
      let handle = own, pick = 0, now = null;
      if (handle) {
        if (!(await allowed(handle))) return app.ui.toast('Not saved: Redline was not allowed to write to that file');
        // Has someone else changed the file since it was opened here (the iPad, Revu, a colleague)?
        now = await handle.getFile().catch(() => null);
        const there = now && new Uint8Array(await now.arrayBuffer());
        if (left(doc)) return;
        if (now && doc.fileTime && now.lastModified !== doc.fileTime && !app.sameFile(there)) pick = await askOver(handle);
        if (pick === 0 && now && isLocked(there)) {
          pick = await app.ui.choose('Saving takes the protection off this file',
            `${handle.name} is protected with a password or against changes. Redline cannot write that protection: once it is saved, anyone can open and change it.`,
            ['Save without protection', 'Save as a new file', 'Cancel']);
        }
        if (pick !== 0 && pick !== 1) return;
      }
      if (!handle || pick === 1) {
        const gone = await app.overlay.lacking(doc);
        if (gone.length && await askLacking(doc, gone) !== 0) return;
        if (!(handle = await askWhere(doc))) return;
      }
      if (left(doc)) return;
      app.ui.busy('Saving…');
      const was = doc.changedAt, built = await app.overlay.forSave().catch(e => { console.error(e); return null; });
      if (left(doc)) return;
      if (!built) {
        // Chrome and Edge empty a file as soon as it is chosen in their window, also one that was there before. The Windows program leaves it as it is.
        const chosen = handle === own ? null : await handle.getFile().catch(() => null);
        app.ui.busy(null);
        return void app.ui.alert('That did not save', chosen && !chosen.size
          ? `Redline could not put the PDF together, so ${handle.name} is empty for now. Your drawing is still here with all its markups. Close other drawings, then save to that file again.`
          : 'Redline could not put the PDF together, so the file is as it was. Close other drawings and try again.');
      }
      const { bytes, without, absent } = built;
      // Overlays that the file has and that are not to be had here: they would be gone for everybody who opens it. Of a file from the window that was asked before.
      if (without.length && handle === own) {
        app.ui.busy(null);
        const n = await askWithout(handle, without);
        if (n !== 0 && n !== 1) return;
        if (n === 0 && !(handle = await askWhere(doc))) return;
        app.ui.busy('Saving…');
      }
      // A large drawing takes seconds to build. Revu, or a colleague, may have saved the file in them.
      const then = pick === 0 && now && handle === doc.handle && await handle.getFile().catch(() => null);
      if (then && (then.lastModified !== now.lastModified || then.size !== now.size)) {
        app.ui.busy(null);
        pick = await askOver(handle);
        if ((pick !== 0 && pick !== 1) || (pick === 1 && !(handle = await askWhere(doc)))) return;
        app.ui.busy('Saving…');
      }
      const w = await handle.createWritable();
      await w.write(bytes);
      await w.close();
      doc.handle = handle;
      doc.name = handle.name;
      built.done();
      const written = await handle.getFile().catch(() => null);
      Object.assign(doc, { fileTime: written ? written.lastModified : Date.now(), srcSize: bytes.length, srcSum: app.sumOf(bytes) });
      if (app.doc === doc) app.markSaved(bytes);          // else it waits behind another by now, and what was half done on it was added after this
      if (app.doc === doc && doc.changedAt !== was) app.touch();          // changed while it was written: that is not in the file
      app.ui.toast(`Saved to ${handle.name}${absent.length ? `. ${absent.length === 1 ? 'The overlay is' : 'Overlays are'} not in it: ${absent.join(', ')}` : ''}`);
      return true;
    } catch (e) {
      console.error(e);
      app.ui.busy(null);
      app.ui.alert('That did not save', 'The file may be open in another program (Revu locks a PDF while it has it open), or the folder may not allow changes. Close it there, or use Save as.');
    } finally { saving = false; app.ui.busy(null); }
  }

  // Installed on a PC, Redline can be chosen under "Open with" for a PDF: the file arrives here, or several of them.
  if ('launchQueue' in window && window.launchQueue.setConsumer) {
    window.launchQueue.setConsumer(async params => {
      if (!params.files || !params.files.length) return;
      await app.started;                    // the drawing of the last time comes first, or it would land on top of these
      openAll(params.files.map(handle => ({ name: handle.name, handle })));
    });
  }

  // idle: when a Save that is running is over, however it ends. The Windows program does not close before that. saving: is one running?
  app.files = { canPick, openPicker, openHandle, openAll, save, allowed, answers, idle: () => writing.then(() => {}, () => {}), get saving() { return saving; } };
}
