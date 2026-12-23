// What stands in the menus: the line of menus on the PC, and the rows for a markup, for several, for the sheet. The entries of
// app.ui.moreEntries() say which menu they belong to. For now only the two rows every markup has.
export function initMenus(app) {
  /** The rows for what is picked. */
  app.menu.markupRows = () => (app.picked().length ? [
    { title: 'Copy', icon: 'copy', key: 'Ctrl+C', onclick: () => app.copySelected() },
    { title: 'Delete', icon: 'trash', key: 'Delete', onclick: () => app.deleteSelected() },
  ] : []);
}
