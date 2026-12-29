// A legend of what has been placed and counted, kept up to date.
// The table is a markup like any other. Its rows are written into it each time the markups change (sync), so what draws it
// (legend-shape.js) never has to look anything up.
import { legendSize, legendTextSize, keepOnPage } from './legend-shape.js';
import { el, drawMarkup } from './render-svg.js';
import { newId } from './tools.js';
import { madeNow } from './shapes.js';
import { onSheet, openWords } from './counted.js';

const SIZES = ['auto', 8, 10, 12, 14, 18, 24, 36, 48];      // text heights in points, as for notes
const SCOPES = [['page', 'This sheet'], ['all', 'Whole drawing']];
const INK = '#111111';

const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const isMap = o => !!o && typeof o === 'object' && !Array.isArray(o);
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** What a row is known by, whatever it has been renamed to: the symbol and its name, or the count's name and colour. */
export const rowKey = r => (r.kind === 'count' ? `c|${r.color}|${r.label}` : `s|${r.sym && !ofRevu(r.sym) ? r.sym : 'revu'}|${r.label}`);
/** A picture made of one stamp out of Revu (ext-pics.js): each has its own, so they are told apart by name. */
const ofRevu = sym => /\.\d+R\.\d+$/.test(sym);

export function initLegend(app) {
  const { h } = app.ui, $ = id => document.getElementById(id);
  let here = null;              // the page on screen: { page, w, h }

  // ---- counting -----------------------------------------------------------
  /** One pass over the markups. Gives a reader: read(scope, page) → rows by key, under their own names; read.of(scope, page) → the counts behind them. */
  function tally() {
    const all = new Map(), pages = new Map(), counts = new Map();
    const add = (map, key, row, n) => { const have = map.get(key); if (have) have.n += n; else map.set(key, { ...row, n }); };
    for (const m of app.markups) {
      let row, n = 1;
      if (m.hidden) continue;
      if (m.type === 'stamp') {
        if (m.rs) continue;                 // a review stamp says something about the sheet: it is no symbol of the design
        // One symbol under one name is one row, whether it went down in the markup colour or as it is on the design.
        row = { kind: 'stamp', sym: m.sym, label: m.name || 'Symbol' };
        if (isHex(m.tint)) row.tint = m.tint;
      } else if (m.type === 'ext' && m.why === 'a stamp') {
        row = { kind: 'stamp', sym: m.pic || '', label: m.subj || 'Stamp' };
      } else if (m.type === 'count') {
        row = { kind: 'count', color: m.color, label: m.label || 'Count' };
        n = Array.isArray(m.pts) ? m.pts.length : 0;
      } else continue;
      const key = rowKey(row);
      if (!pages.has(m.page)) pages.set(m.page, new Map());
      add(all, key, row, n);
      add(pages.get(m.page), key, row, n);
      if (m.type === 'count') { if (!counts.has(key)) counts.set(key, []); counts.get(key).push(m); }
    }
    const read = (scope, page) => (scope === 'all' ? all : pages.get(page)) || new Map();
    // Which sheets were not searched is about the drawing as a whole: a legend of one sheet does not speak of the others, only of itself.
    // What is open on it may hang on the count of another sheet, if nothing was counted here: it is said all the same.
    read.of = (scope, page) => key => (counts.get(key) || []).filter(m => scope === 'all' || m.page === page || openAt(m, page)).map(m => (scope === 'all' ? m : onSheet(m, page)));
    read.open = (scope, page) => new Map([...all].filter(([key, r]) => r.kind === 'count' && (scope === 'all' || counts.get(key).some(m => m.page === page || openAt(m, page)))));
    return read;
  }
  const openAt = (m, page) => !!m.alike && (m.alike.open || []).some(o => o.page === page);
  const sorted = rows => rows.sort((a, b) => collator.compare(a.label, b.label) || (rowKey(a) < rowKey(b) ? -1 : 1));

  /** Everything there is to list on a page or in the drawing: [{ kind, sym, tint, color, label, n }], by name. */
  const rowsFor = (scope = 'page', page = app.doc ? app.doc.pageIndex : 0) => sorted([...tally()(scope, page).values()]);

  /** The rows of one legend: without those left out of it, and under the names it gives them. */
  function rowsOf(m, read) {
    const out = new Set(Array.isArray(m.hide) ? m.hide : []), names = isMap(m.names) ? m.names : {}, rows = [];
    for (const [key, r] of read(m.scope, m.page)) {
      if (out.has(key)) continue;
      rows.push(typeof names[key] === 'string' && names[key] ? { ...r, label: names[key] } : { ...r });
    }
    return sorted(rows);
  }
  /** What stands small under the table: what is still open on what Redline counted. "D1: 3 not checked. E103 not searched." for each name. */
  function footOf(m, read) {
    const out = new Set(Array.isArray(m.hide) ? m.hide : []), names = isMap(m.names) ? m.names : {}, of = read.of(m.scope, m.page), foot = [];
    for (const r of sorted([...read.open(m.scope, m.page)].filter(([key]) => !out.has(key)).map(([key, r]) => ({ ...r, key, label: typeof names[key] === 'string' && names[key] ? names[key] : r.label })))) {
      const open = openWords(of(r.key));
      if (open.length) foot.push(`${r.label}: ${open.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('. ')}.`);
    }
    return foot;
  }

  /**
   * Bring every legend into step with the markups. A legend whose rows are right already is not touched. This is no
   * change of its own: it adds no undo step, and it runs just before the markups are drawn. Says whether anything changed.
   */
  function sync() {
    const legends = app.markups.filter(m => m.type === 'legend' && m.at);
    if (!legends.length) return false;
    const read = tally();
    let changed = false;
    for (const m of legends) {
      const rows = rowsOf(m, read), had = new Map((Array.isArray(m.rows) ? m.rows : []).filter(r => r && r.sym && ofRevu(r.sym)).map(r => [r.label, r.sym]));
      // The picture of a stamp out of Revu takes a moment. Until it is there, the row keeps the one it came with.
      for (const r of rows) if (r.sym === '' && had.has(r.label)) r.sym = had.get(r.label);
      // Pasted onto a page of another size, or its page was turned: a long table has to know how tall its page is.
      const moved = here && m.page === here.page && !(isMap(m.paper) && m.paper.w === here.w && m.paper.h === here.h);
      const foot = footOf(m, read);
      if (!moved && JSON.stringify(rows) === JSON.stringify(m.rows) && foot.join('\n') === (Array.isArray(m.foot) ? m.foot : []).join('\n')) continue;
      const was = legendSize(m, app.font, app.assets), on = isMap(m.paper) && m.at.x + was.w <= m.paper.w && m.at.y + was.h <= m.paper.h;
      m.rows = rows;
      if (foot.length) m.foot = foot; else delete m.foot;           // a legend with nothing open is stored as it always was
      if (moved) m.paper = { w: here.w, h: here.h };
      // A legend near the edge grows away from it, not off the sheet.
      if (moved || on) keepOnPage(m, legendSize(m, app.font, app.assets));
      changed = true;
    }
    return changed;
  }
  /** Stamps out of Revu that are listed get their picture (ext-pics.js), and the table is drawn again with it. */
  async function pictures() {
    const doc = app.doc, legends = app.markups.filter(m => m.type === 'legend' && m.at);
    if (!doc || !legends.length) return;
    // A row shows the first of its name (tally), so only those are asked for: a set can hold hundreds.
    const firsts = legends.flatMap(l => {
      const seen = new Set();
      return app.markups.filter(m => m.type === 'ext' && m.why === 'a stamp' && !m.hidden && (l.scope === 'all' || m.page === l.page) && !seen.has(m.subj || 'Stamp') && seen.add(m.subj || 'Stamp'));
    });
    const list = [...new Set(firsts)].filter(m => !(m.pic && app.assets.get(m.pic)));
    if (!list.length) return;
    await app.extPics.ready(list);              // asked again while it waits: what is on its way already is not made twice
    if (app.doc !== doc || !list.some(m => m.pic && app.assets.get(m.pic))) return;
    sync();
    for (const m of app.markups) if (m.type === 'legend' && m.page === doc.pageIndex) app.renderOne(m);
    app.renderSelection();
    app.saveSoon();
  }
  app.on('change', () => { sync(); pictures(); });
  app.on('doc', () => { here = null; if (sync()) app.doc.dirty = true; });
  app.on('page', page => {
    const p = app.doc.pageInfo;
    here = { page, w: p.w, h: p.h };
    if (sync()) app.renderAll();
    pictures();
  });

  // ---- placing ------------------------------------------------------------
  function add() {
    const doc = app.doc;
    if (!doc || !doc.pageInfo) return;
    app.ui.closeSheet({ soft: true });
    if (app.editing) app.commitEdit();
    app.tools.cancelPending();
    const page = doc.pageIndex, info = doc.pageInfo, k = info.k, read = tally();
    const scope = read('page', page).size ? 'page' : 'all';
    if (!read(scope, page).size) {
      return app.ui.alert('Nothing to list yet', 'Place some symbols from the Symbols tray, or tick things off with Measure, then Count. Add the legend after that and it keeps its numbers up to date by itself.');
    }
    const v = app.viewer.view, st = app.el.stage.getBoundingClientRect();
    const m = {
      id: newId(), made: madeNow(), page, type: 'legend', k, at: { x: 0, y: 0 }, size: 10 * k, title: 'Legend', scope,
      show: { counts: true, colours: true }, rows: [], paper: { w: info.w, h: info.h }, color: INK, opacity: 1,
    };
    m.rows = rowsOf(m, read);
    const foot = footOf(m, read);
    if (foot.length) m.foot = foot;
    // Letters about as tall on the screen as the app's own, within what is sensible on paper, and the table no bigger than the view.
    m.size = Math.round(Math.min(14 * k, Math.max(6 * k, 12 / v.scale)));
    let box = legendSize(m, app.font, app.assets);
    const fit = Math.min(1, (st.width * 0.9) / v.scale / box.w, (st.height * 0.9) / v.scale / box.h);
    m.size = legendTextSize(m, Math.max(5 * k, m.size * fit), app.font, app.assets);
    box = legendSize(m, app.font, app.assets);
    m.at = { x: (st.width / 2 - v.tx) / v.scale - box.w / 2, y: (st.height / 2 - v.ty) / v.scale - box.h / 2 };
    keepOnPage(m, box);
    app.pushUndo();
    app.markups.push(m);
    if (app.tool !== 'select') app.setTool('select');
    app.changed();
    app.select(m.id);
    app.ui.toast(scope === 'all' ? 'Nothing on this sheet yet, so this legend counts the whole drawing' : 'Legend added. It keeps its numbers up to date.');
  }

  // ---- changing one -------------------------------------------------------
  function edit(m, fn) {
    const cur = app.getMarkup(m.id);
    if (!cur) return;
    app.pushUndo();
    fn(cur);
    app.changed();
  }
  const setTitle = m => {
    const t = window.prompt('Title of this legend (leave it empty for no title):', m.title || '');
    if (t != null && t.trim() !== (m.title || '')) edit(m, x => { x.title = t.trim().slice(0, 80); });
  };
  const seg = (value, onpick) => h('div', { class: 'seg', role: 'group', 'aria-label': 'What it counts' },
    SCOPES.map(([id, name]) => h('button', { 'aria-pressed': String(id === value), onclick: () => { if (id !== value) onpick(id); } }, name)));

  function sizePop(anchor, m) {
    const pop = $('pop');
    if (!pop.hidden && pop.dataset.key === 'legendSize') return app.ui.closePop();
    pop.dataset.key = 'legendSize';
    const real = s => (s === 'auto' ? 10 * m.k : s);
    app.ui.openPop(anchor, h('div', { class: 'pop-row' }, SIZES.map(s => h('button', {
      class: 'chip', 'aria-pressed': String(s !== 'auto' && s === m.size),
      onclick: () => { app.ui.closePop(); edit(m, x => { x.size = legendTextSize(x, real(s), app.font, app.assets); }); },
    }, s === 'auto' ? 'Auto' : String(s)))));
  }

  app.on('props', ({ m, type, props, actions, act }) => {
    if (!m || type !== 'legend') return;
    const size = h('button', { class: 'prop', 'aria-label': 'Size', onclick: () => sizePop(size, m) }, h('span', { class: 'lbl' }, 'Size'), `${Math.round(m.size * 10) / 10} pt`);
    props.append(
      seg(m.scope === 'all' ? 'all' : 'page', v => edit(m, x => { x.scope = v; })),
      h('button', { class: 'prop leg-title', 'aria-label': 'Title', onclick: () => setTitle(m) }, h('span', { class: 'lbl' }, 'Title'), h('span', { class: 'leg-words' }, m.title || 'None')),
      size);
    actions.unshift(act('edit', 'Edit', () => open(m)));
  });

  /** A small picture of a row's symbol. Built as elements: a symbol can have come out of any PDF. */
  function picture(r) {
    const W = 44, H = 34, svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' }), g = el('g');
    svg.append(g);
    const base = { id: 'row', k: 1, opacity: 1 };
    if (r.kind === 'count') {
      const parts = app.shapesOf({ ...base, type: 'count', color: r.color || INK, size: 1.6, label: '', pts: [[W / 2, H / 2]] }).parts;
      drawMarkup(g, { parts: [{ items: parts[0].items.slice(0, 2) }] }, { hit: false });       // the tick without its total
    } else {
      const a = app.assets.get(r.sym), s = a && a.w > 0 && a.h > 0 ? Math.min((W - 6) / a.w, (H - 6) / a.h) : 0;
      const w = s ? a.w * s : H - 10, hh = s ? a.h * s : H - 10;
      drawMarkup(g, app.shapesOf({ ...base, type: 'stamp', sym: r.sym, tint: r.tint || null, rot: 0, rect: { x: (W - w) / 2, y: (H - hh) / 2, w, h: hh } }), { hit: false });
    }
    return h('span', { class: 'leg-pic' }, svg);
  }

  /** The sheet for a legend: its title, what it counts, and its rows. Kept, as one step to undo, when the sheet closes. */
  function open(m) {
    const doc = app.doc, cur = doc && m ? app.getMarkup(m.id) : null;
    if (!cur) return;
    const show = { counts: true, colours: true, ...(isMap(cur.show) ? cur.show : {}) };
    const hide = new Set(Array.isArray(cur.hide) ? cur.hide : []), names = isMap(cur.names) ? { ...cur.names } : {};
    let scope = cur.scope === 'all' ? 'all' : 'page';
    const title = h('input', { type: 'text', id: 'leg-title', maxlength: 80, value: cur.title || '', placeholder: 'No title', autocomplete: 'off' });
    const tick = (id, label, on, set) => {
      const box = h('input', { type: 'checkbox', id, checked: on });
      box.addEventListener('change', () => set(box.checked));
      return h('label', { class: 'switch', for: id }, box, h('span', {}, label));
    };
    const scopeBox = h('div', {}), list = h('div', { class: 'leg-rows' });

    function paint() {
      scopeBox.textContent = ''; list.textContent = '';
      scopeBox.append(seg(scope, v => { scope = v; paint(); }));
      const rows = rowsFor(scope, cur.page);
      if (!rows.length) list.append(h('div', { class: 'empty' }, scope === 'all' ? 'No symbols or counts on this drawing.' : 'No symbols or counts on this sheet.'));
      for (const r of rows) {
        const key = rowKey(r);
        const on = h('input', { type: 'checkbox', checked: !hide.has(key), 'aria-label': `List ${r.label}` });
        const name = h('input', { type: 'text', class: 'line-in', maxlength: 120, value: names[key] || r.label, placeholder: r.label, 'aria-label': `Name for ${r.label}`, autocomplete: 'off' });
        const line = h('div', { class: hide.has(key) ? 'leg-row off' : 'leg-row' }, h('label', { class: 'leg-tick' }, on), picture(r), name, h('span', { class: 'leg-n' }, String(r.n)));
        on.addEventListener('change', () => { if (on.checked) hide.delete(key); else hide.add(key); line.classList.toggle('off', !on.checked); });
        name.addEventListener('input', () => { const t = name.value.trim(); if (t && t !== r.label) names[key] = t; else delete names[key]; });
        list.append(line);
      }
    }
    paint();

    const keep = () => {
      const x = app.doc === doc ? app.getMarkup(cur.id) : null;
      if (!x) return;
      const next = { title: title.value.trim(), scope, show, hide: [...hide], names };
      const was = { title: x.title || '', scope: x.scope === 'all' ? 'all' : 'page', show: { counts: true, colours: true, ...x.show }, hide: x.hide || [], names: x.names || {} };
      if (JSON.stringify(next) === JSON.stringify(was)) return;
      edit(x, y => { Object.assign(y, next); });
    };
    app.ui.openSheet('Legend', [
      h('div', { class: 'field' }, h('label', { for: 'leg-title' }, 'Title'), title),
      h('div', { class: 'field' }, h('label', {}, 'Count what is on'), scopeBox),
      tick('leg-counts', 'Show how many of each', show.counts, v => { show.counts = v; }),
      tick('leg-total', 'Add up a total when there is more than one row', show.total !== false, v => { if (v) delete show.total; else show.total = false; }),
      tick('leg-colours', 'Show symbols in the colours used on the drawing', show.colours, v => { show.colours = v; }),
      h('h3', {}, 'Rows'),
      h('p', { class: 'muted small' }, 'Untick a row to leave it out. Type over a name to change it in this legend only.'),
      list,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: app.ui.closeSheet }, 'Done')),
    ], { onClose: keep });
  }

  app.ui.addMore('drawing', {
    order: 15, icon: 'legend', title: 'Legend with counts', text: 'A table on the sheet of every symbol placed and how many. It keeps itself up to date.', onclick: add,
    menu: 'markup', menuTitle: 'Add legend', part: 5, menuOrder: 20,
  });

  app.legend = { add, open, sync, rowsFor };
}
