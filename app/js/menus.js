// What stands in the menus: the line of menus on the PC (#menus), and what a right-click or holding a finger offers on a
// markup, on several, on a link and on the sheet. Each is a table of rows; menu.js draws them. The entries of
// app.ui.moreEntries() say themselves which menu they belong to and stand among the rows of OWN.
//   app.menu.markupRows()    the rows for what is picked, for whoever shows a markup somewhere else
//   app.menu.here()          the same as a right-click on what is picked, from the keyboard
//   app.menu.bar()           into the line of menus, from the keyboard, and out of it again
import { icon } from './icons.js';
import { TEXT_TYPES } from './shapes.js';
import { tally } from './trades.js';
import { TOOLS, TOOL_NAME } from './tooldefs.js';

const MARK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect width="24" height="24" rx="4" fill="#d3141f"/><path d="M5 18.500L18.500 5.500" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/><path d="M5 13v5.500h5.500" stroke="#fff" stroke-width="2.600" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MENUS = [['file', 'File'], ['edit', 'Edit'], ['view', 'View'], ['document', 'Document'], ['markup', 'Markup'], ['measure', 'Measure'], ['help', 'Help']];
const ORDER = [['Bring forward', 'Ctrl+]'], ['Send back', 'Ctrl+['], ['To front', 'Ctrl+Shift+]'], ['To back', 'Ctrl+Shift+[']];
const ALIGN = [
  ['Left', 'alLeft', 'Ctrl+Alt+L'], ['Centre', 'alCentre', 'Ctrl+Alt+E'], ['Right', 'alRight', 'Ctrl+Alt+R'],
  ['Top', 'alTop', 'Ctrl+Alt+T'], ['Middle', 'alMiddle', 'Ctrl+Alt+M'], ['Bottom', 'alBottom', 'Ctrl+Alt+B'],
];
const PANEL_KEY = { sheets: 'Alt+T', symbols: 'Alt+X' };
/** What cannot be kept as a tool of one's own: it has no colours and sizes, or what matters in it is another thing. */
const NOT_KEPT = new Set(['stamp', 'sig', 'pin', 'count', 'eraser']);

export function initMenus(app) {
  const { h } = app.ui, line = document.getElementById('menus'), home = document.getElementById('home'), { stage } = app.el;
  const value = v => (typeof v === 'function' ? v() : v);
  /** A row with a key and nothing else said does what the key does: there is one place where that is written, keys.js. */
  const keyed = r => (r === '-' || !r.key ? r : { ...r, key: app.keys.say(r.key), onclick: r.onclick || app.keys.does(r.key) });

  // ---- when a row can be used --------------------------------------------------
  // The line stands above the start page too. What cannot be seen under it is not to be changed from here.
  const none = () => !app.doc || !home.hidden, unless = f => () => none() || !f();
  const some = unless(() => app.picked().length), two = unless(() => app.picked().length > 1);
  const pages = unless(() => app.doc.writable), at = i => unless(() => i() !== app.doc.pageIndex && i() >= 0 && i() < app.doc.pageCount);
  /** What moves as one when it is lined up: a group is one piece; a group by itself is its members. */
  const pieces = ms => { const n = new Set(ms.map(m => m.group || m.id)).size; return n === 1 ? ms.length : n; };
  const loose = ms => !(ms[0].group && ms.every(m => m.group === ms[0].group));
  /** Grey, and why, where what is picked is not all on the sheet in view. */
  const here = (row, ...to) => { const why = none() ? '' : app.notHere(...to); return why ? { ...row, off: true, tip: why } : row; };
  const LINE = ['line them up'], ORDERS = ['change its order', 'change their order'];
  const groupRow = row => (app.onOneSheet() ? row : here(row, 'group them'));

  // ---- lists at the side -------------------------------------------------------
  const orderRows = () => ORDER.map(([title, key]) => keyed({ title, key }));
  const alignRows = () => {
    const few = pieces(app.picked()) < 3;                   // two are as far apart as they are
    return [...ALIGN.map(([title, icon, key]) => keyed({ title, icon, key })), '-',
      { title: 'Space across', icon: 'spreadH', onclick: () => app.spread('across'), off: few }, { title: 'Space down', icon: 'spreadV', onclick: () => app.spread('down'), off: few }];
  };
  const snapRows = () => [
    { title: 'Snaps on', key: 'F3', checked: () => app.snap.on, onclick: () => app.snap.toggle() }, '-',
    ...app.snap.kinds.map(k => ({ title: k.name, icon: k.icon, checked: k.on, onclick: () => app.snap.setKind(k.id, !k.on) })),
  ];
  /** Without their signs: two of those are a tick, and here a tick says which it is now. */
  const statusRows = ms => { const { now, choices } = app.statusFor(ms); return choices.map(c => ({ title: c.name, checked: c.id === now, onclick: () => app.setStatus(ms, c.id) })); };

  // ---- the line of menus -------------------------------------------------------
  // What has no line in More: [menu, part, place in it, row].
  const panel = p => ({ title: p.title, icon: p.icon, key: PANEL_KEY[p.name], onclick: () => app.ui.togglePanel(p.name), checked: () => app.ui.panel === p.name, off: none });
  const tool = t => ({
    title: t.name, icon: t.icon, key: t.key, tip: t.revu ? `${t.revu} in Revu` : null, off: none, checked: () => t.tools.includes(app.tool),
    onclick: t.key ? undefined : () => app.setTool(app.tool === t.id ? 'select' : t.id),
  });
  // A signature is a stamp to the strip of tools, and has a row of its own here.
  const drawing = TOOLS.filter(t => t.group < 4).map(t => (t.id === 'kit' ? { ...t, tools: ['stamp'] } : t));
  const measuring = ['dim', 'path', 'area', 'count', 'sketch'].map(id => TOOLS.find(t => t.id === id));
  const OWN = [
    ['file', 1, 10, { title: 'Open', icon: 'files', key: 'Ctrl+O' }],
    ['file', 1, 20, { title: 'Files on this device', onclick: () => app.ui.showHome(true), off: () => !home.hidden }],
    ['file', 2, 10, { title: 'Save', icon: 'save', key: 'Ctrl+S', off: unless(() => app.files.canPick) }],
    ['file', 2, 12, { title: 'Save as', key: 'Ctrl+Shift+S', off: unless(() => app.files.canPick) }],
    ['file', 2, 20, { title: 'Export', icon: 'share', key: 'Ctrl+E', off: none }],
    ['file', 2, 22, { title: 'Flatten into a copy', key: 'Ctrl+Shift+M', off: pages }],

    ['edit', 1, 10, { title: 'Undo', icon: 'undo', key: 'Ctrl+Z', off: unless(() => app.undoStack.length) }],
    ['edit', 1, 20, { title: 'Redo', icon: 'redo', key: 'Ctrl+Y', off: unless(() => app.redoStack.length) }],
    ['edit', 2, 10, { title: 'Cut', key: 'Ctrl+X', off: some }],
    ['edit', 2, 20, { title: 'Copy', icon: 'copy', key: 'Ctrl+C', off: some }],
    ['edit', 2, 30, { title: 'Paste', key: 'Ctrl+V', off: unless(() => app.canPaste) }],
    ['edit', 2, 40, { title: 'Paste in place', key: 'Ctrl+Shift+V', off: unless(() => app.canPaste) }],
    ['edit', 2, 50, { title: 'Duplicate', key: 'Ctrl+D', off: some }],
    ['edit', 2, 60, { title: 'Delete', icon: 'trash', key: 'Delete', off: some }],
    ['edit', 3, 10, { title: 'Select all', key: 'Ctrl+A', off: none }],
    ['edit', 4, 10, () => here({ title: 'Line up', icon: 'alLeft', sub: alignRows, off: two }, ...LINE)],
    ['edit', 4, 20, () => groupRow({ title: 'Group', icon: 'group', key: 'Ctrl+G', off: unless(() => app.picked().length > 1 && loose(app.picked())) })],
    ['edit', 4, 30, { title: 'Ungroup', icon: 'ungroup', key: 'Ctrl+Shift+G', off: unless(() => app.picked().some(m => m.group)) }],
    ['edit', 4, 40, () => here({ title: 'Order', icon: 'order', sub: orderRows, off: some }, ...ORDERS)],

    ['view', 1, 10, { title: 'Fit page', icon: 'fit', key: 'Ctrl+9', off: none }],
    ['view', 1, 20, { title: 'Fit width', key: 'Ctrl+0', off: none }],
    ['view', 1, 30, { title: 'Actual size', key: 'Ctrl+8', off: none }],
    ['view', 1, 40, { title: 'Zoom in', icon: 'plus', key: 'Ctrl+=', off: none }],
    ['view', 1, 50, { title: 'Zoom out', icon: 'minus', key: 'Ctrl+-', off: none }],
    ['view', 2, 990, { title: 'Markups table', icon: 'list', key: 'Alt+L', checked: () => app.table.open, off: none }],
    ...(app.overlay.missing ? [] : [['view', 3, 10, { title: 'Overlay', icon: 'overlay', checked: () => app.overlay.on, onclick: () => app.overlay.toggleAll(), off: none }]]),
    ['view', 3, 30, { title: 'Snaps', icon: 's-end', sub: snapRows, off: none }],
    ['view', 3, 40, { title: 'Level and upright', key: 'F8', checked: () => app.snap.level, off: none }],

    ['document', 1, 10, { title: 'Next sheet', icon: 'next', key: 'PageDown', off: at(() => app.doc.pageIndex + 1) }],
    ['document', 1, 20, { title: 'Previous sheet', icon: 'prev', key: 'PageUp', off: at(() => app.doc.pageIndex - 1) }],
    ['document', 1, 30, { title: 'First sheet', key: 'Home', off: at(() => 0) }],
    ['document', 1, 40, { title: 'Last sheet', key: 'End', off: at(() => app.doc.pageCount - 1) }],
    ['document', 2, 10, { title: 'Turn clockwise', icon: 'turn', key: 'Ctrl+Shift+R', off: pages }],
    ['document', 2, 20, { title: 'Turn anticlockwise', key: 'Alt+Shift+-', off: pages }],
    ['document', 2, 30, { title: 'Blank page', icon: 'plus', key: 'Ctrl+Shift+N', off: pages }],
    ['document', 2, 40, { title: 'Add a PDF', icon: 'merge', key: 'Ctrl+Shift+I', off: pages }],
    ['document', 2, 50, { title: 'Pull out pages', icon: 'extract', key: 'Ctrl+Shift+X', off: pages }],
    ['document', 2, 60, { title: 'Delete page', icon: 'trash', key: 'Ctrl+Shift+D', off: unless(() => app.doc.writable && app.doc.pageCount > 1) }],

    ...drawing.map((t, i) => ['markup', t.group, i, tool(t)]),
    ['markup', 4, 10, tool({ id: 'sig', name: TOOL_NAME.sig, icon: 'sign', key: 'X', tools: ['sig'] })],
    ['markup', 4, 20, tool(TOOLS.find(t => t.id === 'pin'))],
    ['markup', 5, 30, { title: 'Excel', icon: 'pages', onclick: () => app.report.build('xlsx'), off: none }],
    ['markup', 5, 40, { title: 'Site report', icon: 'doc', onclick: () => app.report.open(), off: none }],

    ...measuring.map((t, i) => ['measure', 1, i, tool(t)]),
    ['measure', 2, 20, { title: 'Measure something known', icon: 'dim', onclick: () => app.scales.known(), off: none }],
    ['measure', 2, 30, { title: 'Check every sheet', icon: 'pages', onclick: () => app.scales.check(), off: unless(() => app.doc.pageCount > 1) }],
    ['measure', 3, 10, { title: 'Snaps', icon: 's-end', sub: snapRows, off: none }],

    ['help', 2, 10, { title: `Redline ${app.version}`, onclick: () => app.ui.alert(`Redline ${app.version}`, 'PDFs, photos and markups stay on this device.') }],
  ].map(([menu, part, at, row]) => ({ menu, part, at, row }));

  function rows(menu) {
    const theirs = app.ui.moreEntries().filter(e => e.menu === menu).map(e => ({
      part: e.part ?? 9, at: e.menuOrder ?? 50,
      row: { title: value(e.menuTitle || e.title), icon: e.icon, key: e.key, onclick: e.onmenu || e.onclick, checked: e.checked, sub: e.sub, off: () => (e.group !== 'files' && none()) || !!(e.when && !e.when()) },
    }));
    // Every panel there is, each at the place it has in the strip. Some have said so already, with a line of their own.
    const panels = menu !== 'view' ? [] : app.ui.panels.map(p => ({ part: 2, at: 10 * (p.order + 1), row: panel(p) })).filter(p => !theirs.some(t => t.row.title === p.row.title));
    const all = [...OWN.filter(o => o.menu === menu), ...theirs, ...panels].sort((a, b) => a.part - b.part || a.at - b.at), out = [];
    for (const [i, { part, row }] of all.entries()) { if (i && part !== all[i - 1].part) out.push('-'); out.push(keyed(value(row))); }
    return out;
  }

  // One of them is reached with the Tab key, the others from it with the arrows.
  const words = MENUS.map(([, name], i) => h('button', { type: 'button', role: 'menuitem', tabindex: i ? '-1' : '0', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => show(i) }, name));
  function show(i, first = false) {
    if (app.editing) app.commitEdit();                      // what is being typed counts, and is in what the rows go by
    app.menu.open(rows(MENUS[i][0]), words[i], { first, beside: d => show((i + d + words.length) % words.length, true) });
  }
  const bar = h('div', { class: 'menu-words', role: 'menubar', 'aria-label': 'Menus' }, words);
  line.removeAttribute('role'); line.removeAttribute('aria-label');            // the field for finding is no menu
  line.append(h('span', { class: 'mark', html: MARK }), bar,
    h('button', { id: 'find-top', type: 'button', 'aria-label': 'Find in this drawing', title: 'Find in this drawing   Ctrl+F', html: `${icon('search')}<span>Find in this drawing</span><kbd>Ctrl+F</kbd>`, onclick: () => app.search.open() }));

  // A press with the mouse does not take the cursor from where it is: the menu gives it back there.
  bar.addEventListener('mousedown', e => e.preventDefault());
  for (const [i, b] of words.entries()) {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && words.includes(app.menu.from) && app.menu.from !== b) show(i); });
    b.addEventListener('focus', () => { for (const w of words) w.tabIndex = w === b ? 0 : -1; });
  }
  bar.addEventListener('keydown', e => {
    const i = words.indexOf(document.activeElement), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: words.length - 1 }[e.key];
    if (i < 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (to !== undefined) words[(to + words.length) % words.length].focus();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') show(i, true);
    else return;
    e.preventDefault(); e.stopPropagation();                // they are not for the drawing here
  });
  const leave = () => { const b = document.activeElement; if (!words.includes(b)) return false; b.blur(); return true; };
  app.keys.onEsc(10, leave);
  app.menu.bar = () => { if (!leave()) words[0].focus(); };

  // ---- on the drawing ----------------------------------------------------------
  /** Open a panel that may be open already: a row never takes away what it is asked for. */
  const bringUp = name => { if (app.ui.panel !== name) app.ui.togglePanel(name); };
  const edits = m => (TEXT_TYPES.has(m.type) && m.box ? {} : m.type === 'pin' ? { title: 'Edit note' } : m.type === 'legend' ? { title: 'Edit legend', key: undefined, onclick: () => app.legend.open(m) } : { off: true });
  const backRow = ms => (app.revuPanel.canPutBack(ms) ? [{ title: ms.length > 1 ? 'Put them back' : 'Put it back', icon: 'undo', onclick: () => app.revuPanel.putBack(app.picked()) }] : []);
  const DELETE = { title: 'Delete', icon: 'trash', key: 'Delete' }, COPY = { title: 'Copy', icon: 'copy', key: 'Ctrl+C' }, CUT = { title: 'Cut', key: 'Ctrl+X' };

  function oneRows(m) {
    const kind = m.type === 'arrow' && m.head === 'none' ? 'line' : m.type, answers = app.replies.ready && m.type !== 'legend', kept = !!app.prefs.tools[kind] && !NOT_KEPT.has(kind), state = app.statusFor(m);
    return [
      ...(answers ? [{ title: 'Reply', icon: 'reply', onclick: () => app.replies.open(m) }, '-'] : []),
      { title: 'Edit text', icon: 'edit', key: 'F2', ...edits(m) },
      { title: 'Status', icon: (state.choices.find(c => c.id === state.now) || {}).sign || 'open', sub: () => statusRows([m]), off: m.type === 'legend' }, '-',
      ...(m.type === 'count' ? [
        { title: 'Add more', icon: 'plus', onclick: () => app.atMarkup(m, () => { app.setTool('count'); app.tools.continueCount(m.id); app.ui.refresh(); }) },
        { title: 'Name', icon: 'tag', onclick: () => app.ui.nameCount(m) }, '-'] : []),
      ...(m.type === 'dim' ? [{ title: 'Calibrate from this', icon: 'scale', onclick: () => app.atMarkup(m, app.scales.calibrate) }, '-'] : []),
      COPY, CUT, { title: 'Duplicate', key: 'Ctrl+D' }, '-',
      ...orderRows().map(r => here(r, ...ORDERS)), '-',
      { title: 'Save as my own tool', icon: 'star', onclick: () => app.kit.addFavourite(kind, app.kit.styleOf(m)), off: !kept },
      { title: 'Properties', icon: 'props', onclick: () => bringUp('props') }, ...backRow([m]), '-',
      DELETE,
    ];
  }
  const severalRows = ms => [
    here({ title: 'Line up', icon: 'alLeft', sub: alignRows }, ...LINE), '-',
    groupRow({ title: 'Group', icon: 'group', key: 'Ctrl+G', off: !loose(ms) }), { title: 'Ungroup', icon: 'ungroup', key: 'Ctrl+Shift+G', off: !ms.some(m => m.group) }, '-',
    COPY, CUT, ...backRow(ms), '-',
    DELETE,
  ];
  app.menu.markupRows = () => { const ms = app.picked(); return (ms.length > 1 ? severalRows(ms) : ms.length ? oneRows(ms[0]) : []).map(keyed); };

  /** The sheet, at a point of it: what is chosen begins there. */
  const sheetRows = p => {
    const start = (title, id, tool = id) => ({ title, icon: tool, onclick: () => app.tools.startAt(id, p) });
    return [
      { title: 'Paste here', off: !app.canPaste, onclick: () => app.paste(false, p) }, '-',
      start('Text here', 'text'), start('Cloud+ here', 'cloudplus'), start('Callout here', 'callout'), start('Pin here', 'pin'), '-',
      start('Measure from here', 'dim'),
      app.alike.ready && app.look.pc ? { title: 'Count all like this', icon: 'alike', onclick: () => { app.alike.start(); app.alike.tap(p); } } : null, '-',
      keyed({ title: 'Fit page', icon: 'fit', key: 'Ctrl+9' }), '-',
      { title: 'Layers', icon: 'layers', onclick: () => bringUp('layers') }, { title: 'Drawing scale', icon: 'scale', onclick: () => bringUp('measure') },
    ];
  };
  const linkRows = l => {
    const web = l.kind === 'web' && /^(https?|mailto|tel):/i.exec(l.url || ''), plain = web && /^(mailto|tel):/i.test(l.url) ? l.url.replace(/^\w+:/, '').replace(/\?.*$/, '') : l.url;
    return [{ title: 'Go there', icon: 'link', onclick: () => app.links.tap(l.id) }, web ? { title: web[1] === 'tel' ? 'Copy number' : 'Copy address', icon: 'copy', onclick: () => copyOut(plain, web[1] === 'tel' ? 'Number copied' : 'Address copied') } : null];
  };
  async function copyOut(text, said) {
    let done = true;
    try { await navigator.clipboard.writeText(text); } catch {
      // The older way, where the new one is not allowed.
      const box = h('textarea', { class: 'unseen' });
      box.value = text;
      document.body.append(box); box.select();
      done = document.execCommand('copy');
      box.remove();
    }
    app.ui.toast(done ? said : 'That could not be copied');
  }
  /** A shape is half drawn: what one wants then is to end it. The same three as in the bar over the drawing. */
  const halfRows = () => [
    { title: 'Done', icon: 'check', key: 'Enter', onclick: () => app.tools.polyDone() },
    { title: 'Undo point', icon: 'undo', onclick: () => app.tools.polyUndo() }, '-',
    { title: 'Cancel', icon: 'close', key: 'Esc', onclick: () => app.tools.cancelPending({ discard: true }) },
  ];
  // A cloud+ has its cloud and waits for the place of its note.
  const noteRows = () => [{ title: 'Leave out the note', icon: 'cloud', onclick: () => app.tools.cancelPending() }];

  /** What lies under the pointer. With a drawing tool in hand markups and links let a press through (app.css): ask as if with Select. */
  function under(e) {
    const { tool } = stage.dataset;
    if (tool === 'select') return e.target;
    stage.dataset.tool = 'select';
    const t = document.elementFromPoint(e.clientX, e.clientY);
    stage.dataset.tool = tool;
    return t && stage.contains(t) ? t : e.target;
  }
  /** What a right-click on the drawing, or holding a finger on it, brings up. It picks what it is opened on. */
  function onStage(e) {
    if (!app.doc || !app.doc.pageInfo || e.target.closest('.stage-ui')) return null;
    if (e.type !== 'contextmenu' && (app.overlay.hand?.now || (app.tool !== 'select' && app.tool !== 'lasso'))) return null;       // with a tool in hand, or while an overlay is lined up, holding is for the magnifier
    if (app.tools.tapping) return halfRows();
    if (app.tools.pending) return noteRows();
    if (app.editing) app.commitEdit();
    const at = under(e), on = what => at.closest(`[${what}]`), hit = on('data-id'), m = hit && app.getMarkup(hit.dataset.id), picked = app.picked();
    if (m || (on('data-handle') && picked.length)) {
      if (app.tool !== 'select' && app.tool !== 'lasso') app.setTool('select');
      if (m && !picked.includes(m)) app.layout.still(e, () => app.select(m.id));
      return app.menu.markupRows();
    }
    // Asked before letting go of what is picked: on the phone the sheet can move with that.
    const p = app.viewer.toPage(e.clientX, e.clientY), link = on('data-link'), l = link && app.links.list().find(x => x.id === link.dataset.link);
    if (picked.length) app.layout.still(e, () => app.select(null));
    return l ? linkRows(l) : sheetRows({ x: Math.max(0, Math.min(app.viewer.size.w, p.x)), y: Math.max(0, Math.min(app.viewer.size.h, p.y)) });
  }
  app.menu.attach(stage, onStage);

  app.menu.here = () => {
    const r = stage.getBoundingClientRect(), ms = app.picked(), boxes = ms.filter(m => m.page === app.doc.pageIndex).map(m => app.shapesOf(m).bbox);
    let x = r.width / 2, y = r.height / 2;
    if (boxes.length) {
      const a = app.viewer.toStage(Math.min(...boxes.map(b => b.x)), Math.min(...boxes.map(b => b.y))), b = app.viewer.toStage(Math.max(...boxes.map(b => b.x + b.w)), Math.max(...boxes.map(b => b.y + b.h)));
      x = Math.max(0, Math.min(r.width, (a.x + b.x) / 2)); y = Math.max(0, Math.min(r.height, (a.y + b.y) / 2));
    }
    x += r.left; y += r.top;
    app.menu.open(app.tools.tapping ? halfRows() : app.tools.pending ? noteRows() : ms.length ? app.menu.markupRows() : sheetRows(app.viewer.toPage(x, y)), { x, y }, { first: true });
  };

  // ---- the lines of 0.8 ------------------------------------------------------------
  // Each is there from the moment its part of the program is (`ready`); they are kept here, not with the parts, so that their order
  // can be seen. In the strip, on the PC and on the iPad, there are Replies and Defects already.
  const { addMore } = app.ui, pins = () => app.markups.filter(m => m.type === 'pin');
  /** "25 to do, 7 overdue." */
  const toDo = () => { const n = tally(pins()); return n.todo ? `${n.todo} to do${n.late ? `, ${n.late} overdue` : ''}. Send each trade its own list.` : n.all ? 'Nothing to do.' : 'No pins yet. Put one on with the Pin tool.'; };
  const waiting = () => { const n = app.replies.waiting().length; return n ? `${n} to answer.` : 'What was said about the markups, and your replies.'; };
  addMore('drawing', {
    order: 12, icon: 'defects', title: 'Defects', text: toDo, there: () => app.defects.ready && !app.look.pad,
    onclick: () => app.ui.togglePanel('defects'), checked: () => app.ui.panel === 'defects', menu: 'markup', part: 6, menuOrder: 10,
  });
  addMore('drawing', {
    order: 13, icon: 'reply', title: 'Replies', text: waiting, there: () => app.replies.ready && !app.look.pad,
    onclick: () => app.ui.togglePanel('replies'), checked: () => app.ui.panel === 'replies', menu: 'markup', part: 6, menuOrder: 20,
  });
  addMore('drawing', { order: 14, only: 'pc', title: 'Next one to answer', key: 'Alt+N', there: () => app.replies.ready, onclick: () => app.replies.next(), menu: 'markup', part: 6, menuOrder: 30 });
  addMore('drawing', {
    order: 16, icon: 'alike', title: 'Count a symbol', text: 'Tap one downlight: Redline counts those drawn like it and asks about the ones it is not sure of. This sheet or the whole drawing.', there: () => app.alike.ready,
    onclick: () => { app.ui.closeSheet({ soft: true }); app.alike.start(); }, menu: 'measure', part: 1, menuOrder: 3.5,
  });
  addMore('drawing', {
    order: 17, icon: 'review', title: 'Review stamps', text: 'Reviewed, approved or revise and resubmit, with your name and the date. On one sheet or on all.', there: () => app.reviewStamp.ready, when: () => app.doc && app.doc.writable,
    onclick: () => app.reviewStamp.open(), menu: 'markup', part: 4, menuOrder: 30,
  });
  addMore('drawing', {
    order: 27, icon: 'split', get title() { return app.split.title; }, text: 'The plan beside its schedule, two levels, or two drawings.', there: () => app.split.ready && !app.look.phone, toggle: true,
    onclick: () => { app.ui.closeSheet({ soft: true }); if (app.split.on) app.split.end(); else app.split.beside({}); }, checked: () => app.split.on, menu: 'view', part: 3, menuOrder: 5, key: 'Ctrl+2',
  });
  addMore('drawing', {
    order: 40, icon: 'setcheck', title: 'Check a drawing set', text: 'Reads the title blocks and shows what does not agree: numbers used twice or missing, revisions that differ. You can save the result as an Excel file.', there: () => app.setcheck.ready,
    onclick: () => app.setcheck.open(), menu: 'document', part: 4, menuOrder: 10,
  });
  app.ui.addExport({ order: 35, when: () => app.defects.ready && pins().length > 0, build: () => h('button', { class: 'choice', onclick: () => app.defects.lists() }, h('b', {}, 'Lists for the trades'), h('span', {}, 'One PDF, Word or Excel file for each trade, with only its own defects. The drawing itself is the same for all.')) });

  // Laying another PDF over the drawing is new and has no line yet.
  if (!app.overlay.missing && !app.ui.moreEntries().some(e => e.title === 'Overlay another PDF')) app.ui.addMore('revisions', {
    order: 30, icon: 'overlay', title: 'Overlay another PDF', text: 'Lay the architect\'s plan, or another trade\'s, over this sheet.', onclick: () => app.overlay.start({ mode: 'overlay' }),
    menu: 'document', part: 3, menuOrder: 10,
  });
}
