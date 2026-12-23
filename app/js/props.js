// The options bar: what the tool in hand, or what is picked, can be set to, and what can be done with it.
import { icon } from './icons.js';
import { TEXT_TYPES, MEASURE_TYPES, DASHES, measureOf, fmtSize, PIN_STATUS, statusOf } from './shapes.js';
import { MODES, TOOL_NAME, PROMPT, COLORS } from './tooldefs.js';
import * as store from './store.js';

const CAN_FAVOURITE = new Set(['cloud', 'cloudplus', 'callout', 'text', 'arrow', 'line', 'polyline', 'pen', 'hl', 'rect', 'ellipse', 'polygon', 'sketch', 'dim', 'path', 'area']);
const PLAIN_COLOUR = new Set(['pen', 'hl', 'arrow', 'line', 'polyline', 'pin', 'sig', 'many']);        // one colour, so it is just "Colour"
const ALIGNS = [
  ['left', 'Left', 'alLeft'], ['centre', 'Centre', 'alCentre'], ['right', 'Right', 'alRight'],
  ['top', 'Top', 'alTop'], ['middle', 'Middle', 'alMiddle'], ['bottom', 'Bottom', 'alBottom'],
];

const WIDTHS = [1, 1.5, 2, 3, 4, 6, 10];
const HL_WIDTHS = [8, 14, 20, 30];
const SIZES = ['auto', 8, 10, 12, 14, 18, 24, 36, 48, 72];
const OPACITIES = [1, 0.75, 0.5, 0.25];
const FILL_OPACITIES = [1, 0.75, 0.5, 0.25, 0.15];
const HEADS = [['closed', 'Filled'], ['open', 'Open'], ['dot', 'Dot'], ['none', 'None']];
const SCALES = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const TURNS = [0, 45, 90, 135, 180, 225, 270, 315];
const PIN_SIZES = [[0.75, 'Small'], [1, 'Medium'], [1.5, 'Large'], [2, 'Huge']];
const CLOUD_SHAPES = [['box', 'Box'], ['poly', 'Corners'], ['free', 'Freehand']];
const ROWS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20];
const SKETCH_SHAPES = [['rect', 'Box'], ['ellipse', 'Ellipse']];
// Sizes that come up on electrical drawings, in mm: ceiling tiles, panels, boards, racks, pits.
const SKETCH_SIZES = [[600, 600], [1200, 600], [1200, 300], [600, 300], [800, 800], [800, 1000], [1200, 1200], [2400, 1200]];
const TEXT_ALIGNS = [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']];

const PROPS = {
  cloud: ['shape', 'color', 'fill', 'fillOpacity', 'width', 'opacity'],
  cloudplus: ['color', 'fill', 'fillOpacity', 'textColor', 'fontSize', 'bold', 'talign', 'width', 'head', 'opacity'],
  callout: ['color', 'fill', 'textColor', 'fontSize', 'bold', 'talign', 'width', 'head', 'border', 'opacity'],
  text: ['textColor', 'fontSize', 'bold', 'talign', 'fill', 'border'],
  arrow: ['color', 'width', 'head', 'dash', 'opacity'],
  line: ['color', 'width', 'dash', 'opacity'],
  polyline: ['color', 'width', 'head', 'dash', 'opacity'],
  pen: ['color', 'width', 'opacity'],
  hl: ['color', 'width'],
  rect: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'],
  ellipse: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'],
  polygon: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'],
  eraser: ['size'], lasso: [],
  stamp: ['mode', 'markColor', 'row', 'scale', 'rot', 'opacity'],
  pin: ['status', 'color', 'size'],
  count: ['color', 'size'],
  dim: ['color', 'width', 'fontSize'],
  path: ['color', 'width', 'dash', 'fontSize'],
  area: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'fontSize'],
  sig: ['color', 'width'],
  sketch: ['sketchShape', 'mm', 'color', 'fill', 'fillOpacity', 'width', 'dash', 'tag', 'opacity'],
  retype: [], snip: [], legend: [], ext: [],
};
const LABEL = {
  color: 'Line', fill: 'Fill', fillOpacity: 'Fill', textColor: 'Text', width: 'Width', fontSize: 'Size', head: 'Arrow', border: 'Border', bold: 'Bold', talign: 'Align',
  opacity: 'Opacity', markColor: 'Colour', scale: 'Size', rot: 'Turn', size: 'Size', shape: 'Shape', status: 'Status', row: 'Row', dash: 'Style', sketchShape: 'Shape', mm: 'True size', tag: 'Show size',
};

const headIcon = style => {
  const tip = { closed: '<path d="M21 12l-7-4v8z" fill="currentColor"/>', open: '<path d="M14 7.500l7 4.500-7 4.500"/>', dot: '<circle cx="18.500" cy="12" r="2.800" fill="currentColor"/>', none: '' }[style] || '';
  return `<svg class="ic" width="28" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h${style === 'closed' ? 12 : 17}"/>${tip}</svg>`;
};

/** A short sample of a line type. */
const dashIcon = id => {
  const p = (DASHES[id] || DASHES.solid).pattern;
  return `<svg class="ic" width="52" height="14" viewBox="0 0 52 14" fill="none" stroke="currentColor" stroke-width="2.5"${p ? ` stroke-dasharray="${p.map(v => v * 1.25).join(' ')}"` : ''}><path d="M2 7h48"/></svg>`;
};

export function initProps(app) {
  const { h, toast, refresh, openPop, closePop } = app.ui;
  const props = document.getElementById('props'), pop = document.getElementById('pop');

  const swatch = c => h('span', { class: c ? 'sw' : 'sw none', style: c ? `--c:${c}` : null });
  const widthLine = w => h('span', { class: 'wline', style: `height:${Math.max(2, Math.min(12, w * 1.4))}px` });
  const pct = v => `${Math.round(v * 100)}%`;

  function choices(key, type, val) {
    const pick = v => { closePop(); app.setProp(key, v); };
    if (key === 'color' || key === 'textColor' || key === 'fill' || key === 'markColor') {
      const grid = h('div', { class: 'pop-grid' });
      if (key === 'fill') grid.append(h('button', { class: 'chip swatch', 'aria-label': 'No fill', 'aria-pressed': String(val == null), onclick: () => pick(null) }, swatch(null)));
      for (const [c, name] of COLORS) grid.append(h('button', { class: 'chip swatch', 'aria-label': name, title: name, 'aria-pressed': String(val === c), onclick: () => pick(c) }, swatch(c)));
      return grid;
    }
    if (key === 'mm') return sizePicker(val, pick);
    const row = h('div', { class: 'pop-row' });
    const chips = (list, label) => { for (const v of list) row.append(h('button', { class: 'chip', 'aria-pressed': String(val === v), onclick: () => pick(v) }, label(v))); };
    if (key === 'width') {
      for (const w of type === 'hl' ? HL_WIDTHS : WIDTHS) row.append(h('button', { class: 'chip col', 'aria-pressed': String(val === w), onclick: () => pick(w) }, widthLine(type === 'hl' ? w / 3 : w), String(w)));
    } else if (key === 'fontSize') chips(SIZES, s => (s === 'auto' ? 'Auto' : String(s)));
    else if (key === 'head') {
      for (const [id, name] of HEADS) row.append(h('button', { class: 'chip col', 'aria-pressed': String(val === id), html: `${headIcon(id)}<span>${name}</span>`, onclick: () => pick(id) }));
    } else if (key === 'opacity') chips(OPACITIES, pct);
    else if (key === 'fillOpacity') chips(FILL_OPACITIES, pct);
    else if (key === 'scale') chips(SCALES, pct);
    else if (key === 'rot') chips(TURNS, v => `${v}°`);
    else if (key === 'size') for (const [v, name] of PIN_SIZES) row.append(h('button', { class: 'chip', 'aria-pressed': String(val === v), onclick: () => pick(v) }, name));
    else if (key === 'shape') for (const [v, name] of CLOUD_SHAPES) row.append(h('button', { class: 'chip', 'aria-pressed': String((val || 'box') === v), onclick: () => pick(v) }, name));
    else if (key === 'sketchShape') for (const [v, name] of SKETCH_SHAPES) row.append(h('button', { class: 'chip', 'aria-pressed': String(val === v), onclick: () => pick(v) }, name));
    else if (key === 'status') for (const [v, st] of Object.entries(PIN_STATUS)) row.append(h('button', { class: 'chip', 'aria-pressed': String((val || 'open') === v), onclick: () => pick(v) }, st.color ? swatch(st.color) : null, st.label));
    else if (key === 'talign') for (const [v, name] of TEXT_ALIGNS) row.append(h('button', { class: 'chip', 'aria-pressed': String((val || 'left') === v), onclick: () => pick(v) }, name));
    else if (key === 'row') chips(ROWS, v => (v === 1 ? 'One at a time' : `${v} in a row`));
    else if (key === 'dash') for (const [id, d] of Object.entries(DASHES)) row.append(h('button', { class: 'chip col', 'aria-pressed': String(val === id), html: `${dashIcon(id)}<span>${d.label}</span>`, onclick: () => pick(id) }));
    return row;
  }

  /** The true size of a sketch: a usual one, or typed in millimetres. */
  function sizePicker(val, pick) {
    const grid = h('div', { class: 'pop-row wide' });
    for (const [w, ht] of SKETCH_SIZES) grid.append(h('button', { class: 'chip', 'aria-pressed': String(!!val && val.w === w && val.h === ht), onclick: () => pick({ w, h: ht }) }, `${w} × ${ht}`));
    const box = (id, v, label) => h('input', { type: 'text', inputmode: 'numeric', id, value: v ? String(Math.round(v)) : '', 'aria-label': label });
    const w = box('sk-w', val && val.w, 'Width in millimetres'), ht = box('sk-h', val && val.h, 'Height in millimetres');
    const use = () => {
      const a = parseFloat(w.value), b = parseFloat(ht.value);
      if (!(a > 0) || !(b > 0) || a > 1e6 || b > 1e6) return toast('Type both sizes in millimetres');
      pick({ w: a, h: b });
    };
    for (const i of [w, ht]) i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); use(); } });
    return h('div', { class: 'size-pick' }, grid, h('div', { class: 'row tight' }, w, h('span', {}, '×'), ht, h('span', { class: 'muted' }, 'mm'), h('button', { class: 'btn slim primary', onclick: use }, 'Use')));
  }

  function propButton(type, key) {
    const val = app.propValue(key);
    let label = LABEL[key];
    if (key === 'color' && (PLAIN_COLOUR.has(type) || MEASURE_TYPES.has(type))) label = 'Colour';
    const lbl = h('span', { class: 'lbl' }, label);
    const b = h('button', { class: 'prop', 'data-key': key, 'aria-label': label });
    if (key === 'color' || key === 'textColor' || key === 'fill' || key === 'markColor') b.append(type === 'many' && val == null ? h('span', { class: 'sw mixed' }) : swatch(val), lbl);
    else if (key === 'width') b.append(widthLine(type === 'hl' ? val / 3 : val), lbl);
    else if (key === 'fontSize') b.append(lbl, val === 'auto' ? 'Auto' : `${Math.round(val * 10) / 10} pt`);
    else if (key === 'head') { b.innerHTML = headIcon(val); b.append(lbl); }
    else if (key === 'dash') { b.innerHTML = dashIcon(val || 'solid'); b.append(lbl); }
    else if (key === 'opacity' || key === 'fillOpacity' || key === 'scale') b.append(lbl, val == null ? 'Mixed' : pct(val));
    else if (key === 'rot') b.append(lbl, `${val}°`);
    else if (key === 'size') b.append(lbl, (PIN_SIZES.find(s => s[0] === val) || [0, pct(val)])[1]);
    else if (key === 'shape') b.append(lbl, (CLOUD_SHAPES.find(s => s[0] === (val || 'box')) || CLOUD_SHAPES[0])[1]);
    else if (key === 'status') { const st = PIN_STATUS[val] || PIN_STATUS.open; b.append(st.color ? swatch(st.color) : lbl, st.label); }
    else if (key === 'talign') b.append(lbl, (TEXT_ALIGNS.find(x => x[0] === val) || TEXT_ALIGNS[0])[1]);
    else if (key === 'row') b.append(lbl, (val || 1) > 1 ? String(val) : 'Off');
    else if (key === 'sketchShape') b.append(lbl, (SKETCH_SHAPES.find(x => x[0] === val) || SKETCH_SHAPES[0])[1]);
    else if (key === 'mm') b.append(lbl, val ? fmtSize(val) : '');
    else if (key === 'border' || key === 'tag' || key === 'bold') { b.append(lbl); b.setAttribute('aria-pressed', String(!!val)); }
    b.addEventListener('click', () => {
      if (key === 'border' || key === 'tag' || key === 'bold') return app.setProp(key, !val);
      if (!pop.hidden && pop.dataset.key === key) return closePop();
      pop.dataset.key = key;
      openPop(b, choices(key, type, val));
    });
    return b;
  }

  const act = (name, label, onclick, cls = '') => h('button', { class: `prop act ${cls}`, 'aria-label': label, html: `${icon(name, 22)}<span>${label}</span>`, onclick });

  /** Several markups picked at once: what they can share, and what can be done with them together. */
  function renderMany(ms) {
    const oneGroup = ms.every(m => m.group && m.group === ms[0].group);
    props.append(h('div', { class: 'prop-title' }, oneGroup ? `Group of ${ms.length}` : `${ms.length} picked`));
    for (const key of ['color', 'width', 'dash', 'opacity']) if (ms.some(m => app.sharedValue(m, key) !== undefined)) props.append(propButton('many', key));
    const lineUp = act('alLeft', 'Line up', () => {
      if (!pop.hidden && pop.dataset.key === 'align') return closePop();
      pop.dataset.key = 'align';
      const row = h('div', { class: 'pop-row' });
      for (const [id, name, ic] of ALIGNS) row.append(h('button', { class: 'chip col', html: `${icon(ic, 22)}<span>${name}</span>`, onclick: () => app.align(id) }));
      row.append(h('button', { class: 'chip col', html: `${icon('spreadH', 22)}<span>Space across</span>`, onclick: () => app.spread('across') }),
        h('button', { class: 'chip col', html: `${icon('spreadV', 22)}<span>Space down</span>`, onclick: () => app.spread('down') }));
      openPop(lineUp, row);
    });
    app.extPics.want(ms);
    props.append(h('div', { class: 'spacer' }), h('div', { class: 'actions' },
      ...app.revuPanel.actions(ms),
      lineUp,
      oneGroup ? null : act('group', 'Group', () => app.group()),
      ms.some(m => m.group) ? act('ungroup', 'Ungroup', () => app.ungroup()) : null,
      act('copy', 'Copy', () => app.duplicateSelected()), act('trash', 'Delete', () => app.deleteSelected(), 'danger')));
  }

  function renderProps() {
    closePop();
    props.textContent = '';
    if (!app.doc) return;
    const many = app.picked();
    if (many.length > 1) return renderMany(many);
    const m = app.selected(), type = m ? m.type : app.tool;
    const seg = t => h('div', { class: 'seg' }, MODES[t].map(([id, name]) => h('button', { 'aria-pressed': String(id === t), onclick: () => app.setTool(id) }, name)));
    if (type === 'select' || type === 'lasso') {
      props.append(seg(type), h('div', { class: 'tip' }, PROMPT[type].tap));
      return;
    }
    if (!m && MODES[type]) {
      // Sister tools behind one rail button.
      props.append(seg(type));
    } else {
      const line = m && m.type === 'arrow' && m.head === 'none', theirs = app.revuPanel.title(m);
      props.append(h('div', { class: theirs ? 'prop-title theirs' : 'prop-title' }, theirs ? theirs : m && m.type === 'stamp' ? (m.name || 'Symbol') : m && m.type === 'pin' ? `Pin ${m.n}` : m && m.type === 'count' ? `${m.label || 'Count'}: ${m.pts.length}` : line ? 'Line' : TOOL_NAME[type] || ''));
    }
    if (!m && type === 'stamp') props.append(app.kit.currentButton());
    if (!m && type === 'sig') props.append(h('button', { class: 'prop', onclick: () => app.kit.signaturePad() }, 'New signature'));
    if (!m && MEASURE_TYPES.has(type)) props.append(h('button', { class: 'prop', onclick: () => app.ui.scaleSheet(), html: `${icon('scale', 22)}<span class="lbl">Scale</span>${app.scales.label(app.doc.pageIndex)}` }));
    if (m && MEASURE_TYPES.has(type)) {
      const q = measureOf(m);
      props.append(h('div', { class: 'tip strong' }, type === 'area' ? `${q.label} · ${Math.round(q.length * 100) / 100} m round` : type === 'sketch' ? `${Math.round(q.area * 100) / 100} m²` : q.label));
    }
    if (!m && type === 'count') {
      // The running total, and what is being counted.
      const c = app.tools.counting, label = c ? c.label : app.optionsOf('count').label;
      props.append(h('div', { class: 'tip strong' }, c ? `${c.label || 'Counted'}: ${c.pts.length}` : PROMPT.count.tap),
        h('button', { class: 'prop', onclick: () => nameCount(c) }, h('span', { class: 'lbl' }, 'Counting'), label || 'not named'));
      if (c) props.append(h('button', { class: 'prop', onclick: () => { app.tools.resetCount(); refresh(); toast('The next tap starts a new count'); } }, 'New count'));
    } else if (!m && PROMPT[type]) props.append(h('div', { class: 'tip' }, PROMPT[type].tap));
    for (const key of PROPS[type] || []) {
      if (key === 'fillOpacity' && !app.propValue('fill') && type !== 'area') continue;      // only once a fill colour is chosen
      if ((key === 'shape' || key === 'row') && m) continue;
      if (key === 'status' && !m) continue;
      if (key === 'color' && m && m.type === 'pin' && statusOf(m) !== 'open') continue;      // its status sets its colour
      if (key === 'mode' || key === 'markColor') {
        // Markup: the symbol in your markup colour. Design: as it is on the legend.
        if (!(m ? app.kit.canTint(m) : app.kit.currentCanTint())) continue;
        if (key === 'mode') { props.append(app.kit.modeSwitch(app.propValue('mode'), v => app.setProp('mode', v))); continue; }
        if (app.propValue('mode') !== 'markup') continue;
      }
      props.append(propButton(type, key));
    }
    // Kept in view at the right-hand end even when the options scroll.
    const actions = [];
    if (m) {
      if (TEXT_TYPES.has(m.type) && m.box) actions.push(act('edit', 'Edit', () => app.startEdit(m)));
      if (m.type === 'pin') actions.push(act('camera', 'Note', () => app.pins.open(m)));
      if (m.type === 'count') actions.push(act('edit', 'Name', () => nameCount(m)), act('plus', 'Add more', () => { app.setTool('count'); app.tools.continueCount(m.id); refresh(); }));
      if (m.type === 'dim') actions.push(act('scale', 'Calibrate', () => app.scales.calibrate(m)));
      actions.push(...app.revuPanel.actions(m), act('copy', 'Copy', () => app.duplicateSelected()), act('trash', 'Delete', () => app.deleteSelected(), 'danger'));
    } else if (CAN_FAVOURITE.has(type)) {
      actions.push(act('star', 'Save', () => app.kit.addFavourite(type)));
    }
    app.emit('props', { m, type, props, actions, act });        // a feature can add its own buttons here
    if (actions.length) props.append(h('div', { class: 'spacer' }), h('div', { class: 'actions' }, actions));
  }

  /** Say what a count is counting ("Downlights"). */
  function nameCount(m) {
    const cur = m ? m.label : app.optionsOf('count').label;
    const t = window.prompt('What are you counting? (e.g. Downlights)', cur || '');
    if (t == null) return;
    const label = app.font.clean(t.trim()).slice(0, 40);
    if (!app.toolsets.change('label', label)) { app.prefs.tools.count.label = label; store.savePrefs(app.prefs); }
    if (m) { app.pushUndo(); m.label = label; app.changed(); } else refresh();
  }

  return { refresh: renderProps };
}
