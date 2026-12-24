// Light or dark: the same as the device, or what the person chose. The choice is one setting of this device
// (prefs.theme: 'auto', 'light' or 'dark'); a backup from another one does not change it. All colours hang on
// data-theme of <html>; no style asks the device itself. The sheet has a switch of its own (dark.js); what is exported is white paper always.
//   app.theme.choice    app.theme.dark    choose('auto' | 'light' | 'dark')    flip()    event 'theme'
const CHOICES = [['auto', 'Same as this device'], ['light', 'Light'], ['dark', 'Dark']];
const BAR = { light: '#dfe6e3', dark: '#141b19' };          // --bar-2, for the edge of the window; the same as in theme-early.js

export function initTheme(app) {
  const { h } = app.ui, root = document.documentElement, edge = document.querySelector('meta[name="theme-color"]');
  const device = window.matchMedia('(prefers-color-scheme: dark)');
  const choice = () => (CHOICES.some(([id]) => id === app.prefs.theme) ? app.prefs.theme : 'auto');
  const dark = () => choice() === 'dark' || (choice() === 'auto' && device.matches);

  function paint() {
    const theme = dark() ? 'dark' : 'light', changed = root.dataset.theme !== theme;
    root.dataset.theme = theme;
    edge.content = BAR[theme];
    return changed;
  }
  function choose(id) {
    const was = choice();
    app.prefs.theme = CHOICES.some(([c]) => c === id) ? id : 'auto';
    app.savePrefs();
    if (paint() || was !== choice()) app.emit('theme');
  }
  device.addEventListener('change', () => { if (paint()) app.emit('theme'); });
  paint();

  app.theme = {
    get choice() { return choice(); },
    get dark() { return dark(); },
    choose,
    /** To the other one of light and dark, whatever it was that made it so. */
    flip: () => choose(dark() ? 'light' : 'dark'),
  };

  app.ui.addSetting({ order: 5, build() {
    const seg = h('div', { class: 'seg wide', id: 'set-theme', role: 'group', 'aria-label': 'Appearance' });
    const show = () => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.choice === choice())); };
    seg.append(...CHOICES.map(([id, name]) => h('button', { 'data-choice': id, onclick: () => { choose(id); show(); } }, name)));
    show();
    return h('div', { class: 'field' }, h('label', {}, 'Appearance'), seg, h('small', {}, 'The app around the drawing. The sheet has its own switch.'));
  } });
  app.ui.addMore('files', {
    order: 35, icon: 'dark', title: 'Dark mode', text: () => `${dark() ? 'On' : 'Off'}${choice() === 'auto' ? ', the same as this device' : ''}. The sheet has its own switch, Dark drawing.`,
    onclick: () => { app.ui.closeSheet({ soft: true }); app.theme.flip(); }, toggle: true, checked: dark,
    menu: 'view', part: 4, menuOrder: 10, onmenu: () => app.theme.flip(),
  });
}
