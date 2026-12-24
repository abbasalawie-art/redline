// The bar along the bottom (#status): the sheet, the zoom, the prompt, the scale of the sheet, the markups. The buttons that
// change their place with the look stand in its slots (layout.js); the rest is drawn here. The words of the prompt come from
// app.ui.hint(). Still to come: the snaps, where the cursor is, the size of the paper.
import { icon } from './icons.js';
import { TOOL_NAME } from './tooldefs.js';

export function initStatus(app) {
  const { h } = app.ui, status = document.getElementById('status');
  const slot = name => status.querySelector(`[data-slot="${name}"]`);
  const zoom = f => () => { const r = app.el.stage.getBoundingClientRect(); app.viewer.zoomAt(f, r.width / 2, r.height / 2); };
  const step = (id, pic, label, key, f) => h('button', { class: `tb icon ${id}`, 'aria-label': label, title: `${label}   ${key}`, html: icon(pic), onclick: zoom(f) });

  const figure = h('button', { class: 'st-zoom', 'aria-label': 'Actual size', title: 'Actual size   Ctrl+8', onclick: () => app.viewer.actualSize() });
  const tool = h('b'), ratio = h('span');
  const scale = h('button', { 'aria-label': 'Drawing scale', title: 'Drawing scale', onclick: () => app.ui.togglePanel('measure') }, h('span', { class: 'q' }, 'Scale'), ratio);
  status.replaceChildren(
    h('div', { class: 'st st-sheet' }, slot('status-sheet')),
    h('div', { class: 'st' }, step('st-out', 'minus', 'Zoom out', '-', 0.8), figure, step('st-in', 'plus', 'Zoom in', '+', 1.25), slot('status-fit')),
    h('div', { class: 'st st-say' }, tool, slot('status-prompt')),
    h('div', { class: 'st st-scale' }, scale),
    h('div', { class: 'st st-list' }, slot('status-markups')));

  const say = (e, text) => { if (e.textContent !== text) e.textContent = text; };
  /** 100% is the true size on the screen, as in "Actual size". */
  function paintZoom() { if (app.doc) say(figure, `${Math.round(app.viewer.view.scale * 72 / 96 * 100)}%`); }
  function paint() {
    if (!app.doc) return;
    say(tool, TOOL_NAME[app.tool] || '');
    say(ratio, app.scales.label(app.doc.pageIndex));
    paintZoom();
  }
  app.on('state', paint);
  app.on('view', paintZoom);
}
