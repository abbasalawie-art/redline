// Runs in the page before the app does (put there by Window.cs; #VERSION# and #KIT# are filled in). It says that this is the program, tells the program when the
// offline copy has been made, and stands in for js/desktop.js when the app comes from a copy older than that file.
(() => {
  if (window.top !== window || location.origin !== 'https://abbasalawie-art.github.io') return;
  const host = window.chrome.webview, say = m => host.postMessage(m);
  Object.defineProperty(window, 'redlineProgram', { value: Object.freeze({ version: '#VERSION#' }) });

  const sw = navigator.serviceWorker;
  if (sw) { if (sw.controller) say({ type: 'offline' }); else sw.addEventListener('controllerchange', () => say({ type: 'offline' }), { once: true }); }

  // A set of symbols lies beside the program. The very first thing a service worker asks for after a start gets past the program and goes to the address,
  // which has no such set, or to nowhere: then ask again.
  if ('#KIT#' === 'yes') {
    const ask = window.fetch;
    window.fetch = async (what, how) => {
      const kit = /\/kits\/built-in\.redlinekit$/.test(new URL((what && what.url) || what, location.href).pathname);
      for (let i = 0; ; i++) {
        const last = !kit || i > 20, got = await ask.call(window, what, how).catch(e => { if (last) throw e; return null; });
        if (last || (got && got.ok)) return got;
        await new Promise(r => setTimeout(r, 100));
      }
    };
  }

  // All parts of the app are put together in one go: once app.files is there, app.desktop is as well, if this app has it.
  const look = setInterval(() => {
    const app = window.redline;
    if (!app || !app.files || !app.files.openHandle || !app.ui || !app.ui.alert) return;
    clearInterval(look);
    if ('desktop' in app) return;
    host.addEventListener('message', async e => {
      const m = e.data;
      if (m.type === 'open') {
        // The drawing of the last time is still being opened: it would land on top of these.
        for (let i = 0; i < 200 && !app.doc && document.getElementById('home').hidden; i++) await new Promise(r => setTimeout(r, 50));
        for (const f of [...(e.additionalObjects || [])]) try { await app.files.openHandle(f); } catch { m.refused.push(f.name); }
        if (m.refused.length) app.ui.alert('Not everything could be opened', `${m.refused.join(', ')}.`);
      } else if (m.type === 'closing') {
        let ok = true;
        try {
          if (app.editing) app.commitEdit();
          app.ui.closeSheet();
          if (app.pins && app.pins.kept) await app.pins.kept();
          ok = (await app.saveNow()) !== false;
        } catch { ok = false; }
        say({ type: 'kept', id: m.id, ok });
      } else if (m.type === 'saved') app.ui.toast(`Saved to ${m.name}`);
      else if (m.type === 'say') app.ui.toast(m.text);
    });
    // `answers` in js/files.js: a link kept to a file under AppData never answers, and with it in place nothing of the drawing is stored any more.
    const link = () => {
      const d = app.doc, h = d && d.handle;
      if (h) Promise.race([h.queryPermission().then(() => true, () => true), new Promise(r => setTimeout(r, 1500, false))]).then(ok => { if (!ok && d.handle === h) d.handle = null; });
    };
    app.on('doc', link); link();
    say({ type: 'ready', version: app.version, older: true });
  }, 60);
})();
