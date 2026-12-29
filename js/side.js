// The strip at the left (#side): a button for each panel, one to show and hide the overlay if there is such a thing, the settings at the bottom. The
// panels say themselves what they are called and what their picture is (app.ui.registerPanel). Where the window is too low for all, those between
// Files and the overlay scroll; Files, Overlay and Settings stay where they are.
import { icon } from './icons.js';

const KEYS = { sheets: 'Alt+T', symbols: 'Alt+X', find: 'Ctrl+F' }, FIRST = 'files';

export function initSide(app) {
  const { h } = app.ui, side = document.getElementById('side'), files = document.getElementById('btn-files');
  const button = (attrs, pic, short, label, key) => h('button', { class: 'pan', 'aria-label': label, title: `${label}${key ? `   ${key}` : ''}`, html: `${icon(pic)}<span>${short}</span>`, ...attrs });

  const overlay = button({ 'aria-pressed': 'false', onclick: () => app.overlay.toggleAll() }, 'overlay', 'Overlay', 'Overlay');
  const middle = h('div', { class: 'pans' }), below = [...(app.overlay.missing ? [] : [h('i', { class: 'sep' }), overlay]), button({ class: 'pan end', onclick: () => app.ui.settingsSheet() }, 'settings', 'Settings', 'Settings', 'Ctrl+K')];
  side.append(middle, ...below);

  // A panel comes in when its part of the program says that it is there.
  const made = new Map();
  let panels = [], drawn = '';
  function build() {
    const list = app.ui.panels, want = list.map(p => p.name).join();
    if (want === drawn) return;
    drawn = want;
    panels = list.map(p => { if (!made.has(p.name)) made.set(p.name, button({ 'data-panel': p.name, 'aria-pressed': 'false', onclick: () => app.ui.togglePanel(p.name) }, p.icon, p.short, p.title, KEYS[p.name])); return made.get(p.name); });
    middle.replaceChildren(...panels.filter(b => b.dataset.panel !== FIRST));
    middle.before(...panels.filter(b => b.dataset.panel === FIRST));
    side.style.setProperty('--n', panels.length + below.filter(b => b.matches('.pan')).length);          // how many share the height (side.css)
    more();
  }
  /** Where there is more of them than can be seen, the edge fades. */
  function more() {
    const rest = middle.scrollHeight - middle.clientHeight - middle.scrollTop;
    middle.classList.toggle('up', middle.scrollTop > 1);
    middle.classList.toggle('down', rest > 1);
  }
  middle.addEventListener('scroll', more, { passive: true });
  new ResizeObserver(more).observe(middle);

  // On the iPad #btn-files stands first in the strip and is the button for the drawings on this device; on the PC it opens a file.
  function paint() {
    build();
    const { pad } = app.look, now = app.ui.panel, name = pad ? 'Files' : 'Open';
    files.setAttribute('aria-label', name);
    files.title = pad ? '' : 'Open a PDF   Ctrl+O';
    if (pad) { files.dataset.panel = 'files'; files.setAttribute('aria-pressed', String(now === 'files')); } else { delete files.dataset.panel; files.removeAttribute('aria-pressed'); }
    for (const b of panels) b.setAttribute('aria-pressed', String(b.dataset.panel === now));
    overlay.setAttribute('aria-pressed', String(!!app.overlay.on));
  }
  // The button of a panel that a key or a menu has opened may be out of sight.
  app.on('panel', now => { paint(); const b = now && panels.find(x => x.dataset.panel === now); if (b && middle.contains(b)) b.scrollIntoView({ block: 'nearest' }); });
  app.on('state', paint);
  app.on('look', paint);
  app.on('overlay', paint);
  paint();
}
