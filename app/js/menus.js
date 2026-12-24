// What stands in the menus: the line of menus on the PC (#menus), and the rows for a markup, for several, for the sheet. The
// entries of app.ui.moreEntries() say which menu they belong to. For now the line shows those and the few that have no entry,
// and a markup has only its two commonest rows: the next step fills them.
import { icon } from './icons.js';

const MARK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect width="24" height="24" rx="4" fill="#d3141f"/><path d="M5 18.500L18.500 5.500" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/><path d="M5 13v5.500h5.500" stroke="#fff" stroke-width="2.600" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MENUS = [['file', 'File'], ['edit', 'Edit'], ['view', 'View'], ['document', 'Document'], ['markup', 'Markup'], ['measure', 'Measure'], ['help', 'Help']];

export function initMenus(app) {
  const { h } = app.ui, line = document.getElementById('menus');

  // What has no line in More: [menu, part, place in it, row]. The keys are those of keys.js.
  // The line stands above the start page too. What cannot be seen under it is not to be changed from here.
  const none = () => !app.doc || !document.getElementById('home').hidden, nor = f => () => none() || !f();
  const panel = (name, title, icon, key) => ({ title, icon, key, onclick: () => app.ui.togglePanel(name), checked: () => app.ui.panel === name, off: none });
  const OWN = [
    ['file', 1, 10, { title: 'Open', icon: 'files', key: 'Ctrl+O', onclick: () => app.files.openPicker() }],
    ['file', 1, 20, { title: 'Files on this device', onclick: () => app.ui.showHome(true) }],
    ['file', 2, 10, { title: 'Save', icon: 'save', key: 'Ctrl+S', onclick: () => app.files.save(), off: none }],
    ['file', 2, 20, { title: 'Export', icon: 'share', key: 'Ctrl+E', onclick: () => app.ui.exportSheet(), off: none }],
    ['edit', 1, 10, { title: 'Undo', icon: 'undo', key: 'Ctrl+Z', onclick: () => app.undo(), off: nor(() => app.undoStack.length) }],
    ['edit', 1, 20, { title: 'Redo', icon: 'redo', key: 'Ctrl+Y', onclick: () => app.redo(), off: nor(() => app.redoStack.length) }],
    ['edit', 2, 10, { title: 'Copy', icon: 'copy', key: 'Ctrl+C', onclick: () => app.copySelected(), off: nor(() => app.picked().length) }],
    ['edit', 2, 20, { title: 'Paste', key: 'Ctrl+V', onclick: () => app.paste(false), off: nor(() => app.canPaste) }],
    ['edit', 2, 30, { title: 'Delete', icon: 'trash', key: 'Delete', onclick: () => app.deleteSelected(), off: nor(() => app.picked().length) }],
    ['edit', 3, 10, { title: 'Select everything on the page', key: 'Ctrl+A', onclick: () => app.selectAll(), off: none }],
    ['view', 1, 10, { title: 'Fit page', icon: 'fit', key: 'Ctrl+9', onclick: () => app.viewer.fit(), off: none }],
    ['view', 1, 20, { title: 'Fit width', key: 'Ctrl+0', onclick: () => app.viewer.fitWidth(), off: none }],
    ['view', 1, 30, { title: 'Actual size', key: 'Ctrl+8', onclick: () => app.viewer.actualSize(), off: none }],
    ['view', 2, 20, panel('sheets', 'Sheets', 'pages', 'Alt+T')], ['view', 2, 40, panel('symbols', 'Symbols', 'kit', 'Alt+X')], ['view', 2, 50, panel('props', 'Properties', 'props')], ['view', 2, 60, panel('measure', 'Measurements', 'scale')],
    ['document', 1, 10, { title: 'Turn, add, move and take out pages', icon: 'pages', onclick: () => app.ui.pagesSheet(), off: none }],
    ['measure', 1, 10, { title: 'Length', icon: 'dim', key: 'Alt+Shift+L', onclick: () => app.setTool('dim'), off: none }],
    ['measure', 1, 20, { title: 'Run', icon: 'path', key: 'Alt+Shift+Q', onclick: () => app.setTool('path'), off: none }],
    ['measure', 1, 30, { title: 'Area', icon: 'area', key: 'Alt+Shift+A', onclick: () => app.setTool('area'), off: none }],
    ['measure', 1, 40, { title: 'Count', icon: 'tag', key: 'Alt+Shift+C', onclick: () => app.setTool('count'), off: none }],
  ].map(([menu, part, at, row]) => ({ menu, part, at, row }));

  const value = v => (typeof v === 'function' ? v() : v);
  function rows(menu) {
    const theirs = app.ui.moreEntries().filter(e => e.menu === menu).map(e => ({
      part: e.part ?? 9, at: e.menuOrder ?? 50,
      row: { title: value(e.menuTitle || e.title), icon: e.icon, key: e.key, onclick: e.onmenu || e.onclick, checked: e.checked, sub: e.sub, off: () => (e.group !== 'files' && none()) || !!(e.when && !e.when()) },
    }));
    const all = [...OWN.filter(o => o.menu === menu), ...theirs].sort((a, b) => a.part - b.part || a.at - b.at), out = [];
    for (const [i, { part, row }] of all.entries()) { if (i && part !== all[i - 1].part) out.push('-'); out.push(row); }
    return out;
  }
  line.append(h('span', { class: 'mark', html: MARK }),
    ...MENUS.map(([id, name]) => h('button', { role: 'menuitem', 'aria-haspopup': 'menu', onclick: e => app.menu.open(rows(id), e.currentTarget) }, name)),
    h('button', { id: 'find-top', 'aria-label': 'Find in this drawing', html: `${icon('search')}<span>Find in this drawing</span><kbd>Ctrl+F</kbd>`, onclick: () => app.search.open() }));

  /** The rows for what is picked. */
  app.menu.markupRows = () => (app.picked().length ? [
    { title: 'Copy', icon: 'copy', key: 'Ctrl+C', onclick: () => app.copySelected() },
    { title: 'Delete', icon: 'trash', key: 'Delete', onclick: () => app.deleteSelected() },
  ] : []);
}
