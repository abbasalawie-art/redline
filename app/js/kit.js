// The Symbols tray: legend symbols, your own stickers, text stamps, saved tools and your signature.
import { icon } from './icons.js';
import { parsePath, arcSegments } from './geometry.js';
import * as store from './store.js';
import { newId } from './tools.js';
import { madeNow } from './shapes.js';
import { TOOL_NAME, COLORS } from './tooldefs.js';
import { findField, onceAFrame, walk } from './panel-parts.js';
import { symbolFrom } from './info.js';

const DEFAULT_STAMPS = ['DEFECT', 'NOT INSTALLED', 'RELOCATE', 'REMOVE', 'AS BUILT', 'CHECKED', 'COMPLETE', 'NOT TO DRAWING'];
const STAMP_RED = '#e11d2a';
const ALT_PINK = '#db2777';
const MY_GROUP = 'My stickers';
const LAST = 8;                 // how many of the last used stand at the top of the tray

export function initKit(app) {
  const { h } = app.ui, assets = app.assets, $ = id => document.getElementById(id);
  let lib = [];                 // tray entries: { id, name, tag, group, asset, w, h, order, auto }
  let editing = false;
  // The tray's contents, and the drawings behind them, are brought into memory at start-up so a symbol is ready the moment it is chosen.
  const ready = store.listLibrary()
    .then(list => { lib = list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); return assets.load(lib.map(e => e.asset)); })
    .then(() => { if (app.ui) app.ui.refresh(); })
    .catch(() => {});
  if (!app.prefs.stamps) app.prefs.stamps = DEFAULT_STAMPS.slice();

  const stampPrefs = () => app.prefs.tools.stamp;
  const entryOf = id => lib.find(e => e.id === id) || textEntry(id) || (id && app.reviewStamp ? app.reviewStamp.entry(id) : null);

  // ---- text stamps: a word in a box, drawn rather than stored -------------
  function roundRect(x, y, w, hh, r) {
    return [['M', x + r, y], ['L', x + w - r, y], ...arcSegments(x + w - r, y + r, r, -Math.PI / 2, 0), ['L', x + w, y + hh - r],
      ...arcSegments(x + w - r, y + hh - r, r, 0, Math.PI / 2), ['L', x + r, y + hh], ...arcSegments(x + r, y + hh - r, r, Math.PI / 2, Math.PI),
      ['L', x, y + r], ...arcSegments(x + r, y + r, r, Math.PI, Math.PI * 1.5), ['Z']];
  }
  function textAsset(text) {
    const size = 11, w = app.font.width(text, size) + 14, hh = 20;
    const items = [
      { d: roundRect(0.8, 0.8, w - 1.6, hh - 1.6, 3), stroke: STAMP_RED, fill: '#ffffff', w: 1.5, join: 'round' },
      { t: 'text', s: text, x: w / 2, y: hh / 2, size, color: STAMP_RED },
    ];
    return { id: assets.hashId('t', text), kind: 'vec', w, h: hh, items };
  }
  function textEntry(id) {
    if (!id || !id.startsWith('text:')) return null;
    const text = id.slice(5);
    if (!app.prefs.stamps.includes(text)) return null;
    const a = textAsset(text);
    return { id, name: text, group: 'Stamps', asset: a.id, w: a.w, h: a.h, auto: true, make: a };
  }

  // ---- placing ------------------------------------------------------------
  function current() { return entryOf(stampPrefs().lib); }

  /** A new symbol markup centred on p, or null when no symbol is chosen yet. */
  function newStamp(p) {
    const e = current();
    if (!e) return null;
    let a = assets.get(e.asset);
    if (!a && e.make) { assets.put(e.make); a = assets.get(e.asset) || e.make; }
    if (!a) { assets.load([e.asset]).then(() => app.ui.refresh()); return null; }
    const d = stampPrefs(), k = app.doc.pageInfo.k, f = app.toolsets.factor(e, p) ?? (e.auto ? k : 1);      // drawn to scale in Revu: its true size here
    const nw = e.w * f, nh = e.h * f, w = nw * (d.scale || 1), hh = nh * (d.scale || 1);
    return {
      id: newId(), made: madeNow(), page: app.doc.pageIndex, type: 'stamp', k, sym: e.asset, name: e.tag ? `${e.tag} ${e.name}` : e.name, nw, nh,
      rect: { x: p.x - w / 2, y: p.y - hh / 2, w, h: hh }, rot: d.rot || 0, tint: tintFor(e), opacity: d.opacity ?? 1, ...(e.more || {}),
    };
  }

  function newSignature(p) {
    const s = app.prefs.signature;
    if (!s) return null;
    const d = app.prefs.tools.sig, k = app.doc.pageInfo.k;
    const w = 150 * k, hh = Math.max(12 * k, Math.min(w / s.aspect, 110 * k));
    return { id: newId(), made: madeNow(), page: app.doc.pageIndex, type: 'sig', k, color: d.color, width: (d.width ?? 1) * k, opacity: d.opacity ?? 1, strokes: s.strokes, rect: { x: p.x - w / 2, y: p.y - hh / 2, w, h: hh } };
  }

  const canTint = m => { const a = m.rs ? null : assets.get(m.sym); return !!a && (a.kind === 'vec' || a.alpha); };

  // ---- Markup or Design ---------------------------------------------------
  // Markup: symbols go down in your markup colour, so they stand apart from the drawing.
  // Design: symbols go down exactly as they are on the legend.
  const mode = () => (stampPrefs().mode === 'design' ? 'design' : 'markup');
  const markColour = () => stampPrefs().markColor || STAMP_RED;
  /** Can this tray entry take the markup colour? Photos and logos brought in as pictures never do. */
  const tintable = e => { const a = e && (assets.get(e.asset) || e.make); return !!e && !e.asDrawn && !!a && (a.kind === 'vec' || !!a.alpha); };
  // A symbol the legend already draws in the markup colour (the red dry fire symbols, with red markups) would look
  // no different marked up. Those go down in a second colour instead.
  const altColour = () => stampPrefs().altColor || ALT_PINK;
  const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const alike = (a, b) => { const x = rgbOf(a), y = rgbOf(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 100; };
  const own = new Map();        // asset id -> the colour most of the symbol is drawn in
  function ownColour(a) {
    if (!a || a.kind !== 'vec') return null;
    if (own.has(a.id)) return own.get(a.id);
    const weight = new Map();
    const add = (c, n) => { if (c && /^#[0-9a-f]{6}$/i.test(c) && !/^#f{6}$/i.test(c)) weight.set(c.toLowerCase(), (weight.get(c.toLowerCase()) || 0) + n); };
    // The line work decides. A tag beside the symbol (usually black) only counts when there is no line work at all.
    for (const it of a.items) if (it.t !== 'text') { add(it.stroke, it.d.length); add(it.fill, it.d.length); }
    if (!weight.size) for (const it of a.items) if (it.t === 'text') add(it.color || '#000000', it.s.length);
    const best = [...weight].sort((x, y) => y[1] - x[1])[0];
    own.set(a.id, best ? best[0] : null);
    return own.get(a.id);
  }
  const clashes = a => { const c = ownColour(a); return !!c && alike(c, markColour()); };
  /**
   * Does this tray entry need the second colour? Decided for its whole group, so that a group marks up in one colour:
   * if at least half of a group is drawn in the markup colour on the legend, all of it uses the second colour.
   */
  function needsSecond(e) {
    if (!e || e.make || e.revu) return false;                       // a text stamp always takes the markup colour itself
    const g = e.group || MY_GROUP;
    const drawn = lib.filter(x => (x.group || MY_GROUP) === g).map(x => assets.get(x.asset)).filter(a => a && a.kind === 'vec');
    if (!drawn.length) return clashes(assets.get(e.asset));
    return drawn.filter(clashes).length * 2 >= drawn.length;
  }
  const entryFor = assetId => lib.find(x => x.asset === assetId) || null;
  /** The colour a symbol takes in Markup. */
  const markupTint = (assetId, e = entryFor(assetId)) => ((e ? needsSecond(e) : clashes(assets.get(assetId))) ? altColour() : markColour());
  const tintFor = e => (mode() === 'markup' && tintable(e) ? (e.make ? markColour() : markupTint(e.asset, e)) : null);
  const currentCanTint = () => tintable(current());
  const currentTint = () => tintFor(current());
  /** A colour was picked: it becomes the second colour if the symbol in hand is one that uses it, the markup colour otherwise. */
  function rememberColour(value, m) {
    const e = m ? entryFor(m.sym) : current();
    const second = e ? needsSecond(e) : clashes(assets.get(m && m.sym));
    if (second) stampPrefs().altColor = value; else stampPrefs().markColor = value;
  }
  function setMode(v) {
    stampPrefs().mode = v;
    app.savePrefs();
  }
  /** The Markup | Design switch, for the options bar and the tray. */
  function modeSwitch(value, onpick) {
    return h('div', { class: 'seg', role: 'group', 'aria-label': 'Symbol colours' },
      [['markup', 'Markup'], ['design', 'Design']].map(([id, name]) => h('button', { 'aria-pressed': String(id === value), onclick: () => onpick(id) }, name)));
  }

  // ---- in hand, and used last -----------------------------------------------
  const inHand = e => (e.use ? app.toolsets.holding(e) : app.tool === 'stamp' && stampPrefs().lib === e.id);
  const favInHand = f => app.tool === f.tool && !app.toolsets.styleFor(f.tool) && Object.entries(f.style).every(([k, v]) => JSON.stringify(app.prefs.tools[f.tool][k]) === JSON.stringify(v));
  const tapWord = () => (app.look.pc ? 'click' : 'tap');
  /** Pressing what is in hand puts it down. */
  function putDown() { app.ui.closeSheet({ soft: true }); app.setTool('select'); }
  /** What was picked goes to the front of the last used ones: `e:` an entry of the tray, `f:` one of the saved tools. */
  function remember(key) {
    const was = app.prefs.kitLast || [];
    if (was[0] === key) return;
    app.prefs.kitLast = [key, ...was.filter(k => k !== key)].slice(0, LAST);
    app.savePrefs();
    if (body.isConnected && !lastOnes.includes(key)) renewLast();
  }

  function choose(entry) {
    if (inHand(entry)) return putDown();
    remember(`e:${entry.id}`);
    if (entry.use) return app.toolsets.pick(entry);        // a tool out of a Revu set: switches to the matching tool with its look
    if (entry.make) assets.put(entry.make);
    stampPrefs().lib = entry.id;
    app.savePrefs();
    app.ui.closeSheet({ soft: true });
    app.setTool('stamp');
    app.ui.toast(`${entry.name}: ${tapWord()} to place. Keeps placing until you pick another tool.`);
  }

  function currentButton() {
    const e = current(), a = e ? (assets.get(e.asset) || e.make) : null;
    if (e && !a) assets.load([e.asset]).then(() => app.ui.refresh());
    return h('button', { class: 'prop sym-now', onclick: open, html: `${a ? assets.thumb(a, 30, tintFor(e)) : icon('kit', 22)}<span>${e ? esc(e.tag ? `${e.tag} · ${e.name}` : e.name) : 'Choose a symbol'}</span>` });
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // ---- the tray -----------------------------------------------------------
  // It is made once and stays: a search only hides what does not match, another colour only draws the pictures anew, and it is
  // built again when something came in or was taken out. So it is there at once with a few hundred symbols in it as well.
  const body = h('div', { class: 'kit' }), sections = h('div', { class: 'kit-list' });
  const search = h('input', { type: 'search', class: 'kit-search', placeholder: 'Find a symbol', 'aria-label': 'Find a symbol', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' });
  const nothing = h('p', { class: 'empty', role: 'status', hidden: true }, 'Nothing matches.');
  let tiles = [];               // [{ el, words, held, pic }]: a tile, what it is found by, whether it is in hand, and what draws its picture
  let built = null, coloured = null;

  function tile({ entry = null, fav = null, cls = '', name, tag = '', pic, words = '', onclick, onremove = null, held = null, mark = null, keys = null }) {
    const picture = h('span', { class: `sym-pic ${cls}` }), el = h('button', { class: 'sym', title: name, 'aria-keyshortcuts': keys, onclick: () => (editing && onremove ? onremove() : onclick()) },
      picture, h('span', { class: 'sym-name' }, tag ? h('b', {}, tag) : null, tag ? ` ${name}` : name), mark);
    if (editing && onremove) el.append(h('span', { class: 'sym-x', html: icon('close', 16) }));
    let drawn = null;
    tiles.push({ el, entry, fav, words: `${name} ${tag} ${words}`.toLowerCase(), held, paint: () => { const now = pic(); if (now !== drawn) { drawn = now; picture.innerHTML = now; } } });
    return el;
  }
  const pictures = new Map();   // asset, colour -> its small picture: the same one stands in its group and among the last used
  function pictureOf(e) {
    const a = assets.get(e.asset) || e.make, tint = tintFor(e), key = `${e.asset}|${tint}|${!!a}`;
    if (!pictures.has(key)) { if (pictures.size > 2000) pictures.clear(); pictures.set(key, a ? assets.thumb(a, 48, tint) : ''); }
    return pictures.get(key);
  }
  const entryTile = (e, onremove = null) => tile({ entry: e, name: e.name, tag: e.tag, words: e.group || MY_GROUP, pic: () => pictureOf(e), onclick: () => choose(e), onremove, held: () => inHand(e), mark: app.toolsets.badge(e) });
  function favTile(f, i, onremove = null) {
    return tile({
      fav: f, cls: 'fav', name: f.name, words: `${TOOL_NAME[f.tool] || ''} my tools`, onremove, onclick: () => useFavourite(f), held: () => favInHand(f), keys: i < 9 ? String(i + 1) : null,
      pic: () => `<span style="color:${esc(f.style.color || f.style.textColor || '#111').replace(/"/g, '')}">${icon(f.tool, 30)}</span>`, mark: i < 9 ? h('span', { class: 'sym-key', 'aria-hidden': 'true' }, String(i + 1)) : null,
    });
  }

  /** What the tray holds, in one word: the same means that nothing has to be built again. */
  const holds = () => JSON.stringify([editing, app.prefs.stamps, app.prefs.favourites, app.prefs.signature ? app.prefs.signature.aspect : 0, lib.map(e => [e.id, e.name, e.tag, e.group, e.asset])]);
  const colours = () => `${mode()} ${markColour()} ${altColour()}`;

  function section(title, kids, { extra = null, id = '' } = {}) {
    const all = kids.filter(Boolean);
    if (!all.length && !extra) return null;
    const words = document.createTextNode(title), el = h('section', { class: 'kit-part', 'data-part': id }, h('h3', {}, words, extra), h('div', { class: 'sym-grid' }, all));
    el.said = n => { const now = id === 'group' ? `${title} · ${n}` : title; if (words.data !== now) words.data = now; };
    el.said(all.length);
    return el;
  }
  /** The last used ones that are still there. */
  let lastOnes = [];
  function lastUsed() {
    const favs = app.prefs.favourites || [];
    lastOnes = editing ? [] : app.prefs.kitLast || [];
    return lastOnes.map(key => {
      if (key.startsWith('f:')) { const i = favs.findIndex(f => `f:${f.id}` === key); return i < 0 ? null : favTile(favs[i], i); }
      const e = entryOf(key.slice(2));
      return e ? entryTile(e) : null;
    });
  }
  function build() {
    const favs = app.prefs.favourites || [], stamps = app.prefs.stamps.map(t => textEntry(`text:${t}`)).filter(Boolean), groups = new Map();
    for (const e of lib) { const g = e.group || MY_GROUP; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(e); }
    tiles = [];
    sections.replaceChildren(...[
      section('Last used', lastUsed(), { id: 'last' }),
      section('My tools', favs.map((f, i) => favTile(f, i, () => removeFavourite(f.id))), { id: 'mine' }),
      section('Stamps', [...stamps.map(e => entryTile(e, () => { app.prefs.stamps = app.prefs.stamps.filter(t => t !== e.name); app.savePrefs(); redraw(); })),
        tile({ cls: 'add', name: 'New stamp', pic: () => icon('plus', 22), onclick: addTextStamp })], { id: 'stamps' }),
      ...[...groups].map(([name, list]) => section(name, list.map(e => entryTile(e, () => removeEntries([e], `"${e.name}"`))), {
        id: 'group', extra: editing ? h('button', { class: 'link danger', onclick: () => removeEntries(list, `all ${list.length} in "${name}"`) }, 'Remove group') : null })),
      lib.length ? null : h('div', { class: 'note' }, h('b', {}, 'No symbols yet. '),
        'Bring in a symbol set (a .redlinekit file) made from your legend or a tool set from Revu (a .btx file), or cut your own sticker from any drawing with New sticker.'),
    ].filter(Boolean));
    built = holds();
    coloured = null;
  }

  /** Another one was used, and the tray stands beside the drawing: it joins them, and the tile that was just pressed stays where it is. */
  function renewLast() {
    const old = sections.querySelector('[data-part="last"]'), scroller = body.closest('.sheet-body'), tall = sections.offsetHeight;
    if (old) tiles = tiles.filter(t => !old.contains(t.el));
    const now = section('Last used', lastUsed(), { id: 'last' });
    if (old && now) old.replaceWith(now); else if (now) sections.prepend(now); else if (old) old.remove();
    for (const t of tiles) t.paint();
    sift(); follow();
    if (scroller) scroller.scrollTop += sections.offsetHeight - tall;
  }

  function sift() {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean), on = new Map(tiles.map(t => [t.el, words.every(w => t.words.includes(w))]));
    let any = false;
    for (const part of sections.querySelectorAll('.kit-part')) {
      const last = part.dataset.part === 'last';
      let n = 0;
      // Among what a search has found each stands once, in its group.
      for (const el of part.querySelectorAll('.sym')) { const yes = on.get(el) && !(words.length && (last || el.querySelector('.add'))); el.hidden = !yes; if (yes) n++; }
      part.hidden = !n;
      part.said(n);
      any = any || !!n;
    }
    const note = sections.querySelector('.note');
    if (note) note.hidden = !!words.length;
    signRow.hidden = words.length > 0 && !words.every(w => 'signature'.includes(w));
    nothing.hidden = any || !signRow.hidden;
  }

  /** What is in hand, and the colours: they change while the tray stands beside the drawing. */
  function follow() {
    const now = colours();
    if (now !== coloured) { coloured = now; for (const t of tiles) t.paint(); sayMode(); }
    for (const t of tiles) if (t.held) { const on = String(!!t.held()); if (t.el.getAttribute('aria-pressed') !== on) t.el.setAttribute('aria-pressed', on); }
    const sig = signRow.firstElementChild;
    if (sig) sig.setAttribute('aria-pressed', String(app.tool === 'sig'));
  }

  const modeRow = h('div', { class: 'kit-mode' });
  function sayMode() {
    const sw = c => h('span', { class: 'sw', style: `--c:${c}` }), pick = v => { if (v === mode()) return; setMode(v); app.ui.refresh(); follow(); };
    app.ui.redraw(modeRow, () => modeRow.replaceChildren(modeSwitch(mode(), pick), h('p', { class: 'muted small kit-mode-note' }, ...(mode() === 'markup'
      ? [h('span', {}, sw(markColour()), 'Your markup colour'), h('span', {}, sw(altColour()), 'Where the legend has it already')] : ['In the colours of the legend, to match it.']))), [app.doc]);
  }

  /** The signature, a row of its own: placing it, and signing anew. */
  const signRow = h('div', { class: 'kit-sign' });
  function saySign() {
    const s = app.prefs.signature;
    const place = () => { if (app.tool === 'sig') return putDown(); app.ui.closeSheet({ soft: true }); app.setTool('sig'); app.ui.toast(`${app.look.pc ? 'Click' : 'Tap'} where your signature goes`); };
    signRow.replaceChildren(...[
      h('button', { class: 'kit-signature', 'aria-pressed': 'false', title: s ? 'Place signature   X' : '', onclick: () => (app.prefs.signature ? place() : signaturePad()) },
        h('span', { class: 'sig-pic', html: s ? sigThumb(s) : icon('sign', 20) }), h('span', {}, s ? 'Place signature' : 'Add your signature')),
      s ? h('button', { class: 'tb icon', 'aria-label': 'Sign again', title: 'Sign again', html: icon('edit'), onclick: signaturePad }) : null].filter(Boolean));
  }

  const reviewRow = h('div', {});              // the review stamps, which have a box of their own (review-stamp.js)

  const editBtn = act('pen', 'Edit', () => { editing = !editing; redraw(); });
  function act(pic, name, onclick) { return h('button', { class: 'btn', html: `${icon(pic, 20)}<span>${name}</span>`, onclick }); }
  const bar = h('div', { class: 'kit-bar', role: 'group', 'aria-label': 'Add and change' },
    act('snip', 'New sticker', () => { app.ui.closeSheet({ soft: true }); app.setTool('snip'); app.ui.hint('Drag a box around what you want as a sticker'); }),
    act('photo', 'Picture', () => $('file-photo').click()),
    act('download', 'Symbol set', () => $('file-kit').click()),
    act('legend', 'Add legend', () => app.legend.add()),
    editBtn);
  body.append(h('div', { class: 'kit-find' }, findField(h, search)), bar, modeRow, signRow, reviewRow, sections, nothing);

  search.addEventListener('input', sift);
  search.addEventListener('keydown', e => {
    const first = [...sections.querySelectorAll('.sym')].find(t => t.getClientRects().length);
    if (!first || (e.key !== 'Enter' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    if (e.key === 'ArrowDown') first.focus(); else if (search.value.trim()) { search.blur(); first.click(); }
  });
  sections.addEventListener('keydown', e => { if (e.target.closest('.sym')) walk(e, [...sections.querySelectorAll('.sym')]); });

  /** Something came in, went out or is being edited: build it again, with the place in the list kept. */
  function redraw() {
    editBtn.setAttribute('aria-pressed', String(editing));
    editBtn.lastElementChild.textContent = editing ? 'Done' : 'Edit';
    const scroller = body.closest('.sheet-body'), top = scroller ? scroller.scrollTop : 0;
    app.ui.redraw(sections, () => { build(); saySign(); sift(); follow(); }, [app.doc]);
    if (scroller) scroller.scrollTop = top;
  }

  async function open() {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    await ready;
    await assets.load(lib.map(e => e.asset));
    if (!reviewRow.firstChild) reviewRow.append(app.reviewStamp.block());
    const up = body.isConnected;
    if (!up) { search.value = ''; editing = false; }
    app.ui.openSheet('Symbols', body, { wide: true, panel: 'symbols', onClose: () => { if (editing) { editing = false; redraw(); } } });
    if (built !== holds()) return redraw();
    if (!up && lastOnes.join() !== (app.prefs.kitLast || []).join()) renewLast();
    saySign(); sift(); follow();
  }
  // Beside the drawing it follows: another tool in hand, another markup colour, the switch in the bar.
  app.on('state', onceAFrame(() => { if (!body.isConnected || app.ui.panel !== 'symbols') return; if (built !== holds()) redraw(); else follow(); }));

  async function removeEntries(list, what) {
    if (!window.confirm(`Remove ${what} from the tray? Symbols already placed on drawings stay where they are.`)) return;
    const ids = new Set(list.map(e => e.id));
    if (list.some(e => e.builtIn)) { app.prefs.builtInRemoved = true; app.savePrefs(); }      // do not bring back what was taken out on purpose
    lib = lib.filter(e => !ids.has(e.id));
    await store.removeLibrary([...ids]).catch(() => {});
    if (ids.has(stampPrefs().lib)) { stampPrefs().lib = null; app.savePrefs(); }
    redraw();
    assets.sweep();
  }

  function addTextStamp() {
    const t = (window.prompt('Words on the stamp:') || '').trim().toUpperCase();
    if (!t) return;
    const clean = app.font.clean(t).slice(0, 40);
    if (!app.prefs.stamps.includes(clean)) { app.prefs.stamps.push(clean); app.savePrefs(); }
    redraw();
  }

  // ---- saved tools --------------------------------------------------------
  /** The colours and sizes of a markup, as its tool keeps them: what draws one more like it. The star in the bar and "Save as my own tool" both take it from here. */
  const PLAIN = { fill: null, border: false, opacity: 1, tag: true, dash: 'solid', bold: false, talign: 'left' };
  function styleOf(m) {
    const kind = m.type === 'arrow' && m.head === 'none' ? 'line' : m.type, out = {};
    for (const k of new Set([...Object.keys(app.prefs.tools[kind] || {}), ...Object.keys(PLAIN).filter(k => m[k] != null)])) {
      const v = k === 'shape' && kind === 'cloud' ? (m.pts ? 'poly' : 'box') : app.valueOf(m, k) ?? PLAIN[k];
      if (v !== undefined) out[k] = v && typeof v === 'object' ? { ...v } : v;
    }
    return out;
  }
  /** A tool with its colours and sizes, under a name of its own. `like`: those of a markup, where they are other than the tool's now. */
  function addFavourite(tool, like = {}) {
    const style = { ...app.prefs.tools[tool], ...like };
    const colour = (COLORS.find(c => c[0] === (style.color || style.textColor)) || [0, ''])[1];
    const suggested = `${colour ? `${colour} ` : ''}${TOOL_NAME[tool].toLowerCase()}`.replace(/^./, c => c.toUpperCase());
    const name = (window.prompt('Name this tool, with its colours and sizes as they are now:', suggested) || '').trim();
    if (!name) return;
    app.prefs.favourites = [...(app.prefs.favourites || []), { id: newId(), tool, name: name.slice(0, 30), style }];
    app.savePrefs();
    app.ui.refresh();
    app.ui.toast('Saved. Find it under Symbols, My tools.');
  }
  function useFavourite(f) {
    if (favInHand(f)) return putDown();
    remember(`f:${f.id}`);
    app.prefs.tools[f.tool] = { ...app.prefs.tools[f.tool], ...f.style };
    app.savePrefs();
    app.ui.closeSheet({ soft: true });
    app.setTool(f.tool);
  }
  function removeFavourite(id) {
    app.prefs.favourites = app.prefs.favourites.filter(f => f.id !== id);
    app.savePrefs();
    redraw();
  }

  // ---- your own stickers --------------------------------------------------
  async function addEntry(a, name, w, hh, group = MY_GROUP, extra = {}) {
    const e = { id: newId(), name, group, asset: a.id, w, h: hh, order: Date.now(), ...extra };
    lib.push(e);
    await store.putLibrary([e]).catch(err => console.warn('sticker not kept', err));
    return e;
  }

  /** Cut a box out of the page and keep it as a sticker. */
  async function snip(rect) {
    app.ui.hint(null);
    app.ui.busy('Cutting…');
    try {
      const pxPerPt = Math.min(16, Math.max(4, 1100 / Math.max(rect.w, rect.h)), 2048 / Math.max(rect.w, rect.h));
      const canvas = await app.viewer.renderRegion(app.doc.pageIndex, rect, pxPerPt);
      const a = await assets.fromCanvas(canvas);
      canvas.width = canvas.height = 0;
      app.ui.busy(null);
      const n = lib.filter(e => (e.group || MY_GROUP) === MY_GROUP).length + 1;
      const name = (window.prompt('Name this sticker:', `Sticker ${n}`) || `Sticker ${n}`).trim().slice(0, 40);
      const e = await addEntry(a, name, rect.w, rect.h);
      Object.assign(stampPrefs(), { lib: e.id, scale: 1, rot: 0 });
      remember(`e:${e.id}`);
      app.savePrefs();
      app.setTool('stamp');
      app.ui.toast(`${name} is in your tray. ${app.look.pc ? 'Click' : 'Tap'} to place it.`);
    } catch (err) {
      console.error(err);
      app.ui.busy(null);
      app.ui.alert('That did not work', 'The sticker could not be made from this page.');
    }
  }

  $('file-photo').addEventListener('change', async ev => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f || !app.doc) return;
    app.ui.busy('Adding picture…');
    try {
      const a = await assets.fromFile(f, { max: 1600, keepAlpha: true });
      const k = app.doc.pageInfo.k, w = 160 * k;
      // A photo or a logo keeps its own colours whichever way the switch is set.
      const e = await addEntry(a, f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Picture', w, (w * a.h) / a.w, MY_GROUP, { asDrawn: true });
      Object.assign(stampPrefs(), { lib: e.id, scale: 1, rot: 0 });
      remember(`e:${e.id}`);
      app.savePrefs();
      app.ui.closeSheet({ soft: true });
      app.setTool('stamp');
      app.ui.toast(`${app.look.pc ? 'Click' : 'Tap'} where the picture goes`);
    } catch (err) {
      console.error(err);
      app.ui.alert('That picture would not open', 'Try a JPEG or PNG.');
    } finally { app.ui.busy(null); }
  });

  // ---- symbol sets --------------------------------------------------------
  /** Put a symbol set (the contents of a .redlinekit file) into the tray. Returns the entries it made. */
  async function addKit(kit, fallbackName, extra = {}) {
    if (!kit || !Array.isArray(kit.symbols)) throw new Error('not a symbol set');
    const kitName = String(kit.name || fallbackName);
    const entries = [];
    let order = Date.now();
    for (const s of kit.symbols) {
      if (!s || !Array.isArray(s.items) || !(s.w > 0) || !(s.h > 0)) continue;
      const items = s.items.map(it => (it.t != null
        ? { t: 'text', s: String(it.t), x: it.x, y: it.y, size: it.z, color: it.c || '#000000' }
        : { d: typeof it.d === 'string' ? parsePath(it.d) : it.d, stroke: it.s || null, fill: it.f || null, w: it.w || 0.5, eo: it.eo ? 1 : 0, dash: it.dash || null }));
      if (!symbolFrom({ w: s.w, h: s.h, items })) continue;          // one that cannot be drawn would keep the whole tray shut
      const a = await assets.put({ id: assets.hashId('v', JSON.stringify([s.w, s.h, s.items])), kind: 'vec', w: s.w, h: s.h, items });
      entries.push({ id: `${kitName}:${s.key || s.name}`, name: String(s.name || 'Symbol'), tag: s.tag ? String(s.tag) : '', group: String(s.group || kitName), asset: a.id, w: s.w, h: s.h, order: order++, kit: kitName, ...extra });
    }
    if (!entries.length) throw new Error('empty');
    await putSet(kitName, entries);
    return entries;
  }
  /** Put a set's entries in the tray. A newer copy of a set replaces the old one: what it no longer has leaves the tray. */
  async function putSet(kitName, entries) {
    const ids = new Set(entries.map(e => e.id));
    const stale = lib.filter(e => e.kit === kitName && !ids.has(e.id)).map(e => e.id);
    lib = [...lib.filter(e => !ids.has(e.id) && !stale.includes(e.id)), ...entries];
    await store.putLibrary(entries);
    if (stale.length) await store.removeLibrary(stale).catch(() => {});
  }

  /**
   * The symbol set that comes with the app, if there is one (kits/built-in.redlinekit beside index.html).
   * It goes into the tray by itself the first time, and again whenever the app is updated with a newer one.
   */
  async function loadBuiltIn() {
    await ready;
    try {
      const r = await fetch('kits/built-in.redlinekit');
      if (!r.ok) return;
      const text = await r.text();
      const stamp = assets.hashId('k', text);
      const have = lib.some(e => e.builtIn);
      if (app.prefs.builtInKit === stamp && (have || app.prefs.builtInRemoved)) return;
      await addKit(JSON.parse(text), 'Legend', { builtIn: true });
      app.prefs.builtInKit = stamp;
      app.prefs.builtInRemoved = false;
      app.savePrefs();
      app.ui.refresh();
    } catch { /* no set comes with this copy of the app, or there is no signal and none is stored: nothing to do */ }
  }
  loadBuiltIn();

  /** Bring in a .redlinekit file: a set of drawn symbols, usually cut from a legend. */
  async function importFile(file) {
    if (app.toolsets.looksRight(file)) return app.toolsets.importFile(file);
    app.ui.busy('Adding symbols…');
    try {
      const entries = await addKit(JSON.parse(await file.text()), file.name.replace(/\.[^.]+$/, ''));
      app.ui.busy(null);
      app.ui.toast(`${entries.length} ${entries.length === 1 ? 'symbol' : 'symbols'} added from ${entries[0].kit}`);
      if (app.doc) open();
    } catch (err) {
      console.error(err);
      app.ui.busy(null);
      app.ui.alert('That is not a symbol set', 'Choose a .redlinekit file, or a tool set from Revu (.btx).');
    }
  }
  $('file-kit').addEventListener('change', ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) importFile(f); });

  // ---- signature ----------------------------------------------------------
  function sigThumb(s) {
    const w = 60, hh = Math.max(8, Math.min(40, 60 / s.aspect));
    const d = s.strokes.map(st => st.map((p, i) => `${i ? 'L' : 'M'}${(p[0] * w).toFixed(1)} ${(p[1] * hh).toFixed(1)}`).join('')).join('');
    return `<svg viewBox="-2 -2 ${w + 4} ${hh + 4}" width="64" height="44" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  /** `then`: whoever sent for it is gone back to, signed or not. */
  function signaturePad({ then = null } = {}) {
    const canvas = h('canvas', { class: 'sigpad', width: 1000, height: 400 });
    const ctx = canvas.getContext('2d');
    let strokes = [], cur = null;
    const paint = () => {
      ctx.clearRect(0, 0, 1000, 400);
      ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
      for (const s of strokes) { ctx.beginPath(); s.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (s.length === 1) ctx.lineTo(s[0][0] + 0.1, s[0][1]); ctx.stroke(); }
    };
    const at = ev => { const r = canvas.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * 1000, ((ev.clientY - r.top) / r.height) * 400]; };
    canvas.addEventListener('pointerdown', ev => { ev.preventDefault(); try { canvas.setPointerCapture(ev.pointerId); } catch { /* pointer already gone */ } cur = [at(ev)]; strokes.push(cur); paint(); });
    canvas.addEventListener('pointermove', ev => { if (!cur) return; const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; for (const e2 of evs.length ? evs : [ev]) cur.push(at(e2)); paint(); });
    const end = () => { cur = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    const save = () => {
      const pts = strokes.flat();
      if (pts.length < 4) return app.ui.toast('Sign in the box first');
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(1, Math.max(...xs) - x0), bh = Math.max(1, Math.max(...ys) - y0);
      // Thin the points out: a signature needs its shape, not every sample.
      const thin = s => s.filter((p, i) => i === 0 || i === s.length - 1 || Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) > 2.5 || i % 3 === 0);
      app.prefs.signature = { aspect: bw / bh, strokes: strokes.map(s => thin(s).map(p => [Math.round(((p[0] - x0) / bw) * 1000) / 1000, Math.round(((p[1] - y0) / bh) * 1000) / 1000])) };
      app.savePrefs();
      app.ui.closeSheet();
      if (then) return;
      app.setTool('sig');
      app.ui.toast('Signature saved. Tap where it goes.');
    };
    app.ui.openSheet('Your signature', [
      h('p', { class: 'muted' }, 'Sign with a finger or the Pencil. It is kept on this device and placed wherever you tap.'),
      canvas,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => { strokes = []; paint(); } }, 'Clear'),
        h('button', { class: 'btn primary', onclick: save }, 'Save')),
    ], { onClose: then });
  }

  /** Use the nth saved tool (the number keys do this). */
  function favourite(i) {
    const f = (app.prefs.favourites || [])[i];
    if (!f) return app.ui.toast(`No saved tool ${i + 1} yet. The star in the options bar saves one.`);
    app.prefs.tools[f.tool] = { ...app.prefs.tools[f.tool], ...f.style };
    app.savePrefs();
    remember(`f:${f.id}`);
    app.setTool(f.tool);
    app.ui.toast(f.name);
  }
  const picture = () => $('file-photo').click();
  /** Read the tray again from the device (after a backup has been brought back). */
  async function reload() {
    lib = (await store.listLibrary()).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    await assets.load(lib.map(e => e.asset));
    if (body.isConnected) redraw();
  }
  app.ui.registerPanel('symbols', { title: 'Symbols', icon: 'kit', open });
  app.kit = { reload, favourite, picture, open, newStamp, newSignature, signaturePad, snip, currentButton, canTint, currentCanTint, currentTint, markupTint, rememberColour, modeSwitch, addFavourite, styleOf, importFile, putSet, entries: () => lib, ready };
}
