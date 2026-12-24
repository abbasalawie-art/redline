// The drawings that are open, side by side (#tabs). There is one so far, the drawing on the screen, and it cannot be put
// away: several at once, and a cross on each, come with the next step.
//   app.tabs.list: [{ id, name, dirty, current }]    show(id)    close(id)    closeOthers(id)    event 'tabs'
import { icon } from './icons.js';

export function initTabs(app) {
  const { h } = app.ui, tabs = document.getElementById('tabs'), dot = tabs.querySelector('.tab-dot');
  // The name itself (#doc-name) is put into the tab by layout.js.
  document.getElementById('tablist').after(h('button', { class: 'tb icon', id: 'btn-open', 'aria-label': 'Open a PDF', title: 'Open a PDF   Ctrl+O', html: icon('plus'), onclick: () => app.files.openPicker() }));
  let told = '[]';
  function paint() {
    dot.hidden = !(app.doc && app.doc.dirty);
    dot.title = 'Changes that are not in the file yet';
    const now = JSON.stringify(app.tabs.list);
    if (now !== told) { told = now; app.emit('tabs'); }
  }
  for (const what of ['state', 'doc', 'close']) app.on(what, paint);

  app.tabs = {
    get list() { return app.doc ? [{ id: app.doc.id, name: app.doc.name, dirty: !!app.doc.dirty, current: true }] : []; },
    show() {}, close() {}, closeOthers() {},
  };
}
