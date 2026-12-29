// Keyboard shortcuts, matched to Bluebeam Revu's defaults wherever Redline has the same thing.
import { TEXT_TYPES } from './shapes.js';

const MEASURES = ['dim', 'path', 'area', 'count'];

/** "Ctrl+Shift+S" for a key press, in the order Ctrl, Alt, Shift. Layout-independent for letters and digits. */
export function comboOf(e) {
  const c = e.code || '';
  let k = null;
  if (/^Key[A-Z]$/.test(c)) k = c.slice(3);
  else if (/^Digit\d$/.test(c)) k = c.slice(5);
  else if (/^Numpad\d$/.test(c)) k = c.slice(6);
  else if (/^F\d{1,2}$/.test(c)) k = c;
  else {
    k = {
      Equal: '=', NumpadAdd: '=', Minus: '-', NumpadSubtract: '-', BracketLeft: '[', BracketRight: ']',
      ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Escape: 'Esc', Delete: 'Delete', Backspace: 'Backspace',
      Insert: 'Insert', Tab: 'Tab', Enter: 'Enter', NumpadEnter: 'Enter', PageDown: 'PageDown', PageUp: 'PageUp', Home: 'Home', End: 'End',
      ContextMenu: 'Menu',
    }[c] || null;
  }
  if (!k && e.key && e.key.length === 1) k = e.key.toUpperCase();
  if (!k) return null;
  return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${k}`;
}

/** How a key is written on the screen: the one with = on it is known by its plus. */
export const sayKey = k => k.replace(/=$/, '+');

export function initKeys(app) {
  const { h } = app.ui;
  const sheet = document.getElementById('sheet'), home = document.getElementById('home'), pop = document.getElementById('pop'), table = document.getElementById('table');
  const save = () => app.savePrefs();
  /** Pick a tool up, or put it down if it is already in hand. */
  const tool = (t, ready = () => true) => () => app.setTool(app.tool === t && ready() ? 'select' : t);
  /** A part of the program is there: its key does something, and stands in the list. */
  const there = part => () => !!app[part].ready;
  /** A shape is half drawn, or something is being dragged. To go to a match would throw it away. */
  const half = () => app.tools.tapping || app.tools.dragging;
  /** Matches are being gone through: the bar on the drawing that steps through them is there, or the Find panel lists some. */
  const finding = () => app.search.found > 0 && (app.ui.panel === 'find' || !document.getElementById('findbar').hidden);
  const page = i => () => { if (i >= 0 && i < app.doc.pageCount && i !== app.doc.pageIndex) app.goPage(i); };
  const zoom = f => () => { const r = app.el.stage.getBoundingClientRect(); app.viewer.zoomAt(f, r.width / 2, r.height / 2); };
  /** Open a panel; again closes it. */
  const panel = name => () => app.ui.togglePanel(name);
  /** Open already, with the cursor somewhere else: that is for another word, which goes in the place of the old one. */
  function find() {
    const f = app.ui.panel === 'find' && sheet.querySelector('.find-panel input');
    if (!f || f === document.activeElement) return app.ui.togglePanel('find');
    f.focus(); f.select();
  }
  /** A browser keeps a few keys for itself, but only in a window with tabs: not where Redline is installed, nor in the Windows program. */
  const tabbed = () => !app.desktop && !['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(m => window.matchMedia(`(display-mode: ${m})`).matches);

  function textTool(border) {
    const d = app.prefs.tools.text;
    if (app.tool === 'text' && !!app.optionsOf('text').border === border) return app.setTool('select');
    d.border = border; save();
    app.setTool('text');
  }
  function nudge(dx, dy, big) {
    const m = app.picked()[0];
    if (m) return app.nudge(dx * (big ? 10 : 1) * m.k, dy * (big ? 10 : 1) * m.k);
    const v = app.viewer.view;                                   // nothing selected: the arrows move the page
    app.viewer.setView({ tx: v.tx - dx * 60, ty: v.ty - dy * 60 }, { settle: true });
  }
  function editText() {
    const m = app.selected();
    if (m && TEXT_TYPES.has(m.type) && m.box) app.atMarkup(m, app.startEdit);
    else if (m && m.type === 'pin') app.pins.open(m);
  }
  function autosize() {
    const m = app.selected();
    if (!m || !m.box || m.box.w == null) return;
    app.pushUndo(); m.box.w = null; app.changed();
  }
  /** "All alike" is the Count tool as well. */
  const measure = () => MEASURES.indexOf(app.tool === 'alike' ? 'count' : app.tool);
  function nextMeasure() {
    const i = measure();
    app.setTool(MEASURES[(i + 1) % MEASURES.length]);
  }
  async function flatten() {
    if (!app.doc.writable || !(await app.drafts.settle('export'))) return;
    app.ui.busy('Building PDF…');
    try { app.ui.deliver(await app.buildPdf({ flatten: true }), app.exportName('flattened'), 'application/pdf', 'Markups are part of the page and cannot be moved.'); }
    catch (e) { console.error(e); app.ui.alert('Export did not work', String((e && e.message) || e)); }
    finally { app.ui.busy(null); }
  }

  // [group, keys, what it does, action, { when, say, there }]. The list on screen (F1) is made from this same table, and the menus take
  // from it what their rows do (app.keys.does). No action: something else answers to it, and it stands here to be read. `when`
  // leaves a row out where the key does nothing, `say` is how its keys are written. While `there` gives false there is no such key at all.
  const DEFS = [
    ['Tools', ['V', 'Shift+V'], 'Select. Drag empty space to move the page', () => app.setTool('select')],
    ['Tools', ['Shift+O'], 'Lasso: draw a loop round markups to pick them', tool('lasso')],
    ['Tools', ['T'], 'Text box', () => textTool(true)],
    ['Tools', ['W'], 'Typewriter (text with no box)', () => textTool(false)],
    ['Tools', ['Q'], 'Callout', tool('callout')],
    ['Tools', ['C'], 'Cloud', tool('cloud')],
    ['Tools', ['K'], 'Cloud+', tool('cloudplus')],
    ['Tools', ['A'], 'Arrow', tool('arrow')],
    ['Tools', ['L'], 'Line', tool('line')],
    ['Tools', ['Shift+N'], 'Polyline', tool('polyline')],
    ['Tools', ['P'], 'Pen', tool('pen')],
    ['Tools', ['Shift+E'], 'Eraser, for pen and highlighter', tool('eraser')],
    ['Tools', ['H'], 'Highlight', tool('hl')],
    ['Tools', ['R'], 'Box: a rectangle', tool('rect')],
    ['Tools', ['E'], 'Ellipse', tool('ellipse')],
    ['Tools', ['Shift+P'], 'Polygon', tool('polygon')],
    ['Tools', ['S'], 'Stamp: the Symbols panel', () => (app.tool === 'stamp' ? app.setTool('select') : app.kit.open())],
    ['Tools', ['I'], 'Image: bring in a picture', () => app.kit.picture()],
    ['Tools', ['N'], 'Note: a pin with a note and photo', tool('pin')],
    ['Tools', ['G'], 'Snapshot: cut a sticker from the page', tool('snip')],
    ['Tools', ['X'], 'Signature', tool('sig')],
    ['Tools', ['M'], 'Measure', () => app.setTool(measure() < 0 ? 'dim' : 'select')],
    ['Tools', ['Shift+M'], 'Next measuring tool', nextMeasure],
    ['Tools', ['Alt+Shift+L', 'Shift+L'], 'Length', tool('dim')],
    ['Tools', ['Alt+Shift+Q'], 'Polylength: a cable run', tool('path')],
    ['Tools', ['Alt+Shift+A', 'Alt+Shift+P'], 'Area and perimeter', tool('area')],
    ['Tools', ['Alt+Shift+C'], 'Count', tool('count')],
    ['Tools', ['1', '2', '3', '4', '5', '6', '7', '8', '9'], 'Saved tool 1 to 9', null, { say: '1 … 9' }],
    ['Tools', ['Y', 'N', 'Backspace', '1', '2'], 'While a count is checked: yes, no, back, one or two', null, { say: 'Y, N, Backspace, 1, 2', there: there('alike') }],
    ['Tools', ['Enter'], 'Finish a shape drawn point by point', null],
    ['Tools', ['Backspace'], 'Take back the last point of a shape that is being drawn', null],
    ['Tools', ['Alt'], 'Held down: no snap while drawing', null],
    ['Tools', ['Shift'], 'Held down: a line goes level, upright or at 45 degrees', null],
    ['Tools', ['Esc'], 'One step back: a menu or box closed, a half-drawn shape dropped, the tool put down', null],

    ['Edit', ['Ctrl+Z'], 'Undo', () => app.undo()],
    ['Edit', ['Ctrl+Y', 'Ctrl+Shift+Z'], 'Redo', () => app.redo()],
    ['Edit', ['Ctrl+C', 'Ctrl+Insert'], 'Copy', () => app.copySelected()],
    ['Edit', ['Ctrl+X', 'Shift+Delete'], 'Cut', () => app.cutSelected()],
    ['Edit', ['Ctrl+V', 'Shift+Insert'], 'Paste in the middle of the screen', () => app.paste(false)],
    ['Edit', ['Ctrl+Shift+V'], 'Paste in place', () => app.paste(true)],
    ['Edit', ['Delete', 'Backspace'], 'Delete', () => app.deleteSelected()],             // Backspace: see below
    ['Edit', ['Ctrl+D'], 'Duplicate: copy and paste in one', () => app.duplicateSelected()],
    ['Edit', ['Ctrl+A'], 'Select everything on the page', () => app.selectAll()],
    ['Edit', ['Shift+click', 'Ctrl+click'], 'Add a markup to what is picked, or take it out', null],
    ['Edit', ['Shift+drag'], 'Pick everything inside a box', null],
    ['Edit', ['Ctrl+G'], 'Group', () => app.group()],
    ['Edit', ['Ctrl+Shift+G'], 'Ungroup', () => app.ungroup()],
    ['Edit', ['Ctrl+Alt+L'], 'Align left', () => app.align('left')],
    ['Edit', ['Ctrl+Alt+E'], 'Align centre', () => app.align('centre')],
    ['Edit', ['Ctrl+Alt+R'], 'Align right', () => app.align('right')],
    ['Edit', ['Ctrl+Alt+T'], 'Align top', () => app.align('top')],
    ['Edit', ['Ctrl+Alt+M'], 'Align middle', () => app.align('middle')],
    ['Edit', ['Ctrl+Alt+B'], 'Align bottom', () => app.align('bottom')],
    ['Edit', ['Left', 'Right', 'Up', 'Down'], 'Nudge what is picked. With nothing picked, move the page', null, { say: 'Arrow keys' }],
    ['Edit', ['Shift+Left', 'Shift+Right', 'Shift+Up', 'Shift+Down'], 'Nudge ten times as far', null, { say: 'Shift+arrow keys' }],
    ['Edit', ['Tab'], 'Next snap while drawing, otherwise the next markup', () => { if (!app.snap.next() && !app.snap.aiming) app.selectNext(1); }],
    ['Edit', ['Shift+Tab'], 'Previous markup', () => app.selectNext(-1)],
    ['Edit', ['Shift+F10', 'Menu'], 'What a right-click offers, for what is picked', () => app.menu.here()],
    ['Edit', ['F2', 'Enter'], 'Edit the text', editText],
    ['Edit', ['Ctrl+Enter', 'Esc'], 'Finish typing', null],
    ['Edit', ['Ctrl+Enter'], 'Add the reply that is being written', null, { there: there('replies') }],
    ['Edit', ['Alt+Z'], 'Autosize the text box', autosize],
    ['Edit', ['Ctrl+]'], 'Bring forward', () => app.reorder('up')],
    ['Edit', ['Ctrl+['], 'Send backward', () => app.reorder('down')],
    ['Edit', ['Ctrl+Shift+]'], 'Bring to front', () => app.reorder('front')],
    ['Edit', ['Ctrl+Shift+['], 'Send to back', () => app.reorder('back')],

    ['File and pages', ['Ctrl+O'], 'Open', () => app.files.openPicker()],
    ['File and pages', ['Ctrl+S'], 'Save', () => app.files.save()],
    ['File and pages', ['Ctrl+Shift+S'], 'Save as', () => app.files.save({ as: true })],
    ['File and pages', ['Ctrl+P', 'Ctrl+E'], 'Export: to print, email or share', () => app.ui.exportSheet()],
    ['File and pages', ['Ctrl+Shift+M'], 'Flatten into a copy', flatten],
    ['File and pages', ['Ctrl+Shift+R', 'Alt+Shift+='], 'Rotate the page clockwise', () => app.pagesTool.turn(1)],
    ['File and pages', ['Alt+Shift+-'], 'Rotate the page anticlockwise', () => app.pagesTool.turn(3)],
    ['File and pages', ['Ctrl+Shift+N'], 'Insert a blank page', () => app.pagesTool.blank(), { when: () => !tabbed() }],
    ['File and pages', ['Ctrl+Shift+I'], 'Insert pages from another PDF', () => app.pagesTool.addPdf()],
    ['File and pages', ['Ctrl+Shift+X'], 'Extract pages', () => app.pagesTool.extract()],
    ['File and pages', ['Ctrl+Shift+D'], 'Delete the page', () => app.pagesTool.remove()],
    ['File and pages', ['Ctrl+Tab'], 'Next drawing that is open', () => app.tabs.next(1), { when: () => !tabbed() }],
    ['File and pages', ['Ctrl+Shift+Tab'], 'Previous drawing that is open', () => app.tabs.next(-1), { when: () => !tabbed() }],
    ['File and pages', ['Ctrl+W'], 'Close the drawing. It stays under Files', () => app.tabs.close(app.doc.id), { when: () => !tabbed() }],
    ['File and pages', ['Ctrl+K'], 'Settings', () => app.ui.settingsSheet()],
    ['File and pages', ['F1'], 'This list', () => help()],

    ['View', ['Ctrl+9'], 'Fit page', () => app.viewer.fit()],
    ['View', ['Ctrl+0'], 'Fit width', () => app.viewer.fitWidth()],
    ['View', ['Ctrl+8'], 'Actual size', () => app.viewer.actualSize()],
    ['View', ['=', 'Ctrl+='], 'Zoom in', zoom(1.25)],
    ['View', ['-', 'Ctrl+-'], 'Zoom out', zoom(0.8)],
    ['View', ['Wheel'], 'Zoom in and out at the pointer', null],
    ['View', ['Shift+wheel'], 'Move the page sideways', null],
    ['View', ['Middle button'], 'Drag to move the page, whatever tool is in hand', null],
    ['View', ['PageDown', 'Ctrl+Right'], 'Next page', () => page(app.doc.pageIndex + 1)()],
    ['View', ['PageUp', 'Ctrl+Left'], 'Previous page', () => page(app.doc.pageIndex - 1)()],
    ['View', ['Home', 'Ctrl+Home'], 'First page', () => page(0)()],
    ['View', ['End', 'Ctrl+End'], 'Last page', () => page(app.doc.pageCount - 1)()],
    ['View', ['Alt+Left'], 'Back to where a link was followed', () => app.links.back()],
    ['View', ['Alt+Right'], 'Forward again', () => app.links.forward()],
    ['View', ['F10'], 'The menus at the top', () => app.menu.bar(), { when: () => app.look.pc }],
    ['View', ['Ctrl+F', 'Alt+1'], 'Find: search the drawing', find],
    ['View', ['F3'], 'Snaps on or off. While there are matches to go through, the next one', () => { if (finding() && !half()) app.search.step(1); else app.snap.toggle(); }],
    ['View', ['F8'], 'Level and upright on or off', () => { app.snap.level = !app.snap.level; }],
    ['View', ['Shift+F3'], 'Previous match', () => app.search.step(-1)],
    ['View', ['Alt+L', 'Alt+U'], 'Markups table', () => (app.look.phone ? app.report.open() : app.table.toggle())],
    ['View', ['Alt+T'], 'Thumbnails: the Sheets panel', panel('sheets')],
    ['View', ['Alt+X'], 'Tool Chest: the Symbols panel', panel('symbols')],
    ['View', ['Alt+N'], 'Replies: next one to answer', () => app.replies.next(), { there: there('replies') }],
    ['View', ['Ctrl+2'], () => app.split.title, () => { if (!app.look.phone && !app.split.on) app.split.beside({}); }, { when: () => !app.look.phone, there: there('split') }],
    ['View', ['Ctrl+Shift+2'], 'One sheet again', () => { if (app.split.on) app.split.end(); }, { when: () => !app.look.phone, there: there('split') }],
    ['View', ['Ctrl+1'], 'With two sheets: the other side', () => { if (app.split.on) app.split.take(app.split.act ? 0 : 1); }, { when: () => !app.look.phone && !tabbed(), there: there('split') }],
  ];
  const isThere = ([, , , , more]) => !more || !more.there || more.there();
  const actions = new Map(), needs = new Map();
  for (const [, keys, , fn, more] of DEFS) if (fn) for (const k of keys) { actions.set(k, fn); if (more && more.there) needs.set(k, more.there); }
  /** What a key does now; nothing while its part of the program is not there. */
  const actionOf = key => (needs.has(key) && !needs.get(key)() ? undefined : actions.get(key));
  for (let i = 1; i <= 9; i++) actions.set(String(i), () => app.kit.favourite(i - 1));
  for (const [k, dx, dy] of [['Left', -1, 0], ['Right', 1, 0], ['Up', 0, -1], ['Down', 0, 1]]) {
    actions.set(k, () => nudge(dx, dy, false));
    actions.set(`Shift+${k}`, () => nudge(dx, dy, true));
  }
  actions.set('Backspace', () => { if (!app.tools.takeBack()) app.deleteSelected(); });
  for (const [k, same] of [['Shift+=', '='], ['Shift+-', '-']]) actions.set(k, actions.get(same));       // the plus is typed with Shift

  function help() {
    const body = [h('p', { class: 'muted' }, 'The same keys as Bluebeam Revu, for everything Redline also does. Pressing the key of the tool in hand puts it down.')];
    const shown = DEFS.filter(d => isThere(d) && (!d[4] || !d[4].when || d[4].when())), caps = (keys, say) => (say ? [say] : keys.map(sayKey)).flatMap((k, i) => [i ? ' or ' : null, h('kbd', {}, k)]);
    body.push(h('div', { class: 'key-groups' }, [...new Set(shown.map(d => d[0]))].map(group => h('section', {}, h('h3', {}, group),
      h('table', { class: 'counts keys' }, shown.filter(d => d[0] === group).map(([, keys, what, , { say } = {}]) => h('tr', {}, h('td', {}, typeof what === 'function' ? what() : what), h('td', {}, caps(keys, say)))))))));
    if (tabbed() && app.look.pc) {
      const kept = ['Ctrl+W (close the drawing)', 'Ctrl+Shift+N (blank page)', ...(app.split.ready ? ['Ctrl+1 (the other side)'] : [])], end = kept.pop();
      body.push(h('p', { class: 'muted small' }, `In a browser tab a few keys stay with the browser: Ctrl+Tab and Ctrl+Shift+Tab (next and previous drawing), ${kept.join(', ')} and ${end}.`));
    }
    app.ui.openSheet('Keyboard shortcuts', body, { wide: true });
  }

  // ---- Esc ------------------------------------------------------------------
  // One press is one step back. Whoever has something open or half done says with app.keys.onEsc(order, fn) what a step back is
  // there; the lowest number is asked first, and the first that answers true has used the press up:
  //   10 menu or pop-up, 20 box, 30 overlay being placed by hand, 35 the check of a count, then the search for symbols, 40 half-drawn shape, 50 tool,
  //   60 what is picked, 65 an overlay that is being lined up by itself, 75 the cursor in the panel beside the drawing
  const steps = [], ON_TOP = 20;          // up to here it lies over the drawing, and goes first whatever has the cursor
  function onEsc(order, fn) { steps.push({ order, fn }); steps.sort((a, b) => a.order - b.order); }
  onEsc(10, () => { if (pop.hidden) return false; app.ui.closePop(); return true; });
  onEsc(20, () => { if (!app.ui.boxOpen()) return false; app.ui.closeSheet(); return true; });
  onEsc(40, () => { if (!app.tools.dragging) return false; app.tools.abort(); return true; });              // before what has been tapped out so far
  onEsc(40, () => { if (!app.tools.tapping && !app.tools.pending) return false; app.tools.cancelPending({ discard: true }); return true; });
  onEsc(50, () => { if (app.tool === 'select') return false; app.setTool('select'); return true; });
  onEsc(60, () => { if (!app.picked().length) return false; app.select(null); return true; });
  onEsc(75, () => { const e = document.activeElement; if (!e || !sheet.contains(e)) return false; e.blur(); return true; });          // out of the panel, back to the drawing: Tab is for the markups again

  function stepBack(e, typing) {
    // In a search field with words in it the first Esc empties it, as browsers do.
    if (typing && typing.type === 'search' && typing.value) return;
    const inPanel = typing && !app.ui.boxOpen() && (sheet.contains(typing) || table.contains(typing));
    // What was typed counts from the moment the field is left, so leave it before its box or pop-up goes.
    if (typing && (inPanel || app.ui.boxOpen() || pop.contains(typing))) typing.blur();
    const drawing = !typing && app.doc && home.hidden;
    for (const s of steps) {
      if (s.order > ON_TOP && !drawing) break;
      if (s.fn()) { e.preventDefault(); return; }
    }
    if (inPanel && !typing.value) { e.preventDefault(); if (sheet.contains(typing)) app.ui.togglePanel(app.ui.panel); else if (app.table.open) app.table.toggle(); }
  }

  /** These work with the cursor in a field of a panel beside the drawing, or of the table under it, too; all others belong to the field. */
  const ALWAYS = new Set(['F1', 'F3', 'Shift+F3', 'F8', 'Ctrl+F', 'Alt+1', 'Alt+T', 'Alt+X', 'Alt+N', 'Ctrl+2', 'Ctrl+Shift+2', 'Ctrl+1']);
  /** These are about the program and never about what is being typed: they work from every field there is. */
  const PROGRAM = new Set(['Ctrl+S', 'Ctrl+Shift+S', 'Ctrl+E', 'Ctrl+P', 'Ctrl+O', 'Ctrl+K', 'Alt+L', 'Alt+U', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+W']);

  /** These belong to a button that has the cursor. On the drawing nothing has it: a press there takes it away (tools.js). */
  const BUTTONS = new Set(['Tab', 'Shift+Tab', 'Enter', 'Shift+F10', 'Menu']);
  /** The panel a key opens and closes. On the phone a panel is a box, and it is the same key that puts it away. */
  const PANELS = { 'Alt+T': 'sheets', 'Alt+X': 'symbols', 'Ctrl+F': 'find', 'Alt+1': 'find' };
  /** Held down, a key repeats. That is for going on step by step; anything else would switch on and off as long as it is held. */
  const REPEATS = new Set(['Left', 'Right', 'Up', 'Down', 'Shift+Left', 'Shift+Right', 'Shift+Up', 'Shift+Down', '=', 'Shift+=', 'Ctrl+=', '-', 'Shift+-', 'Ctrl+-',
    'PageDown', 'PageUp', 'Ctrl+Left', 'Ctrl+Right', 'Tab', 'Shift+Tab', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+]', 'Ctrl+[']);

  const fieldOf = e => (e.target.closest && e.target.closest('input, textarea, select')) || null, isTick = field => !!field && /^(checkbox|button|submit|file|color)$/.test(field.type);
  // Asked before the field itself is. It is left first, and its box closed, so that what was typed is in when the drawing is saved.
  document.addEventListener('keydown', e => {
    const key = comboOf(e), field = fieldOf(e);
    if (!PROGRAM.has(key) || !field || isTick(field)) return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat) return;
    if (app.editing) app.commitEdit();
    field.blur();
    if (app.ui.boxOpen()) app.ui.closeSheet();
    if (key === 'Ctrl+O' || (app.doc && home.hidden)) actions.get(key)();
  }, true);

  document.addEventListener('keydown', e => {
    const field = fieldOf(e), tick = isTick(field);
    // A tick box is no field: it has the space bar, and the letters go on taking tools.
    const typing = tick ? null : field, button = tick ? field : e.target.closest && e.target.closest('button, a[href], [role="separator"], #sheet > *, #alikepanel');          // whatever has it in a panel: from there Tab goes on, and not to the next markup
    const key = comboOf(e);
    if (!key) return;
    if (key === 'Esc') return stepBack(e, typing);
    // Pages are being changed, a Save is written, another drawing is on its way: what a key did to the drawing now would be lost with it. Esc does nothing to it, and closes a pin while its photo is still coming in.
    if (!document.getElementById('busy').hidden) { if (!typing && (actions.has(key) || key === 'F1')) e.preventDefault(); return; }
    if (app.ui.boxOpen()) {                // everything else is for the box
      const same = PANELS[key] && app.ui.panel === PANELS[key];
      if (key === 'F1' || same || PROGRAM.has(key)) e.preventDefault();             // the browser's own help would come up instead, or it would save its page
      if (same && !e.repeat) actions.get(key)();
      return;
    }
    if (typing && !(ALWAYS.has(key) && (sheet.contains(typing) || table.contains(typing)))) return;
    if (key === 'F1') { e.preventDefault(); return help(); }
    if (key === 'Ctrl+O') { e.preventDefault(); return app.files.openPicker(); }
    if (!app.doc || !home.hidden) return;
    if (key === 'Enter' && app.tools.tapping) { e.preventDefault(); return app.tools.polyDone(); }
    // A tool was clicked and the mouse is over the drawing: the button has the cursor, but Tab is for the point that is aimed at.
    if (button && BUTTONS.has(key) && !(key === 'Tab' && app.snap.aiming)) return;
    const fn = actionOf(key);
    if (!fn) return;
    e.preventDefault();
    // Backspace goes on from point to point, but never from the last one to what is picked.
    if (e.repeat && !REPEATS.has(key) && !(key === 'Backspace' && half())) return;
    fn();
  });

  /** What a key does, for a row of a menu that does the same; null if it does nothing. */
  const does = key => actionOf(key) || null;
  /** How to write a key beside a row; null where it does not get as far as Redline. */
  const say = key => { const d = DEFS.find(x => x[1].includes(key) && isThere(x)); return d && d[4] && d[4].when && !d[4].when() ? null : sayKey(key); };

  app.keys = { help, get list() { return DEFS.filter(isThere); }, onEsc, does, say };
}
