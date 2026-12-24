// On a PC (Chrome or Edge): open a PDF from its folder and save straight back into the same file.
// Browsers without this (Safari on the iPad) keep using the file picker and Export.

import { isLocked } from './pdf-export.js';

const TYPES = [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }];

export function initFiles(app) {
  const canPick = typeof window.showOpenFilePicker === 'function' && typeof window.showSaveFilePicker === 'function';
  const picker = () => document.getElementById('file').click();

  /** Open the file behind a handle, remembering the handle so Save can write to it. */
  async function openHandle(handle) {
    const file = await handle.getFile(), bytes = new Uint8Array(await file.arrayBuffer());
    const opened = await app.openBytes(file.name, bytes, { handle, modified: file.lastModified });
    app.sawFile(handle, bytes, file.lastModified);
    return opened;
  }

  async function openPicker() {
    if (!canPick) return picker();
    let handle;
    try { [handle] = await window.showOpenFilePicker({ types: TYPES, multiple: false }); }
    catch (e) { if (e && e.name === 'AbortError') return; return picker(); }
    try { await openHandle(handle); }
    catch (e) { console.error(e); app.ui.alert('That file would not open', 'It may have been moved, or Redline was not allowed to read it.'); }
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

  let saving = false, writing = Promise.resolve();
  const save = how => (saving ? writing : (writing = write(how)));
  /** Write the drawing, with its markups still editable, into its own file. `as` asks where. */
  async function write({ as = false } = {}) {
    const doc = app.doc;
    if (!doc) return;
    if (app.editing) app.commitEdit();
    app.tools.cancelPending();
    if (!canPick) return app.ui.exportSheet();
    if (!doc.writable) return app.ui.alert('This PDF cannot be saved to', 'Redline can show this file but cannot write markups into it. Try re-saving it from Revu or printing it to a new PDF first.');
    saving = true;
    try {
      let handle = as ? null : doc.handle, pick = 0, now = null;
      if (handle) {
        if (!(await allowed(handle))) return app.ui.toast('Not saved: Redline was not allowed to write to that file');
        // Has someone else changed the file since it was opened here (the iPad, Revu, a colleague)?
        now = await handle.getFile().catch(() => null);
        const there = now && new Uint8Array(await now.arrayBuffer());
        if (now && doc.fileTime && now.lastModified !== doc.fileTime && !app.sameFile(there)) pick = await askOver(handle);
        if (pick === 0 && now && isLocked(there)) {
          pick = await app.ui.choose('Saving takes the protection off this file',
            `${handle.name} is protected with a password or against changes. Redline cannot write that protection: once it is saved, anyone can open and change it.`,
            ['Save without protection', 'Save as a new file', 'Cancel']);
        }
        if (pick !== 0 && pick !== 1) return;
      }
      if ((!handle || pick === 1) && !(handle = await askWhere(doc))) return;
      app.ui.busy('Saving…');
      const bytes = await app.buildPdf({});
      // A large drawing takes seconds to build. Revu, or a colleague, may have saved the file in them.
      const then = pick === 0 && now && await handle.getFile().catch(() => null);
      if (then && (then.lastModified !== now.lastModified || then.size !== now.size)) {
        app.ui.busy(null);
        pick = await askOver(handle);
        if ((pick !== 0 && pick !== 1) || (pick === 1 && !(handle = await askWhere(doc)))) return;
        app.ui.busy('Saving…');
      }
      const w = await handle.createWritable();
      await w.write(bytes);
      await w.close();
      if (app.doc !== doc) return;
      doc.handle = handle;
      doc.name = handle.name;
      const written = await handle.getFile().catch(() => null);
      doc.fileTime = written ? written.lastModified : Date.now();
      app.markSaved(bytes);
      app.ui.toast(`Saved to ${handle.name}`);
    } catch (e) {
      console.error(e);
      app.ui.busy(null);
      app.ui.alert('That did not save', 'The file may be open in another program (Revu locks a PDF while it has it open), or the folder may not allow changes. Close it there, or use Save as.');
    } finally { saving = false; app.ui.busy(null); }
  }

  // Installed on a PC, Redline can be chosen under "Open with" for a PDF: the file arrives here.
  if ('launchQueue' in window && window.launchQueue.setConsumer) {
    window.launchQueue.setConsumer(params => {
      const handle = params.files && params.files[0];
      if (handle) openHandle(handle).catch(e => { console.error(e); app.ui.alert('That file would not open', 'It could not be read.'); });
    });
  }

  // idle: when a Save that is running is over, however it ends. The Windows program does not close before that.
  app.files = { canPick, openPicker, openHandle, save, answers, idle: () => writing.catch(() => {}) };
}
