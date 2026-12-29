// The drawing's own layers, switched on and off.
//
// A PDF plotted from CAD keeps the layers of the drawing. What is changed here is kept by layer NAME, and only where it
// differs from the drawing's own setting: app.doc.layers = { 'E-POWER': false }. By name, so that it holds for the same
// layer on every sheet of a set and for a second drawing laid over this one. The PDF itself is never touched.
//
// Layers of a referenced drawing (an xref) carry its name: XREF-GROUND$0$A-WALL, or XREF-GROUND|A-WALL. Together the
// xrefs are the background.
import { icon } from './icons.js';
import { FullConfig } from './ocg.js';
import { findField } from './panel-parts.js';

const LINE = 46, LINE_PC = 32; // height of a line in the list, which the list tells the CSS as --line-h
const SPARE = 8;              // lines kept ready above and below the part in view
const MANY = 60;              // more own layers than this start folded away
const FROM_XREF = /^(.+?)(?:\$\d+\$|\|)(.+)$/;

const many = (n, one) => `${n.toLocaleString('en-AU')} ${one}${n === 1 ? '' : 's'}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
/** What a layer is called. Anything at all can be in a PDF, a layer without a name too. */
const nameOf = g => (g && typeof g.name === 'string' ? g.name : '');
const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;

/** One record per layer name, sorted. A set of sheets often has the same name many times over. */
function collect(oc) {
  const found = new Map();
  for (const [id, g] of oc || []) {
    const name = nameOf(g), on = !!g.visible;
    let l = found.get(name);
    if (!l) {
      const x = FROM_XREF.exec(name);
      l = { name, low: name.toLowerCase(), xref: x ? x[1] : null, label: (x ? x[2] : name).slice(0, 200) || 'Layer without a name', ids: new Map(), on: false, allOn: true, here: false, hereOn: false };
      found.set(name, l);
    }
    l.ids.set(id, on);
    l.on = l.on || on;               // the drawing shows it on at least one sheet
    l.allOn = l.allOn && on;
  }
  return [...found.values()].sort((a, b) => byName(a.label, b.label));
}

/** The drawing's own layers first, then each referenced drawing. */
function grouped(list) {
  const by = new Map();
  for (const l of list) { if (!by.has(l.xref)) by.set(l.xref, []); by.get(l.xref).push(l); }
  return [...by].map(([xref, layers]) => ({ xref, title: xref === null ? 'This drawing' : xref.slice(0, 200), key: xref === null ? 'own' : `x:${xref}`, layers }))
    .sort((a, b) => (a.xref === null ? -1 : b.xref === null ? 1 : byName(a.xref, b.xref)));
}

/**
 * The ids of the layers a page draws on, or null while that is not known. pdf.js keeps the list of drawing steps of a
 * page once it has drawn it, so this costs nothing. (Asking for the list anew would mean reading the whole page again,
 * seconds on a big sheet.) If a later pdf.js keeps it elsewhere this gives null and every layer is listed.
 */
function idsOn(page, OPS) {
  const states = page && page._intentStates;
  if (!states || typeof states.values !== 'function') return null;
  for (const s of states.values()) {
    const steps = s && s.operatorList;
    if (!steps || !steps.lastChunk) continue;
    const ids = new Set(), add = v => { if (Array.isArray(v)) v.forEach(add); else if (typeof v === 'string') ids.add(v); };
    for (let k = steps.fnArray.indexOf(OPS.beginMarkedContentProps); k >= 0; k = steps.fnArray.indexOf(OPS.beginMarkedContentProps, k + 1)) {
      const [tag, what] = steps.argsArray[k] || [];
      if (tag === 'OC' && what) { add(what.id); add(what.ids); add(what.expression); }       // one layer, or a rule about several
    }
    return ids;
  }
  return null;
}

export function initLayers(app) {
  const { h } = app.ui, stage = app.el.stage;

  let all = null, groups = [];          // the layers of app.doc and their groups; null while they are being read
  let reading = Promise.resolve();
  let used = false, looking = false;    // `used`: which layers this page draws on is known (each record's `here`)
  let look = 0;

  // ---- what is changed ------------------------------------------------------
  let kept = { set: null, map: new Map() };
  /** app.doc.layers as a Map. (A layer can be called "constructor": a plain object would answer for that one by itself.) */
  function changes() {
    const set = (app.doc && app.doc.layers) || null;
    if (kept.set !== set) kept = { set, map: new Map(set ? Object.entries(set) : []) };
    return kept.map;
  }
  /** How the drawing itself has it: on this page where that is known, otherwise anywhere. */
  const own = l => (used && l.here ? l.hereOn : l.on);
  const shown = l => { const c = changes().get(l.name); return c === undefined ? own(l) : !!c; };

  // Each of these changes a copy, which `put` then makes the current one.
  const flip = (next, l, on) => { if (on === own(l)) next.delete(l.name); else next.set(l.name, on); };
  const hide = (next, list) => { for (const l of list) if (l.on) next.set(l.name, false); else next.delete(l.name); };
  /** Show again, the way the drawing has it: what the drawing itself keeps off stays off, unless that is all there is. */
  const restore = (next, list, seen = list) => {
    for (const l of list) next.delete(l.name);
    if (!seen.some(own)) for (const l of seen) next.set(l.name, true);
  };
  const force = (next, list) => { for (const l of list) if (l.allOn) next.delete(l.name); else next.set(l.name, true); };

  function put(change) {
    if (!app.doc) return;
    const next = new Map(changes());
    change(next);
    app.doc.layers = next.size ? Object.fromEntries(next) : null;       // always a new object: pictures being drawn keep the old one
    app.saveNow();
    paint();
    redraw();
    app.emit('layers');
  }
  const reset = () => put(next => next.clear());

  const hiddenCount = () => { const c = changes(); return !c.size || !all ? 0 : all.reduce((n, l) => n + (l.on && c.get(l.name) === false ? 1 : 0), 0); };
  const extraCount = () => { const c = changes(); return !c.size || !all ? 0 : all.reduce((n, l) => n + (!l.allOn && c.get(l.name) === true ? 1 : 0), 0); };
  function summary() {
    const n = hiddenCount(), x = extraCount();
    return n ? `${many(n, 'layer')} hidden` : x ? `${many(x, 'extra layer')} shown` : '';
  }

  // ---- drawing ----------------------------------------------------------------
  // pdf.js asks its settings object about each layer as it goes along the drawing steps, so one that changed under way
  // would give half a picture of each. Every change therefore makes a settings object of its own, used by all pictures
  // of that PDF until the next change. The drawing steps pdf.js keeps hold every layer, so nothing old can show.
  const NONE = {}, made = new WeakMap();           // pdf → { set, settings }
  /** pdf.js's own settings, with the layers this PDF forgot to list (ocg.js). */
  async function configOf(pdf) {
    const oc = await pdf.getOptionalContentConfig(), { lost } = app.docOf(pdf) || {};
    return lost ? new FullConfig(oc, lost) : oc;
  }
  async function settingsFor(pdf, set) {
    const oc = await configOf(pdf);
    const map = new Map(Object.entries(set));
    for (const [id, g] of oc) { const on = map.get(nameOf(g)); if (on !== undefined) oc.setVisibility(id, !!on, false); }
    return oc;
  }
  /** `doc`: the drawing it is drawn for, which is another one than `pdf` belongs to if that lies over it. */
  function renderOptions(pdf, doc = app.doc) {
    const set = (doc && doc.layers) || NONE, lost = doc && doc.pdf === pdf && doc.lost;
    if (!pdf || (!lost && !Object.keys(set).length)) return {};
    let m = made.get(pdf);
    if (!m || m.set !== set) {
      m = { set, settings: settingsFor(pdf, set) };
      m.settings.catch(() => {});        // the picture asking for it hears of it; a PDF closed meanwhile is no news
      made.set(pdf, m);
    }
    return { optionalContentConfigPromise: m.settings };
  }

  const inForce = new WeakMap();                  // PDF → the settings in force, once they are read
  /** For markups drawn here in place of the PDF's own: is this layer on? */
  const isOn = id => { const now = id && app.doc && inForce.get(app.doc.pdf); return !now || now.isVisible({ type: 'OCG', id }); };
  async function learn({ doc, markups } = app) {
    const pdf = doc && doc.pdf, { layers } = doc || {};
    if (!pdf) return;
    if (!markups.some(m => m.oc)) return void inForce.delete(pdf);
    try {
      const oc = await (renderOptions(pdf, doc).optionalContentConfigPromise || configOf(pdf));
      if (doc.pdf !== pdf || doc.layers !== layers) return;
      inForce.set(pdf, oc);
      if (app.views.some(v => v.doc === doc)) app.renderAll();
    } catch { /* no settings: everything shows */ }
  }

  let timer = 0, last = -1e9;
  /** The first change shows at once; more in quick succession wait for a pause, so half-drawn pages do not pile up. */
  function redraw() {
    clearTimeout(timer);
    const { doc } = app, run = () => {
      last = performance.now();
      const up = app.views.filter(v => doc && v.doc === doc);          // on both sides, if both show this drawing; it may not be the one in hand any more
      for (const v of up) v.viewer.refresh();
      if (up.length) learn(up[0].of);
    };
    const gap = app.compare && app.compare.on ? 500 : 180;      // comparing draws two pages each time
    if (performance.now() - last > gap) run(); else timer = setTimeout(run, gap);
  }

  // ---- reading ------------------------------------------------------------------
  function read() {
    const doc = app.doc, pdf = doc && doc.pdf;
    if (!pdf) return;
    all = null; groups = []; used = false;
    paintChip();
    learn();
    reading = (async () => {
      let oc = null;
      try { oc = await configOf(pdf); } catch (e) { console.warn('layers not read', e && e.message); }
      if (app.doc !== doc || doc.pdf !== pdf) return;
      all = collect(oc);
      groups = grouped(all);
      paintChip();
      if (all.length && app.ui.panel === 'props') app.ui.refresh();        // it says which layer a markup is on
    })();
  }

  /** Find out which layers the page in view draws on. They are known once the page has been drawn, so give that a while. */
  async function lookAtPage() {
    const { doc, viewer } = app, pdf = doc.pdf, my = ++look;
    const stale = () => my !== look || app.doc !== doc || app.viewer !== viewer || doc.pdf !== pdf || !all || panel.hidden;
    used = false; looking = true;
    const page = await pdf.getPage(doc.pageIndex + 1).catch(() => null);
    for (let t = 0; page && t < 200; t++) {
      if (stale()) return;
      const ids = idsOn(page, app.pdfjs.OPS);
      if (ids) {
        // A markup that came with the PDF and is drawn here now is no longer among the steps, but its layer still counts.
        for (const m of app.markups) if (m.oc && m.page === doc.pageIndex) ids.add(m.oc);
        for (const l of all) {
          l.here = l.hereOn = false;
          for (const [id, on] of l.ids) if (ids.has(id)) { l.here = true; l.hereOn = l.hereOn || on; }
        }
        used = true; looking = false;
        return paint();
      }
      if (t === 1) {
        paint();
        // Nothing is kept of it and nothing is on its way (a drawing of it was broken off): have it drawn again.
        if (page._intentStates && ![...page._intentStates.values()].some(s => s.operatorList)) viewer.refresh();
      }
      if (t === 20) { looking = false; paint(); }       // still drawing: list every layer meanwhile
      await wait(150);
    }
    if (stale()) return;
    looking = false;
    paint();
  }

  // ---- the panel ------------------------------------------------------------------
  // On the PC and the iPad it is a panel like the others, in #sheet. On a phone it stands in an element of its own over the
  // lower half of the drawing (at its side while the phone lies): either way the drawing stays in view.
  const docked = () => app.ui.docks('layers');
  let scope = 'page', query = '', opened = null;       // `opened`: the groups that are open, once the list has been filled

  const status = h('span', { class: 'lay-status', 'aria-live': 'polite' });
  const bgBtn = h('button', { class: 'btn slim primary', onclick: () => { const bg = background(); put(next => (bg.some(shown) ? hide(next, bg) : restore(next, bg))); } });
  const onlyBtn = h('button', {
    class: 'btn slim', onclick: () => {
      const bg = background(), rest = ownLayers();
      const only = bg.some(shown) && !rest.some(shown);
      put(next => { if (only) return restore(next, rest); if (!bg.some(shown)) restore(next, bg); hide(next, rest); });
    },
  }, 'Only the background');
  const allBtn = h('button', { class: 'btn slim', onclick: () => put(next => force(next, all)) }, 'All on');
  const backBtn = h('button', { class: 'btn slim', onclick: reset }, 'Back to how it was');
  const find = h('input', { type: 'search', class: 'lay-search', placeholder: 'Find a layer', 'aria-label': 'Find a layer', enterkeyhint: 'done', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const scopeBtn = (id, text) => h('button', { onclick: () => { scope = id; body.scrollTop = Math.min(body.scrollTop, rows.offsetTop - finder.offsetHeight); paint(); } }, text);
  const hereBtn = scopeBtn('page', 'On this page'), wholeBtn = scopeBtn('all', 'Whole drawing');
  const seg = h('div', { class: 'seg' }, hereBtn, wholeBtn);
  const finder = h('div', { class: 'lay-find' }, findField(h, find), seg);
  const rows = h('div', { class: 'lay-rows' });
  const body = h('div', { class: 'lay-body' },
    h('div', { class: 'lay-top' }, bgBtn, onlyBtn, allBtn, backBtn),
    h('p', { class: 'muted small' }, 'Only on this screen and in report pictures. The PDF you export keeps every layer.'),
    finder, rows);
  const panel = h('section', { id: 'layerpanel', role: 'dialog', 'aria-label': 'Layers', tabindex: '-1', hidden: true },
    h('div', { class: 'lay-head' }, h('div', {}, h('h2', {}, 'Layers'), status), h('button', { class: 'tb icon', 'aria-label': 'Close', html: icon('close'), onclick: putAway })),
    h('p', { class: 'muted lay-none' }, 'This PDF came without layers. In AutoCAD, tick "Include layer information" in the PDF options before plotting.'),
    body);
  const home = document.getElementById('app');
  home.append(panel);

  const background = () => all.filter(l => l.xref !== null), ownLayers = () => all.filter(l => l.xref === null);
  const inScope = l => !(used && scope === 'page') || l.here;

  /** The lines of the list as it should be now. Only those in view are ever built. */
  let lines = [];
  function makeLines() {
    if (looking) return [{ kind: 'note', key: 'note', text: 'Reading this page…' }];
    const q = query.trim().toLowerCase(), out = [], hits = [];
    // The drawing's own layers start open, unless there are so many that the backgrounds would be out of reach below them.
    if (!opened) opened = new Set(groups.length > 1 && ownLayers().filter(inScope).length > MANY ? [] : ['own']);
    for (const g of groups) {
      const seen = g.layers.filter(l => inScope(l) && (!q || l.low.includes(q)));
      if (!seen.length) continue;
      hits.push(...seen);
      const open = !!q || opened.has(g.key);
      out.push({ kind: q ? 'head' : 'group', key: `${q ? 'h' : 'g'}:${g.key}`, g, seen, open });
      if (open) for (const l of seen) out.push({ kind: 'layer', key: `l:${l.name}`, l, inner: g.xref !== null });
    }
    if (q && hits.length > 1) out.unshift({ kind: 'found', key: 'found', hits });
    if (!out.length) out.push({ kind: 'note', key: 'note', text: q ? `No layer ${used && scope === 'page' ? 'on this page ' : ''}has that in its name.` : 'Nothing on this page is on a layer.' });
    return out;
  }

  const knob = () => h('span', { class: 'lay-switch' });
  const say = (e, text) => { if (e.textContent !== text) e.textContent = text; };
  /** Builds a line of the list. `set(line)` fills it in, now and after every change. Names go in as text, never as HTML. */
  const make = {
    note() { const el = h('p', { class: 'lay-line lay-note muted' }); return { el, set: x => say(el, x.text) }; },
    head() { const b = h('b'), n = h('span', { class: 'muted' }), el = h('div', { class: 'lay-line lay-head-line' }, b, n); return { el, set: x => { say(b, x.g.title); say(n, String(x.seen.length)); } }; },
    found() {
      const n = h('b'), c = {
        el: h('div', { class: 'lay-line lay-found' }, n,
          h('button', { class: 'btn slim', onclick: () => change(next => hide(next, c.x.hits)) }, 'Hide'),
          h('button', { class: 'btn slim', onclick: () => change(next => { for (const l of c.x.hits) flip(next, l, true); }) }, 'Show')),
        set: x => { c.x = x; say(n, `${many(x.hits.length, 'layer')} found`); },
      };
      return c;
    },
    group() {
      const b = h('b'), n = h('small'), c = {}, mark = h('span', { class: 'lay-mark', html: icon('next', 18) });
      const open = h('button', { class: 'lay-open', onclick: () => { if (!opened.delete(c.x.g.key)) opened.add(c.x.g.key); paint(); } }, mark, h('span', { class: 'lay-name' }, b, n));
      const sw = h('button', { class: 'lay-flip', role: 'switch', onclick: () => { const { g, seen } = c.x; change(next => (seen.some(shown) ? hide(next, g.layers) : restore(next, g.layers, seen))); } }, knob());
      c.el = h('div', { class: 'lay-line lay-group' }, open, sw);
      c.set = x => {
        c.x = x;
        const on = x.seen.filter(shown).length;
        say(b, x.g.title);
        say(n, many(x.seen.length, 'layer') + (on && on < x.seen.length ? `, ${x.seen.length - on} off` : ''));
        open.title = x.g.title;
        open.setAttribute('aria-expanded', String(x.open));
        sw.setAttribute('aria-label', `Every layer of ${x.g.title}`);
        sw.setAttribute('aria-checked', String(on > 0));
        sw.classList.toggle('some', on > 0 && on < x.seen.length);
      };
      return c;
    },
    layer() {
      const b = h('span'), n = h('small', {}, 'Off in the PDF'), c = {};
      c.el = h('button', { class: 'lay-line lay-one', role: 'switch', onclick: () => { const { l } = c.x, on = !shown(l); change(next => flip(next, l, on)); } }, h('span', { class: 'lay-name' }, b, n), knob());
      c.set = x => {
        c.x = x;
        say(b, x.l.label);
        n.hidden = own(x.l);
        c.el.title = x.l.name.slice(0, 200);
        c.el.classList.toggle('inner', x.inner);
        c.el.setAttribute('aria-checked', String(shown(x.l)));
      };
      return c;
    },
  };
  /** A switch in the list was tapped. On a phone the keyboard goes away, so the drawing can be seen to change. */
  function change(fn) {
    if (app.look.phone) find.blur();
    put(fn);
  }

  const built = new Map();              // line key → { el, set }
  const lineOf = () => (app.look.pc ? LINE_PC : LINE);
  function draw() {
    if (panel.hidden) return;
    const top = body.scrollTop - rows.offsetTop, LINE = lineOf();
    const from = Math.max(0, Math.floor(top / LINE) - SPARE), to = Math.min(lines.length, Math.ceil((top + body.clientHeight) / LINE) + SPARE);
    const want = new Set();
    for (let i = from; i < to; i++) want.add(lines[i].key);
    for (const [key, c] of built) if (!want.has(key)) { c.el.remove(); built.delete(key); }
    // The lines that stay keep their place, so whatever has the focus keeps it, and the Tab key goes down the list in order.
    let at = rows.firstChild;
    for (let i = from; i < to; i++) {
      const x = lines[i];
      let c = built.get(x.key);
      if (!c) { c = make[x.kind](); built.set(x.key, c); }
      c.set(x);
      c.el.style.top = `${i * LINE}px`;
      if (c.el === at) at = at.nextSibling; else rows.insertBefore(c.el, at);
    }
  }
  let frame = 0;
  body.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); }, { passive: true });

  function paint() {
    paintChip();
    if (panel.hidden || !all) return;
    const bg = background(), rest = ownLayers(), bgOn = bg.some(shown), ownOn = rest.some(shown);
    bgBtn.hidden = !bg.length;
    onlyBtn.hidden = !bg.length || !rest.length;
    say(bgBtn, bgOn ? 'Hide the background' : 'Show the background');
    onlyBtn.setAttribute('aria-pressed', String(bgOn && !ownOn));
    allBtn.disabled = all.every(l => changes().get(l.name) ?? l.allOn);
    backBtn.disabled = !changes().size;
    const here = used ? all.filter(l => l.here).length : 0;
    seg.hidden = !used || here === all.length;
    hereBtn.setAttribute('aria-pressed', String(scope === 'page'));
    wholeBtn.setAttribute('aria-pressed', String(scope !== 'page'));
    say(status, summary() || (used && scope === 'page' ? `${many(here, 'layer')} on this page` : many(all.length, 'layer')));
    lines = makeLines();
    rows.style.height = `${lines.length * lineOf()}px`;
    rows.style.setProperty('--line-h', `${lineOf()}px`);
    draw();
  }

  find.addEventListener('input', () => {
    query = find.value;
    findRoom();
    paint();
    body.scrollTop = Math.min(body.scrollTop, rows.offsetTop - finder.offsetHeight);
    draw();
  });
  // On a phone a search needs the room: `finding` puts the buttons away, and while its keyboard is up (`tall`) the panel
  // takes the whole height. Not at once when the search is left, or the line being tapped would slip from under the finger.
  const findRoom = () => {
    const here = document.activeElement === find;
    panel.classList.toggle('tall', here);
    panel.classList.toggle('finding', here || !!query);
    draw();
  };
  find.addEventListener('focus', findRoom);
  find.addEventListener('blur', () => setTimeout(findRoom, 250));
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (docked() && !(e.target === find && find.value)) return;          // one of several panels: keys.js knows what goes first
      e.preventDefault(); e.stopPropagation();
      if (e.target === find && find.value) { find.value = query = ''; findRoom(); paint(); } else putAway();
    } else if (e.key === 'Enter' && e.target === find) find.blur();
    // Keys that work the panel. The rest (Undo, a tool) still go to the drawing.
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && ['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) e.stopPropagation();
  });

  /** `again`: the panel is open already, or was the last time, and has to show the drawing that is open now. */
  async function open(how) {
    const doc = app.doc, again = !!how && how.again === true;
    if (!doc) return;
    if (app.editing) app.commitEdit();
    await reading;
    if (app.doc !== doc || !all || (again && app.ui.panel && app.ui.panel !== 'layers')) return;
    if (!all.length && !again) return app.ui.alert('No layers in this PDF', 'Layers are only there if they were included when the PDF was made. In AutoCAD, tick "Include layer information" in the PDF options before plotting, then open that PDF here.');
    if (!docked()) app.ui.closeSheet({ soft: true });
    const fresh = panel.hidden;
    if (fresh || again) { find.value = query = ''; scope = 'page'; }
    panel.classList.toggle('none', !all.length);
    if (docked()) {
      app.ui.openSheet('Layers', panel, { panel: 'layers', onClose: gone });
      panel.hidden = false;
    } else if (fresh) {
      panel.hidden = false;
      app.ui.panelStands('layers', close);
      place();
      makeRoom();
    }
    if (fresh) { body.scrollTop = 0; if (!again) panel.focus({ preventScroll: true }); }
    paintChip();
    await lookAtPage();
  }

  /** It is no longer to be seen. The element is kept, and stands ready under #app for the next time. */
  function gone() {
    panel.hidden = true;
    if (panel.parentNode !== home) home.append(panel);
    look++;
    used = looking = false;
    panel.classList.remove('tall', 'finding');
    built.clear();
    rows.textContent = '';
    paintChip();
  }
  function close() {
    if (panel.hidden) return;
    if (panel.parentNode !== home) return app.ui.dropPanel('layers');        // which calls gone()
    gone();
    app.ui.panelStands('layers', null);
    if (untouched()) app.viewer.fit();
    room = null;
  }
  /** The person puts it away: that is remembered. */
  function putAway() { if (docked() && app.ui.panel === 'layers') app.ui.togglePanel('layers'); else close(); }

  // ---- keeping the drawing in view ----------------------------------------------------
  let room = null;                      // the view as it was set to sit beside the panel
  const untouched = () => { const v = app.viewer.view; return !!room && !!app.doc && v.scale === room.scale && v.tx === room.tx && v.ty === room.ty; };
  /** With the whole page in view, make it fit in what the panel leaves free. Zoomed in, it stays where it is. */
  function makeRoom() {
    if (panel.hidden || docked() || !app.doc || !app.doc.pageInfo) return;       // docked, the drawing has made room already
    const { view, size } = app.viewer, whole = Math.abs(view.scale - app.viewer.fitScale) < 1e-6;
    if (!whole && !untouched()) return;
    const st = stage.getBoundingClientRect(), p = panel.getBoundingClientRect(), m = 12;
    const under = app.look.tall, x = under ? 0 : p.right - st.left, w = st.width - x, ht = under ? p.top - st.top : st.height;
    if (w < 80 || ht < 80) return;
    const scale = Math.min((w - 2 * m) / size.w, (ht - 2 * m) / size.h);
    app.viewer.setView({ scale, tx: x + (w - size.w * scale) / 2, ty: (ht - size.h * scale) / 2 }, { settle: true });
    room = { scale: view.scale, tx: view.tx, ty: view.ty };
  }

  // ---- the reminder on the drawing ------------------------------------------------------
  const chipText = h('span');
  const chip = h('button', { id: 'layerchip', class: 'stage-ui', hidden: true, onclick: open, html: icon('layers', 20) });
  chip.append(chipText);
  stage.append(chip);
  function paintChip() {
    const text = app.doc && panel.hidden ? summary() : '';
    chip.hidden = !text;
    say(chipText, text);
    if (text) place();
  }

  const narrow = () => stage.clientWidth < 700;
  /** How far up something at the bottom left has to be to clear the other bars there (comparing, tapping out a shape). */
  function clearance(el) {
    const st = stage.getBoundingClientRect(), me = el.getBoundingClientRect(), above = narrow() ? '#workbar, #alikework' : ':not(*)';          // what makes way for this one there; each would push the other up in turn
    let up = 12;
    for (const o of stage.querySelectorAll('.stage-ui')) {
      const r = o.getBoundingClientRect();
      if (o === chip || !r.width || o.matches(above) || (o.id !== 'pinchip' && r.top < st.top + 0.4 * st.height)) continue;          // the other chip may have been pushed up that far. In a half two bars and the buttons of a shape reach past the middle
      if (r.left < me.right + 8 && r.right > me.left - 8) up = Math.max(up, st.bottom - r.top + 8);
    }
    return up;
  }
  function place() {
    if (chip.hidden) return;
    const up = clearance(chip);
    chip.style.bottom = `${up}px`;
    stage.style.setProperty('--chip', narrow() ? `${up + chip.offsetHeight + 8}px` : '0px');       // there a message would reach it (app.css)
  }
  // Those bars come and go, and wrap on a narrow screen: a change of size tells of both.
  const watch = new ResizeObserver(() => { place(); makeRoom(); draw(); });
  watch.observe(body);
  const watched = new WeakSet([chip]);
  function watchBars() { for (const e of [stage, ...stage.querySelectorAll('.stage-ui')]) if (!watched.has(e)) { watched.add(e); watch.observe(e); } }

  // ---- wiring -----------------------------------------------------------------------------
  // Docked, it stays when another drawing comes up: ui.js has it opened again, which waits for the layers to be read.
  app.on('doc', () => { room = null; if (docked()) { look++; used = looking = false; built.clear(); rows.textContent = ''; } else close(); opened = null; watchBars(); read(); });
  // Turned round, the panel lies at another edge of the phone: the sheet is laid out beside it anew, once all stands.
  app.on('look', () => { if (!panel.hidden) paint(); if (!panel.hidden && !docked() && untouched()) requestAnimationFrame(() => { app.viewer.fit(); makeRoom(); }); });
  app.on('page', () => { room = null; if (!panel.hidden) { makeRoom(); lookAtPage(); } });
  app.on('close', () => { room = null; all = null; groups = []; close(); paintChip(); });

  app.ui.registerPanel('layers', { title: 'Layers', icon: 'layers', open });
  app.ui.addMore('drawing', {
    order: 25, icon: 'layers', title: 'Layers', onclick: open,
    text: () => (all && !all.length ? 'This PDF came without layers.' : summary() ? `${summary()}. Tap to change.` : 'Hide the background, or any layer of the drawing.'),
    menu: 'view', onmenu: () => app.ui.togglePanel('layers'), checked: () => app.ui.panel === 'layers', part: 2, menuOrder: 30,
  });

  /** What the layer with this id is called (m.oc of a markup), '' where that is not known. */
  const nameById = id => { const l = id && all && all.find(x => x.ids.has(id)); return l ? l.name : ''; };

  app.layers = { renderOptions, isOn, nameOf: nameById, open, close, reset, get count() { return hiddenCount(); }, get active() { return changes().size > 0; } };
}
