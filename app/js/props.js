// The properties (#props): what the tool in hand, or what is picked, is called and can be set to, and what can be done with it.
import { icon } from './icons.js';
import { TEXT_TYPES, MEASURE_TYPES, DASHES, measureOf, fmtSize, PIN_STATUS, statusOf } from './shapes.js';
import { TOOLS, MODES, RELATIVES, TOOL_NAME, COLORS } from './tooldefs.js';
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
/** The places of the bar, with a rule between them; whatever is not named here comes after, in the order of PROPS. */
const PLACE = [['color', 'width', 'dash', 'head'], ['fill', 'opacity'], ['textColor', 'fontSize', 'bold', 'talign']];
const LABEL = {
  color: 'Line', fill: 'Fill', fillOpacity: 'Fill opacity', textColor: 'Text', width: 'Width', fontSize: 'Size', head: 'Arrow', border: 'Border', bold: 'Bold', talign: 'Align',
  opacity: 'Opacity', markColor: 'Colour', scale: 'Size', rot: 'Turn', size: 'Size', shape: 'Shape', status: 'Status', row: 'Row', dash: 'Style', sketchShape: 'Shape', mm: 'True size', tag: 'Show size',
};

const headIcon = style => {
  const tip = { closed: '<path d="M21 12l-7-4v8z" fill="currentColor"/>', open: '<path d="M14 7.500l7 4.500-7 4.500"/>', dot: '<circle cx="18.500" cy="12" r="2.800" fill="currentColor"/>', none: '' }[style] || '';
  return `<svg class="ic" width="28" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h${style === 'closed' ? 12 : 17}"/>${tip}</svg>`;
};

/** A short sample of a line type. */
const dashIcon = id => {
  const p = (DASHES[id] || DASHES.solid).pattern;
  return `<svg class="ic" width="34" height="14" viewBox="0 0 34 14" fill="none" stroke="currentColor" stroke-width="2"${p ? ` stroke-dasharray="${p.map(v => v * 1.25).join(' ')}"` : ''}><path d="M2 7h30"/></svg>`;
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

  /** One field: its name, its value, and on the PC a small arrow where a list drops down from it. */
  function propButton(type, key) {
    const val = app.propValue(key), flips = key === 'border' || key === 'tag' || key === 'bold';
    let label = LABEL[key];
    if (key === 'color' && (PLAIN_COLOUR.has(type) || MEASURE_TYPES.has(type))) label = 'Colour';
    const b = h('button', { class: 'prop', 'data-key': key, 'aria-label': label, title: label, 'aria-pressed': flips ? String(!!val) : null, 'aria-haspopup': flips ? null : 'true' });
    const pic = html => { const t = h('span', { html }); return t.firstElementChild; };
    b.append(h('span', { class: 'lbl' }, label));
    if (key === 'color' || key === 'textColor' || key === 'fill' || key === 'markColor') b.append(type === 'many' && val == null ? h('span', { class: 'sw mixed' }) : swatch(val));
    else if (key === 'width') b.append(widthLine(type === 'hl' ? val / 3 : val), h('span', { class: 'figure' }, val == null ? '' : String(val)));
    else if (key === 'fontSize') b.append(val === 'auto' ? 'Auto' : `${Math.round(val * 10) / 10} pt`);
    else if (key === 'head') b.append(pic(headIcon(val)));
    else if (key === 'dash') b.append(pic(dashIcon(val || 'solid')));
    else if (key === 'opacity' || key === 'fillOpacity' || key === 'scale') b.append(val == null ? 'Mixed' : pct(val));
    else if (key === 'rot') b.append(`${val}°`);
    else if (key === 'size') b.append((PIN_SIZES.find(s => s[0] === val) || [0, pct(val)])[1]);
    else if (key === 'shape') b.append((CLOUD_SHAPES.find(s => s[0] === (val || 'box')) || CLOUD_SHAPES[0])[1]);
    else if (key === 'status') { const st = PIN_STATUS[val] || PIN_STATUS.open; if (st.color) b.append(swatch(st.color)); b.append(st.label); }
    else if (key === 'talign') { const at = TEXT_ALIGNS.find(x => x[0] === val) || TEXT_ALIGNS[0]; b.append(h('span', { class: 'word' }, at[1]), pic(icon({ left: 'alLeft', center: 'alCentre', right: 'alRight' }[at[0]], 20))); }
    else if (key === 'row') b.append((val || 1) > 1 ? String(val) : 'Off');
    else if (key === 'sketchShape') b.append((SKETCH_SHAPES.find(x => x[0] === val) || SKETCH_SHAPES[0])[1]);
    else if (key === 'mm') b.append(val ? fmtSize(val) : '');
    if (!flips) b.append(pic(icon('caret', 14).replace('class="ic"', 'class="ic car"')));
    b.addEventListener('click', () => {
      if (flips) return app.setProp(key, !val);
      if (!pop.hidden && pop.dataset.key === key) return closePop();
      pop.dataset.key = key;
      openPop(b, choices(key, type, val));
    });
    return b;
  }
  /** The fields in their places. `extra`: what the tool has besides, after them. */
  function lay(type, keys, extra = []) {
    const known = PLACE.flat(), sets = [...PLACE.map(p => p.filter(k => keys.includes(k))), keys.filter(k => !known.includes(k))].map(set => set.map(k => propButton(type, k)));
    sets[3].unshift(...extra);
    let any = false;
    for (const set of sets) {
      if (!set.length) continue;
      if (any) props.append(h('i', { class: 'prop-rule' }));
      props.append(...set);
      any = true;
    }
  }

  /** First of all: what this is about, and the lock that keeps the tool in the hand after a markup has been made. */
  function heading(words, pic, { theirs = false, tool = null } = {}) {
    const lock = h('button', {
      class: 'keep', 'aria-label': 'Keep this tool in the hand', title: 'Keep this tool in the hand', 'aria-pressed': String(app.lock), html: icon(app.lock ? 'lock' : 'unlock', 18),
      onclick: () => { app.lock = !app.lock; refresh(); toast(app.lock ? 'Tool stays on until you change it' : 'Back to Select after each markup'); },
    });
    const e = h('div', { class: theirs ? 'prop-title theirs' : 'prop-title', title: words, html: pic ? icon(pic) : '' });
    e.append(h('span', { class: 'words' }, words));
    if (tool) e.append(lock);
    props.append(e);
  }
  const PICTURE = { ...Object.fromEntries(TOOLS.map(t => [t.id, t.icon])), retype: 'text', stamp: 'kit', sig: 'sign', legend: 'legend', ext: 'edit' };

  // What everybody knows by its picture has no words in the bar, only in the tooltip.
  const PLAIN = new Set(['copy', 'trash', 'star', 'group', 'ungroup', 'alLeft']);
  const act = (name, label, onclick, cls = '') => h('button', { class: `prop act ${PLAIN.has(name) ? '' : 'said'} ${cls}`, 'aria-label': label, title: label, html: `${icon(name, 22)}<span>${label}</span>`, onclick });

  /** Several markups picked at once: what they can share, and what can be done with them together. */
  function renderMany(ms) {
    const oneGroup = ms.every(m => m.group && m.group === ms[0].group);
    heading(oneGroup ? `Group of ${ms.length}` : `${ms.length} picked`, oneGroup ? 'group' : 'select');
    lay('many', ['color', 'width', 'dash', 'opacity'].filter(key => ms.some(m => app.sharedValue(m, key) !== undefined)));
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
    props.classList.toggle('idle', app.tool === 'select' && !app.picked().length);
    if (!app.doc) return;
    const many = app.picked();
    if (many.length > 1) return renderMany(many);
    const m = app.selected(), type = m ? m.type : app.tool, extra = [];
    const line = m && m.type === 'arrow' && m.head === 'none', theirs = app.revuPanel.title(m);
    heading(theirs || (m && m.type === 'stamp' ? m.name || 'Symbol' : m && m.type === 'pin' ? `Pin ${m.n}` : m && m.type === 'count' ? `${m.label || 'Count'}: ${m.pts.length}` : line ? 'Line' : TOOL_NAME[type] || ''),
      line ? 'line' : PICTURE[type], { theirs: !!theirs, tool: m ? null : type });
    if (!m && app.look.phone) {
      // On the phone its relatives stand beside it as words.
      const set = RELATIVES.find(r => r.includes(type === 'retype' ? 'text' : type));
      if (set) props.append(h('div', { class: 'fam', role: 'group' }, set.map(id => h('button', { 'aria-pressed': String(id === type || (id === 'text' && type === 'retype')), onclick: () => app.setTool(id) }, TOOL_NAME[id]))));
    }
    if (type === 'select' || type === 'lasso') return;
    // Two tools behind one button.
    if (!m && MODES[type]) props.append(h('div', { class: 'seg' }, MODES[type].map(([id, name]) => h('button', { 'aria-pressed': String(id === type), onclick: () => app.setTool(id) }, name))));
    if (!m && type === 'stamp') extra.push(app.kit.currentButton());
    if (!m && type === 'sig') extra.push(h('button', { class: 'prop', onclick: () => app.kit.signaturePad() }, 'New signature'));
    if (m && MEASURE_TYPES.has(type)) {
      const q = measureOf(m);
      props.append(h('div', { class: 'tip strong' }, type === 'area' ? `${q.label} · ${Math.round(q.length * 100) / 100} m round` : type === 'sketch' ? `${Math.round(q.area * 100) / 100} m²` : q.label));
    }
    if (!m && type === 'count') {
      // The running total, and what is being counted.
      const c = app.tools.counting, label = c ? c.label : app.optionsOf('count').label;
      if (c) props.append(h('div', { class: 'tip strong' }, `${c.label || 'Counted'}: ${c.pts.length}`));
      extra.push(h('button', { class: 'prop', onclick: () => nameCount(c) }, h('span', { class: 'lbl' }, 'Counting'), label || 'not named'));
      if (c) extra.push(h('button', { class: 'prop', onclick: () => { app.tools.resetCount(); refresh(); toast('The next tap starts a new count'); } }, 'New count'));
    }
    const keys = (PROPS[type] || []).filter(key => {
      if (key === 'fillOpacity' && !app.propValue('fill') && type !== 'area') return false;      // only once a fill colour is chosen
      if ((key === 'shape' || key === 'row') && m) return false;
      if (key === 'status' && !m) return false;
      if (key === 'color' && m && m.type === 'pin' && statusOf(m) !== 'open') return false;      // its status sets its colour
      // Markup: the symbol in your markup colour. Design: as it is on the legend.
      if (key === 'mode' || key === 'markColor') return (m ? app.kit.canTint(m) : app.kit.currentCanTint()) && (key === 'mode' || app.propValue('mode') === 'markup');
      return true;
    });
    if (keys.includes('mode')) extra.push(app.kit.modeSwitch(app.propValue('mode'), v => app.setProp('mode', v)));
    lay(type, keys.filter(k => k !== 'mode'), extra);
    if (!m && MEASURE_TYPES.has(type)) props.append(h('button', { class: 'prop', title: 'Drawing scale', onclick: () => app.ui.scaleSheet() }, h('span', { class: 'lbl' }, 'Scale'), app.scales.label(app.doc.pageIndex)));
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

  // ---- the same in a panel, one under the other ----
  // The bar shows as much as fits; the panel shows it all, with who made the markup and when.
  const list = h('div', { class: 'props-panel' });
  const day = at => { const d = new Date(at || NaN); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  function paintPanel() {
    if (app.ui.panel !== 'props' || !app.doc) return;
    const ms = app.picked(), m = app.selected(), at = document.activeElement && list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    list.textContent = '';
    const say = (text, cls = 'muted') => { if (text) list.append(h('p', { class: cls }, text)); };
    if (!m) {
      const n = app.markups.filter(x => x.page === app.doc.pageIndex && x.type !== 'legend').length;
      list.append(h('h3', {}, ms.length > 1 ? `${ms.length} picked` : 'Nothing picked'));
      if (ms.length < 2) say(n ? `${n} ${n === 1 ? 'markup' : 'markups'} on this sheet. ${app.look.pc ? 'Click' : 'Tap'} one to see what it is.` : 'No markups on this sheet yet.');
      else list.append(...['color', 'width', 'dash', 'opacity'].filter(key => ms.some(x => app.sharedValue(x, key) !== undefined)).map(key => propButton('many', key)));
    } else {
      list.append(h('h3', {}, app.report.kindOf(m)));
      say(app.report.wordsOf(m), 'said-here');
      if (MEASURE_TYPES.has(m.type)) say(app.report.measureRow(m).slice(1).filter(Boolean).join(', '), 'figure');
      say([app.report.authorOf(m), day(m.made)].filter(Boolean).join(', '));
      list.append(...(PROPS[m.type] || []).filter(k => !['shape', 'row', 'mode', 'markColor'].includes(k) && (k !== 'fillOpacity' || app.propValue('fill') || m.type === 'area') && (k !== 'color' || m.type !== 'pin' || statusOf(m) === 'open')).map(k => propButton(m.type, k)));
    }
    const back = at && list.querySelector(`[data-key="${at}"]`);
    if (back) back.focus({ preventScroll: true });
  }
  app.ui.registerPanel('props', { title: 'Properties', icon: 'props', open() { if (!app.doc) return; app.ui.openSheet('Properties', list, { panel: 'props' }); paintPanel(); } });

  app.on('state', () => { renderProps(); paintPanel(); });
}
