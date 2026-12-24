// The start page: the PDFs kept on this device.
import { icon } from './icons.js';
import * as store from './store.js';

function ago(ts) {
  const days = Math.floor((Date.now() - ts) / 864e5);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function initHome(app) {
  const { h, closePop } = app.ui, home = document.getElementById('home');

  /** The drawings kept on this device, the newest first; null if there are none. `again` runs after one has been removed, `here` for a tap on the open one. */
  async function drawings(again, here = id => app.openStored(id)) {
    let docs = [];
    try { docs = await store.listDocs(); } catch { /* storage unavailable */ }
    const list = h('div', { class: 'doc-list' });
    for (const d of docs) {
      const n = (d.markups || []).length;
      list.append(h('div', { class: 'doc', 'aria-current': app.doc && app.doc.id === d.id ? 'true' : null },
        h('button', { class: 'doc-open', title: d.name, onclick: () => (app.doc && app.doc.id === d.id ? here(d.id) : app.openStored(d.id)) },
          h('span', { class: 'doc-name' }, d.name),
          h('span', { class: 'doc-meta' }, `${d.pageCount || '?'} ${d.pageCount === 1 ? 'page' : 'pages'} · ${n} ${n === 1 ? 'markup' : 'markups'} · ${ago(d.updated)}`)),
        h('button', {
          class: 'doc-del', 'aria-label': `Remove ${d.name}`, html: icon('trash', 22),
          onclick: async () => {
            if (!window.confirm(`Remove "${d.name}" and its markups from this device?`)) return;
            await app.removeStored(d.id);
            again();
          },
        })));
    }
    return docs.length ? list : null;
  }
  const NONE = 'Nothing here yet. PDFs you open are kept on this device with their markups, so they are ready when there is no signal.';

  async function showHome(show) {
    if (show) closePop();
    home.hidden = !show;
    app.ui.guard();
    if (!show) return;
    const list = await drawings(() => showHome(true));
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    home.textContent = '';
    home.append(h('div', { class: 'home-inner home' },
      h('div', { class: 'home-head' },
        h('img', { src: 'icons/icon-192.png', alt: '' }),
        h('h1', {}, 'Redline'),
        app.doc ? h('button', { class: 'tb icon', 'aria-label': 'Back to drawing', html: icon('close'), onclick: () => showHome(false) }) : null),
      h('button', { class: 'big', html: `${icon('plus')}<span>Open a PDF</span>`, onclick: () => app.files.openPicker() }),
      h('h2', {}, 'On this device'),
      list || h('div', { class: 'empty' }, NONE),
      !list && app.desktop ? h('div', { class: 'empty' }, app.desktop.note) : null,
      h('button', { class: 'home-link', onclick: () => app.backup.open() }, 'Back up or restore everything on this device'),
      ios && !standalone ? h('div', { class: 'note', html: '<b>Install it:</b> tap the Share button in Safari, then <b>Add to Home Screen</b>. Redline then opens full screen and works offline.' }) : null));
    app.ui.guard();                            // what had the cursor may have gone with the old list
  }

  // ---- the same beside the drawing ----
  let files = null, reading = 0;
  async function filesPanel() {
    // On a phone there is no room beside anything, and with no drawing there is nothing to stand beside: the start page.
    if (app.look.phone || !app.doc) return showHome(true);
    if (app.editing) app.commitEdit();
    // Up at once, and filled when the list has been read: whatever is asked for meanwhile stays in front. Up already, it keeps
    // the old list until the new one is there.
    const mine = ++reading, body = files || (files = h('div', { class: 'files-panel' }));
    if (!body.isConnected) body.textContent = '';
    app.ui.openSheet('Files', body, { panel: 'files' });
    await app.saveNow();                       // the list tells how many markups there are now
    const list = await drawings(filesPanel, () => {});
    if (mine !== reading) return;
    body.replaceChildren(
      h('button', { class: 'btn primary', html: `${icon('plus')}<span>Open a PDF</span>`, onclick: () => app.files.openPicker() }),
      list || h('p', { class: 'muted' }, NONE),
      h('button', { class: 'home-link', onclick: () => app.backup.open() }, 'Back up or restore'));
  }

  app.ui.showHome = showHome;
  app.ui.registerPanel('files', { title: 'Files', icon: 'files', open: filesPanel });
}
