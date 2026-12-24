// The drawings that are open, side by side (#tabs). One is in view (app.doc); the others wait behind it as they were left (main.js), or, after a
// restart, are only a name until they are pressed. Closing a tab asks nothing: the drawing stays on this device, with its markups. On a phone there is no
// row; Files lists the same drawings under "Open now".
//   app.tabs.list: [{ id, name, dirty, current }]    show(id)    close(id)    closeOthers(id)    next(1 | -1)    event 'tabs'
// show, close and closeOthers are over when it is done; what is not open is left alone. For main.js, which opens drawings: add(doc), swap(old, now), gone(id).
import { icon } from './icons.js';
import { getDoc } from './store.js';

const CHANGES = 'Changes that are not in the file yet';

export function initTabs(app) {
  const { h } = app.ui, $ = id => document.getElementById(id), row = $('tablist');
  const slot = document.querySelector('[data-slot="tab"]');          // layout.js puts the name (#doc-name) into it
  row.replaceChildren(slot);
  row.setAttribute('role', 'tablist');
  row.setAttribute('aria-label', 'Open drawings');
  const every = h('button', { class: 'tb icon', id: 'btn-tabs', hidden: true, 'aria-label': 'All open drawings', title: 'All open drawings', 'aria-haspopup': 'menu', html: icon('down'), onclick: () => app.menu.open(list().map(t => ({ title: t.name, checked: t.current, onclick: () => show(t.id) })), every) });
  row.after(every, h('button', { class: 'tb icon', id: 'btn-open', 'aria-label': 'Open a PDF', title: 'Open a PDF   Ctrl+O', html: icon('plus'), onclick: () => app.files.openPicker() }));

  // ---- which are open --------------------------------------------------------
  let open = [...new Set(Array.isArray(app.prefs.tabs) ? app.prefs.tabs : [])].map(id => ({ id, name: null, dirty: false }));          // name: null until it has been read
  let asked = null;             // the tab that was pressed last, while it is on its way
  let going = null;             // the one in view that is being closed: it leaves the row as the next one comes
  const at = id => open.findIndex(t => t.id === id), nowId = () => (app.doc ? app.doc.id : null);
  const list = () => open.filter(t => t.name !== null).map(({ id, name, dirty }) => ({ id, name, dirty, current: id === nowId() }));

  function add({ id, name, dirty }, quiet = false) {
    const t = open[at(id)];
    if (t) Object.assign(t, { name, dirty: !!dirty }); else open.push({ id, name, dirty: !!dirty });
    if (!quiet) paint();
  }
  /** A newer copy of a drawing takes the place of the one before it. The event comes with the drawing itself. */
  function swap(old, now) { const i = at(old); if (i >= 0 && at(now) < 0) open[i] = { id: now, name: null, dirty: false }; else if (i >= 0) open.splice(i, 1); }
  function gone(id) { open = open.filter(t => t.id !== id); paint(); }

  // The names of the last time. One that is not on this device any more has no tab.
  Promise.all(open.map(async t => {
    const d = await getDoc(t.id).catch(() => null);
    if (d && t.name === null) Object.assign(t, { name: d.name, dirty: d.dirty ?? (d.markups || []).length > 0 });
    else if (d === undefined && t.name === null) open = open.filter(x => x !== t);
  })).then(() => paint());

  // ---- the row ---------------------------------------------------------------
  const parts = new Map();      // id → its element, for as long as it has a tab
  function make(id) {
    // Pressed with the mouse or a finger it does not keep the cursor: Delete is then for what is picked on the drawing, and does not close it.
    const go = h('button', { class: 'tab-go', type: 'button', role: 'tab', onclick: e => { if (e.detail) go.blur(); show(id); } }, h('i', { class: 'tab-dot', hidden: true }), h('span', { class: 'tab-name' }));
    const x = h('button', { class: 'tab-x', type: 'button', tabindex: '-1', html: icon('close'), onclick: () => close(id) });
    const el = h('div', { class: 'tab', role: 'presentation' }, go, x);
    el.dataset.tab = id;
    return { el, go, x, dot: go.firstChild, name: go.lastChild };
  }
  let told = '[]', kept = null, inView = null;
  function paint() {
    if (app.doc && at(app.doc.id) >= 0) add(app.doc, true);
    const tabs = list(), what = JSON.stringify(tabs), ids = JSON.stringify(open.map(t => t.id));
    if (ids !== kept) { kept = ids; if (ids !== JSON.stringify(app.prefs.tabs || [])) { app.prefs.tabs = JSON.parse(ids); app.savePrefs(); } }
    if (what === told) return;
    told = what;
    draw(tabs);
    app.emit('tabs');
  }
  function draw(tabs) {
    for (const [id, p] of parts) if (!tabs.some(t => t.id === id)) { if (p.el.contains(slot)) slot.remove(); p.el.remove(); parts.delete(id); }
    tabs.forEach((t, i) => {
      if (!parts.has(t.id)) parts.set(t.id, make(t.id));
      const { el, go, x, dot, name } = parts.get(t.id);
      if (row.children[i] !== el) row.insertBefore(el, row.children[i] || null);
      el.classList.toggle('cur', t.current);
      go.setAttribute('aria-selected', String(t.current));
      go.setAttribute('aria-label', t.dirty ? `${t.name}, with changes that are not in the file yet` : t.name);
      go.title = t.name;
      go.tabIndex = t.current || (!tabs.some(o => o.current) && !i) ? 0 : -1;
      dot.hidden = !t.dirty;
      dot.title = CHANGES;
      x.setAttribute('aria-label', `Close ${t.name}`);
      x.title = 'Close   (it stays under Files)';
      if (name.textContent !== t.name) name.textContent = t.name;
      name.hidden = t.current;                             // there #doc-name says it
      if (t.current && !go.contains(slot)) dot.after(slot);
    });
    if (!slot.isConnected) row.append(slot);               // no drawing is in view: the name has to stand somewhere
    fits();
    const now = nowId();
    if (now !== inView) { inView = now; seen(); }
  }
  /** Too many for the row: it scrolls, and a button at its end lists all of them. */
  const fits = () => { every.hidden = row.scrollWidth <= row.clientWidth + 1; };
  /** The current tab, all of it, and a little of the one beside it where the row goes on. */
  function seen() {
    const p = parts.get(nowId());
    if (!p) return;
    const r = p.el.getBoundingClientRect(), b = row.getBoundingClientRect(), more = 28;
    if (r.left < b.left + more) row.scrollLeft -= b.left + more - r.left;
    else if (r.right > b.right - more) row.scrollLeft += Math.min(r.right - b.right + more, r.left - b.left);
  }
  new ResizeObserver(() => { fits(); seen(); }).observe(row);
  app.on('state', paint);
  app.on('doc', doc => {
    if (going && going !== doc.id) { open = open.filter(t => t.id !== going); going = null; }
    add(doc);
  });
  app.on('close', () => { if (going) { open = open.filter(t => t.id !== going); going = null; } paint(); });

  // ---- what one does with them ------------------------------------------------
  async function show(id) {
    if (at(id) < 0) return;
    asked = id;
    await app.whenFree();
    if (asked !== id) return;                             // another was pressed while the one before was on its way
    const p = parts.get(id);
    try {
      if (nowId() === id) return void (await app.ui.showHome(false));
      if (p) p.el.classList.add('coming');
      await app.openStored(id, { stay: true });
      if (nowId() !== id && await getDoc(id).catch(() => null) === undefined) gone(id);          // it would not open, and that has been said
    } finally { if (p) p.el.classList.remove('coming'); if (asked === id) asked = null; }
  }

  const stays = names => app.ui.toast(names.length === 1 ? `${names[0]} stays open: there was no room to store its changes on this device` : `${names.length} drawings stay open: there was no room to store their changes on this device`);
  function first() {                                      // where a drawing goes that is closed is said once
    if (app.prefs.tabClosed) return;
    app.prefs.tabClosed = true;
    app.savePrefs();
    app.ui.toast('Still under Files, with its markups.');
  }

  async function close(id) {
    if (at(id) < 0) return;
    await app.whenFree();
    const t = open[at(id)];
    if (!t) return;
    if (!(await app.keepDrawing(id))) return stays([t.name]);
    if (nowId() === id) {
      const i = at(id), others = [...open.slice(i + 1), ...open.slice(0, i).reverse()].filter(o => o.name !== null);          // the one to its right, or else to its left
      going = id;
      for (const o of others) {
        if (await getDoc(o.id).catch(() => null) !== undefined) await app.openStored(o.id, { stay: true });
        if (nowId() !== id) break;
      }
      if (nowId() === id && !(await app.leaveDoc())) { going = null; return stays([t.name]); }
      going = null;
    }
    if (!(await app.dropAside(id))) { add(t); return stays([t.name]); }
    gone(id);
    if (!app.doc) app.ui.showHome(true);
    first();
    app.assets.sweep();
  }

  async function closeOthers(id) {
    if (at(id) < 0) return;
    if (nowId() !== id) await show(id);
    await app.whenFree();
    if (nowId() !== id) return;
    const stay = [];
    for (const t of open.filter(o => o.id !== id)) {
      if (await app.keepDrawing(t.id) && await app.dropAside(t.id)) open = open.filter(o => o !== t); else stay.push(t.name);
    }
    paint();
    if (stay.length) stays(stay); else first();
    app.assets.sweep();
  }

  /** The next tab to the right (1) or left (-1), round the end. Pressed several times it counts on from the one asked for last. */
  function next(dir) {
    const l = list(), i = l.findIndex(t => t.id === (asked || nowId()));
    if (l.length < 2 && i >= 0) return Promise.resolve();
    return l.length ? show(l[i < 0 ? 0 : (i + dir + l.length) % l.length].id) : Promise.resolve();
  }

  // ---- mouse, finger, keys --------------------------------------------------------
  const idAt = t => { const e = t.closest && t.closest('.tab'); return e && e.dataset.tab; };
  row.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });          // no scrolling with the wheel pressed
  row.addEventListener('auxclick', e => { const id = e.button === 1 && idAt(e.target); if (id) { e.preventDefault(); close(id); } });
  row.addEventListener('wheel', e => { if (e.ctrlKey || row.scrollWidth <= row.clientWidth) return; e.preventDefault(); row.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; }, { passive: false });
  app.menu.attach(row, e => {
    const id = idAt(e.target);
    return id ? [{ title: 'Close', icon: 'close', onclick: () => close(id) }, { title: 'Close the others', onclick: () => closeOthers(id), off: open.length < 2 }] : null;
  });
  // One stop for the Tab key. From there the arrows go along the row; Enter shows a drawing, Delete closes it.
  row.addEventListener('keydown', async e => {
    const id = idAt(e.target), l = list(), i = l.findIndex(t => t.id === id);
    if (i < 0 || e.ctrlKey || e.altKey || e.metaKey) return;
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: l.length - 1 }[e.key];
    if (to === undefined && e.key !== 'Delete') return;
    e.preventDefault();
    e.stopPropagation();                  // not for what is picked on the drawing
    if (to !== undefined) { const p = parts.get((l[to] || l[i]).id); p.go.focus(); return; }
    await close(id);
    const p = parts.get(nowId());
    if (p) p.go.focus();
  });

  app.tabs = { get list() { return list(); }, show, close, closeOthers, next, add, swap, gone };
}
