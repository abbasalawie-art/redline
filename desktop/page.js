// Runs in the page before the app does (put there by Window.cs; #VERSION# and #KIT# are filled in). It says that this is the program, tells the program how the start and
// the offline copy are getting on, lets the program ask for files, and stands in for js/desktop.js when the app comes from a copy older than that file.
(() => {
  if (window.top !== window || location.origin !== 'https://abbasalawie-art.github.io') return;
  const host = window.chrome.webview, say = m => host.postMessage(m);
  Object.defineProperty(window, 'redlineProgram', { value: Object.freeze({ version: '#VERSION#' }) });

  const sw = navigator.serviceWorker, offline = () => say({ type: 'offline' });
  if (sw) { if (sw.controller) offline(); sw.addEventListener('controllerchange', offline); }

  // A script that fails, or is not there, before the app is up: the program then does not wait as long as it does for a slow PC.
  const broken = e => { if (e.target === window || e.target.tagName === 'SCRIPT') say({ type: 'broken' }); };
  window.addEventListener('error', broken, true);

  // "Open", "Save as" and choosing a folder are windows of the program. The engine has its own, but their titles warn of "this site". What comes back is the same: handles of files.
  const asked = new Map();
  let calls = 0;
  host.addEventListener('message', e => {
    const m = e.data || {}, a = m.type === 'picked' && asked.get(m.id), files = [...(e.additionalObjects || [])];
    if (!a) return;
    asked.delete(m.id);
    if (files.length) a.yes(files); else a.no(m.failed ? new DOMException('Windows did not give the file', 'NotReadableError') : new DOMException('Called off', 'AbortError'));
  });
  const pick = (how, name, many) => new Promise((yes, no) => { asked.set(++calls, { yes, no }); say({ type: 'pick', id: calls, how, name, many }); });
  window.showOpenFilePicker = ({ multiple = false } = {}) => pick('open', '', multiple);
  window.showSaveFilePicker = async ({ suggestedName = '' } = {}) => (await pick('save', suggestedName, false))[0];
  window.showDirectoryPicker = async ({ mode = 'read' } = {}) => (await pick('folder', mode, false))[0];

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

  // The setup can bring a newer app than the one in the offline copy. With a connection the app sees to that by itself. If its address does not answer, the program
  // serves the files beside it at that address for as long as it takes to make the copy anew; the app then moves over to it as with any update.
  const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)), i = [0, 1, 2].find(k => x[k] !== y[k]); return i !== undefined && x[i] > y[i]; };
  async function catchUp(version) {
    const copy = sw && sw.controller && newer('#VERSION#', version) ? await sw.getRegistration() : null;
    if (copy) await copy.update().catch(() => say({ type: 'behind' }));
  }
  host.addEventListener('message', async e => {
    if (!e.data || e.data.type !== 'renew') return;
    // Looking for an update gets past the program; the first request for another address does not. What the new service worker itself asks for first
    // can get past it as well (see below): then that one is given up, and it is tried again.
    for (let i = 0; i < 4; i++) {
      const made = await sw.register('sw.js?#VERSION#').then(r => r.installing, () => null);
      if (made && await new Promise(r => { const see = () => { if (made.state !== 'installing') r(made.state !== 'redundant'); }; made.addEventListener('statechange', see); see(); })) return;
    }
    offline();                             // it did not work out: the files beside the program are put away again
  });

  // All parts of the app are put together in one go: once app.files is there, app.desktop is as well, if this app has it.
  const look = setInterval(() => {
    const app = window.redline;
    if (!app || !app.files || !app.files.openHandle || !app.ui || !app.ui.alert) return;
    clearInterval(look);
    window.removeEventListener('error', broken, true);
    catchUp(app.version);
    if ('desktop' in app) return;
    host.addEventListener('message', async e => {
      const m = e.data;
      if (m.type === 'open') {
        // The drawing of the last time is still being opened: it would land on top of these.
        for (let i = 0; i < 200 && !app.doc && document.getElementById('home').hidden; i++) await new Promise(r => setTimeout(r, 50));
        const no = m.refused.map(x => `${x.name} (${x.why})`);
        for (const f of [...(e.additionalObjects || [])]) try { await app.files.openHandle(f); } catch { no.push(f.name); }
        if (no.length) app.ui.alert('Not everything could be opened', `${no.join(', ')}.`);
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
