// Everything around the drawing: tool rail, options bar, files, pages, export, settings.
import { icon } from './icons.js';
import { TEXT_TYPES, MEASURE_TYPES, DASH_TYPES, DASHES, measureOf, fmtSize, PIN_STATUS, statusOf, photosOf } from './shapes.js';
import * as store from './store.js';

// The rail. An entry with several tools remembers which one was used last (`shows`: and wears that tool's icon and name),
// unless it is marked `first`, which always starts with its first tool.
const RAIL = [
  { id: 'select', label: 'Select', tools: ['select', 'lasso'], first: true },
  null,
  { id: 'cloud', label: 'Cloud', tools: ['cloud'] },
  { id: 'cloudplus', label: 'Cloud+', tools: ['cloudplus'] },
  { id: 'callout', label: 'Callout', tools: ['callout'] },
  { id: 'text', label: 'Text', tools: ['text', 'retype'] },
  null,
  { id: 'arrow', label: 'Arrow', tools: ['arrow', 'line', 'polyline'], shows: true },
  { id: 'pen', label: 'Pen', tools: ['pen', 'eraser'], first: true },
  { id: 'hl', label: 'Highlight', tools: ['hl'] },
  { id: 'rect', label: 'Shape', tools: ['rect', 'ellipse', 'polygon', 'sketch'], shows: true },
  null,
  { id: 'kit', label: 'Symbols', tools: ['stamp', 'sig', 'snip'], open: app => app.kit.open() },
  { id: 'pin', label: 'Pin', tools: ['pin'] },
  { id: 'dim', label: 'Measure', tools: ['dim', 'path', 'area', 'count'] },
];
const MODES = {
  text: [['text', 'New text'], ['retype', 'Retype']], retype: [['text', 'New text'], ['retype', 'Retype']],
};
// Sister tools behind one rail button.
for (const set of [
  [['select', 'Select'], ['lasso', 'Lasso']],
  [['arrow', 'Arrow'], ['line', 'Line'], ['polyline', 'Polyline']],
  [['pen', 'Pen'], ['eraser', 'Eraser']],
  [['rect', 'Box'], ['ellipse', 'Ellipse'], ['polygon', 'Polygon'], ['sketch', 'To scale']],
]) for (const [t] of set) MODES[t] = set;
// Length, Run, Area and Count share the Measure button.
for (const t of ['dim', 'path', 'area', 'count']) MODES[t] = [['dim', 'Length'], ['path', 'Run'], ['area', 'Area'], ['count', 'Count']];
export const TOOL_NAME = {
  select: 'Select', cloud: 'Cloud', cloudplus: 'Cloud+', callout: 'Callout', text: 'Text', retype: 'Retype', arrow: 'Arrow', pen: 'Pen',
  hl: 'Highlight', rect: 'Box', ellipse: 'Ellipse', stamp: 'Symbol', pin: 'Pin', dim: 'Length', path: 'Run', area: 'Area', sig: 'Signature', snip: 'New sticker', count: 'Count',
  line: 'Line', polyline: 'Polyline', polygon: 'Polygon', eraser: 'Eraser', lasso: 'Lasso',
  sketch: 'To scale', legend: 'Legend', ext: 'Markup',
};
const CAN_FAVOURITE = new Set(['cloud', 'cloudplus', 'callout', 'text', 'arrow', 'line', 'polyline', 'pen', 'hl', 'rect', 'ellipse', 'polygon', 'sketch', 'dim', 'path', 'area']);
const PLAIN_COLOUR = new Set(['pen', 'hl', 'arrow', 'line', 'polyline', 'pin', 'sig', 'many']);        // one colour, so it is just "Colour"
const ALIGNS = [
  ['left', 'Left', 'alLeft'], ['centre', 'Centre', 'alCentre'], ['right', 'Right', 'alRight'],
  ['top', 'Top', 'alTop'], ['middle', 'Middle', 'alMiddle'], ['bottom', 'Bottom', 'alBottom'],
];

export const COLORS = [
  ['#e11d2a', 'Red'], ['#ea580c', 'Orange'], ['#facc15', 'Yellow'], ['#16a34a', 'Green'], ['#0891b2', 'Teal'], ['#1d4ed8', 'Blue'],
  ['#7c3aed', 'Purple'], ['#db2777', 'Pink'], ['#92400e', 'Brown'], ['#111111', 'Black'], ['#6b7280', 'Grey'], ['#ffffff', 'White'],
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
const RATIOS = [10, 20, 25, 50, 100, 200, 250, 500, 1000];
const SKETCH_SHAPES = [['rect', 'Box'], ['ellipse', 'Ellipse']];
// Sizes that come up on electrical drawings, in mm: ceiling tiles, panels, boards, racks, pits.
const SKETCH_SIZES = [[600, 600], [1200, 600], [1200, 300], [600, 300], [800, 800], [800, 1000], [1200, 1200], [2400, 1200]];
export const MPP_PER_RATIO = 0.0254 / 72;       // metres per page point at 1:1

const PROPS = {
  cloud: ['shape', 'color', 'fill', 'fillOpacity', 'width', 'opacity'],
  cloudplus: ['color', 'fill', 'fillOpacity', 'textColor', 'fontSize', 'width', 'head', 'opacity'],
  callout: ['color', 'fill', 'textColor', 'fontSize', 'width', 'head', 'border', 'opacity'],
  text: ['textColor', 'fontSize', 'fill', 'border'],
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
  color: 'Line', fill: 'Fill', fillOpacity: 'Fill', textColor: 'Text', width: 'Width', fontSize: 'Size', head: 'Arrow', border: 'Border',
  opacity: 'Opacity', markColor: 'Colour', scale: 'Size', rot: 'Turn', size: 'Size', shape: 'Shape', status: 'Status', row: 'Row', dash: 'Style', sketchShape: 'Shape', mm: 'True size', tag: 'Show size',
};
const TIPS = {
  retype: 'Tap a line of text to retype it. Or drag a box over anything to cover it and type on top.',
  snip: 'Drag a box around what you want to keep as a sticker.',
  stamp: '',
  pin: 'Tap where the photo or note belongs.',
  eraser: 'Rub over pen and highlighter marks to remove them.',
  sketch: 'Tap to place one at its true size, or drag out a size.',
  lasso: 'Draw a loop round markups to pick them. Tap one to add it or take it out.',
};

export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid);
  return e;
}

const headIcon = style => {
  const tip = { closed: '<path d="M21 12l-7-4v8z" fill="currentColor"/>', open: '<path d="M14 7.500l7 4.500-7 4.500"/>', dot: '<circle cx="18.500" cy="12" r="2.800" fill="currentColor"/>', none: '' }[style] || '';
  return `<svg class="ic" width="28" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h${style === 'closed' ? 12 : 17}"/>${tip}</svg>`;
};

/** A short sample of a line type. */
const dashIcon = id => {
  const p = (DASHES[id] || DASHES.solid).pattern;
  return `<svg class="ic" width="52" height="14" viewBox="0 0 52 14" fill="none" stroke="currentColor" stroke-width="2.5"${p ? ` stroke-dasharray="${p.map(v => v * 1.25).join(' ')}"` : ''}><path d="M2 7h48"/></svg>`;
};

function ago(ts) {
  const days = Math.floor((Date.now() - ts) / 864e5);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "1:100", or the plain figure when the scale is not a round ratio. */
export function scaleLabel(mpp) {
  if (!mpp) return 'not set';
  const n = mpp / MPP_PER_RATIO;
  return Math.abs(n - Math.round(n)) < 0.02 * Math.max(1, n / 50) ? `1:${Math.round(n)}` : `1:${n.toFixed(1)}`;
}

export function initUI(app) {
  const $ = id => document.getElementById(id);
  const rail = $('rail'), props = $('props'), pop = $('pop'), sheet = $('sheet'), home = $('home');
  for (const s of document.querySelectorAll('[data-icon]')) s.outerHTML = icon(s.dataset.icon);

  // ---- tool rail ----------------------------------------------------------
  const last = {};        // rail entry → the tool it used last
  for (const entry of RAIL) {
    if (!entry) { rail.append(h('div', { class: 'rail-gap' })); continue; }
    rail.append(h('button', {
      class: entry.tools.length > 1 ? 'tool more' : 'tool', 'data-rail': entry.id, 'aria-label': entry.label, html: `${icon(entry.id)}<span>${entry.label}</span>`,
      onclick: () => {
        // Tapping the tool already in hand puts it down again.
        if (entry.id === 'select' || entry.tools.includes(app.tool)) return app.setTool('select');
        return entry.open ? entry.open(app) : app.setTool(entry.first ? entry.tools[0] : last[entry.id] || entry.tools[0]);
      },
    }));
  }
  const lockBtn = h('button', {
    class: 'tool lock', 'aria-label': 'Keep the tool on',
    onclick: () => { app.lock = !app.lock; refresh(); toast(app.lock ? 'Tool stays on until you change it' : 'Back to Select after each markup'); },
  });
  rail.append(lockBtn);
  // On a phone the rail scrolls sideways: fade the edge that has more tools past it.
  const railEdges = () => {
    rail.classList.toggle('more-left', rail.scrollLeft > 2);
    rail.classList.toggle('more-right', rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2);
  };
  rail.addEventListener('scroll', railEdges, { passive: true });
  window.addEventListener('resize', railEdges);
  requestAnimationFrame(railEdges);

  // ---- messages -----------------------------------------------------------
  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }
  function hint(msg) { const e = $('hint'); e.hidden = !msg; e.textContent = msg || ''; }
  function busy(msg) { $('busy').hidden = !msg; $('busy-text').textContent = msg || ''; }

  // Shown while a shape is being tapped out corner by corner.
  const polybar = h('div', { id: 'polybar', class: 'stage-ui', hidden: true },
    h('button', { class: 'btn', onclick: () => app.tools.polyUndo() }, 'Undo point'),
    h('button', { class: 'btn primary', onclick: () => app.tools.polyDone() }, 'Done'));
  app.el.stage.append(polybar);
  function polyBar(show) { polybar.hidden = !show; }

  // ---- popover ------------------------------------------------------------
  function closePop() { pop.hidden = true; pop.textContent = ''; }
  function openPop(anchor, content) {
    pop.textContent = '';
    pop.append(content);
    pop.hidden = false;
    const a = anchor.getBoundingClientRect(), w = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, a.left + a.width / 2 - w / 2));
    let top = a.top - ph - 10;
    if (top < 8) top = a.bottom + 10;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }
  document.addEventListener('pointerdown', e => {
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('.prop')) closePop();
  }, true);

  // ---- options bar --------------------------------------------------------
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
    else if (key === 'row') b.append(lbl, (val || 1) > 1 ? String(val) : 'Off');
    else if (key === 'sketchShape') b.append(lbl, (SKETCH_SHAPES.find(x => x[0] === val) || SKETCH_SHAPES[0])[1]);
    else if (key === 'mm') b.append(lbl, val ? fmtSize(val) : '');
    else if (key === 'border' || key === 'tag') { b.append(lbl); b.setAttribute('aria-pressed', String(!!val)); }
    b.addEventListener('click', () => {
      if (key === 'border' || key === 'tag') return app.setProp(key, !val);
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
    props.append(h('div', { class: 'spacer' }), h('div', { class: 'actions' },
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
      props.append(seg(type), h('div', { class: 'tip' }, type === 'lasso' ? TIPS.lasso : 'Tap a markup to change it. Drag empty space to move the page. Pinch to zoom.'));
      return;
    }
    if (!m && MODES[type]) {
      // Sister tools behind one rail button.
      props.append(seg(type));
    } else {
      const line = m && m.type === 'arrow' && m.head === 'none';
      props.append(h('div', { class: 'prop-title' }, m && m.type === 'stamp' ? (m.name || 'Symbol') : m && m.type === 'pin' ? `Pin ${m.n}` : m && m.type === 'count' ? `${m.label || 'Count'}: ${m.pts.length}` : line ? 'Line' : TOOL_NAME[type] || ''));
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
      const c = app.tools.counting, label = c ? c.label : app.prefs.tools.count.label;
      props.append(h('div', { class: 'tip strong' }, c ? `${c.label || 'Counted'}: ${c.pts.length}` : 'Tap each one to count it'),
        h('button', { class: 'prop', onclick: () => nameCount(c) }, h('span', { class: 'lbl' }, 'Counting'), label || 'not named'),
        c ? h('button', { class: 'prop', onclick: () => { app.tools.resetCount(); refresh(); toast('The next tap starts a new count'); } }, 'New count') : null);
    }
    if (!m && TIPS[type]) props.append(h('div', { class: 'tip' }, TIPS[type]));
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
      if (m.type === 'dim') actions.push(act('scale', 'Calibrate', () => calibrateSheet(m)));
      actions.push(act('copy', 'Copy', () => app.duplicateSelected()), act('trash', 'Delete', () => app.deleteSelected(), 'danger'));
    } else if (CAN_FAVOURITE.has(type)) {
      actions.push(act('star', 'Save', () => app.kit.addFavourite(type)));
    }
    app.emit('props', { m, type, props, actions, act });        // a feature can add its own buttons here
    if (actions.length) props.append(h('div', { class: 'spacer' }), h('div', { class: 'actions' }, actions));
  }

  /** Say what a count is counting ("Downlights"). */
  function nameCount(m) {
    const cur = m ? m.label : app.prefs.tools.count.label;
    const t = window.prompt('What are you counting? (e.g. Downlights)', cur || '');
    if (t == null) return;
    const label = app.font.clean(t.trim()).slice(0, 40);
    app.prefs.tools.count.label = label;
    store.savePrefs(app.prefs);
    if (m) { app.pushUndo(); m.label = label; app.changed(); } else refresh();
  }

  function refresh() {
    const d = app.doc;
    document.body.dataset.doc = d ? '1' : '0';
    $('doc-name').textContent = d ? d.name : '';
    $('page-label').textContent = d ? app.sheets.label(d.pageIndex) : '';
    $('btn-prev').disabled = !d || d.pageIndex === 0;
    $('btn-next').disabled = !d || d.pageIndex >= d.pageCount - 1;
    $('btn-undo').disabled = !app.undoStack.length;
    $('btn-redo').disabled = !app.redoStack.length;
    for (const entry of RAIL) {
      if (!entry) continue;
      const on = entry.tools.includes(app.tool);
      if (on) last[entry.id] = app.tool;
      const btn = rail.querySelector(`[data-rail="${entry.id}"]`);
      btn.setAttribute('aria-pressed', String(on));
      // A button that stands for several tools wears the one it will pick up.
      const shown = entry.shows ? last[entry.id] || entry.tools[0] : null;
      if (shown && btn.dataset.shown !== shown) { btn.dataset.shown = shown; btn.innerHTML = `${icon(shown)}<span>${TOOL_NAME[shown]}</span>`; btn.setAttribute('aria-label', TOOL_NAME[shown]); }
    }
    lockBtn.setAttribute('aria-pressed', String(app.lock));
    lockBtn.innerHTML = `${icon(app.lock ? 'lock' : 'unlock')}<span>${app.lock ? 'Locked' : 'Lock'}</span>`;
    // Save shows only where the browser can write files (a PC). A dot marks changes that are not in the file yet.
    const saveBtn = $('btn-save'), canSave = !!(app.files && app.files.canPick);
    saveBtn.hidden = !canSave;
    saveBtn.disabled = !d;
    saveBtn.classList.toggle('unsaved', !!(d && d.dirty));
    saveBtn.title = d && d.handle ? `Save to ${d.name} (Ctrl+S)` : 'Save (Ctrl+S)';
    renderProps();
  }

  // ---- sheets -------------------------------------------------------------
  let whenClosed = null;      // runs once when the open sheet goes away, however it goes
  function closeSheet() {
    const f = whenClosed;
    whenClosed = null;
    sheet.hidden = true; sheet.textContent = '';
    if (f) f();
  }
  function openSheet(title, body, { wide = false, onClose = null } = {}) {
    closePop();
    closeSheet();
    sheet.append(h('div', { class: wide ? 'sheet-card wide' : 'sheet-card', role: 'dialog', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close'), onclick: closeSheet })),
      h('div', { class: 'sheet-body' }, body)));
    whenClosed = onClose;
    sheet.hidden = false;
  }
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

  function alert(title, message) {
    openSheet(title, [h('p', {}, message), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: closeSheet }, 'OK'))]);
  }

  /** Ask a question with a button per answer. Gives the number of the answer, or -1 if the sheet was just closed. */
  function choose(title, message, answers) {
    return new Promise(resolve => {
      let done = false;
      const finish = i => { if (!done) { done = true; resolve(i); } };
      openSheet(title, [h('p', {}, message), h('div', { class: 'row' },
        answers.map((a, i) => h('button', { class: i === 0 ? 'btn primary' : 'btn', onclick: () => { finish(i); closeSheet(); } }, a)))], { onClose: () => finish(-1) });
    });
  }

  /** Hand a finished file to the user: the iOS share sheet where there is one, a download otherwise. */
  function deliver(bytes, name, mime, note, onDone = null) {
    const file = new File([bytes], name, { type: mime });
    const size = file.size;
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const share = async () => {
      try { await navigator.share({ files: [file], title: name }); if (onDone) onDone(); closeSheet(); }
      catch (e) { if (e && e.name !== 'AbortError') toast('Sharing did not work. Try Download.'); }
    };
    const download = () => {
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: name });
      document.body.append(a); a.click(); a.remove();
      if (onDone) onDone();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    openSheet('Ready', [
      h('div', { class: 'file-out' }, `${name} · ${size > 1048576 ? `${(size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`}`),
      note ? h('p', { class: 'muted' }, note) : null,
      h('div', { class: 'row' },
        canShare ? h('button', { class: 'btn primary', html: `${icon('share', 22)}<span>Share or save</span>`, onclick: share }) : null,
        h('button', { class: canShare ? 'btn' : 'btn primary', html: `${icon('download', 22)}<span>Download</span>`, onclick: download })),
    ]);
  }

  // ---- files (home) -------------------------------------------------------
  async function showHome(show) {
    home.hidden = !show;
    if (!show) return;
    closePop();
    let docs = [];
    try { docs = await store.listDocs(); } catch { /* storage unavailable */ }
    const list = h('div', { class: 'doc-list' });
    for (const d of docs) {
      const n = (d.markups || []).length;
      list.append(h('div', { class: 'doc' },
        h('button', { class: 'doc-open', onclick: () => app.openStored(d.id) },
          h('span', { class: 'doc-name' }, d.name),
          h('span', { class: 'doc-meta' }, `${d.pageCount || '?'} ${d.pageCount === 1 ? 'page' : 'pages'} · ${n} ${n === 1 ? 'markup' : 'markups'} · ${ago(d.updated)}`)),
        h('button', {
          class: 'doc-del', 'aria-label': `Remove ${d.name}`, html: icon('trash', 22),
          onclick: async () => {
            if (!window.confirm(`Remove "${d.name}" and its markups from this device?`)) return;
            await app.removeStored(d.id);
            showHome(true);
          },
        })));
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    home.textContent = '';
    home.append(h('div', { class: 'home-inner home' },
      h('div', { class: 'home-head' },
        h('img', { src: 'icons/icon-192.png', alt: '' }),
        h('h1', {}, 'Redline'),
        app.doc ? h('button', { class: 'tb icon', 'aria-label': 'Back to drawing', html: icon('close'), onclick: () => showHome(false) }) : null),
      h('button', { class: 'big', html: `${icon('plus')}<span>Open a PDF</span>`, onclick: () => app.files.openPicker() }),
      h('h2', {}, 'On this device'),
      docs.length ? list : h('div', { class: 'empty' }, 'Nothing here yet. PDFs you open are kept on this device with their markups, so they are ready when there is no signal.'),
      h('button', { class: 'home-link', onclick: () => app.backup.open() }, 'Back up or restore everything on this device'),
      ios && !standalone ? h('div', { class: 'note', html: '<b>Install it:</b> tap the Share button in Safari, then <b>Add to Home Screen</b>. Redline then opens full screen and works offline.' }) : null));
  }

  // ---- pages --------------------------------------------------------------
  function pagesSheet() {
    const d = app.doc;
    if (!d) return;
    if (app.editing) app.commitEdit();
    const grid = h('div', { class: 'page-grid' });
    const counts = {};
    for (const m of app.markups) counts[m.page] = (counts[m.page] || 0) + 1;
    const queue = [];
    let running = false;
    const pump = async () => {
      if (running) return;
      running = true;
      while (queue.length && !sheet.hidden && app.doc === d) {
        const { i, canvas } = queue.shift();
        try {
          const page = await d.pdf.getPage(i + 1);
          const vp1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: Math.min(260 / vp1.width, 200 / vp1.height) });
          canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
          await app.revu.prepare(d.pdf, i);
          await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp, ...app.viewer.options(d.pdf) }).promise;
        } catch { /* skip this thumbnail */ }
      }
      running = false;
    };
    const io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        io.unobserve(en.target);
        queue.push({ i: Number(en.target.dataset.page), canvas: en.target.querySelector('canvas') });
      }
      pump();
    }, { root: null, rootMargin: '200px' });
    for (let i = 0; i < d.pageCount; i++) {
      const tile = h('button', { class: 'page-tile', 'data-page': i, 'aria-current': String(i === d.pageIndex), onclick: () => { closeSheet(); app.goPage(i); } },
        h('canvas', { width: 4, height: 3 }),
        h('span', {}, app.sheets.nameOf(i), counts[i] ? h('span', { class: 'badge' }, `  · ${counts[i]}`) : null));
      grid.append(tile);
      io.observe(tile);
    }
    openSheet('Pages', [app.pagesTool.toolbar(pagesSheet), grid], { wide: true });
    const cur = grid.querySelector('[aria-current="true"]');
    if (cur) cur.scrollIntoView({ block: 'center' });
  }

  // ---- export -------------------------------------------------------------
  function exportSheet() {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    app.tools.cancelPending();
    if (!app.doc.writable) return alert('This PDF cannot be saved to', 'Redline can show this file but cannot write markups into it. Try re-saving it from Revu or printing it to a new PDF first.');
    const n = app.markups.length, photos = app.markups.reduce((t, m) => t + (m.type === 'pin' ? photosOf(m).length : 0), 0);
    const withPhotos = h('input', { type: 'checkbox', id: 'exp-photos', checked: true });
    const run = async flatten => {
      busy('Building PDF…');
      try {
        const bytes = await app.buildPdf({ flatten, photoPages: withPhotos.checked });
        // An editable copy holds everything, so once it has been handed over the drawing counts as saved.
        deliver(bytes, flatten ? app.exportName('flattened') : app.doc.name, 'application/pdf', flatten ? 'Markups are part of the page and cannot be moved.' : 'Markups stay editable in Revu and other PDF apps. Saved over the original, it is the same drawing with your markups in it.', flatten ? null : () => app.markSaved());
      } catch (e) {
        console.error(e);
        alert('Export did not work', String((e && e.message) || e));
      } finally { busy(null); }
    };
    openSheet('Export', [
      h('p', { class: 'muted' }, `${n} ${n === 1 ? 'markup' : 'markups'} on ${new Set(app.markups.map(m => m.page)).size || 0} of ${app.doc.pageCount} ${app.doc.pageCount === 1 ? 'page' : 'pages'}.`),
      photos ? h('label', { class: 'switch', for: 'exp-photos' }, withPhotos, h('span', {}, `Add a page at the back for each photo (${photos})`)) : null,
      h('button', { class: 'choice', onclick: () => run(false) }, h('b', {}, 'Editable markups'), h('span', {}, 'Best for sending to the office. Revu can move, restyle and reply to each markup.')),
      h('button', { class: 'choice', onclick: () => run(true) }, h('b', {}, 'Flattened'), h('span', {}, 'Markups are burnt into the page. Nobody can move or remove them.')),
      h('button', { class: 'choice', onclick: () => app.report.open() }, h('b', {}, 'Site report'), h('span', {}, 'A numbered list of pins, notes and photos, with symbol counts. Word, PDF or Excel.')),
    ]);
  }

  // ---- drawing scale ------------------------------------------------------
  function scaleSheet() {
    if (!app.doc) return;
    const cur = app.scaleOf(app.doc.pageIndex);
    let chosen = cur;
    const custom = h('input', { type: 'text', inputmode: 'decimal', id: 'scale-custom', placeholder: 'e.g. 75', value: '' });
    const chipRow = h('div', { class: 'pop-row wide' });
    const paint = () => { for (const b of chipRow.children) b.setAttribute('aria-pressed', String(chosen != null && Math.abs(Number(b.dataset.n) * MPP_PER_RATIO - chosen) < 1e-9)); };
    for (const n of RATIOS) chipRow.append(h('button', { class: 'chip', 'data-n': n, onclick: () => { chosen = n * MPP_PER_RATIO; custom.value = ''; paint(); } }, `1:${n}`));
    paint();
    custom.addEventListener('input', () => { const v = parseFloat(custom.value); if (v > 0) { chosen = v * MPP_PER_RATIO; paint(); } });
    const apply = all => {
      if (!chosen) return toast('Pick a scale first');
      closeSheet();
      app.setScale(chosen, all);
      toast(`Scale ${scaleLabel(chosen)} on ${all ? 'every page' : 'this page'}`);
    };
    openSheet('Drawing scale', [
      h('p', { class: 'muted' }, `This page: ${scaleLabel(cur)}. The scale is the one printed on the sheet, for a PDF at its full paper size.`),
      chipRow,
      h('div', { class: 'field' }, h('label', { for: 'scale-custom' }, 'Another scale, 1 to'), custom),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => apply(false) }, 'Use on this page'),
        h('button', { class: 'btn', onclick: () => apply(true) }, 'Use on every page')),
      h('p', { class: 'muted small' }, 'No scale on the sheet, or a reduced print? Draw a Length over a dimension you know, tap it, then tap Calibrate.'),
    ]);
  }

  /** Set the scale from a line whose real length is known. */
  function calibrateSheet(m) {
    const pts = Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y);
    const input = h('input', { type: 'text', inputmode: 'decimal', id: 'cal-len', placeholder: 'e.g. 3.6' });
    const apply = all => {
      const metres = parseFloat(String(input.value).replace(',', '.'));
      if (!(metres > 0) || !(pts > 0)) return toast('Type the real length in metres');
      closeSheet();
      app.setScale(metres / pts, all);
      toast(`Scale set to ${scaleLabel(metres / pts)}`);
    };
    openSheet('Calibrate', [
      h('p', {}, 'How long is this line in real life?'),
      h('div', { class: 'field' }, h('label', { for: 'cal-len' }, 'Length in metres'), input),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => apply(false) }, 'Set for this page'),
        h('button', { class: 'btn', onclick: () => apply(true) }, 'Set for every page')),
    ]);
    setTimeout(() => input.focus(), 50);
  }

  // ---- more ---------------------------------------------------------------
  // Features add their own lines with app.ui.addMore('drawing' | 'revisions' | 'files', { icon, title, text, onclick, when, order }).
  // `text` may be a function; `when` hides the line while it returns false.
  const more = { drawing: [], revisions: [], files: [] };
  const MORE_HEADS = { drawing: 'This drawing', revisions: 'Revisions', files: 'Files and settings' };
  function addMore(group, line) { more[group].push(line); more[group].sort((x, y) => (x.order ?? 50) - (y.order ?? 50)); }
  function moreSheet() {
    if (app.editing) app.commitEdit();
    const item = l => h('button', { class: 'choice with-icon', onclick: l.onclick, html: `${icon(l.icon, 26)}<span><b>${l.title}</b><span>${typeof l.text === 'function' ? l.text() : l.text}</span></span>` });
    openSheet('More', Object.keys(more).flatMap(g => {
      const lines = more[g].filter(l => !l.when || l.when());
      return lines.length ? [h('h3', { class: 'sheet-group' }, MORE_HEADS[g]), ...lines.map(item)] : [];
    }));
  }
  addMore('drawing', { order: 10, icon: 'list', title: 'Markups and report', text: 'Everything marked on this drawing, symbol counts, and the site report.', onclick: () => app.report.open() });
  addMore('drawing', { order: 20, icon: 'search', title: 'Find text', text: 'Search every page of the drawing for a word or a number.', onclick: () => app.search.open() });
  addMore('drawing', { order: 30, icon: 'scale', title: 'Drawing scale', text: () => `For measuring. This page: ${app.scales.label(app.doc.pageIndex)}.`, onclick: () => app.ui.scaleSheet() });
  addMore('revisions', { order: 10, icon: 'copy', title: 'Compare with another revision', text: 'Lay an older or newer PDF of this drawing over it to see what changed.', onclick: () => app.compare.start() });
  addMore('files', { order: 10, icon: 'doc', title: 'Text to Word', text: 'Copy the words out of this PDF into a Word file. Layout and pictures are not kept.', onclick: () => app.search.textToWord() });
  addMore('files', { order: 20, icon: 'download', title: 'Back up or restore', text: 'Save every drawing, photo and symbol on this device as one file, or bring one back.', onclick: () => app.backup.open() });
  addMore('files', { order: 30, icon: 'edit', title: 'Keyboard shortcuts', text: 'The same keys as Revu. F1 shows this list at any time.', onclick: () => app.keys.help() });
  addMore('files', { order: 40, icon: 'settings', title: 'Settings', text: 'Your name on markups, and Pencil and finger behaviour.', onclick: settingsSheet });

  // ---- settings -----------------------------------------------------------
  async function settingsSheet() {
    const name = h('input', { type: 'text', id: 'set-author', value: app.prefs.author || '', placeholder: 'e.g. A. Smith', autocomplete: 'name' });
    name.addEventListener('change', () => { app.prefs.author = name.value.trim(); store.savePrefs(app.prefs); });
    const finger = h('input', { type: 'checkbox', id: 'set-finger', checked: app.prefs.fingerDraws });
    finger.addEventListener('change', () => { app.prefs.fingerDraws = finger.checked; store.savePrefs(app.prefs); });
    const snap = h('input', { type: 'checkbox', id: 'set-snap', checked: app.prefs.snap !== false });
    snap.addEventListener('change', () => { app.prefs.snap = snap.checked; store.savePrefs(app.prefs); });
    let usage = '';
    try {
      const est = await navigator.storage.estimate();
      usage = `${(est.usage / 1048576).toFixed(1)} MB used on this device.`;
    } catch { /* not available */ }
    openSheet('Settings', [
      h('div', { class: 'field' }, h('label', { for: 'set-author' }, 'Your name on markups'), name, h('small', {}, 'Shown as the author in Revu and on the site report.')),
      h('label', { class: 'switch', for: 'set-finger' }, finger, h('span', {}, 'Draw with a finger even after using Apple Pencil')),
      h('label', { class: 'switch', for: 'set-snap' }, snap, h('span', {}, 'Snap: lines click to level and upright, symbols click into line with each other')),
      h('p', { class: 'muted' }, 'With a keyboard, the keys are the same as Revu. Press F1 for the list.'),
      h('p', { class: 'muted' }, `Redline ${app.version}. ${usage} PDFs, photos and markups stay on this device.`),
    ]);
  }

  // ---- wiring -------------------------------------------------------------
  $('btn-files').addEventListener('click', () => { if (app.editing) app.commitEdit(); showHome(true); });
  $('btn-prev').addEventListener('click', () => app.goPage(app.doc.pageIndex - 1));
  $('btn-next').addEventListener('click', () => app.goPage(app.doc.pageIndex + 1));
  $('btn-pages').addEventListener('click', pagesSheet);
  $('btn-undo').addEventListener('click', () => app.undo());
  $('btn-redo').addEventListener('click', () => app.redo());
  $('btn-list').addEventListener('click', () => app.report.open());
  $('btn-more').addEventListener('click', moreSheet);
  $('btn-export').addEventListener('click', exportSheet);
  $('btn-save').addEventListener('click', () => app.files.save());
  $('btn-fit').addEventListener('click', () => app.viewer.fit());

  app.ui = { refresh, toast, hint, busy, alert, choose, showHome, openSheet, closeSheet, closePop, polyBar, deliver, scaleSheet, pagesSheet, exportSheet, settingsSheet, addMore, openPop, icon, h };
}
