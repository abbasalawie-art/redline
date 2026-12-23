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

  async function showHome(show) {
    home.hidden = !show;
    if (!show) return;
    closePop();
    let docs = [];
    try { docs = await store.listDocs(); } catch { /* storage unavailable */ }
    const list = h('div', { class: 'doc-list' });
    for (const d of docs) {
      const n = (d.markups || []).length;
      list.append(h('div', { class: 'doc' },
        h('button', { class: 'doc-open', onclick: () => app.openStored(d.id) },
          h('span', { class: 'doc-name' }, d.name),
          h('span', { class: 'doc-meta' }, `${d.pageCount || '?'} ${d.pageCount === 1 ? 'page' : 'pages'} · ${n} ${n === 1 ? 'markup' : 'markups'} · ${ago(d.updated)}`)),
        h('button', {
          class: 'doc-del', 'aria-label': `Remove ${d.name}`, html: icon('trash', 22),
          onclick: async () => {
            if (!window.confirm(`Remove "${d.name}" and its markups from this device?`)) return;
            await app.removeStored(d.id);
            showHome(true);
          },
        })));
    }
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
      docs.length ? list : h('div', { class: 'empty' }, 'Nothing here yet. PDFs you open are kept on this device with their markups, so they are ready when there is no signal.'),
      h('button', { class: 'home-link', onclick: () => app.backup.open() }, 'Back up or restore everything on this device'),
      ios && !standalone ? h('div', { class: 'note', html: '<b>Install it:</b> tap the Share button in Safari, then <b>Add to Home Screen</b>. Redline then opens full screen and works offline.' }) : null));
  }

  app.ui.showHome = showHome;
}
