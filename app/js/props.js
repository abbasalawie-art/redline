// The properties (#props): what the tool in hand, or what is picked, is called and can be set to, and what can be done with it.
// PROPS is the one list of what applies to what. The panel Properties is propspanel.js; it takes its fields from here.
// gather() finds all there is, whatever the room; layOut() and layOutPhone() put it in the bar. On a wide PC every field has a
// place of its own, grey when it does not apply. What a narrower bar has no room for goes behind "More options": there it is
// the same button, in the list under it, or on the phone in the rows that come up. Nothing is ever left out.
//   app.ui.propButton(type, key)    one field, with its list under it: a <button class="prop">
//   app.ui.nameCount(m)             ask what a count is counting; without one, what the next will
import { icon } from './icons.js';
import { TEXT_TYPES, MEASURE_TYPES, DASHES, measureOf, fmtSize, PIN_STATUS, statusOf } from './shapes.js';
import { TOOLS, MODES, RELATIVES, TOOL_NAME, COLORS } from './tooldefs.js';
import { unlessPressed } from './panel-parts.js';
import { dueFrom, dueRule } from './trades.js';
import { dayText } from './days.js';
import * as store from './store.js';

const CAN_FAVOURITE = new Set(['cloud', 'cloudplus', 'callout', 'text', 'arrow', 'line', 'polyline', 'pen', 'hl', 'rect', 'ellipse', 'polygon', 'sketch', 'dim', 'path', 'area']);
const PLAIN_COLOUR = new Set(['pen', 'hl', 'arrow', 'line', 'polyline', 'pin', 'sig', 'count', 'many']);        // one colour, so it is just "Colour"
const ALIGNS = [
  ['left', 'Left', 'alLeft', 'L'], ['centre', 'Centre', 'alCentre', 'E'], ['right', 'Right', 'alRight', 'R'],
  ['top', 'Top', 'alTop', 'T'], ['middle', 'Middle', 'alMiddle', 'M'], ['bottom', 'Bottom', 'alBottom', 'B'],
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
/** What can be typed, and turned with the wheel, besides choosing from the list: by how much, the least and the most. */
const NUMBER = {
  width: { step: 0.5, least: 0.25, most: 100, unit: '' }, fontSize: { step: 1, least: 4, most: 400, unit: 'pt' },
  opacity: { step: 0.05, least: 0.05, most: 1, unit: '%' }, fillOpacity: { step: 0.05, least: 0.05, most: 1, unit: '%' }, scale: { step: 0.05, least: 0.05, most: 20, unit: '%' },
};

export const PROPS = {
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
  pin: ['status', 'trade', 'due', 'color', 'size'],
  count: ['color', 'size'],
  dim: ['color', 'width', 'fontSize'],
  path: ['color', 'width', 'dash', 'fontSize'],
  area: ['color', 'fill', 'fillOpacity', 'width', 'dash', 'fontSize'],
  sig: ['color', 'width'],
  sketch: ['sketchShape', 'mm', 'color', 'fill', 'fillOpacity', 'width', 'dash', 'tag', 'opacity'],
  retype: [], snip: [], legend: [], ext: [], alike: [],
};
/** The places of the bar, with a rule between them; whatever is not named here comes after, in the order of PROPS. */
const PLACE = [['color', 'width', 'dash', 'head'], ['fill', 'opacity'], ['textColor', 'fontSize', 'bold', 'talign']];
const LABEL = {
  color: 'Line', fill: 'Fill', fillOpacity: 'Fill opacity', textColor: 'Text', width: 'Width', fontSize: 'Size', head: 'Arrow', border: 'Border', bold: 'Bold', talign: 'Align',
  opacity: 'Opacity', markColor: 'Colour', scale: 'Size', rot: 'Turn', size: 'Size', shape: 'Shape', status: 'Status', trade: 'Trade', due: 'Due', row: 'Row', dash: 'Style', sketchShape: 'Shape', mm: 'True size', tag: 'Show size',
};

// What it is called in Revu, for the tooltip, and the keys of what can be done.
const IN_REVU = { color: 'Color', fill: 'Fill Color', fillOpacity: 'Fill Opacity', textColor: 'Text Color', width: 'Line Width', dash: 'Style', head: 'Line Ending', fontSize: 'Font Size', talign: 'Alignment', opacity: 'Opacity', rot: 'Rotation' };
const ACT_TIP = {
  Save: 'Save these settings as a tool of your own, My Tools in Revu', 'Line up': 'Line up, Align in Revu', Group: 'Group   Ctrl+G', Ungroup: 'Ungroup   Ctrl+Shift+G', Copy: 'Copy   Ctrl+D', Delete: 'Delete   Del', Edit: 'Edit the text   F2',
};

/**
 * What leaves the bar first when there is no room for all: what is changed least while one works. Colour, the measured value and
 * the symbol in hand stay longest. A field goes by its key, a button that does something by its words, or by the name it was given if its
 * words change ("Check the 3 left"), all others by "other". What is not named here was added by a feature: that is "added".
 */
const LEAVES = [
  'Save', 'opacity', 'fillOpacity', 'border', 'tag', 'talign', 'head', 'dash', 'rot', 'row', 'other', 'read', 'Calibrate', 'Name', 'Add more', 'Ungroup', 'size', 'scale', 'bold', 'fontSize',
  'seg', 'shape', 'sketchShape', 'textColor', 'fill', 'Counting', 'how', 'width', 'keep', 'New count', 'Scale', 'markColor', 'My settings', 'Line up', 'Group', 'Note', 'added', 'Reply', 'Edit', 'due', 'trade', 'status', 'Check', 'Check scale', 'mm', 'color', 'symbol',
];
const FIXED = 1490, WHOLE = 1360, SHORT = 1280;        // the widths of the window from which the bar of the PC shows more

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
  const props = document.getElementById('props'), pop = document.getElementById('pop'), win = document.getElementById('app');

  const swatch = c => h('span', { class: c ? 'sw' : 'sw none', style: c ? `--c:${c}` : null });
  const widthLine = w => h('span', { class: 'wline', style: `height:${Math.max(2, Math.min(12, w * 1.4))}px` });
  const pct = v => `${Math.round(v * 100)}%`;

  /** What a field can be set to, as a list; `pick` is told which. */
  function choices(key, type, val, pick) {
    if (key === 'color' || key === 'textColor' || key === 'fill' || key === 'markColor') {
      const grid = h('div', { class: 'pop-grid' });
      if (key === 'fill') grid.append(h('button', { class: 'chip swatch', 'aria-label': 'No fill', 'aria-pressed': String(val == null), onclick: () => pick(null) }, swatch(null)));
      for (const [c, name] of COLORS) grid.append(h('button', { class: 'chip swatch', 'aria-label': name, title: name, 'aria-pressed': String(val === c), onclick: () => pick(c) }, swatch(c)));
      return grid;
    }
    if (key === 'mm') return sizePicker(val, pick);
    // What the Pin tool keeps of a date is how many days ahead it was; a pin has the day.
    if (key === 'trade' || key === 'due') return h('div', { class: 'pop-chips' }, app.defects.choices(key, ofTool(key) ? dueFrom(val) : val, (v, days) => pick(ofTool(key) ? dueRule(v, days) : v)));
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
    else if (key === 'status') for (const [v, st] of Object.entries(PIN_STATUS)) row.append(h('button', { class: 'chip', 'aria-pressed': String(val === v), onclick: () => pick(v) }, st.color ? swatch(st.color) : null, st.label));
    else if (key === 'talign') for (const [v, name] of TEXT_ALIGNS) row.append(h('button', { class: 'chip', 'aria-pressed': String((val || 'left') === v), onclick: () => pick(v) }, name));
    else if (key === 'row') chips(ROWS, v => (v === 1 ? 'One at a time' : `${v} in a row`));
    else if (key === 'dash') for (const [id, d] of Object.entries(DASHES)) row.append(h('button', { class: 'chip col', 'aria-pressed': String(val === id), html: `${dashIcon(id)}<span>${d.label}</span>`, onclick: () => pick(id) }));
    return row;
  }

  /** With no pin picked the date is a rule for the next ones: { days } or { on }. */
  const ofTool = key => key === 'due' && !app.picked().length;
  const dueWords = v => (ofTool('due') && v && v.days ? `${v.days} days` : dayText(ofTool('due') ? dueFrom(v) : v, { year: false }));
  /** What a field stands at; null where several differ. The status is one that several pins can share as well: only pins have one. */
  function valueOf(key) {
    const many = app.picked();
    if (key !== 'status' || many.length < 2) return app.propValue(key);
    const all = new Set(many.filter(m => m.type === 'pin').map(statusOf));
    return all.size === 1 ? [...all][0] : null;
  }
  const isPin = m => m.type === 'pin';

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

  // ---- a number: turned with the wheel, or typed --------------------------------------------------------------------------
  const isPct = key => NUMBER[key].unit === '%';
  /** How much wider a line is drawn than its number says, because the sheet is a big one. */
  const sheetFactor = () => (app.picked()[0] || app.optionsOf(app.tool)).k || app.doc.pageInfo.k;
  /** The number a field stands at now. "Auto" is a size as well. */
  function realOf(key, type) {
    const v = app.propValue(key);
    return v === 'auto' ? (MEASURE_TYPES.has(type) ? 10 : 12) * (app.optionsOf(app.tool).k || app.doc.pageInfo.k) : v ?? 1;
  }
  /** What was typed: "2", "2,75", "40%", "0.35 mm". Null if it is no number, or one of something else. With a unit it is what is on the paper. */
  function read(key, text) {
    const [, n = '', unit = ''] = /^(\d*[.,]?\d+|\d+[.,])\s*(%|pt|mm)?$/i.exec(text) || [], v = parseFloat(n.replace(',', '.'));
    if (!(v > 0) || (unit && (unit === '%') !== isPct(key))) return null;
    if (!unit || unit === '%') return isPct(key) ? v / 100 : v;
    return (/mm/i.test(unit) ? (v * 72) / 25.4 : v) / (key === 'width' ? sheetFactor() : 1);
  }
  const inBounds = (key, v) => { const n = NUMBER[key]; return Math.round(Math.max(n.least, Math.min(n.most, v)) * 100) / 100; };
  /** One step up or down, always to a whole step. */
  function stepped(key, type, dir) {
    const step = key === 'width' && type === 'hl' ? 2 : NUMBER[key].step, at = Math.round((realOf(key, type) / step) * 1000) / 1000;
    return inBounds(key, (dir > 0 ? Math.floor(at + 1) : Math.ceil(at - 1)) * step);
  }
  let turned = { key: '', sel: '', step: null, at: 0 }, roll = { key: '', sum: 0, at: 0 };
  /** One notch after another is one change, and one step back. */
  function turnTo(key, value) {
    const sel = app.picked().map(m => m.id).join(), top = () => app.undoStack[app.undoStack.length - 1], was = top(), n = app.undoStack.length, now = Date.now();
    const more = sel && turned.sel === sel && turned.key === key && now - turned.at < 1000 && turned.step === was && !app.redoStack.length;
    app.setProp(key, value);
    if (more && (app.undoStack.length > n || top() !== was)) app.dropUndo();
    turned = { key, sel, step: top(), at: now };
  }
  function onWheel(e, key, type) {
    if (e.ctrlKey || !e.deltaY) return;
    e.preventDefault(); e.stopPropagation();
    const now = Date.now();
    if (roll.key !== key || now - roll.at > 400) roll = { key, sum: 0, at: now };
    // A notch of a wheel is 100 or more. A touchpad sends many small ones, which add up.
    roll.sum += e.deltaMode ? e.deltaY * 40 : e.deltaY; roll.at = now;
    if (Math.abs(roll.sum) < 60) return;
    if (app.propValue(key) == null && app.picked().length > 1) return void (roll.sum = 0);          // they differ: a step up would make them all the same
    const dir = roll.sum < 0 ? 1 : -1, to = stepped(key, type, dir);
    roll.sum = 0;
    if (pop.dataset.key === key) closePop();
    if (to !== app.propValue(key)) turnTo(key, to);
  }

  let typing = null;                // the number being typed: { input, use }
  /** The list of a field, and under it a place to type any other number. `begin`: what has been typed already. */
  function withNumber(list, key, type, pick) {
    const n = NUMBER[key], unit = key === 'width' ? (sheetFactor() === 1 ? 'pt or mm' : 'or mm') : n.unit, val = app.propValue(key), was = typeof val === 'number' ? String(isPct(key) ? Math.round(val * 100) : val) : '';
    const input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: was, placeholder: val === 'auto' ? 'Auto' : null, 'aria-label': `${LABEL[key]}, any other number` });
    const use = quiet => {
      const text = input.value.trim(), v = read(key, text);
      if (text === was) return quiet ? null : closePop();
      typing = null;
      if (key === 'fontSize' && /^auto$/i.test(text)) return pick('auto');
      if (v) return pick(inBounds(key, v));
      typing = { input, use };
      if (!quiet) toast('Type a number');
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); use(false); } });
    // The keyboard of a tablet is put away with a key of its own: that counts as well.
    input.addEventListener('blur', e => { if (!pop.hidden && document.hasFocus() && !pop.contains(e.relatedTarget)) use(true); });
    typing = { input, use };
    return h('div', { class: 'size-pick' }, list, h('label', { class: 'row tight any-number' }, h('span', { class: 'muted' }, 'Any other'), input, h('span', { class: 'muted' }, unit)));
  }
  // A press beside the list puts it away. What has been typed there by then is used, not lost. (Before ui.js closes it.)
  window.addEventListener('pointerdown', e => { if (typing && !pop.hidden && pop.contains(typing.input) && !pop.contains(e.target)) typing.use(true); }, true);

  /** Open the list of a field. `typed`: a digit that was pressed on it. `byMouse`: one can type at once. */
  function openField(b, type, key, { typed = null, byMouse = false } = {}) {
    if (!pop.hidden && pop.dataset.key === key && !typed) return closePop();
    // After a mouse the next key is for the drawing again, not for the field.
    const many = app.picked().length > 1, set = v => (many && key === 'status' ? app.defects.change(app.picked().filter(isPin), { status: v }) : app.setProp(key, v));
    const pick = v => { closePop(); if (byMouse && props.contains(document.activeElement)) document.activeElement.blur(); set(v); };
    const list = choices(key, type, valueOf(key), pick);
    pop.dataset.key = key;
    openPop(b, NUMBER[key] ? withNumber(list, key, type, pick) : list);
    const input = NUMBER[key] && pop.querySelector('.any-number input');
    if (!input || app.editing || !(typed || byMouse)) return;
    input.focus({ preventScroll: true });
    if (typed) input.value = typed; else input.select();
  }

  // ---- the parts ------------------------------------------------------------------------------------------------------------
  const pic = html => { const t = h('span', { html }); return t.firstElementChild; };
  const caret = () => pic(icon('caret', 14).replace('class="ic"', 'class="ic car"'));
  const nameOfField = (type, key) => (key === 'color' && (PLAIN_COLOUR.has(type) || MEASURE_TYPES.has(type)) ? 'Colour' : LABEL[key]);
  /** The PC says on the picture what it is, what Revu calls it, and what else can be done with it. */
  function fieldTip(label, key) {
    if (!app.look.pc) return null;
    const theirs = IN_REVU[key] && IN_REVU[key] !== label ? `, ${IN_REVU[key]} in Revu` : '';
    return `${label}${theirs}${NUMBER[key] ? '. Turn the wheel over it, or click and type a number' : ''}`;
  }

  /** One field: its name, its value, and on the PC a small arrow where a list drops down from it. */
  function propButton(type, key) {
    const val = valueOf(key), flips = key === 'border' || key === 'tag' || key === 'bold', label = nameOfField(type, key);
    const b = h('button', { class: 'prop', 'data-key': key, 'aria-label': label, title: fieldTip(label, key), 'aria-pressed': flips ? String(!!val) : null, 'aria-haspopup': flips ? null : 'true' });
    b.append(h('span', { class: 'lbl' }, label));
    if (key === 'color' || key === 'textColor' || key === 'fill' || key === 'markColor') b.append(type === 'many' && val == null ? h('span', { class: 'sw mixed' }) : swatch(val));
    else if (key === 'width') b.append(widthLine(type === 'hl' ? val / 3 : val), h('span', { class: 'figure' }, val == null ? '–' : String(val)));
    else if (key === 'fontSize') b.append(val === 'auto' ? 'Auto' : `${Math.round(val * 10) / 10} pt`);
    else if (key === 'head') b.append(pic(headIcon(val)), h('span', { class: 'none-word' }, val === 'none' ? 'None' : ''));
    else if (key === 'dash') b.append(pic(dashIcon(val || 'solid')));
    else if (key === 'opacity' || key === 'fillOpacity' || key === 'scale') b.append(val == null ? 'Mixed' : pct(val));
    else if (key === 'rot') b.append(`${val}°`);
    else if (key === 'size') b.append((PIN_SIZES.find(s => s[0] === val) || [0, pct(val)])[1]);
    else if (key === 'shape') b.append((CLOUD_SHAPES.find(s => s[0] === (val || 'box')) || CLOUD_SHAPES[0])[1]);
    else if (type === 'many' && val == null && ['status', 'trade', 'due'].includes(key)) b.append('Mixed');
    else if (key === 'status') { const st = PIN_STATUS[val] || PIN_STATUS.open; if (st.color) b.append(swatch(st.color)); b.append(st.label); }
    else if (key === 'trade') b.append(h('span', { class: 'named' }, val || 'None'));
    else if (key === 'due') b.append(dueWords(val) || 'None');
    else if (key === 'talign') { const at = TEXT_ALIGNS.find(x => x[0] === val) || TEXT_ALIGNS[0]; b.append(h('span', { class: 'word' }, at[1]), pic(icon({ left: 'alLeft', center: 'alCentre', right: 'alRight' }[at[0]], 20))); }
    else if (key === 'row') b.append((val || 1) > 1 ? String(val) : 'Off');
    else if (key === 'sketchShape') b.append((SKETCH_SHAPES.find(x => x[0] === val) || SKETCH_SHAPES[0])[1]);
    else if (key === 'mm') b.append(val ? fmtSize(val) : '');
    if (!flips) b.append(caret());
    b.addEventListener('click', e => (flips ? app.setProp(key, !val) : openField(b, type, key, { byMouse: app.look.pc && e.detail > 0 && e.pointerType === 'mouse' })));
    if (NUMBER[key]) {
      b.addEventListener('wheel', e => onWheel(e, key, type), { passive: false });
      // With the cursor on it, reached with the Tab key, a digit begins the number. (1 to 9 are the saved tools otherwise.)
      b.addEventListener('keydown', e => { if (/^[\d.,]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && b.matches(':focus-visible')) { e.preventDefault(); e.stopPropagation(); openField(b, type, key, { typed: e.key }); } });
    }
    return b;
  }
  /** The place of a field that does not apply to this: grey, and not a `.prop`, so nobody takes it for one that can be set. */
  function offField(key) {
    const label = key === 'color' ? 'Colour' : LABEL[key];
    const b = h('button', { class: 'prop-off', disabled: true, 'data-place': key, 'aria-label': label, title: `${label}: not for this` }, h('span', { class: 'lbl' }, label));
    if (key === 'color' || key === 'textColor' || key === 'fill') b.append(swatch(key === 'fill' ? null : 'currentColor'));
    else if (key === 'dash') b.append(pic(dashIcon('solid')));
    else if (key === 'head') b.append(pic(headIcon('closed')));
    else if (key === 'talign') b.append(pic(icon('alLeft', 20)));
    else if (key !== 'bold') b.append({ width: '1', opacity: '100%', fontSize: 'Auto' }[key]);
    if (key !== 'bold') b.append(caret());
    return b;
  }

  /** The Pin tool stays in the hand after a pin. Whoever wants Select again after each says so here; it always stands under "More options". */
  const putDown = () => h('button', {
    class: 'prop', 'data-key': 'stay', 'aria-pressed': String(app.prefs.tools.pin.stay === false), html: `<span class="tick">${app.prefs.tools.pin.stay === false ? icon('check', 18) : ''}</span><span>Put the tool down after each pin</span>`,
    onclick: () => { const { pin } = app.prefs.tools; pin.stay = pin.stay === false; app.savePrefs(); refresh(); },
  });
  /**
   * The lock keeps the tool in the hand after a markup has been made. On the phone it stands among the options, with words. The Pin tool
   * stays by itself: its lock is the same switch as "Put the tool down after each pin", so that the two never say different things.
   */
  const lock = words => {
    const pin = app.tool === 'pin' && app.prefs.tools.pin, on = pin ? pin.stay !== false : app.lock;
    return h('button', {
      class: words ? 'prop keep' : 'keep', 'aria-label': 'Keep this tool in the hand', title: app.look.pc ? 'Keep this tool in the hand, Reuse in Revu' : null, 'aria-pressed': String(on), html: `${icon(on ? 'lock' : 'unlock', 18)}${words ? '<span>Keep in hand</span>' : ''}`,
      onclick: () => { if (pin) { pin.stay = !on; app.savePrefs(); } else app.lock = !on; refresh(); toast(!on ? 'Tool stays on until you change it' : `Back to Select after each ${pin ? 'pin' : 'markup'}`); },
    });
  };
  /** First of all: what this is about, and the lock. `n`: a number after a name, which is to be read whole however long the name. */
  function heading(words, picture, { theirs = false, tool = null, n = null, tip = null } = {}) {
    const all = n === null ? words : `${words}: ${n}`, dot = theirs ? words.lastIndexOf(' · ') : -1;
    // Whose it is stands by itself, so that the PC can put it under what it is.
    const said = dot < 0 ? [words] : [h('span', { class: 'what' }, words.slice(0, dot)), h('span', { class: 'dot' }, ' · '), h('span', { class: 'whose' }, words.slice(dot + 3))];
    const e = h('div', { class: theirs ? 'prop-title theirs' : 'prop-title', title: app.look.pc ? tip || all : null, html: picture ? icon(picture) : '' }, h('span', { class: 'words' }, said));
    if (n !== null) e.append(h('span', { class: 'n' }, `: ${n}`));
    if (tool && !app.look.phone) e.append(lock());
    return e;
  }
  const PICTURE = { ...Object.fromEntries(TOOLS.map(t => [t.id, t.icon])), retype: 'text', alike: 'tag', stamp: 'kit', sig: 'sign', legend: 'legend', ext: 'edit' };

  // What everybody knows by its picture has no words in the bar, only in the tooltip.
  const PLAIN = new Set(['copy', 'trash', 'star', 'group', 'ungroup', 'alMiddle']);
  /** `id`: what it goes by in LEAVES, if its words are not always the same. */
  const act = (name, label, onclick, cls = '', id = null) => h('button', { class: `prop act ${PLAIN.has(name) ? '' : 'said'} ${cls}`, 'data-act': label, 'data-id': id, 'aria-label': label, title: app.look.pc ? ACT_TIP[label] || label : null, html: `${icon(name, 22)}<span>${label}</span>`, onclick });
  /** The five at the right-hand end keep their places too. */
  const ENDS = [['Save', 'star'], ['Line up', 'alMiddle'], ['Group', 'group'], ['Copy', 'copy'], ['Delete', 'trash']];
  const offAct = ([label, name], why) => h('button', { class: 'prop-off act', disabled: true, 'data-act': label, 'aria-label': label, title: why ? `${label}: ${why}` : app.look.pc ? { Save: 'Save these settings as a tool of your own: first take a tool', 'Line up': 'Line up: first pick two', Group: 'Group: first pick two' }[label] || `${label}: first pick something` : null, html: `${icon(name, 22)}<span>${label}</span>` });
  const rule = () => h('i', { class: 'prop-rule' });

  const lineUp = () => {
    const b = act('alMiddle', 'Line up', () => {
      if (!pop.hidden && pop.dataset.key === 'align') return closePop();
      const row = h('div', { class: 'pop-row line-up' }), choice = (name, picture, key, onclick) => h('button', { class: 'chip col', title: key && app.look.pc ? `${name}   Ctrl+Alt+${key}` : null, html: `${icon(picture, 22)}<span>${name}</span>`, onclick: () => { closePop(); onclick(); } });
      row.append(...ALIGNS.map(([id, name, picture, key]) => choice(name, picture, key, () => app.align(id))), choice('Space across', 'spreadH', null, () => app.spread('across')), choice('Space down', 'spreadV', null, () => app.spread('down')));
      pop.dataset.key = 'align';
      openPop(b, row);
    });
    return b;
  };

  // ---- all there is for what is in the hand, or picked --------------------------------------------------------------------------
  /**
   * { title, fam, value, fields, own, rare, acts, ends }: `fields` are those with a place of their own ({ key: button }), `own` what this
   * tool has besides, `rare` what always stands under "More options", `acts` what can be done, `ends` the five at the end, those that
   * can be used now.
   */
  function gather() {
    const many = app.picked(), all = { title: null, fam: null, value: [], fields: {}, own: [], rare: [], acts: [], ends: {}, picked: many.length };
    const known = new Set(PLACE.flat()), put = (type, keys) => { for (const k of keys) if (known.has(k)) all.fields[k] = propButton(type, k); else all.own.push(propButton(type, k)); };
    const copyAndDelete = () => [act('copy', 'Copy', () => app.duplicateSelected()), act('trash', 'Delete', () => app.deleteSelected(), 'danger')];
    const m = app.selected(), type = m ? m.type : app.tool, tool = m || many.length ? null : type;
    if (app.look.phone) {
      // On the phone its relatives stand beside it as words.
      const first = many.length ? 'select' : MODES[type] ? MODES[type].ways[0][0] : type;             // the one that stands for the two of a button
      const set = RELATIVES.find(r => r.includes(first));
      if (set) all.fam = h('div', { class: 'fam', role: 'group' }, set.map(id => h('button', { 'aria-pressed': String(many.length ? id === app.tool : id === first), onclick: () => app.setTool(id) }, TOOL_NAME[id])));
    }
    if (many.length > 1) {
      // Several at once: what they can share, and what can be done with them together.
      const oneGroup = many.every(x => x.group && x.group === many[0].group), sheets = new Set(many.map(x => x.page)).size;
      // The list of markups picks over several sheets. What has to do with where they lie is for one.
      const why = app.onOneSheet?.() === false ? `these are on ${sheets} sheets, pick on one` : null;
      all.title = heading(oneGroup ? `Group of ${many.length}` : `${many.length} picked`, oneGroup ? 'group' : 'select', { tip: sheets > 1 ? `${many.length} picked on ${sheets} sheets` : null });
      put('many', [...['color', 'width', 'dash', 'opacity'].filter(key => many.some(x => app.sharedValue(x, key) !== undefined)), ...(many.some(isPin) ? ['status', 'trade', 'due'] : [])]);
      app.extPics.want(many);
      const ungroup = many.some(x => x.group) ? act('ungroup', 'Ungroup', () => app.ungroup()) : null, [copy, trash] = copyAndDelete();
      all.acts.push(...app.revuPanel.actions(many), ...(ungroup && !oneGroup ? [ungroup] : []));
      all.ends = { 'Line up': why ? offAct(ENDS[1], why) : lineUp(), Group: oneGroup ? ungroup : why ? offAct(ENDS[2], why) : act('group', 'Group', () => app.group()), Copy: copy, Delete: trash };
      return all;
    }
    const line = m && m.type === 'arrow' && m.head === 'none', theirs = app.revuPanel.title(m);
    all.title = heading(theirs || (m && m.type === 'stamp' ? m.name || 'Symbol' : m && m.type === 'pin' ? `Pin ${m.n}` : m && m.type === 'count' ? m.label || 'Count' : line ? 'Line' : TOOL_NAME[type] || ''),
      line ? 'line' : PICTURE[type], { theirs: !!theirs, tool, n: m && m.type === 'count' && !theirs ? m.pts.length : null });
    if (type === 'select' || type === 'lasso') return all;
    // Two tools behind one button.
    const ways = m || !MODES[type] ? [] : MODES[type].ways.filter(([id]) => id !== 'alike' || app.alike.ready);
    if (ways.length > 1) all.own.push(h('div', { class: 'seg', 'data-key': type === 'count' || type === 'alike' ? 'how' : null, role: 'group', 'aria-label': MODES[type].about }, ways.map(([id, name]) => h('button', { 'aria-pressed': String(id === type), onclick: () => app.setTool(id) }, name))));
    if (!m && type === 'stamp') all.own.push(app.kit.currentButton());
    if (!m && type === 'sig') all.own.push(h('button', { class: 'prop', onclick: () => app.kit.signaturePad() }, 'New signature'));
    if (m && MEASURE_TYPES.has(type)) {
      const q = measureOf(m), round = type === 'area' ? ` · ${Math.round(q.length * 100) / 100} m round` : '';
      all.value.push(h('div', { class: 'tip strong' }, type === 'sketch' ? `${Math.round(q.area * 100) / 100} m²` : q.label, round ? h('span', { class: 'round' }, round) : null));
    }
    if (!m && type === 'count') {
      // The running total, and what is being counted.
      const c = app.tools.counting, label = c ? c.label : app.optionsOf('count').label;
      if (c) all.value.push(h('div', { class: (c.label || '').length > 12 ? 'tip strong long' : 'tip strong' }, h('span', { class: 'words' }, c.label || 'Counted'), h('span', { class: 'n' }, `: ${c.pts.length}`)));
      all.own.push(h('button', { class: 'prop', 'data-key': 'counting', title: app.look.pc ? 'What is being counted' : null, onclick: () => nameCount(c) }, h('span', { class: 'lbl' }, 'Counting'), h('span', { class: 'named' }, label || 'not named')));
      if (c) all.own.push(h('button', { class: 'prop', 'data-key': 'newcount', onclick: () => { app.tools.resetCount(); refresh(); toast('The next tap starts a new count'); } }, 'New count'));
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
    if (keys.includes('mode')) all.own.push(app.kit.modeSwitch(app.propValue('mode'), v => app.setProp('mode', v)));
    put(type, keys.filter(k => k !== 'mode'));
    if (!m && type === 'pin') all.rare.push(putDown());
    if (!m && MEASURE_TYPES.has(type)) all.own.push(h('button', { class: 'prop', 'data-key': 'pagescale', title: app.look.pc ? 'Drawing scale, Page Scale in Revu' : null, onclick: () => app.ui.scaleSheet() }, h('span', { class: 'lbl' }, 'Scale'), app.scales.label(app.doc.pageIndex), caret()));

    const actions = [];
    if (m) {
      if (TEXT_TYPES.has(m.type) && m.box) actions.push(act('edit', 'Edit', () => app.atMarkup(m, app.startEdit)));
      if (m.type === 'pin') actions.push(act('camera', 'Note', () => app.pins.open(m)));
      if (m.type === 'count') actions.push(act('edit', 'Name', () => nameCount(m)), act('plus', 'Add more', () => app.atMarkup(m, x => { app.setTool('count'); app.tools.continueCount(x.id); refresh(); })));
      if (m.type === 'dim') actions.push(act('scale', 'Calibrate', () => app.atMarkup(m, x => app.scales.calibrate(x))));
      actions.push(...app.revuPanel.actions(m), ...copyAndDelete());
    } else if (CAN_FAVOURITE.has(type)) actions.push(act('star', 'Save', () => app.kit.addFavourite(type)));

    // A feature can add its own here: fields go into the bar itself, buttons into the list.
    props.replaceChildren(all.title, ...all.value, ...Object.values(all.fields), ...all.own);
    const mine = new Set(props.children);
    app.emit('props', { m, type, props, actions, act });
    const symbol = app.look.pc && props.querySelector('.sym-now');
    if (symbol && !symbol.title) symbol.title = symbol.textContent;                 // its name may be cut in the bar
    for (const e of [...props.children]) if (!mine.has(e)) (e.classList.contains('tip') ? all.value : all.own).push(e);
    for (const b of actions) {
      const name = b.dataset.act;
      if (name === 'My settings') all.own.push(b); else if (ENDS.some(e => e[0] === name)) all.ends[name] = b; else all.acts.push(b);
    }
    const like = line ? 'line' : type;
    if (m && CAN_FAVOURITE.has(like)) all.ends.Save = act('star', 'Save', () => app.kit.addFavourite(like, app.kit.styleOf(m)));
    return all;
  }

  // ---- in the bar -------------------------------------------------------------------------------------------------------------------
  /** What an element of the bar goes by in LEAVES. */
  const idOf = e => e.dataset.id || e.dataset.act || { counting: 'Counting', newcount: 'New count', pagescale: 'Scale' }[e.dataset.key] || e.dataset.key
    || (e.matches('.keep') ? 'keep' : e.matches('.rv-wide') ? 'read' : e.matches('.rv') ? 'status' : e.matches('.seg') ? 'seg' : e.matches('.sym-now') ? 'symbol' : 'other');
  const rank = e => { const i = LEAVES.indexOf(idOf(e)); return i < 0 ? LEAVES.indexOf('added') : i; };
  const leavingOrder = list => list.map((e, i) => [rank(e), -i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  const over = () => props.scrollWidth > props.clientWidth;
  let away = { options: { fields: [], acts: [] }, acts: { fields: [], acts: [] } };           // behind "More options", and on the iPad behind "…"

  const moreButton = (which = 'options') => {
    const b = h('button', which === 'acts' ? { class: 'prop act more-acts', 'aria-label': 'More actions', 'aria-haspopup': 'true', html: icon('more', 22) }
      : { class: 'prop act more-options', 'aria-label': 'More options', title: app.look.pc ? 'More options: what this window has no room for' : null, 'aria-haspopup': 'true', html: icon('props', 22) });
    b.addEventListener('click', () => {
      const key = `more ${which}`;
      if (!pop.hidden && pop.dataset.key === key) return closePop();
      const list = h('div', { class: 'more-list', 'data-which': which, role: 'group', 'aria-label': b.getAttribute('aria-label') });
      fill(list);
      // What does something is done, and the list goes. A field opens its choices here instead, a switch shows what it is now.
      list.addEventListener('click', e => { if (e.target.closest('.act') && list.isConnected && pop.dataset.key === key) closePop(); });
      openPop(b, list);
      pop.dataset.key = key;
    });
    return b;
  };
  function fill(list) {
    const { fields, acts } = away[list.dataset.which];
    list.replaceChildren(...fields, ...(fields.length && acts.length ? [h('i', { class: 'prop-rule' })] : []), ...acts);
  }

  /** An area says how far it is round as well. That half is taken off its value, as a line for "More options". */
  function roundOf(values) {
    const out = [];
    for (const e of values) { const round = e.querySelector('.round'); if (round) { round.remove(); out.push(h('div', { class: 'also' }, round.textContent.replace(' · ', ''))); } }
    return out;
  }

  /** The bar of the PC and of the iPad: one line. `noGrey`: also in a wide window without the places that do not apply. */
  function layOut(all, noGrey = false) {
    // The two ways of counting take the room of the grey places: of those the Count tool has the colour only, and what it is counting and
    // the size of its ticks are to stay in view. All alike has not even a colour: a grey one, so that the two do not move apart.
    const pad = app.look.pad, wide = app.look.pc ? win.clientWidth : 0, ways = all.own.some(e => e.dataset.key === 'how'), roomy = wide >= FIXED;
    const size = pad ? 'pad' : roomy && !noGrey && !ways ? 'fixed' : wide >= WHOLE ? 'whole' : wide >= SHORT ? 'short' : 'least', fixed = size === 'fixed';
    props.dataset.room = size;
    const sets = PLACE.map(keys => keys.map(k => all.fields[k] || (fixed || (ways && !pad && k === 'color') ? offField(k) : null)).filter(Boolean));
    if (fixed) for (const [i, keys] of PLACE.entries()) keys.forEach((k, j) => { sets[i][j].dataset.place = k; });
    // What is measured stands after the name. Where every field has its place it begins the free part behind them instead, so that
    // nothing moves for it.
    let lead = roomy ? [] : all.value;
    const own = roomy ? [...all.value, ...all.own] : [...all.own], acts = [...all.acts];
    sets.push(own);
    let ends = ENDS.map(e => all.ends[e[0]] || (!pad && wide >= SHORT ? offAct(e) : null)).filter(Boolean), hidden = [];
    if (fixed) ends.forEach((b, i) => { b.dataset.place = ENDS[i][0]; });
    if (pad && all.picked) {
      // On the iPad Copy, Delete and "…" stand where the star was; several can be lined up and grouped at once if there is room.
      const one = all.picked < 2;
      hidden = ENDS.slice(0, 3).filter(e => (e[0] === 'Save' ? all.ends.Save : one)).map(e => all.ends[e[0]] || offAct(e));
      ends = ENDS.slice(3).map(e => all.ends[e[0]]);
      if (!one) acts.push(all.ends['Line up'], all.ends.Group);
    }
    const also = [...all.rare], star = !all.picked || size === 'least' ? all.ends.Save : null, folded = [], options = moreButton(), dots = pad && all.picked ? moreButton('acts') : null;
    if (app.look.pc && all.rare.length) options.title = 'More options';             // there is room, but they are asked for once in a while
    const show = () => {
      const isAct = b => b.classList.contains('act') && b.dataset.act !== 'My settings', left = b => !folded.includes(b);
      const inBar = sets.map(set => set.filter(left)).filter(set => set.length), more = also.length > 0 || folded.some(b => !dots || !isAct(b)), doing = acts.filter(left), end = ends.filter(left);
      const right = [more && (!pad || all.picked) ? options : null, ...doing, !pad && doing.length && end.length ? rule() : null, ...end, more && pad && !all.picked ? options : null, dots].filter(Boolean);
      props.replaceChildren(all.title, ...lead, ...inBar.flatMap((set, i) => (i || (lead.length && !fixed) ? [rule(), ...set] : set)), h('div', { class: 'spacer' }), ...(right.length ? [h('div', { class: 'actions' }, right)] : []));
      const inOrder = [...sets.flat(), ...acts, ...ends].filter(b => !left(b)), gone = inOrder.filter(isAct);
      away = { options: { fields: [...also, ...inOrder.filter(b => !isAct(b)).map(b => (b.matches('.keep') ? lock(true) : b))], acts: dots ? [] : gone }, acts: { fields: [], acts: dots ? [...gone, ...hidden] : [] } };
    };
    props.classList.remove('tight');
    show();
    if (!over()) return;
    // First the words of the buttons go and the second half of a measured value, then buttons, until all that is left has room.
    props.classList.add('tight');
    // A legend has none of the places, only fields of its own: rather those in view than ten grey ones.
    if (fixed && over() && (app.selected() || {}).type === 'legend') return layOut(all, true);
    if (over()) { also.push(...roundOf(all.value)); if (also.length) show(); }
    const value = all.value.find(e => !e.matches('.ts-held')) || all.value[0];
    if (over() && fixed && value) {
      // Before anything leaves, what it measures or counts takes the place of its name, beside its picture. The lock goes on, and
      // where a tool of a tool set is counting, its number is enough.
      for (const e of all.value) if (e !== value) { own.splice(own.indexOf(e), 1); also.push(h('div', { class: 'also' }, e.textContent)); }
      const keep = all.title.querySelector('.keep'), room = all.title.getBoundingClientRect().width - 36;
      own.splice(own.indexOf(value), 1, ...(keep ? [keep] : [])); lead = [value];
      all.title.classList.add('silent'); all.title.style.width = '36px';
      show();
      const cut = value.matches('.ts-held') || !!value.querySelector('.words');
      value.style.flex = `0 0 ${cut ? room : Math.max(room, value.getBoundingClientRect().width)}px`; value.style.maxWidth = 'none';
    }
    // The symbol in the hand does not leave: others go for its name, then the name is cut, and at the very end its picture stands alone.
    const symbol = all.own.find(e => e.matches('.sym-now')), least = w => { symbol.style.flex = 'none'; const full = symbol.offsetWidth; symbol.style.flex = ''; symbol.style.minWidth = `${Math.min(w, full)}px`; };
    if (symbol) least(130);
    const order = leavingOrder([...sets.flat(), ...acts, ...(star && (pad || size === 'least') ? [star] : [])].filter(b => b !== symbol && !b.matches('.tip') && !b.dataset.place));
    for (let missing = props.scrollWidth - props.clientWidth; missing > 0 && order.length; missing = props.scrollWidth - props.clientWidth) {
      while (missing > 0 && order.length) { const b = order.shift(); missing -= b.offsetWidth; folded.push(b); }
      show();
    }
    if (symbol && over()) least(86);
    if (symbol && over()) { symbol.style.minWidth = ''; symbol.classList.add('bare'); }
    // Beside the fixed places the room is small and the fields are wide: where one has gone, a smaller one may stand after all.
    if (fixed) for (const b of [...folded].reverse()) { const at = folded.indexOf(b); folded.splice(at, 1); show(); if (over()) { folded.splice(at, 0, b); show(); } }
    props.classList.remove('tight');
    if (over()) props.classList.add('tight');
  }

  // ---- the phone --------------------------------------------------------------------------------------------------------------------
  // A row of 52 px: what is most needed. The rest is there too, but takes no room until "More options" brings it up over the row.
  // It is not taken out of the page: whoever goes on with the Tab key, or reads the page, comes to it, and it opens.
  let open = false, about = [];
  const SNAPS = new Set(['dim', 'path', 'area', 'line', 'arrow', 'polyline', 'sketch']);
  function setOpen(on) {
    open = on;
    props.classList.toggle('open', on);
    const b = props.querySelector('.more-options');
    if (b) b.setAttribute('aria-expanded', String(on));
    if (on) props.scrollTop = props.scrollHeight;
  }
  props.addEventListener('focusin', e => { if (app.look.phone && !open && e.target.closest('.rest')) setOpen(true); });
  // The keys are set up after this, in the same breath.
  queueMicrotask(() => app.keys.onEsc(45, () => { if (!app.look.phone || !open) return false; setOpen(false); return true; }));
  function layOutPhone(all) {
    delete props.dataset.room;
    const { picked, title, fam, value } = all, take = (list, test) => { const i = list.findIndex(test); return i < 0 ? null : list.splice(i, 1)[0]; };
    const fields = [...PLACE.flat().map(k => all.fields[k]).filter(Boolean), ...all.own], acts = [...all.acts], ends = { ...all.ends };
    // First what it is about: the measured value, the symbol in hand, or the relatives of the tool with it among them. The two ways of
    // counting are the first of the rest.
    const symbol = take(fields, e => e.matches('.sym-now')), how = take(fields, e => e.dataset.key === 'how');
    const said = !!symbol || value.length > 0, front = [title, ...value, ...(symbol ? [symbol] : [])], rest = how ? [how] : [];
    rest.push(...roundOf(value));
    if (fam && !picked) (said ? rest : front).push(fam);
    title.classList.toggle('silent', !title.classList.contains('theirs') && (picked ? value.length > 0 : !!fam || said));
    if (!picked && app.tool !== 'pin') rest.push(lock(true));                     // the Pin tool has a line of its own for that
    const status = picked && take(fields, e => e.dataset.key === 'status');
    if (status) front.push(status);
    const copy = ends.Copy, align = picked > 1 ? ends['Line up'] : null, reply = picked ? take(acts, b => b.matches('.rv:not(.rv-wide)')) : null, doing = picked ? [align || take(acts, b => b.dataset.act === 'Edit' || b.dataset.act === 'Note' || b.dataset.id === 'Check'), reply, copy, ends.Delete].filter(Boolean) : [];
    for (const b of doing) if (ends[b.dataset.act] === b) delete ends[b.dataset.act];
    const box = doing.length ? h('div', { class: 'actions' }, doing) : null;
    const snap = !picked && SNAPS.has(app.tool) ? h('button', { class: 'prop act snap-now', 'aria-label': 'Snap', 'aria-pressed': String(app.snap.on), onclick: () => { app.snap.toggle(); toast(app.snap.on ? 'Snap is on' : 'Snap is off'); }, html: icon('s-end', 24) }) : null;
    const first = ['color', 'textColor', 'markColor', 'fill'].find(k => fields.some(e => e.dataset.key === k)), colour = first ? take(fields, e => e.dataset.key === first) : null;
    const spacer = h('div', { class: 'spacer' }), row = [...front, box, spacer, snap || colour ? rule() : null, snap, colour].filter(Boolean);
    const more = h('button', { class: `prop act more-options${acts.some(b => b.dataset.act === 'Check scale') ? ' warn' : ''}`, 'aria-label': 'More options', 'aria-expanded': String(open), html: icon('props', 24), onclick: () => { closePop(); setOpen(!open); } });
    fields.sort((a, b) => LEAVES.indexOf(idOf(b)) - LEAVES.indexOf(idOf(a)));

    props.classList.remove('open', 'tight');
    props.replaceChildren(...row, more);
    if (over()) props.classList.add('tight');
    // Which pin it is has to be read, also one of a colleague: "Pin 21" beside "Not accepted" is worth more than Copy and Reply in the row.
    if (status && app.picked().every(m => m.type === 'pin')) {
      const which = title.querySelector('.what'); if (which) which.style.whiteSpace = 'nowrap';
      title.style.minWidth = which ? `${Math.ceil(which.getBoundingClientRect().width) + 20}px` : 'max-content';
    }
    if (over() && colour) { colour.remove(); fields.unshift(colour); }              // it is the first in the rest then
    // "More options" itself has to be whole. The colour of a status is said by its word as well.
    for (const b of status ? [copy, reply, status.querySelector('.sw'), align] : [reply]) if (b && over()) { b.remove(); if (!b.matches('.sw')) acts.push(b); }
    // As many more as there is room for, without the name giving way.
    while (fields.length && !fields[0].matches('.seg')) {
      const w = spacer.offsetWidth;
      more.before(fields[0]);
      if (over() || spacer.offsetWidth < 7 || w - spacer.offsetWidth < 1) { fields[0].remove(); break; }
      fields.shift();
    }
    for (const e of [title, ...value, ...(symbol ? [symbol] : [])]) if (!e.classList.contains('silent')) e.style.flex = `0 0 ${Math.ceil(e.getBoundingClientRect().width)}px`;       // in several rows nothing gives way any more
    spacer.style.minWidth = 0;                     // but this: a full row was a pixel too wide with the widths rounded up, and "More options" went to a row of its own when it was pressed
    const inPlace = PLACE.flat(), place = e => { const i = inPlace.indexOf(e.dataset.key); return i < 0 ? inPlace.length : i; };
    fields.sort((a, b) => place(a) - place(b));
    const last = [...acts, ...ENDS.map(e => ends[e[0]]).filter(Boolean)];
    rest.push(...fields, ...all.rare);
    const lasso = picked ? fam : null;             // last of all: Lasso, to pick more
    if (lasso) lasso.classList.add('rest');
    for (const e of rest) e.classList.add('rest');
    props.append(h('i', { class: 'prop-break' }), ...rest, ...(last.length ? [h('div', { class: 'actions rest' }, last)] : []), ...(lasso ? [lasso] : []));
    setOpen(open);
  }

  function renderProps() {
    props.classList.toggle('idle', app.tool === 'select' && !app.picked().length);
    if (!app.doc) return props.replaceChildren();
    const now = [app.doc, app.tool, ...app.picked()], top = props.scrollTop;
    if (now.length !== about.length || now.some((x, i) => x !== about[i])) open = false;
    about = now;
    const all = gather();
    if (app.look.pc) for (const b of all.acts) if (!b.title) b.title = b.getAttribute('aria-label') || b.textContent;
    if (app.look.phone) { layOutPhone(all); props.scrollTop = open ? top : 0; } else { props.classList.remove('open'); layOut(all); }
  }
  /** What is behind "More options" is drawn again with the bar: it shows what it is set to now, and stays open meanwhile. */
  function drawNow() {
    const now = [app.doc, app.tool, ...app.picked()];
    app.ui.redraw(props, renderProps, now);
    const list = pop.hidden ? null : pop.querySelector('.more-list');
    if (!list) return;
    app.ui.redraw(list, () => fill(list), now);
    if (!list.firstElementChild) closePop();
  }
  /** Nor is a button of it, or of a list that dropped down from it, taken away while it is being pressed. */
  const draw = () => unlessPressed([props, pop], drawNow);

  /** Say what a count is counting ("Downlights"). */
  function nameCount(m) {
    const cur = m ? m.label : app.optionsOf('count').label;
    const t = window.prompt('What are you counting? (e.g. Downlights)', cur || '');
    if (t == null) return;
    const label = app.font.clean(t.trim()).slice(0, 40);
    if (!app.toolsets.change('label', label)) { app.prefs.tools.count.label = label; store.savePrefs(app.prefs); }
    if (m) { app.pushUndo(); m.label = label; app.changed(); } else refresh();
  }

  Object.assign(app.ui, { propButton, nameCount });
  // Drawn anew at every state, which comes by itself too (the drawing has been saved, the names of the sheets have been read),
  // and when there is more room or less.
  app.on('state', draw);
  app.on('look', draw);
  app.on('snap', () => { if (app.look.phone) draw(); });
  let width = 0;
  new ResizeObserver(() => { const w = props.clientWidth; if (w && w !== width) { width = w; if (app.doc) draw(); } }).observe(props);
}
