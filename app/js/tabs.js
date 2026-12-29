// The drawings that are open, side by side (#tabs). One is in view (app.doc); the others wait behind it as they were left (main.js), or, after a
// restart, are only a name until they are pressed. Closing a tab asks nothing: the drawing stays on this device, with its markups. If the file it came
// from does not have the last of them, that is said, with a button that saves it. On a phone there is no row; Files lists the same drawings under "Open now".
//   app.tabs.list: [{ id, name, when, into, dirty, current }]    show(id)    close(id)    closeOthers(id)    next(1 | -1)    event 'tabs'
//     when    'opened 14:05', only for two that are open under the same name; else empty        into    see intoOf
//     beside    true for the one on the other side, with two sheets side by side (split.js); else it is not there
//   lacking()    those of them whose file does not have the last markups        save(ids)    puts them into their files; true if all are
// show, close and closeOthers are over when it is done; what is not open is left alone. For main.js, which opens drawings: add(doc), swap(old, now), gone(id), link(doc), linked(id, handle).
import { icon } from './icons.js';
import { getDoc } from './store.js';
import { dayOf, today, dayText, clockText } from './days.js';
import { draftsOf, notSent } from './drafts.js';

/** Where the changes of a drawing can go: 'file', the one it came from; 'new', a PDF that is still to be made; 'none', its PDF cannot be written to. */
export const intoOf = d => (d.writable === false ? 'none' : d.handle ? 'file' : 'new');
/** What the dot of a drawing with changes says, and what is read out after its name. */
export const DOT = {
  file: ['Changes that are not in the file yet', 'with changes that are not in the file yet'],
  new: ['Changes that are not in a PDF yet', 'with changes that are not in a PDF yet'],
  none: ['This PDF cannot be changed: the markups are only in Redline', 'with markups that are only in Redline'],
};
/** Has it changes that are in no file? Drawings from before this was noted count as changed if they are marked up. */
export const isDirty = d => d.dirty ?? (d.markups || []).length > 0;

export function initTabs(app) {
  const { h } = app.ui, $ = id => document.getElementById(id), row = $('tablist');
  const slot = document.querySelector('[data-slot="tab"]');          // layout.js puts the name (#doc-name) into it
  row.replaceChildren(slot);
  row.setAttribute('role', 'tablist');
  row.setAttribute('aria-label', 'Open drawings');
  const every = h('button', { class: 'tb icon', id: 'btn-tabs', hidden: true, 'aria-label': 'All open drawings', title: 'All open drawings', 'aria-haspopup': 'menu', html: icon('down'), onclick: () => app.menu.open(list().map(t => ({ title: t.when ? `${t.name}, ${t.when}` : t.name, checked: t.current, onclick: () => show(t.id) })), every) });
  row.after(every, h('button', { class: 'tb icon', id: 'btn-open', 'aria-label': 'Open a PDF', title: 'Open a PDF   Ctrl+O', html: icon('plus'), onclick: () => app.files.openPicker() }));

  // ---- which are open --------------------------------------------------------
  let open = [...new Set(Array.isArray(app.prefs.tabs) ? app.prefs.tabs : [])].map(id => ({ id, name: null, dirty: false, into: 'new', since: (app.prefs.tabsSince || {})[id] || 0 }));          // name: null until it has been read
  let asked = null;             // the tab that was pressed last, while it is on its way
  let going = null;             // the one in view that is being closed: it leaves the row as the next one comes
  const at = id => open.findIndex(t => t.id === id), nowId = () => (app.doc ? app.doc.id : null);
  const list = () => open.filter(t => t.name !== null).map(t => ({ id: t.id, name: t.name, when: whenOf(t), into: t.into, dirty: t.dirty, current: t.id === nowId(), ...(t.id !== nowId() && app.split.holds(t.id) ? { beside: true } : {}) }));

  /** Two drawings can have the same file name, from two jobs: the time each was opened tells them apart. Nobody else has it. */
  const twins = t => open.filter(o => o.name === t.name);
  function whenOf(t) {
    const all = twins(t);
    if (all.length < 2) return '';
    const clock = (o, second) => [dayOf(o.since) === today() ? '' : dayText(dayOf(o.since), { year: false }), clockText(o.since, second)].filter(Boolean).join(', ');
    return `opened ${clock(t, new Set(all.map(o => clock(o))).size < all.length)}`;          // in the same minute: to the second
  }
  /** Its name is known: from now on no other of that name has the same second. */
  function known(t, d) {
    Object.assign(t, { name: d.name, dirty: !!isDirty(d), into: d.into || intoOf(d), since: t.since || Date.now() });
    const second = o => Math.floor(o.since / 1000);
    while (twins(t).some(o => o !== t && second(o) === second(t))) t.since += 1000;
  }
  /** `d`: a drawing, open or as it is stored, or a tab that was here before. */
  function add(d, quiet = false) {
    let t = open[at(d.id)];
    if (!t) open.push(t = { id: d.id, since: d.since });
    known(t, d);
    if (!quiet) paint();
  }
  /** A newer copy of a drawing takes the place of the one before it. The event comes with the drawing itself. */
  // The links to the files, as they were given: one to a file under AppData (a PDF opened from a mail) does not work any more once it comes back from the store.
  const links = new Map();
  /** The link to the file of a stored drawing: the one it had in view since Redline was started, else the one stored with it, if that leads anywhere. */
  const link = async d => (d.handle && (links.get(d.id) || (await app.files.answers(d.handle) && d.handle))) || null;
  /** It has been opened from its file, behind the one in view. */
  function linked(id, handle) { if (handle) links.set(id, handle); }
  function swap(old, now) { const i = at(old); if (i >= 0 && at(now) < 0) open[i] = { id: now, name: null, dirty: false, into: 'new', since: 0 }; else if (i >= 0) open.splice(i, 1); }
  function gone(id) { open = open.filter(t => t.id !== id); paint(); }

  // The names of the last time. One that is not on this device any more has no tab.
  const read = Promise.all(open.map(async t => {
    const d = await getDoc(t.id).catch(() => null);
    if (d && t.name === null) { known(t, d); return t.into === 'file' && { t, d }; }
    if (d === undefined && t.name === null) open = open.filter(x => x !== t);
    return null;
  })).then(async files => {
    paint();
    // A link to a file that leads nowhere any more is let go of when the drawing opens (main.js): there is nothing to save into.
    await Promise.all(files.filter(Boolean).map(async ({ t, d }) => { if (!(await link(d)) && nowId() !== t.id && !links.get(t.id)) t.into = 'new'; }));          // unless it was opened from its file again meanwhile
    paint();
  });

  // ---- the row ---------------------------------------------------------------
  const parts = new Map();      // id → its element, for as long as it has a tab
  function make(id) {
    // Pressed with the mouse or a finger it does not keep the cursor: Delete is then for what is picked on the drawing, and does not close it.
    const go = h('button', { class: 'tab-go', type: 'button', role: 'tab', onclick: e => { if (e.detail) go.blur(); show(id); } }, h('i', { class: 'tab-dot', hidden: true }), h('span', { class: 'tab-name' }), h('span', { class: 'tab-when', hidden: true }), h('span', { class: 'tab-side', hidden: true }, '(other side)'));
    const x = h('button', { class: 'tab-x', type: 'button', tabindex: '-1', html: icon('close'), onclick: () => close(id) });
    const el = h('div', { class: 'tab', role: 'presentation' }, go, x);
    el.dataset.tab = id;
    return { el, go, x, dot: go.children[0], name: go.children[1], when: go.children[2], side: go.children[3] };
  }
  let told = '[]', kept = null, inView = null;
  function paint() {
    if (app.doc) links.set(app.doc.id, app.doc.handle);
    if (app.doc && at(app.doc.id) >= 0) add(app.doc, true);
    const tabs = list(), what = JSON.stringify(tabs), since = Object.fromEntries(open.map(t => [t.id, t.since])), ids = JSON.stringify([open.map(t => t.id), since]);
    if (ids !== kept) { kept = ids; if (ids !== JSON.stringify([app.prefs.tabs || [], app.prefs.tabsSince || {}])) { [app.prefs.tabs, app.prefs.tabsSince] = JSON.parse(ids); app.savePrefs(); } }
    if (what === told) return;
    told = what;
    draw(tabs);
    app.emit('tabs');
  }
  function draw(tabs) {
    for (const [id, p] of parts) if (!tabs.some(t => t.id === id)) { if (p.el.contains(slot)) slot.remove(); p.el.remove(); parts.delete(id); }
    tabs.forEach((t, i) => {
      if (!parts.has(t.id)) parts.set(t.id, make(t.id));
      const { el, go, x, dot, name, when, side } = parts.get(t.id), full = t.when ? `${t.name}, ${t.when}` : t.name;
      if (row.children[i] !== el) row.insertBefore(el, row.children[i] || null);
      el.classList.toggle('cur', t.current);
      el.classList.toggle('side', !!t.beside);
      go.setAttribute('aria-selected', String(t.current));
      go.setAttribute('aria-label', `${full}${t.beside ? ' (other side)' : ''}${t.dirty ? `, ${DOT[t.into][1]}` : ''}`);
      go.title = full;
      go.tabIndex = t.current || (!tabs.some(o => o.current) && !i) ? 0 : -1;
      dot.hidden = !t.dirty;
      dot.title = DOT[t.into][0];
      x.setAttribute('aria-label', `Close ${full}`);
      x.title = 'Close   (it stays under Files)';
      if (name.textContent !== t.name) name.textContent = t.name;
      name.hidden = t.current;                             // there #doc-name says it
      if (when.textContent !== t.when) when.textContent = t.when;
      when.hidden = !t.when;
      side.hidden = !t.beside;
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
  app.on('split', paint);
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
  function first(words = '') {                            // where a drawing goes that is closed is said once
    const known = app.prefs.tabClosed;
    if (!known) { app.prefs.tabClosed = true; app.savePrefs(); }
    if (!known || words) app.ui.toast(known ? words : `Still under Files, with its markups.${words && ` ${words}.`}`);
  }
  /** Replies that are typed and not sent stay with the drawing. That is said each time one with some is closed. `ids`: before they are gone from here, `n`: of how many drawings. */
  const wordsOf = async id => { const d = await getDoc(id).catch(() => null); return d ? draftsOf(d).length : 0; };
  const keptWith = (words, n = 1) => (words ? `${notSent(words)} ${words === 1 ? 'is' : 'are'} kept with the ${n > 1 ? 'drawings' : 'drawing'}` : '');
  /**
   * Closed with markups that the file it came from does not have: that is said every time, or the old PDF goes out with the next mail. Those closed
   * while it is still being said are in the same word, and under the same button. `named`: more were closed than these.
   */
  let offered = [];
  function offer(more, named = false, words = '') {
    const all = offered = [...offered.filter(t => at(t.id) < 0 && !more.some(m => m.id === t.id)), ...more], n = all.length;
    if (!app.prefs.tabClosed) { app.prefs.tabClosed = true; app.savePrefs(); }          // it is said here
    app.ui.toast(`Still under Files. ${n > 1 ? `${n} PDFs do` : `${named ? all[0].name : 'Its PDF'} does`} not have the last markups yet.${words && ` ${words}.`}`,
      { label: 'Save', run: () => save(all.map(t => t.id)), gone: () => { if (offered === all) offered = []; } });
  }
  const lacks = t => t.dirty && t.into === 'file';

  /**
   * Put drawings into the files they came from, whether they are open or not. Only the one in view can be built, and what Save may have to ask is
   * about what one sees. So each comes into view, is saved like any other, and goes back to where it was: closed, or behind. One that is not saved
   * stays in view with what was said about it, and the rest is left as it is. True if all are saved. `back: false`: the program closes after it. `go`: asked before each whether it is still to be saved.
   */
  async function save(ids, { back = true, go = () => true } = {}) {
    // The browser asks for leave to write only right after a press.
    const all = await Promise.all(ids.map(async id => { const d = await getDoc(id).catch(() => null), l = d && await link(d); return { id, d, may: !l || await app.files.allowed(l).catch(() => false) }; }));
    const was = nowId(), start = !$('home').hidden, no = all.filter(x => !x.may), done = [], shut = ids.filter(id => at(id) < 0), away = async () => { for (const id of done) if (shut.includes(id)) await close(id, { quiet: true, to: was }); };
    for (const { id } of all.filter(x => x.may)) {
      await app.whenFree();
      if (go() && nowId() !== id) await app.openStored(id, { stay: true });
      if (!go() || nowId() !== id || !(await app.files.save()) || nowId() !== id) { if (back) await away(); return false; }
      done.push(id);
    }
    if (back && done.length) {
      if (was && nowId() !== was && at(was) >= 0) await app.openStored(was, { stay: true });
      await away();
      if (start) app.ui.showHome(true);
    }
    if (no.length) app.ui.toast(no.length === 1 ? `${no[0].d.name} is not saved: Redline was not allowed to write to it` : `${no.length} PDFs are not saved: Redline was not allowed to write to them`);
    else if (done.length > 1) app.ui.toast(`${done.length} PDFs are saved`);
    return !no.length;
  }

  /** `quiet`: nothing is said about it. `to`: the one that comes into view after it; null for none. */
  async function close(id, { quiet = false, to } = {}) {
    if (at(id) < 0) return;
    await app.whenFree();
    const t = open[at(id)];
    if (!t) return;
    if (!(await app.keepDrawing(id))) return stays([t.name]);
    const words = quiet ? 0 : await wordsOf(id);
    if (app.split.on && nowId() === id) await app.leaveHalf(id);          // with two sheets side by side its half goes with it; if both show this one, that is one sheet again
    if (nowId() === id) {
      const i = at(id), others = [...open.slice(i + 1), ...open.slice(0, i).reverse()].filter(o => o.name !== null && (to === undefined || o.id === to));          // the one to its right, or else to its left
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
    if (!quiet) { if (lacks(t)) offer([t], false, keptWith(words)); else first(keptWith(words)); }
    app.assets.sweep();
  }

  async function closeOthers(id) {
    if (at(id) < 0) return;
    if (nowId() !== id) await show(id);
    await app.whenFree();
    if (nowId() !== id) return;
    const stay = [], shut = [], words = [];
    for (const t of open.filter(o => o.id !== id)) {
      const kept = await app.keepDrawing(t.id), n = kept ? await wordsOf(t.id) : 0;
      if (kept && await app.dropAside(t.id)) { open = open.filter(o => o !== t); shut.push(t); if (n) words.push(n); } else stay.push(t.name);
    }
    paint();
    const said = keptWith(words.reduce((a, n) => a + n, 0), words.length);
    if (stay.length) stays(stay); else if (shut.some(lacks)) offer(shut.filter(lacks), shut.length > 1, said); else first(said);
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
    const beside = id && app.doc && !app.look.phone && id !== nowId() && !app.split.holds(id) ? [{ title: 'Open on the other side', icon: 'split', onclick: () => app.split.beside({ id }) }, '-'] : [];
    return id ? [...beside, { title: 'Close', icon: 'close', onclick: () => close(id) }, { title: 'Close the others', onclick: () => closeOthers(id), off: open.length < 2 }] : null;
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

  app.tabs = { get list() { return list(); }, show, close, closeOthers, next, save, add, swap, gone, link, linked, lacking: async () => { await read; paint(); return list().filter(lacks); } };
}
