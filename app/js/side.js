// The strip at the left (#side): a button for each panel, one to show and hide the overlay if there is such a thing, the settings at the bottom. The
// panels say themselves what they are called and what their picture is (app.ui.registerPanel).
import { icon } from './icons.js';

const KEYS = { sheets: 'Alt+T', symbols: 'Alt+X', find: 'Ctrl+F' };

export function initSide(app) {
  const { h } = app.ui, side = document.getElementById('side'), files = document.getElementById('btn-files');
  const button = (attrs, pic, short, label, key) => h('button', { class: 'pan', 'aria-label': label, title: `${label}${key ? `   ${key}` : ''}`, html: `${icon(pic)}<span>${short}</span>`, ...attrs });

  const panels = app.ui.panels.map(p => button({ 'data-panel': p.name, 'aria-pressed': 'false', onclick: () => app.ui.togglePanel(p.name) }, p.icon, p.short, p.title, KEYS[p.name]));
  const overlay = button({ 'aria-pressed': 'false', onclick: () => app.overlay.toggleAll() }, 'overlay', 'Overlay', 'Overlay');
  side.append(...panels, ...(app.overlay.missing ? [] : [h('i', { class: 'sep' }), overlay]), button({ class: 'pan end', onclick: () => app.ui.settingsSheet() }, 'settings', 'Settings', 'Settings', 'Ctrl+K'));

  // On the iPad #btn-files stands first in the strip and is the button for the drawings on this device; on the PC it opens a file.
  function paint() {
    const { pad } = app.look, now = app.ui.panel, name = pad ? 'Files' : 'Open';
    files.setAttribute('aria-label', name);
    files.title = pad ? '' : 'Open a PDF   Ctrl+O';
    if (pad) { files.dataset.panel = 'files'; files.setAttribute('aria-pressed', String(now === 'files')); } else { delete files.dataset.panel; files.removeAttribute('aria-pressed'); }
    for (const b of panels) b.setAttribute('aria-pressed', String(b.dataset.panel === now));
    overlay.setAttribute('aria-pressed', String(!!app.overlay.on));
  }
  app.on('panel', paint);
  app.on('look', paint);
  app.on('overlay', paint);
  paint();
}
