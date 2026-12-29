// The start page: the PDFs kept on this device.
import { icon } from './icons.js';
import * as store from './store.js';
import { DOT, intoOf, isDirty } from './tabs.js';
import { count, onceAFrame, unlessPressed } from './panel-parts.js';
import { ago } from './days.js';
import { draftsOf, notSent } from './drafts.js';

const sizeOf = n => (n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);
const marked = markups => (markups || []).filter(m => m.type !== 'legend').length;

export function initHome(app) {
  const { h, closePop } = app.ui, home = document.getElementById('home');

  /**
   * The drawings kept on this device, the newest first, as two lists: the ones that are open, and the others. Either is null if
   * there are none. `again` runs after one has been removed, `here` for a tap on the one that is in view.
   */
  async function drawings(again, here) {
    let docs = [];
    try { docs = await store.listDocs(); } catch { /* storage unavailable */ }
    const tabs = new Map(app.tabs.list.map(t => [t.id, t]));
    const row = d => {
      const tab = tabs.get(d.id), inView = !!app.doc && app.doc.id === d.id, n = marked(inView ? app.markups : d.markups), dot = isDirty(inView ? app.doc : tab || d) ? DOT[tab ? tab.into : intoOf(d)][0] : null;
      return h('div', { class: 'doc', 'data-doc': d.id, 'aria-current': inView ? 'true' : null },
        h('button', { class: 'doc-open', title: d.name, onclick: () => (inView ? here(d.id) : tab ? app.tabs.show(d.id) : app.openStored(d.id)) },
          h('span', { class: 'doc-name' }, dot ? h('i', { class: 'tab-dot doc-dot', role: 'img', 'aria-label': dot, title: dot }) : null, d.name),
          h('span', { class: 'doc-meta' }, h('span', {}, d.pageCount ? count(d.pageCount, 'page') : 'Not opened yet'), h('span', { class: 'doc-marks' }, count(n, 'markup')),
            d.srcSize ? h('span', {}, sizeOf(d.srcSize)) : null, tab && tab.when ? h('span', { class: 'doc-when' }, tab.when) : null, h('span', {}, ago(d.updated)))),
        // Without a row of tabs this is where one is closed. The list stays, whatever comes into view behind it.
        tab && app.look.phone ? h('button', { class: 'tb icon doc-shut', style: 'align-self: center; color: var(--ink-2)', 'aria-label': `Close ${d.name}`, title: 'Close   (it stays on this device)', html: icon('close'), onclick: async () => { await app.tabs.close(d.id); again(); } }) : null,
        h('button', {
          class: 'doc-del', 'aria-label': `Remove ${d.name}`, title: 'Remove from this device', html: icon('trash', 22),
          onclick: async () => {
            const words = draftsOf(inView ? { drafts: app.doc.drafts, markups: app.markups } : d).length;
            if (!window.confirm(`Remove "${d.name}" and its markups from this device?${words ? ` ${notSent(words)} ${words === 1 ? 'goes' : 'go'} with it.` : ''}`)) return;
            if (inView) await app.tabs.close(d.id, { quiet: true });          // the one beside it comes into view; that it stays under Files is not said of one that goes for good
            await app.removeStored(d.id);
            again();
          },
        }));
    };
    const list = some => (some.length ? h('div', { class: 'doc-list' }, some.map(row)) : null);
    // In the order of the tabs, not of the last change: a list that is worked from must not jump about.
    return { open: list([...tabs.keys()].map(id => docs.find(d => d.id === id)).filter(Boolean)), rest: list(docs.filter(d => !tabs.has(d.id))) };
  }
  const NONE = 'Nothing here yet. PDFs you open are kept on this device with their markups, so they are ready when there is no signal.';

  let filling = 0;
  async function showHome(show) {
    const mine = ++filling, stayed = show && !home.hidden ? home.scrollTop : 0;
    if (show) closePop();
    home.hidden = !show;
    app.ui.guard();
    if (!show) return;
    const list = await drawings(() => showHome(true), () => showHome(false)), none = !list.open && !list.rest;
    if (mine !== filling) return;              // asked for again, or left, while the list was read
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    home.textContent = '';
    home.append(h('div', { class: 'home-inner home' },
      h('div', { class: 'home-head' },
        h('img', { src: 'icons/icon-192.png', alt: '' }),
        h('h1', {}, 'Redline'),
        app.doc ? h('button', { class: 'tb icon', 'aria-label': 'Back to drawing', html: icon('close'), onclick: () => showHome(false) }) : null),
      h('button', { class: 'big', html: `${icon('plus')}<span>Open a PDF</span>`, onclick: () => app.files.openPicker() }),
      list.open ? h('h2', {}, 'Open now') : null, list.open,
      list.rest || none ? h('h2', {}, 'On this device') : null, list.rest,
      none ? h('div', { class: 'empty' }, NONE) : null,
      none && app.desktop ? h('div', { class: 'empty' }, app.desktop.note) : null,
      h('button', { class: 'home-link', onclick: () => app.backup.open() }, 'Back up or restore everything on this device'),
      app.setcheck.ready ? h('button', { class: 'home-link', onclick: () => app.setcheck.open() }, 'Check a drawing set') : null,
      ios && !standalone ? h('div', { class: 'note', html: '<b>Install it:</b> tap the Share button in Safari, then <b>Add to Home Screen</b>. Redline then opens full screen and works offline.' }) : null));
    home.scrollTop = stayed;
    app.ui.guard();                            // what had the cursor may have gone with the old list
  }

  // ---- the same beside the drawing ----
  const files = h('div', { class: 'files-panel' });
  let reading = 0, attached = false;
  /** Right-click or hold on a drawing: beside the one in view it can only be put if it is another one. */
  function rowsOf(e) {
    const row = e.target.closest('.doc'), id = row && row.dataset.doc;
    if (!id || !app.split.ready || app.look.phone || !app.doc || id === app.doc.id) return null;
    return [{ title: 'Open on the other side', icon: 'split', onclick: () => app.split.beside({ id }) }];
  }
  async function filesPanel() {
    // On a phone there is no room beside anything, and with no drawing there is nothing to stand beside: the start page.
    if (app.look.phone || !app.doc) return showHome(true);
    if (app.editing) app.commitEdit();
    // Up at once, and filled when the list has been read: whatever is asked for meanwhile stays in front. Up already, it keeps
    // the old list until the new one is there.
    if (!files.isConnected) files.textContent = '';
    if (!attached) { attached = true; app.menu.attach(files, rowsOf); }          // the menu comes to be after this panel
    app.ui.openSheet('Files', files, { panel: 'files' });
    await app.saveNow();                       // the list tells when it was worked on last
    await fill();
  }
  async function fill() {
    const mine = ++reading, list = await drawings(fill, () => {});
    if (mine !== reading || !app.doc) return;
    unlessPressed([files], () => app.ui.redraw(files, () => files.replaceChildren(...[
      h('button', { class: 'btn', html: `${icon('plus', 18)}<span>Open a PDF</span>`, onclick: () => app.files.openPicker() }),
      list.open ? h('h3', {}, 'Open now') : null, list.open,
      list.rest ? h('h3', {}, 'On this device') : null, list.rest,
      list.open || list.rest ? null : h('p', { class: 'muted' }, NONE),
      h('button', { class: 'home-link', onclick: () => app.backup.open() }, 'Back up or restore')].filter(Boolean))));
  }
  // The list is read again only when a drawing is opened or put away; what is done to the one in view is told in its own row.
  const showing = () => app.ui.panel === 'files' && files.isConnected && !!app.doc;
  app.on('tabs', onceAFrame(() => { if (!home.hidden) showHome(true); else if (showing()) fill(); }));
  app.on('change', onceAFrame(() => {
    const e = showing() && files.querySelector('.doc[aria-current="true"] .doc-marks');
    if (e) e.textContent = count(marked(app.markups), 'markup');
  }));

  app.ui.showHome = showHome;
  app.ui.registerPanel('files', { title: 'Files', icon: 'files', open: filesPanel });
}
