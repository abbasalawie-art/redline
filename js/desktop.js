// The app's side of Redline.exe, the Windows program (desktop/Window.cs). In a browser `app.desktop` is null and nothing here does anything.
//
// Program and page talk in short messages; the list of them is at the top of desktop/Window.cs. PDFs come as file handles that may be written
// to, so files.js opens and saves them like any other. The program shows whichever version of the app its address has, older or newer than
// itself: a message this file does not know is left alone, and the program does the same.
export function initDesktop(app) {
  const program = window.redlineProgram, host = program && window.chrome && window.chrome.webview;
  app.desktop = null;
  if (!host) return;
  const say = m => host.postMessage(m), sheet = document.getElementById('sheet');

  /** Why a file could not be read, in words that go in brackets behind its name. */
  const why = e => (e && e.name === 'NotFoundError' ? 'moved, renamed or deleted' : e && e.name === 'NotReadableError' ? 'another program has it open, or this account may not read it' : 'damaged, not a PDF, or locked with a password');
  /** Open PDFs one after another; the last stays in view. `refused`: { name, why } of those the program could not hand over. All that did not open is named once, at the end. */
  async function onOpen(handles, refused = []) {
    const bad = [...refused];
    await app.started;                         // the drawing of the last time comes first, or it would land on top of these
    for (const handle of handles) {
      try { if ((await app.files.openHandle(handle)) === false) bad.push({ name: handle.name, why: why() }); }
      catch (e) { console.warn('not opened', e && e.name); bad.push({ name: handle.name, why: why(e) }); }
    }
    if (bad.length) app.ui.alert(bad.length === 1 ? 'That file would not open' : `${bad.length} files would not open`, `${bad.map(b => `${b.name} (${b.why})`).join(', ')}.`);
  }

  /** Put away what is being worked on, as opening another drawing does. False if it could not be kept. `staying`: the person may still go back, so a panel beside the drawing stays. */
  async function keepAll(staying = false) {
    if (app.editing) app.commitEdit();
    if (staying && document.activeElement) document.activeElement.blur();          // what is being typed in that panel counts all the same
    app.ui.closeSheet({ soft: staying });
    app.tools.cancelPending();
    await app.files.idle();
    await app.pins.kept();
    return (await app.saveNow()) !== false;
  }

  // ---- closing ----
  // The person closes the window while files lack the last markups of open drawings: that is asked once, for all of them. Only if the program says that it
  // can wait for the answer (`ask`, since 0.7.1): `asking` stops its clock. An older one gives the page eight seconds and then says that the last change could
  // not be saved, so it is answered at once, as ever. So is whoever cannot wait for a person: Windows shutting down, or a setup that brings an update.
  let latest = 0, asking = null;          // asking: { id, off } while the question is up or its answer is being carried out; off: nobody waits for it any more
  function callOff() { if (!asking) return; asking.off = true; asking = null; app.ui.closeSheet({ soft: true }); }

  /** Save, close without, or stay? True if the program may close. */
  async function question(q, list) {
    const n = list.length, names = list.slice(0, 8).map(t => (t.when ? `${t.name} (${t.when})` : t.name)), shown = `${names.join(', ')}${n > 8 ? ` and ${n - 8} more` : ''}`, was = app.doc ? app.doc.id : null;
    await app.whenFree();                      // a message under the veil of long work cannot be answered
    if (q.off) return false;
    document.getElementById('toast').hidden = true;          // it would lie over the answers
    const pick = await app.ui.choose('Save before closing?', n > 1 ? `These PDFs do not have the last markups yet: ${shown}. Redline keeps them either way.` : `${shown} does not have the last markups yet. Redline keeps them either way.`,
      [n > 1 ? 'Save all' : 'Save', 'Close without saving', 'Go back']);
    if (pick === 1) return true;
    if (pick !== 0 || q.off) return false;
    if (!(await app.tabs.save([...list].sort((a, b) => b.current - a.current).map(t => t.id), { back: false, go: () => !q.off }))) return false;          // the one in view first. One that is not saved says why
    app.prefs.lastDoc = was;                   // it is in view again at the next start, not the one that was saved last
    app.savePrefs();
    return true;
  }
  async function onClosing({ id, ask = false }) {
    latest = id;
    if (asking && ask) { asking.id = id; return say({ type: 'asking', id, working: !app.ui.boxOpen() }); }          // the cross once more: there is nothing to answer while a file is being written
    callOff();
    const kept = staying => keepAll(staying).catch(err => { console.error(err); return false; });
    const from = performance.now(), ok = await kept(ask), late = performance.now() - from > 7000;          // a large file was being saved: the program has asked by itself by now
    const list = ok && ask && !late ? await app.tabs.lacking() : [];
    if (id !== latest) return;                 // asked again in the meantime: that is answered
    if (!list.length) return say({ type: 'kept', id, ok: ok && (!ask || await kept()) });
    const q = asking = { id, off: false };
    say({ type: 'asking', id });
    const close = await question(q, list).catch(err => { console.error(err); return false; });
    if (q.off) return;
    asking = null;
    say(close ? { type: 'kept', id: q.id, ok: await kept() } : { type: 'stay', id: q.id });
  }

  // Finished files, by the address of what is in them: Windows asks where one goes, and it counts as handed over only once it is written.
  const out = new Map();
  /** Hand a finished file to Windows, which asks where to put it. `wrong`: said with the message that it is saved. `onNot`: it was called off, or could not be written.
   *  The box it was asked for from goes away once it is written; `stay`: that has more to give, or to say of it. */
  function save(file, onDone = null, wrong = '', onNot = null, stay = false) {
    const url = URL.createObjectURL(file), a = document.createElement('a');
    out.set(url, { onDone, onNot, wrong, from: stay ? null : sheet.firstElementChild });
    a.href = url; a.download = file.name;
    document.body.append(a); a.click(); a.remove();
  }
  function written({ uri, name, type }) {
    const x = out.get(uri), good = type === 'saved';
    if (x) { out.delete(uri); URL.revokeObjectURL(uri); }
    if (!good) return void (x && x.onNot && x.onNot());          // called off, or the program has said what went wrong: the choices are still open
    if (x && x.onDone) x.onDone();
    if (x && x.from && !sheet.hidden && sheet.firstElementChild === x.from) app.ui.closeSheet();
    app.ui.toast(`Saved to ${name}${x && x.wrong ? `. ${x.wrong}` : ''}`);
  }

  host.addEventListener('message', e => {
    const m = e.data || {};
    if (m.type === 'open') { callOff(); onOpen([...(e.additionalObjects || [])], m.refused); }          // files are to be opened: the window stays
    else if (m.type === 'closing') onClosing(m);
    else if (m.type === 'saved' || m.type === 'unsaved') written(m);
    else if (m.type === 'say') app.ui.toast(m.text);
  });

  // The title bar and the program's own small windows are light or dark as the app is, and the next start begins in that colour.
  const look = () => say({ type: 'theme', choice: app.theme.choice, dark: app.theme.dark, back: getComputedStyle(document.body).backgroundColor });
  app.on('theme', look);
  look();

  // The title bar and the taskbar say which drawing is open.
  app.on('state', () => { document.title = app.doc ? `${app.doc.name} - Redline` : 'Redline'; });

  app.desktop = {
    version: program.version, onOpen, save,
    note: 'Drawings you opened in Chrome or Edge are still there. To bring them over, make a backup there and restore it here.',
  };
  say({ type: 'ready', version: app.version });
}
