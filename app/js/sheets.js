// Sheet names: what each page is called, read from the PDF's bookmarks and page labels. Also the field to find a sheet with
// and the list view of the Sheets panel, and it starts the links between sheets (links.js).
import { initLinks, placeOf } from './links.js';
import { numberSpot, numberAt, titleSpot, titleAt, spread } from './titleblock.js';
import { wordsFrom } from './carry.js';
import { findField } from './panel-parts.js';

const MAX_BOOKMARKS = 20000;      // more than any drawing set has: stops a broken file from going on for ever
const MAX_DEPTH = 30;
const AT_ONCE = 25;               // bookmarks looked up together before the page gets a turn

// ---- reading a title --------------------------------------------------------
const CLUTTER = /^(sheets?( and views)?|views?|models?( space)?|(paper ?)?layouts? ?\d*( ?\(\d+\))?|paper ?space|bookmarks?|drawings?|untitled|new bookmark|initial view|current view|default|page ?\d*|\d{1,2}|(rev|revision|issue)[ .:_-]*([a-z]|[a-z]?\d{1,2}))$/i;
// E102, A-101, DA-12, H01, ME-2.01, A-0-2040, E101A, and with a space only where it cannot be a word: DA 012.
const CODE_FIRST = /^((?:[A-Z]{1,3}[-._]?|[A-Z]{1,2} (?=\d\d))(?:\d{1,2}[.-]\d{1,5}|\d{1,5}(?:[.-]\d{1,3})?)[A-Z]{0,2})(?![A-Z0-9])/i;
const CODE_INSIDE = /(?:^|[^A-Z0-9])([A-Z]{1,3}[-.]?(?:\d{1,2}-\d{3,5}|\d{2,5}(?:[.-]\d{1,3})?)[A-Z]?)(?![A-Z0-9])/i;       // PLANS-E102, 2134-E102
const NUMBER_FIRST = /^(\d{3,5}[A-Z]?|0\d)(?= *[-–:_] *\S)/i;                                          // 101 - GROUND FLOOR
const JOB_FIRST = /^(?:\d{4,6}|\d{2}-\d{3})[-_](?=[A-Z]{1,3}[-._]?\d)/i;                                    // 2134-E102, 26-419-A-0-2040
const NOT_A_CODE = /^(rev|no|pg|vp|iso|lot|fig)[-._ ]?\d/i;
const key = s => String(s).toUpperCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Text from the PDF on one line, without control marks, file endings or the layout name AutoCAD hangs on the end. */
function tidy(raw) {
  let s = typeof raw === 'string' ? raw.slice(0, 400) : '';
  s = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').replace(/^ ?\[\d{1,3}\](?= ?\W*\w)|^ ?\[\d{1,3}\] ?(?=\W*$)/, '').trim();      // Revu's "[1] " for a second set of labels
  if (/\.(dwg|pdf|dgn|rvt)$/i.test(s)) s = s.replace(/^.*[\\/]/, '').replace(/\.\w{3}$/, '');
  return s.replace(/[\s\-–_:]+(layout ?\d+|model)$/i, '').slice(0, 120).trim();
}

const isClutter = s => !/[\p{L}\p{N}]/u.test(s) || CLUTTER.test(s);

/** What a title is worth as a sheet name: { text, code, score }. A score of 0 is clutter. */
export function readTitle(raw) {
  const text = tidy(raw), none = { text, code: '', score: 0 };
  if (isClutter(text)) return none;
  const first = !NOT_A_CODE.test(text) && (CODE_FIRST.exec(text.replace(JOB_FIRST, '')) || NUMBER_FIRST.exec(text)), inside = first ? null : CODE_INSIDE.exec(text);
  const m = first || (inside && !NOT_A_CODE.test(inside[1]) ? inside : null);
  if (!m) return /\p{L}{2}/u.test(text) ? { text, code: '', score: 12 } : none;
  const code = m[1].trim(), rest = text.slice(text.indexOf(m[1]) + m[1].length), named = /\p{L}{3}/u.test(rest);
  // A1 or L2 on its own could be a paper size or a level; E102 could not.
  const strong = code.replace(/\D/g, '').length > 1 && /^[A-Z]/i.test(code);
  return { text, code, named, score: (first ? (strong ? 40 : 22) : 15) + (named ? 10 : 0) };
}

// Shouting made quieter: "GROUND FLOOR - LIGHTING" to "Ground floor - lighting". Codes and initials stay as they are.
const LOWER = new Set('AND OF THE TO FOR IN ON AT BY OR ALL KEY PIT CAR NEW OLD BIN GAS AIR ROW BAY OUT OFF NOT PER AS IS NO VIA LOW DRY WET'.split(' '));
const KEEP = new Set('HVAC MATV SMATV DGPO EWIS OWIS BOWIS PABX RCBO ACMV BESS EVSE NBNCO WIFI RFID UPS LED AHD NCC BCA AEP'.split(' '));
export function calm(text) {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}{4}/u.test(text)) return text;        // it already has small letters, or is all codes
  const code = (CODE_FIRST.exec(text) || [''])[0];
  return code + text.slice(code.length).split(/( [-–|] |: )/).map(part => {
    let start = true;
    return part.replace(/[\p{L}\p{N}'’]+/gu, w => {
      if (/\p{N}/u.test(w)) return w;                                       // a code: the word after it still starts the title
      const small = LOWER.has(w) || (w.length > 3 && !KEEP.has(w) && /[AEIOUYÀ-ÖØ-Þ]/.test(w));
      const out = !small ? w : start ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase();
      start = false;
      return out;
    });
  }).join('');
}

// ---- reading a PDF ----------------------------------------------------------
const pause = () => new Promise(r => setTimeout(r));

/** The bookmarks in the order they are listed: [{ t, dest, up, page }], `up` being the one it hangs under. */
function flatten(outline) {
  const all = [], stack = [];
  const push = (items, up) => { if (Array.isArray(items) && !(up && up.depth >= MAX_DEPTH)) for (let i = items.length - 1; i >= 0; i--) stack.push([items[i], up]); };
  push(outline, null);
  while (stack.length && all.length < MAX_BOOKMARKS) {
    const [it, up] = stack.pop();
    if (!it) continue;
    const node = { t: readTitle(it.title), dest: it.dest, up, depth: up ? up.depth + 1 : 0, page: undefined };
    all.push(node);
    push(it.items, node);
  }
  return all;
}

/**
 * The names of a PDF's pages: { names, codes, labels }, each a list by page (empty where there is nothing worth showing).
 * `wanted()` is asked now and then, and reading stops once it says no.
 */
export async function readSheets(pdf, wanted = () => true) {
  const count = pdf.numPages;
  const [labels, outline] = await Promise.all([pdf.getPageLabels().catch(() => null), pdf.getOutline().catch(() => null)]);
  // A label that is only a number says no more than the page number does. "iv" and "B" need the word in front.
  const label = Array.from({ length: count }, (_, i) => {
    const s = tidy(labels && labels[i]);
    if (/^\d*$/.test(s) || isClutter(s)) return null;
    return /^([ivxlc]{1,7}|\p{L})$/iu.test(s) ? { text: `Page ${s}`, code: '', score: 12 } : readTitle(s).score ? readTitle(s) : { text: s, code: '', score: 1 };
  });
  const all = flatten(outline), byRef = new Map();

  async function look(nodes) {
    const todo = nodes.filter(n => n.page === undefined);
    for (let i = 0; i < todo.length; i += AT_ONCE) {
      await Promise.all(todo.slice(i, i + AT_ONCE).map(async n => {
        // Bookmarks mostly share a few hundred pages between them: each page is looked up once.
        const k = Array.isArray(n.dest) && n.dest[0] ? JSON.stringify(n.dest[0]) : typeof n.dest === 'string' ? `>${n.dest}` : null;
        if (k && !byRef.has(k)) byRef.set(k, placeOf(pdf, n.dest));
        const to = k && await byRef.get(k);
        n.page = to ? to.page : -1;
      }));
      await pause();
      if (!wanted()) return false;
    }
    return true;
  }
  const above = (n, test) => { for (let u = n.up; u; u = u.up) if (test(u)) return true; return false; };

  // First only what has a sheet number, and what hangs under it. The rest is needed only if some page is still without one.
  const coded = n => n.t.code !== '';
  if (!await look(all.filter(n => coded(n) || (n.t.score && above(n, coded))))) return null;
  const found = new Set(all.filter(n => coded(n) && n.page >= 0).map(n => n.page));
  if (found.size < count && !await look(all.filter(n => n.t.score || (n.up && n.up.t.score && !coded(n.up))))) return null;

  // A heading over several sheets usually points at the first of them. That page belongs to the sheet, not to the heading.
  for (const n of all) for (let u = n.up; u; u = u.up) if (n.page >= 0 && u.page >= 0) { if (n.page === u.page) u.own = true; else u.others = true; }
  const heading = n => n.own && n.others;
  const agrees = (t, l) => !!(t.code && l && l.code && key(t.code) === key(l.code));

  const from = Array.from({ length: count }, () => []);
  const uses = new Map();                     // how many pages carry the same words, and the same letters before the number
  const use = (k, page) => { if (!uses.has(k)) uses.set(k, new Set()); uses.get(k).add(page); };
  const letters = t => `#${t.code.replace(/[^A-Z].*$/i, '').toUpperCase()}`;
  for (const n of all) {
    if (!(n.page >= 0) || !n.t.score || !from[n.page]) continue;
    if (heading(n) && !agrees(n.t, label[n.page])) continue;
    // Plain words under something else on the same page name a part of the sheet (a detail, a saved view).
    if (!n.t.code && above(n, u => u.page === n.page && !heading(u))) continue;
    from[n.page].push(n.t);
    use(n.t.code ? letters(n.t) : n.t.text, n.page);
  }

  const names = [], codes = [];
  for (let i = 0; i < count; i++) {
    const l = label[i], list = from[i].map(t => {
      const shared = uses.get(t.code ? letters(t) : t.text).size / count;
      return { t, score: t.score + (t.code ? 6 * shared + (agrees(t, l) ? 15 : 0) : uses.get(t.text).size > 1 ? -8 : 0) };
    });
    if (l) {
      list.push({ t: l, score: l.score - 3 });
      // A label with only the number, a bookmark with only the title: together they are the name.
      const words = l.code && !l.named && from[i].find(t => !t.code);
      if (words) list.push({ t: { text: `${l.text} - ${words.text}`, code: l.code }, score: l.score + 7 });
    }
    const best = list.reduce((a, b) => (!a || b.score > a.score ? b : a), null);
    names[i] = best ? calm(best.t.text) : '';
    codes[i] = best ? best.t.code : '';
  }
  return { names, codes, labels: labels || null };
}

const MOST_SHEETS = 200;          // a longer PDF than this is a specification, not a set of drawings
/**
 * Sheets that the bookmarks and labels do not name: read the number and title off the title block. `got` is what readSheets
 * gave, `annotsOf(page)` the annotations (AutoCAD puts some of its lettering there). Gives the same as readSheets with the
 * gaps filled, or null if there is nothing to add.
 */
export async function readTitleBlocks(pdf, got, annotsOf, wanted = () => true) {
  const count = pdf.numPages, gaps = got.codes.map((c, i) => (c ? -1 : i)).filter(i => i >= 0);
  if (!gaps.length || count < 3 || count > MOST_SHEETS) return null;
  const pages = new Map(), read = async i => {
    if (!pages.has(i)) {
      const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), text = await page.getTextContent();
      pages.set(i, { words: wordsFrom(text.items, await annotsOf(i), vp.transform), w: vp.width, h: vp.height });
      await pause();
    }
    return pages.get(i);
  };
  const some = [];
  for (const i of spread(count)) { some.push([i, await read(i)]); if (!wanted()) return null; }
  if (some.filter(([, p]) => Math.max(p.w, p.h) > 1000).length < some.length / 2) return null;       // letters and reports, not drawings
  const spot = numberSpot(some.map(([, p]) => p));
  if (!spot) return null;
  // Where the bookmarks do have a number, the spot must say the same.
  const known = some.filter(([i]) => got.codes[i]), same = known.filter(([i, p]) => { const n = numberAt(p, spot); return n && key(n) === key(got.codes[i]); });
  if (same.length < known.length * 0.6) return null;
  const words = titleSpot(some.map(([, p]) => p), spot), names = got.names.slice(), codes = got.codes.slice();
  let any = false;
  for (const i of gaps) {
    const p = await read(i), code = numberAt(p, spot);
    if (!wanted()) return null;
    if (!code) continue;
    const title = names[i] || calm(titleAt(p, words) || '');
    codes[i] = code;
    names[i] = title ? `${code} - ${title}` : code;
    any = true;
  }
  const times = new Map();
  for (const i of gaps) if (codes[i]) times.set(codes[i], (times.get(codes[i]) || 0) + 1);
  for (const i of gaps) if (times.get(codes[i]) > 1 && codes[i].replace(/[^A-Z].*$/i, '').toUpperCase() !== spot.letters) { codes[i] = got.codes[i]; names[i] = got.names[i]; }
  return any ? { ...got, names, codes } : null;
}

/**
 * After pages have been added, moved or taken out: put the page labels back on the pages they belong to. In a PDF
 * they go by position, so without this a sheet would wear its neighbour's number. `map(old page)` gives the new one, or -1.
 */
export function carryLabels(PDFLib, pdf, labels, map) {
  if (!labels || !labels.some(l => l && !/^\d+$/.test(l))) return;
  const { PDFName, PDFHexString } = PDFLib, ctx = pdf.context, count = pdf.getPageCount(), at = new Array(count).fill(null);
  labels.forEach((l, i) => { const p = map(i); if (p >= 0 && p < count) at[p] = l; });
  const nums = at.flatMap((l, i) => [i, ctx.obj(l ? { P: PDFHexString.fromText(l) } : { S: 'D', St: i + 1 })]);
  pdf.catalog.set(PDFName.of('PageLabels'), ctx.obj({ Nums: nums }));
}

// ---- in the app -------------------------------------------------------------
export function initSheets(app) {
  const { h, icon } = app.ui;

  // What was read of each open drawing: { pdf, now: { names, codes, labels }, ready: read from bookmarks and labels, full: from the sheets as well, done, going }.
  // It holds until its pages are changed, which only the one in view can be: one that comes back to the front has its names at once. It goes on being
  // read while the sheet stands on the other side (split.js).
  const NONE = { now: null, ready: Promise.resolve(), full: Promise.resolve() }, read = new WeakMap();
  const its = (doc = app.doc) => ((doc && typeof doc === 'object' ? doc : app.doc) && read.get(doc && typeof doc === 'object' ? doc : app.doc)) || NONE;          // `doc` may be the second thing that map() gives: a number
  let last = null;
  app.on('close', () => { last = null; });
  app.on('doc', doc => {
    const had = doc !== last && read.get(doc);
    last = doc;
    if (had && (had.done || (had.going && had.pdf === doc.pdf))) return void (had.now && queueMicrotask(() => app.emit('sheets')));
    const { pdf } = doc, me = { pdf, now: null, full: Promise.resolve(), done: false, going: true }, wanted = () => read.get(doc) === me && doc.pdf === pdf && app.views.some(v => v.doc === doc);
    read.set(doc, me);
    me.ready = readSheets(pdf, wanted).catch(e => { console.warn('sheet names not read', e && e.message); return null; }).then(got => {
      if (!got || !wanted()) { me.going = false; return; }
      me.now = got;
      const tell = () => { app.emit('sheets'); app.ui.refresh(); };
      if (got.names.some(Boolean)) tell();
      // The rest is on the sheets themselves. That takes reading them, so the page in view is drawn first.
      me.full = (async () => {
        if (got.codes.every(Boolean)) return void (me.done = true);
        await new Promise(r => setTimeout(r, 1200));
        const more = wanted() && await readTitleBlocks(pdf, got, i => app.annotsOf(i, pdf), wanted).catch(e => { console.warn('title blocks not read', e && e.message); return null; });
        if (!more || !wanted()) return;
        me.now = more; me.done = true;
        tell();
      })().finally(() => { me.going = false; });
    });
  });

  // All of these are about the drawing in hand, or about `doc`.
  const pageNo = i => String(i + 1);
  const nameOf = (i, doc) => { const { now } = its(doc); return (now && now.names[i]) || `Page ${pageNo(i)}`; };
  function short(i, doc) {
    const { now } = its(doc);
    if (!now) return pageNo(i);
    const name = now.names[i] || '';
    return now.codes[i] ? now.codes[i].slice(0, 12) : name && name.length <= 8 ? name : pageNo(i);
  }
  /** What the bar says of a page: its sheet number if it has one, its name without that number, and which it is of how many. */
  function label(i, doc = app.doc) {
    const { now } = its(doc), of = `${pageNo(i)} of ${doc ? doc.pageCount : i + 1}`, number = (now && now.codes[i]) || '', whole = nameOf(i, doc);
    const name = number && whole.toUpperCase().startsWith(number.toUpperCase()) ? whole.slice(number.length).replace(/^[\s\-–—:_|.,·]+/, '') : whole === number ? '' : whole;
    return { number, name, of };
  }

  /** The page a sheet number, a name or a page number means, or -1. A whole sheet number beats part of a name. */
  function find(text, doc = app.doc) {
    const want = key(text ?? ''), { now } = its(doc);
    if (!want || !doc) return -1;
    if (now) {
      for (const test of [i => key(now.codes[i]) === want, i => key(now.names[i]) === want, i => key(now.names[i]).startsWith(want)]) {
        const i = now.names.findIndex((_, k) => now.names[k] && test(k));
        if (i >= 0) return i;
      }
    }
    const n = /^\s*(?:page\s*)?(\d+)\s*$/i.exec(String(text));
    if (n) return Number(n[1]) >= 1 && Number(n[1]) <= doc.pageCount ? Number(n[1]) - 1 : -1;
    return now && want.length > 2 ? now.names.findIndex(s => key(s).includes(want)) : -1;
  }

  // ---- the Sheets panel -----------------------------------------------------
  /**
   * The field to find a sheet with, and the choice between pictures and a plain list, to go above the list of pages that
   * pagessheet.js has made. The choice is remembered. Tiles need `data-page`, and inside .num, .pt-name for the number and the
   * name, which are put in here and again when more is known. `word`: { text }, where what is typed is kept.
   */
  function pagesHeader(grid, word = { text: '' }) {
    const tiles = [...grid.querySelectorAll('.page-tile')], doc = app.doc;
    if (!doc) return null;
    const pageOf = t => Number(t.dataset.page);
    const input = h('input', { type: 'search', class: 'line-in', placeholder: 'Find a sheet', 'aria-label': 'Find a sheet by its number or name', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go', value: word.text });
    const none = h('p', { class: 'muted pages-none', hidden: true, role: 'status' }, 'No page matches that.');
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show the sheets as' });

    function filter() {
      word.text = input.value;
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      let any = false;
      for (const t of tiles) {
        const i = pageOf(t), hay = `${nameOf(i)} ${short(i)} ${pageNo(i)}`.toLowerCase();
        t.hidden = !words.every(w => hay.includes(w));
        any = any || !t.hidden;
      }
      none.hidden = any;
    }
    function paint() {
      const list = app.prefs.pagesView === 'list';
      grid.classList.toggle('page-list', list);
      for (const b of seg.children) b.setAttribute('aria-pressed', String((b.dataset.view === 'list') === list));
    }
    for (const [id, name, ic] of [['grid', 'Pictures', 'pages'], ['list', 'List', 'list']]) {
      seg.append(h('button', { 'data-view': id, 'aria-label': name, title: name, html: icon(ic, 20), onclick: () => { app.prefs.pagesView = id; app.savePrefs(); paint(); toCurrent(); } }));
    }
    const toCurrent = () => { const t = tiles.find(x => x.getAttribute('aria-current') === 'true'); if (t && !t.hidden) t.scrollIntoView({ block: 'center' }); };
    const relabel = () => {
      for (const t of tiles) {
        const i = pageOf(t), { number, name } = label(i), num = t.querySelector('.num'), said = t.querySelector('.pt-name');
        num.textContent = number; num.hidden = !number;
        said.textContent = name; said.hidden = !name;
        t.title = nameOf(i);
        if (number || name === `Page ${pageNo(i)}`) delete t.dataset.n; else t.dataset.n = pageNo(i);          // a sheet without a number of its own: which page it is
      }
    };

    input.addEventListener('input', filter);
    input.addEventListener('keydown', e => {
      const first = tiles.find(t => !t.hidden);
      if (!first || (e.key !== 'Enter' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      if (e.key === 'ArrowDown') first.focus(); else if (input.value.trim()) first.click();
    });
    paint(); relabel(); filter();
    // Opened before the names had been read, or straight after the pages were changed: put them in when they come.
    const again = () => { if (grid.isConnected && app.doc === doc) { relabel(); filter(); } };
    const me = its(doc);
    if (!me.now) me.ready.then(again);
    me.ready.then(() => me.full).then(again);
    return h('div', { class: 'pages-find', hidden: tiles.length < 2 }, findField(h, input, seg), none);
  }

  app.sheets = {
    nameOf, short, label, find, pagesHeader,
    /** The sheet number in a piece of text ("E900 - DETAILS.pdf" gives "E900"), or ''. */
    codeOf: text => readTitle(text).code,
    /** The names in another PDF: { names, codes, labels }. */
    read: pdf => readSheets(pdf),
    /** For pages.js, before it saves an edited set: keeps each sheet's number on its own page. */
    carryLabels: async (pdf, map) => { const me = its(); await me.ready; carryLabels(app.PDFLib, pdf, me.now && me.now.labels, map); },
    get ready() { return its().ready; },
    /** Also the names read off the title blocks. */
    get full() { const me = its(); return me.ready.then(() => me.full); },
    get named() { const { now } = its(); return !!now && now.names.some(Boolean); },
  };
  initLinks(app);
}
