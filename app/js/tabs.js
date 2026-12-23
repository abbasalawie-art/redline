// The drawings that are open, side by side. Not built yet: there is one, the drawing on the screen, and it cannot be put away.
//   app.tabs.list: [{ id, name, dirty, current }]    show(id)    close(id)    closeOthers(id)    event 'tabs'
export function initTabs(app) {
  app.tabs = {
    get list() { return app.doc ? [{ id: app.doc.id, name: app.doc.name, dirty: !!app.doc.dirty, current: true }] : []; },
    show() {}, close() {}, closeOthers() {},
  };
}
