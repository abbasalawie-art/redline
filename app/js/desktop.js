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

  /** Put away what is being worked on, as opening another drawing does. False if it could not be kept. */
  async function keepAll() {
    if (app.editing) app.commitEdit();
    app.ui.closeSheet();
    app.tools.cancelPending();
    await app.files.idle();
    await app.pins.kept();
    return (await app.saveNow()) !== false;
  }

  // Finished files, by the address of what is in them: Windows asks where one goes, and it counts as handed over only once it is written.
  const out = new Map();
  /** Hand a finished file to Windows, which asks where to put it. */
  function save(file, onDone = null) {
    const url = URL.createObjectURL(file), a = document.createElement('a');
    out.set(url, { onDone, from: sheet.firstElementChild });
    a.href = url; a.download = file.name;
    document.body.append(a); a.click(); a.remove();
  }
  function written({ uri, name, type }) {
    const x = out.get(uri), good = type === 'saved';
    if (x) { out.delete(uri); URL.revokeObjectURL(uri); }
    if (!good) return;                         // called off, or the program has said what went wrong: the choices are still open
    if (x && x.onDone) x.onDone();
    if (x && !sheet.hidden && sheet.firstElementChild === x.from) app.ui.closeSheet();
    app.ui.toast(`Saved to ${name}`);
  }

  host.addEventListener('message', async e => {
    const m = e.data || {};
    if (m.type === 'open') onOpen([...(e.additionalObjects || [])], m.refused);
    else if (m.type === 'closing') say({ type: 'kept', id: m.id, ok: await keepAll().catch(err => { console.error(err); return false; }) });
    else if (m.type === 'saved' || m.type === 'unsaved') written(m);
    else if (m.type === 'say') app.ui.toast(m.text);
  });

  // The title bar and the program's own small windows are light or dark as the app is, and the next start begins in that colour.
  const device = window.matchMedia('(prefers-color-scheme: dark)');
  const look = () => say({ type: 'theme', choice: app.theme ? app.theme.choice : 'auto', dark: app.theme ? app.theme.dark : device.matches, back: getComputedStyle(document.body).backgroundColor });
  if (app.theme) app.on('theme', look);
  device.addEventListener('change', look);
  look();

  // The title bar and the taskbar say which drawing is open. Whatever changes that, or its name, is followed by a refresh.
  const refresh = app.ui.refresh;
  app.ui.refresh = () => { refresh(); document.title = app.doc ? `${app.doc.name} - Redline` : 'Redline'; };

  app.desktop = {
    version: program.version, onOpen, save,
    note: 'Drawings you opened in Chrome or Edge are still there. To bring them over, make a backup there and restore it here.',
  };
  say({ type: 'ready', version: app.version });
}
