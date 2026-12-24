// The Properties panel beside the drawing: what the bar has no room for. What the markup is and says, its measured values, who
// made it and when, and every field the bar has, one under the other. With nothing picked, how many there are on this sheet.
import { MEASURE_TYPES, statusOf } from './shapes.js';
import { isoOf } from './foreign.js';
import { PROPS } from './props.js';

export function initPropsPanel(app) {
  const { h } = app.ui, list = h('div', { class: 'props-panel' });
  const day = at => { const d = new Date(isoOf(at) || NaN); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  const fields = (type, keys) => list.append(...keys.map(key => app.ui.propButton(type, key)));

  function draw() {
    const ms = app.picked(), m = app.selected();
    list.textContent = '';
    const say = (text, cls = 'muted') => { if (text) list.append(h('p', { class: cls }, text)); };
    if (!m) {
      const n = app.markups.filter(x => x.page === app.doc.pageIndex && x.type !== 'legend').length;
      list.append(h('h3', {}, ms.length > 1 ? `${ms.length} picked` : 'Nothing picked'));
      if (ms.length < 2) say(n ? `${n} ${n === 1 ? 'markup' : 'markups'} on this sheet. ${app.look.pc ? 'Click' : 'Tap'} one to see what it is.` : 'No markups on this sheet yet.');
      else fields('many', ['color', 'width', 'dash', 'opacity'].filter(key => ms.some(x => app.sharedValue(x, key) !== undefined)));
      return;
    }
    list.append(h('h3', {}, app.report.kindOf(m)));
    say(app.report.wordsOf(m), 'said-here');
    if (MEASURE_TYPES.has(m.type)) say(app.report.measureRow(m).slice(1).filter(Boolean).join(', '), 'figure');
    say([app.report.authorOf(m), day(m.made)].filter(Boolean).join(', '));
    fields(m.type, (PROPS[m.type] || []).filter(k => !['shape', 'row', 'mode', 'markColor'].includes(k) && (k !== 'fillOpacity' || app.propValue('fill') || m.type === 'area') && (k !== 'color' || m.type !== 'pin' || statusOf(m) === 'open')));
  }
  function paint() {
    if (app.ui.panel === 'props' && app.doc) app.ui.redraw(list, draw, [app.doc, ...app.picked()]);
  }

  app.ui.registerPanel('props', { title: 'Properties', icon: 'props', open() { if (!app.doc) return; app.ui.openSheet('Properties', list, { panel: 'props' }); paint(); } });
  app.on('state', paint);
}
