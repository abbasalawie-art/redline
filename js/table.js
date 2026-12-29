// The table of markups under the drawing (#table), as Revu's Markups List: every markup a row, to sort, to filter, to go to, to
// give a status. On the phone the sheet of 0.6 stands in its place (app.report.open).
//   app.table.toggle()    app.table.open: boolean    event 'table'
// It has no words of its own: they come from app.report, the status from app.statusFor and app.setStatus. Whether it is open,
// how high it is and which columns there are is kept in app.prefs.table: { open, height, cols }.
import { icon } from './icons.js';
import { TOOLS } from './tooldefs.js';
import { dayText, dateText, timeText } from './days.js';
import { anyTrades, tradeOf, dueOf, daysLate, tradesFor, sameTrade } from './trades.js';

// Heights: a row, the bar and the heads, and how many rows there are at first. As in table.css.
// On the iPad there is room for the line at the foot from the start, so that it takes no row away when it comes.
const SIZES = { pc: { row: 26, bar: 36, head: 25, rows: 7, foot: 0 }, pad: { row: 44, bar: 48, head: 44, rows: 4, foot: 32 } };
const SPARE = 6;                        // rows built above and below those in view
const DRAWING = 160;                    // at least this much of the drawing stays
const TWICE = 400;                      // two clicks within this time are a double click, for a finger too
const COMFORT = 300;                    // the comments have this much before the others have more than their least
const NARROW = 500;                     // as in table.css: a panel beside it on an iPad held upright
const DATED = 170;                      // the day and the time, whole
const SNUG = [1100, 760];               // PC, iPad: narrower than this the columns give way to one another, and one with nothing in it is not there (Replies never is on the iPad while there are none)
const PAUSE = 250;                      // going down the rows by keyboard: this long on one of another sheet, and the sheet comes up

const ICONS = new Map(TOOLS.flatMap(t => t.tools.map(type => [type, t.icon])));
// What Redline has no tool for, by what foreign.js says of it.
const THEIRS = {
  'a turned shape': 'rect', 'an arc': 'ellipse', 'a special line': 'line', 'a special line or fill': 'polyline', 'highlighted text': 'hl', 'a stamp': 'kit',
  'a snapshot': 'snip', 'a picture': 'photo', 'an attached file': 'doc', 'a note': 'edit', 'something Redline has no tool for': 'edit',
};
const pictureOf = m => (m.type === 'ext' ? THEIRS[m.why] || 'text' : m.type === 'sig' ? 'sign' : m.type === 'arrow' && m.head === 'none' ? 'line' : ICONS.get(m.type) || 'edit');

const { compare } = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Write only what is new: most of a row stays when the table is drawn again. */
const say = (e, text) => { if (e.textContent !== text) e.textContent = text; };

export function initTable(app) {
  const { h } = app.ui, el = document.getElementById('table'), { report } = app;
  const pref = () => (app.prefs.table = { open: false, height: null, cols: {}, ...(app.prefs.table || {}) });
  const picture = (e, name, size) => { if (e.dataset.pic !== name) { e.dataset.pic = name; e.innerHTML = name ? icon(name, size) : ''; } };

  // ---- the columns ------------------------------------------------------------
  // One more is one more entry. `width` on the PC and on the iPad, where null leaves it out at first, and so does `none` while it is
  // true. One with `when` is there only while that is true, also if it was chosen by hand: a drawing without trades is not asked about them.
  // The one with `rest` takes what is left. If that is little, the others give way down to `least`, in the order of `gives`.
  // `value` is what stands there, and what the filter looks through; `sort` what it is
  // sorted by, if not that: a number or words, or null for a row that has nothing there. `make` and `show` build a cell and
  // fill it, where it is more than words.
  const COLUMNS = [
    {
      key: 'subject', title: 'Subject', width: [122, 164], least: 104, gives: 7, always: true, value: m => report.subjectOf(m),
      make: () => [h('span', { class: 'tl-pic' }), h('span', { class: 'tl-t' })], show([pic, t], m, text) { picture(pic, pictureOf(m), 17); say(t, text); },
    },
    { key: 'sheet', title: 'Sheet', width: [68, 88], least: 60, gives: 5, none: () => see.sheet && el.clientWidth < NARROW, num: true, value: m => app.sheets.short(m.page), sort: m => m.page },
    { key: 'comments', title: 'Comments', least: 88, rest: true, value: m => report.commentOf(m) },
    {
      key: 'replies', title: 'Replies', width: [64, 76], least: 60, gives: 4.5, none: () => el.clientWidth < NARROW || ((!app.look.pc || el.clientWidth < SNUG[0]) && !app.markups.some(m => { const t = talkOn(m); return t.n || t.waits || t.unsent; })), num: true, value: m => { const { n } = talkOn(m); return n ? String(n) : ''; },
      sort: m => { const { n, waits, unsent } = talkOn(m); return waits ? [0, n] : n || unsent ? [1, n] : null; },            // what waits for an answer comes first
      make: () => [h('button', { class: 'tl-rep', tabindex: '-1' }, h('i', { class: 'tl-wait' }), h('span', { class: 'tl-t' }), h('span', { class: 'tl-pen', html: icon('pen', 14) }))],
      show([b], m, text) {
        const { n, waits, unsent } = talkOn(m), more = [waits && 'To answer', unsent && 'A reply is not finished'].filter(Boolean);
        b.firstChild.hidden = !waits; b.lastChild.hidden = !unsent; say(b.children[1], text);
        b.title = more.join('. '); b.setAttribute('aria-label', [`Replies${n ? `, ${n}` : ''}`, ...more].join(', '));
      },
    },
    { key: 'measured', title: 'Measured', width: [92, 116], least: 92, gives: 8, num: true, right: true, none: () => el.clientWidth < NARROW && !app.markups.some(m => report.amountOf(m)), value: m => report.amountText(m), sort: m => { const a = report.amountOf(m); return a && [a.kind, a.value]; } },
    { key: 'trade', title: 'Trade', width: [104, null], least: 72, gives: 3.5, when: () => anyTrades(app.markups), value: tradeOf },
    {
      key: 'due', title: 'Due', width: [100, 114], least: 84, gives: 5.5, when: () => anyTrades(app.markups), value: m => { const n = daysLate(m); return n ? `${n} ${n === 1 ? 'day' : 'days'} late` : dayText(dueOf(m), { year: false }); }, sort: m => dueOf(m) || null,
      make: () => [h('span', { class: 'tl-t' })], show([t], m, text) { const late = daysLate(m) > 0; say(t, text); t.classList.toggle('tl-late', late); t.title = late ? `Due ${dayText(dueOf(m), { year: false })}` : ''; },
    },
    { key: 'author', title: 'Author', width: [104, null], least: 80, gives: 2, value: m => report.authorOf(m) },
    {
      key: 'date', title: 'Date', width: [DATED, null], least: 94, gives: 1, value: m => timeText(report.madeAt(m)), sort: m => { const d = report.madeAt(m); return d && d.getTime(); },
      // Where there is no room for the time (table.css), the day stands there whole, and resting on it says the rest.
      make: () => [h('span', { class: 'tl-t' }), h('span', { class: 'tl-time' })], show([day, time], m, text) { const d = dateText(report.madeAt(m)); say(day, d); say(time, text.slice(d.length)); day.title = text; },
    },
    {
      key: 'status', title: 'Status', width: [120, 148], least: 112, gives: 6, value: m => statusOf(m).name,
      make: () => [h('button', { class: 'tl-status', tabindex: '-1', 'aria-haspopup': 'menu' }, h('span', { class: 'tl-sign' }), h('span', { class: 'tl-t' }))],
      show([b], m, text) { picture(b.firstChild, statusOf(m).sign || '', 15); say(b.lastChild, text); b.setAttribute('aria-label', text ? `Status, ${text}` : 'Set a status'); },
    },
    {
      key: 'colour', title: 'Colour', width: [72, null], least: 62, gives: 3, value: m => report.colourOf(m).name,
      make: () => [h('i', { class: 'tl-col' }), h('span', { class: 'unseen' })], show([i, t], m, text) { const { hex } = report.colourOf(m); i.hidden = !hex; i.style.setProperty('--c', hex || ''); i.title = text; say(t, text); },
    },
    { key: 'layer', title: 'Layer', width: [112, null], least: 64, gives: 4, none: () => !app.markups.some(m => m.oc), value: m => report.layerOf(m) },
  ];
  const which = () => (app.look.pc ? 0 : 1);
  const fits = c => !c.when || c.when(), shown = c => c.always || (fits(c) && (pref().cols[c.key] ?? (!!c.rest || (c.width[which()] !== null && !(c.none && c.none())))));

  let known = new Map();                // markup → its status: asking looks through all of them, so it is asked once a change
  /** Its status by name and sign. One that Revu gives and Redline does not has only its name; none has neither. */
  function statusOf(m) {
    let s = known.get(m);
    if (!s) {
      const { now, choices } = app.statusFor(m);
      s = now && now !== 'None' ? choices.find(c => c.id === now) || { name: now, sign: null } : { name: '', sign: null };
      known.set(m, s);
    }
    return s;
  }

  let talks = new Map();                // markup → { n: replies, waits: for an answer of ours, unsent: words typed and not sent }, once a change too
  function talkOn(m) {
    let t = talks.get(m);
    if (!t) talks.set(m, (t = { n: app.replies.count(m), waits: app.replies.waits(m), unsent: app.drafts.on(m) }));
    return t;
  }

  // ---- what there is to see ---------------------------------------------------
  const edge = h('div', { class: 'tl-edge', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-label': 'Height of the table' });
  const amount = h('span', { class: 'tl-n', role: 'status' });
  const allSheets = h('button', { class: 'tl-b tl-all', onclick: () => sheets(!thisSheet.offsetWidth) }, 'All sheets');
  const thisSheet = h('button', { class: 'tl-b', onclick: () => sheets(allSheets.offsetWidth > 0) }, 'This sheet');
  /** Where there is room for one of the two only that is there which is on (table.css), and a press changes to the other. */
  function sheets(only) {
    const held = document.activeElement === allSheets || document.activeElement === thisSheet;
    see.sheet = only;
    again();
    if (held) (only ? thisSheet : allSheets).focus({ preventScroll: true });
  }
  const field = h('input', { type: 'search', placeholder: 'Filter', 'aria-label': 'Filter the markups', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  const drop = (cls, list) => h('button', { class: `tl-b ${cls}`, 'aria-haspopup': 'menu', onclick: e => app.menu.open(list(), e.currentTarget) }, h('span', { class: 'tl-t' }), h('span', { class: 'tl-car', html: icon('caret', 10) }));
  const byWhom = drop('tl-who', whoRows), byStatus = drop('tl-st', statusRows), byTrade = drop('tl-tr', tradeRows);
  const act = (pic, name, onclick) => h('button', { class: 'tl-b tl-act', 'aria-label': name, title: name, onclick }, h('span', { class: 'tl-pic', html: icon(pic, 17) }), h('span', { class: 'tl-word' }, name));
  const sums = [h('span', { class: 'tl-sum' }), h('div', { class: 'tl-sum tl-foot' })];
  const bar = h('div', { class: 'tl-bar' }, h('b', {}, 'Markups'), amount, h('div', { class: 'tl-seg', role: 'group', 'aria-label': 'Which sheets' }, allSheets, thisSheet),
    h('div', { class: 'tl-narrow' }, h('label', { class: 'tl-find' }, h('span', { class: 'tl-pic', html: icon('search', 15) }), field), byWhom, byStatus, byTrade), sums[0],
    act('legend', 'Add legend', () => app.legend.add()), act('table', 'Excel', e => excel(e.currentTarget)), act('doc', 'Site report', e => siteReport(e.currentTarget)),
    h('button', { class: 'tl-b tl-close', 'aria-label': 'Close the table', title: 'Close   Alt+L', html: icon('down', 17), onclick: () => app.table.toggle(false) }));
  const head = h('div', { class: 'tl-head', role: 'row', 'aria-rowindex': '1' }), body = h('div', { class: 'tl-fill', role: 'rowgroup' });
  const grid = h('div', { class: 'tl-scroll', role: 'grid', tabindex: '0', 'aria-label': 'Markups', 'aria-multiselectable': 'true' }, head, body);
  const nothing = h('div', { class: 'tl-none', hidden: true });
  el.append(edge, bar, h('div', { class: 'tl-mid' }, grid, nothing), sums[1]);

  let cols = [], size = SIZES.pc;
  /** The heads and the widths, for this look and the columns that are chosen. The rows are made anew when they are needed. */
  function build() {
    const k = which(), held = head.contains(document.activeElement);
    size = SIZES[app.look.pc ? 'pc' : 'pad'];
    cols = COLUMNS.filter(shown);
    widths();
    head.replaceChildren(...cols.map((c, i) => h('div', { class: `tl-h${c.right ? ' right' : ''}`, role: 'columnheader', 'data-col': c.key, 'aria-colindex': String(i + 1), 'aria-sort': 'none' },
      h('button', { tabindex: '-1', onclick: () => sortBy(c.key) }, h('span', { class: 'tl-t' }, c.title), h('span', { class: 'tl-dir' })))));
    if (!cols.some(c => c.key === sorted.key)) { sorted = { key: null, down: false }; stale = true; }
    pool = []; body.replaceChildren();
    paintHeads(held ? head.querySelector('button') : null);
  }
  /** Who has how much of the room there is. */
  function widths() {
    const k = which(), more = k ? 1.2 : 1, wide = new Map(cols.map(c => [c, c.rest ? 0 : c.width[k] ?? Math.round(c.width[0] * more)])), rest = cols.find(c => c.rest);
    let left = grid.clientWidth - [...wide.values()].reduce((a, b) => a + b, 0);
    const give = (want, least) => { for (const c of cols.filter(x => x.gives).sort((a, b) => a.gives - b.gives)) { const by = clamp(want - left, 0, wide.get(c) - Math.min(wide.get(c), Math.round(c.least * least))); wide.set(c, wide.get(c) - by); left += by; } };
    if (rest) { give(COMFORT * more, more); if (k && left < rest.least) give(rest.least, 1); wide.set(rest, Math.max(rest.least, left)); }
    el.style.setProperty('--cols', cols.map(c => (c.rest ? `minmax(${wide.get(c)}px, 1fr)` : `${wide.get(c)}px`)).join(' '));
    el.toggleAttribute('data-days', cols.some(c => c.key === 'date' && wide.get(c) < DATED));
    el.style.setProperty('--wide', `${[...wide.values()].reduce((a, b) => a + b, 0)}px`);
  }
  /** Other columns than before, because of what there is to show or how wide it is: build anew. */
  function settleCols() { const now = COLUMNS.filter(shown); if (now.length !== cols.length || now.some((c, i) => c !== cols[i])) build(); else widths(); }
  function paintHeads(focus) {
    for (const [i, c] of [...head.children].entries()) {
      const on = c.dataset.col === sorted.key, b = c.firstChild;
      c.setAttribute('aria-sort', on ? (sorted.down ? 'descending' : 'ascending') : 'none');
      picture(b.lastChild, on ? (sorted.down ? 'down' : 'up') : '', 12);
      if (!head.querySelector('[tabindex="0"]') && !i) b.tabIndex = 0;
    }
    if (focus) focus.focus({ preventScroll: true });
  }

  // ---- which rows, in which order -----------------------------------------------
  // status: by name, '' for none; waits: only what has no answer yet; trade: 'is Fire', 'is ' for pins without one, or 'late' for what is overdue.
  const ALL = { words: [], who: 'all', name: '', status: null, waits: false, trade: null }, see = { sheet: false, ...ALL };
  let sorted = { key: null, down: false };
  let list = [], place = new Map(), total = 0;          // the rows; markup id → which row it is; how many there are without a filter
  let stale = true, turn = 0;                           // stale: work it out anew. turn: goes up when what stands in the rows may be another
  let hay = new Map(), names = '';                      // markup → all its words, for the filter; how the sheets are called

  const nameSheets = () => (app.doc ? Array.from({ length: app.doc.pageCount }, (_, i) => `${app.sheets.short(i)} ${app.sheets.nameOf(i)}`).join('|') : '');
  function wordsIn(m) {
    let s = hay.get(m);
    if (s === undefined) hay.set(m, (s = `${COLUMNS.map(c => c.value(m)).join('\n')}\n${report.wordsOf(m)}\n${app.sheets.nameOf(m.page)}`.toLowerCase()));
    return s;
  }
  const madeBy = m => see.who === 'all' || (see.who === 'name' ? report.authorOf(m) === see.name : report.fromFile(m) === (see.who === 'file'));

  const ofTrade = m => see.trade === null || (m.type === 'pin' && (see.trade === 'late' ? daysLate(m) > 0 : sameTrade(tradeOf(m), see.trade.slice(3))));

  function work() {
    stale = false; turn++;
    if (see.trade !== null && !anyTrades(app.markups)) see.trade = null;           // the last trade was taken off again: its filter has no button any more
    const { all } = report.gather(), here = app.doc.pageIndex;
    total = all.length;
    list = all.filter(m => (!see.sheet || m.page === here) && madeBy(m) && (see.status === null || statusOf(m).name === see.status) && (!see.waits || talkOn(m).waits) && ofTrade(m) && see.words.every(w => wordsIn(m).includes(w)));
    const c = cols.find(x => x.key === sorted.key);
    if (c) {
      const by = c.sort || (m => c.value(m) || null), dir = sorted.down ? -1 : 1;
      const less = (a, b) => (typeof a === 'string' ? compare(a, b) : Array.isArray(a) ? a[0] - b[0] || a[1] - b[1] : a - b);
      // What has nothing there comes last, whichever way; the same stay in the order of the sheets.
      list = list.map((m, i) => ({ m, i, v: by(m) })).sort((a, b) => (a.v === null || b.v === null ? (a.v === null) - (b.v === null) : dir * less(a.v, b.v)) || a.i - b.i).map(x => x.m);
    }
    place = new Map(list.map((m, i) => [m.id, i]));
    if (at !== null) { if (place.has(at)) spot = place.get(at); else at = null; }
    spot = clamp(spot, 0, Math.max(0, list.length - 1));
    grid.setAttribute('aria-rowcount', String(list.length + 1));
    grid.setAttribute('aria-colcount', String(cols.length));
    paintBar();
  }

  /** The columns and the rows as they are now. */
  function fresh() { if (stale) { settleCols(); work(); } }

  function paintBar() {
    say(amount, list.length < total ? `${list.length} of ${total}` : String(total));
    allSheets.setAttribute('aria-pressed', String(!see.sheet));
    thisSheet.setAttribute('aria-pressed', String(see.sheet));
    say(byWhom.firstChild, { all: 'Made by anyone', here: 'Made here', file: 'From Revu' }[see.who] || see.name);
    say(byStatus.firstChild, see.waits ? 'To answer' : see.status === null ? 'Any status' : see.status || 'No status');
    byTrade.hidden = !anyTrades(app.markups); el.toggleAttribute('data-trades', !byTrade.hidden);
    say(byTrade.firstChild, see.trade === null ? 'All trades' : see.trade === 'late' ? 'Overdue' : see.trade.slice(3) || 'No trade');
    byWhom.classList.toggle('on', see.who !== 'all');
    byStatus.classList.toggle('on', see.status !== null || see.waits);
    byTrade.classList.toggle('on', see.trade !== null);
    nothing.hidden = list.length > 0;
    if (list.length) return;
    const only = see.sheet && !see.words.length && see.who === 'all' && see.status === null && !see.waits && see.trade === null;
    nothing.replaceChildren(h('span', {}, !total ? 'No markups on this drawing yet.' : only ? 'No markups on this sheet yet.' : 'Nothing matches the filter.'), total ? h('button', { class: 'tl-b on', onclick: showAll }, 'Show all') : '');
  }
  /** The filter, the order or the sheet is another one: from the top again. What was picked and is not listed any more is let go of: Delete, a status or a colour would take it unseen. */
  function again() {
    const were = place;
    stale = true; grid.scrollTop = 0;
    if (!el.hidden && app.doc) {
      fresh();
      const ms = app.picked(), left = ms.filter(m => place.has(m.id) || !were.has(m.id));
      if (left.length < ms.length) pick(() => app.selectMany(left.map(m => m.id)));
    }
    draw();
  }
  function showAll() {
    const held = nothing.contains(document.activeElement);
    Object.assign(see, { sheet: false, ...ALL });
    field.value = '';
    again();
    if (held) grid.focus({ preventScroll: true });
  }
  function sortBy(key) {
    // Up, down, and back to the order of the sheets.
    sorted = sorted.key !== key ? { key, down: false } : sorted.down ? { key: null, down: false } : { key, down: true };
    paintHeads();
    again();
  }
  const choose = (to, on) => ({ checked: on, onclick: () => { Object.assign(see, to); again(); } });
  function whoRows() {
    const made = [...new Set(report.gather().all.map(report.authorOf))].filter(Boolean).sort(compare);
    return [{ title: 'Anyone', ...choose({ who: 'all' }, see.who === 'all') }, { title: 'Made here', ...choose({ who: 'here' }, see.who === 'here') }, { title: 'From Revu', ...choose({ who: 'file' }, see.who === 'file') }, '-',
      ...made.map(name => ({ title: name, ...choose({ who: 'name', name }, see.who === 'name' && see.name === name) }))];
  }
  function statusRows() {
    const has = new Map();
    for (const m of report.gather().all) { const s = statusOf(m); if (!has.has(s.name)) has.set(s.name, s); }
    const some = [...has.values()].filter(s => s.name), one = status => choose({ status, waits: false }, !see.waits && see.status === status);
    return [{ title: 'Any status', ...one(null) }, '-', ...some.map(s => ({ title: s.name, icon: s.sign, ...one(s.name) })),
      ...(has.has('') && some.length ? ['-', { title: 'No status', ...one('') }] : []),
      ...(see.waits || report.gather().all.some(m => talkOn(m).waits) ? ['-', { title: 'To answer', icon: 'reply', ...choose({ status: null, waits: true }, see.waits) }] : [])];
  }
  /** Whose pins are listed. It filters the table and nothing else: fading pins on the drawing is for the panel Defects. */
  function tradeRows() {
    const pins = report.gather().pins, of = (title, trade, list) => ({ title, n: list.length, off: !list.length && see.trade !== trade, ...choose({ trade }, see.trade === trade) }), mine = t => pins.filter(m => sameTrade(tradeOf(m), t));
    return [of('All trades', null, pins), '-', ...tradesFor(app.prefs.trades, pins).filter(t => mine(t).length).map(t => of(t, `is ${t}`, mine(t))), '-', of('No trade', 'is ', mine('')), of('Overdue', 'late', pins.filter(m => daysLate(m) > 0))];
  }
  field.addEventListener('input', () => { see.words = field.value.toLowerCase().split(/\s+/).filter(Boolean); again(); });

  // ---- drawing the rows -------------------------------------------------------------
  // There are only as many as are in view, and a few more. One that leaves at the top comes in again at the bottom with
  // other words in it.
  let pool = [];                        // { el, cells, i, m, turn }
  let due = 0;
  const later = () => { if (!due && !el.hidden) due = requestAnimationFrame(() => { due = 0; draw(); }); };
  function draw() {
    if (el.hidden || !app.doc) return;
    fresh();
    follow();
    paint();
    addUp();
  }
  function makeRow() {
    const cells = cols.map((c, i) => { const parts = c.make ? c.make() : null; return { c, parts, el: h('div', { class: `tl-cell${c.num ? ' num' : ''}${c.right ? ' right' : ''}`, role: 'gridcell', 'data-col': c.key, 'aria-colindex': String(i + 1) }, parts) }; });
    const r = { el: h('div', { class: 'tl-row', role: 'row' }, cells.map(x => x.el)), cells, i: -1, m: null, turn: -1 };
    body.append(r.el);
    return r;
  }
  function put(r, i) {
    const m = list[i];
    if (r.i !== i) {
      r.i = i;
      r.el.hidden = false;
      r.el.id = `tl-row-${i}`;
      r.el.style.transform = `translateY(${i * size.row}px)`;
      r.el.setAttribute('aria-rowindex', String(i + 2));
    }
    if (r.m !== m || r.turn !== turn) {
      r.m = m; r.turn = turn;
      for (const { c, parts, el: e } of r.cells) { const text = c.value(m); if (c.show) c.show(parts, m, text); else say(e, text); if (e.title) e.title = ''; }
    }
    r.el.setAttribute('aria-selected', String(marked.has(m.id)));
    r.el.classList.toggle('at', at === m.id);
  }
  function paint() {
    const top = grid.scrollTop, room = grid.clientHeight - size.head, n = list.length;
    body.style.height = `${n * size.row}px`;
    const first = clamp(Math.floor(top / size.row) - SPARE, 0, n), last = clamp(Math.ceil((top + room) / size.row) + SPARE, first, n);
    while (pool.length < last - first) pool.push(makeRow());
    for (const r of pool) if (r.i >= n || r.i < first || r.i >= last) { r.el.hidden = true; r.el.removeAttribute('id'); r.i = -1; r.m = null; }
    // More rows than before (it was made higher): each takes another place, so none may keep the name of one.
    for (let i = first; i < last; i++) { const r = pool[i % pool.length]; if (r.i !== i) { r.el.removeAttribute('id'); r.i = -1; } }
    for (let i = first; i < last; i++) put(pool[i % pool.length], i);
    if (at !== null && spot >= first && spot < last) grid.setAttribute('aria-activedescendant', `tl-row-${spot}`); else grid.removeAttribute('aria-activedescendant');
  }
  grid.addEventListener('scroll', () => { if (!el.hidden && !stale) paint(); }, { passive: true });
  // What is cut off can be read by resting on it.
  body.addEventListener('pointerover', e => { const c = e.pointerType === 'mouse' && e.target.closest('.tl-cell'); if (c) { const t = c.querySelector('.tl-t') || c; if (!t.classList.contains('unseen')) c.title = t.scrollWidth > t.clientWidth ? t.textContent : ''; } });

  /** Lengths, areas and counts of what is listed, or of what is picked if that is several. Beside the filter, or, where that has no room, in a line at the foot. */
  let fitted = '';
  function addUp() {
    const several = marked.size > 1 ? list.filter(m => marked.has(m.id)) : [], of = several.length > 1 ? several : list;
    const parts = report.totalsOf(of), text = `${of === several ? `${several.length} picked` : parts.length ? 'Total' : ''}|${parts.map(t => `${t.name} ${t.text}`).join('|')}`;
    if (sums[0].dataset.text !== text) {
      for (const s of sums) { s.dataset.text = text; s.replaceChildren(of === several ? h('span', {}, `${several.length} picked `) : '', ...parts.flatMap(t => [h('span', {}, `${t.name} `), h('span', { class: 'num' }, t.text), ' '])); }
    }
    const now = `${text} ${bar.clientWidth} ${byTrade.hidden}`;
    if (fitted !== now) { fitted = now; el.toggleAttribute('data-foot', sums[0].scrollWidth > sums[0].clientWidth); }
  }

  // ---- what is picked, here and on the drawing -------------------------------------------
  let marked = new Set(), was = '', ours = false;
  let at = null, spot = 0, from = null;           // the row the keys are on, by its markup, and which one it is; where Shift starts from
  const key = () => app.picked().map(m => m.id);
  /** Picked from here: the rows are marked, and stay where they are. */
  function pick(fn) {
    ours = true;
    try {
      if (app.editing) app.commitEdit();
      if (app.tool !== 'select' && app.tool !== 'lasso') app.setTool('select');
      fn();
    } finally { ours = false; }
    const ids = key();
    was = ids.join(); marked = new Set(ids);
  }
  /** Picked on the drawing: the row comes into view. */
  function follow() {
    const ids = key(), now = ids.join();
    if (now === was) return;
    was = now; marked = new Set(ids);
    const there = ids.filter(id => place.has(id)).map(id => place.get(id));
    if (!there.length) return;
    const first = Math.min(...there), top = grid.scrollTop, room = grid.clientHeight - size.head;
    if (!marked.has(at)) { spot = first; at = from = list[first].id; }
    if (!there.some(i => i * size.row >= top - 1 && (i + 1) * size.row <= top + room + 1)) toRow(first);
  }
  /** Bring a row into view, no further than it has to go. */
  function toRow(i) {
    const y = i * size.row, top = grid.scrollTop, room = grid.clientHeight - size.head;
    body.style.height = `${list.length * size.row}px`;
    if (y < top) grid.scrollTop = y; else if (y + size.row > top + room) grid.scrollTop = y + size.row - room;
  }

  let turning = Promise.resolve(), asked = 0, pause = 0;
  /** Bring a markup into view without zooming, if it is not there already. */
  function show(m) {
    const b = app.shapesOf(m).bbox, v = app.viewer.view, r = app.el.stage.getBoundingClientRect();
    const x0 = b.x * v.scale + v.tx, y0 = b.y * v.scale + v.ty, x1 = x0 + b.w * v.scale, y1 = y0 + b.h * v.scale;
    const inside = x0 >= 0 && y0 >= 0 && x1 <= r.width && y1 <= r.height, over = (x1 - x0 > r.width || y1 - y0 > r.height) && x0 < r.width * 0.6 && x1 > r.width * 0.4 && y0 < r.height * 0.6 && y1 > r.height * 0.4;
    if (!inside && !over) app.viewer.setView({ scale: v.scale, tx: r.width / 2 - (b.x + b.w / 2) * v.scale, ty: r.height / 2 - (b.y + b.h / 2) * v.scale }, { settle: true });
  }
  /** Pick a markup and go to it, to its sheet too. `near`: zoom to it. */
  function go(m, near) {
    const mine = ++asked, { view } = app;
    clearTimeout(pause);
    pick(() => {
      // Turning the sheet lets go of what is picked, at once: so pick after that, and Delete straight away still finds it.
      if (m.page !== app.doc.pageIndex) turning = Promise.resolve(app.goPage(m.page)).catch(() => {});
      app.select(m.id);
    });
    turning.then(() => { if (mine === asked && app.view === view && app.doc && app.doc.pageIndex === m.page && app.getMarkup(m.id) === m) { if (near) pick(() => app.reveal(m)); else show(m); } });
  }
  const between = (a, b) => list.slice(Math.min(a, b), Math.max(a, b) + 1).map(m => m.id);
  const set = (i, keep) => { spot = i; at = list[i].id; if (!keep || from === null || !place.has(from)) from = at; };

  let last = { id: null, t: 0 };
  // The keys belong to the table, not to the button somebody happened to press in it: Down and Delete go on from that row.
  body.addEventListener('mousedown', e => { if (e.target.closest('.tl-rep')) { e.preventDefault(); grid.focus({ preventScroll: true }); } });
  body.addEventListener('click', e => {
    const row = pool.find(r => r.el.contains(e.target)), m = row && row.m, more = e.ctrlKey || e.metaKey;
    if (!m) return;
    const by = e.target.closest('.tl-status');
    if (by && !more && !e.shiftKey) { spot = row.i; at = m.id; paint(); return statusList(m, by); }
    if (app.replies.ready && !more && !e.shiftKey && e.target.closest('.tl-rep')) { set(row.i); go(m); paint(); addUp(); return app.replies.open(m); }
    if (e.shiftKey) { const a = from !== null && place.has(from) ? place.get(from) : row.i; set(row.i, true); pick(() => app.selectMany(between(a, row.i))); } else if (more) { set(row.i); pick(() => app.toggleSelect(m.id)); } else {
      const twice = last.id === m.id && e.timeStamp - last.t < TWICE;
      set(row.i);
      go(m, twice);
      last = { id: twice ? null : m.id, t: e.timeStamp };
    }
    paint(); addUp();
  });

  function statusList(m, by) {
    const what = marked.size > 1 && marked.has(m.id) ? app.picked() : m, { now, choices } = app.statusFor(what);
    app.menu.open(choices.map(c => ({ title: c.name, icon: c.sign, checked: c.id === now, onclick: () => app.setStatus(what, c.id) })), by);
  }
  app.menu.attach(grid, e => {
    if (head.contains(e.target)) return COLUMNS.filter(c => !c.always && fits(c)).map(c => ({ title: c.title, checked: shown(c), onclick: () => { pref().cols[c.key] = !shown(c); app.savePrefs(); stale = true; build(); draw(); } }));
    // From the keyboard it is the table that is asked, not a row: then it is the row the keys are on.
    const row = pool.find(r => r.el.contains(e.target)), m = row ? row.m : e.target === grid && at !== null ? list[spot] : null;
    if (!m) return null;
    if (!marked.has(m.id)) { set(place.get(m.id)); go(m); paint(); addUp(); }
    return app.menu.markupRows();
  });

  // ---- by keyboard ----------------------------------------------------------------------
  const rowsInView = () => Math.max(1, Math.floor((grid.clientHeight - size.head) / size.row) - 1);
  /** To another row: it is picked; with Shift everything from where one started; with Ctrl nothing. */
  function move(i, { ctrlKey, metaKey, shiftKey }) {
    i = clamp(i, 0, list.length - 1);
    if (shiftKey) { const a = from !== null && place.has(from) ? place.get(from) : spot; set(i, true); pick(() => app.selectMany(between(a, i))); } else if (ctrlKey || metaKey) { spot = i; at = list[i].id; } else {
      const m = list[i];
      set(i);
      clearTimeout(pause);
      if (m.page === app.doc.pageIndex) go(m); else { asked++; pick(() => app.select(m.id)); pause = setTimeout(() => { if (at === m.id && !el.hidden && app.doc && app.sel === m.id) go(m); }, PAUSE); }
    }
    toRow(i); paint(); addUp();
  }
  /** Where Down and Up lead from a row, or from the gap a deleted one has left. */
  const next = by => (at !== null ? spot + by : by > 0 ? spot + by - 1 : spot + by);
  const KEYS = {
    ArrowDown: e => { if (e.altKey) { const r = pool.find(x => x.i === spot); if (at !== null && r) statusList(list[spot], r.el.querySelector('.tl-status') || r.el); } else move(next(1), e); },
    ArrowUp: e => { if (!e.altKey) move(next(-1), e); },
    PageDown: e => move(spot + rowsInView(), e), PageUp: e => move(spot - rowsInView(), e),
    Home: e => move(0, e), End: e => move(list.length - 1, e),
    ArrowLeft: () => { grid.scrollLeft -= 60; }, ArrowRight: () => { grid.scrollLeft += 60; },
    Enter: () => { if (at !== null) go(list[spot], true); },
    ' ': e => { if (at === null) return; if (e.ctrlKey || e.metaKey) { from = at; pick(() => app.toggleSelect(at)); } else go(list[spot]); paint(); addUp(); },
    Delete: () => { clearTimeout(pause); app.deleteSelected(); }, Backspace: () => { clearTimeout(pause); app.deleteSelected(); },
    a: () => { pick(() => app.selectMany(list.map(m => m.id))); paint(); addUp(); },
  };
  grid.addEventListener('keydown', e => {
    if (e.key === 'Tab') return e.stopPropagation();            // on to the next part of the window, not to the next markup
    if (e.target !== grid) return headKeys(e);
    const all = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a', name = all ? 'a' : e.key;
    if (!KEYS[name] || (name === 'a' && !all) || (e.altKey && !/^Arrow(Up|Down)$/.test(name)) || (e.shiftKey && name === 'Delete')) return;
    e.preventDefault(); e.stopPropagation();
    fresh();
    if (list.length) KEYS[name](e);
  });
  function headKeys(e) {
    const all = [...head.querySelectorAll('button')], i = all.indexOf(e.target), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (e.key === 'ArrowDown') grid.focus({ preventScroll: true }); else if (to !== undefined) {
      const b = all[clamp(to, 0, all.length - 1)];
      for (const x of all) x.tabIndex = x === b ? 0 : -1;
      b.focus();
    } else if (e.key !== 'ArrowUp') return;
    e.preventDefault(); e.stopPropagation();
  }
  field.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'Enter' && !(e.key === 'Escape' && !field.value)) return;
    e.preventDefault(); e.stopPropagation();
    grid.focus({ preventScroll: true });
    if (e.key === 'ArrowDown' && list.length) { at = null; spot = 0; move(0, {}); }
  });
  // Esc lets go of what is picked first (keys.js), then of the table: the keys are the drawing's again.
  app.keys.onEsc(70, () => { if (!el.contains(document.activeElement)) return false; document.activeElement.blur(); return true; });

  // ---- Excel and the report -----------------------------------------------------------------
  function excel(by) {
    fresh();
    if (list.length === total) return app.report.build('xlsx');
    const ids = new Set(list.map(m => m.id));
    app.menu.open([{ title: `The ${ids.size} listed`, off: !ids.size, onclick: () => app.report.build('xlsx', { keep: m => ids.has(m.id) }) }, { title: `All ${total} markups`, onclick: () => app.report.build('xlsx') }], by);
  }
  const siteReport = by => app.menu.open([{ title: 'Word', icon: 'doc', onclick: () => app.report.build('docx') }, { title: 'PDF', icon: 'doc', onclick: () => app.report.build('pdf') }, '-', { title: 'Report details', icon: 'edit', onclick: () => app.report.details() }], by);

  // ---- its height, open and closed --------------------------------------------------------------
  const tall = () => el.getBoundingClientRect().height, { stage } = app.el;
  const least = () => Math.max(size.bar, bar.offsetHeight) + size.head + 2 * size.row, most = () => Math.max(least(), Math.floor(stage.clientHeight + tall() - DRAWING));
  /** As high as it was made, as far as the drawing leaves room for it. */
  function setHeight() {
    if (el.hidden) return;
    const now = clamp(pref().height || Math.max(size.bar, bar.offsetHeight) + size.head + size.rows * size.row + size.foot, least(), most());
    el.style.height = `${now}px`;
    for (const [k, v] of [['valuemin', least()], ['valuemax', most()], ['valuenow', now]]) edge.setAttribute(`aria-${k}`, String(Math.round(v)));
  }
  const makeHigh = v => { pref().height = Math.round(clamp(v, least(), most())); setHeight(); paint(); };
  let held = null;
  // With the mouse at its edge; a finger has the whole of the bar where there is no button.
  const grab = e => {
    if (e.button || (e.currentTarget === bar && (e.pointerType === 'mouse' || e.target.closest('button, label')))) return;
    e.preventDefault(); e.stopPropagation();
    held = { y: e.clientY, h: tall(), on: e.currentTarget };
    el.classList.add('held');
    try { held.on.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
  };
  for (const e of [edge, bar]) {
    e.addEventListener('pointerdown', grab);
    e.addEventListener('pointermove', ev => { if (held) makeHigh(held.h + held.y - ev.clientY); });
    for (const t of ['pointerup', 'pointercancel']) e.addEventListener(t, () => { if (!held) return; held = null; el.classList.remove('held'); app.savePrefs(); });
  }
  edge.addEventListener('dblclick', () => { pref().height = null; setHeight(); paint(); app.savePrefs(); });
  edge.addEventListener('keydown', e => {
    const by = { ArrowUp: size.row, ArrowDown: -size.row }[e.key];
    if (by) { e.preventDefault(); e.stopPropagation(); makeHigh(tall() + by); app.savePrefs(); }
  });

  function settle() {
    const on = !!(app.doc && pref().open && !app.look.phone), other = el.hidden === on;
    if (!on && el.contains(document.activeElement)) document.activeElement.blur();
    el.hidden = !on;
    if (on) { setHeight(); draw(); }
    if (other) app.emit('table');
  }
  function toggle(on = el.hidden) {
    if (app.look.phone) return app.report.open();
    if (!app.doc) return;
    // Opened with a key: the next key is for the table. With the mouse it stays the drawing's.
    const e = window.event, byKey = !!e && (e.type === 'keydown' || (e.type === 'click' && !e.detail && !!document.activeElement && document.activeElement.matches('button:focus-visible')));
    pref().open = !!on;
    app.savePrefs();
    settle();
    if (on && byKey) grid.focus({ preventScroll: true });
  }

  // ---- when what it shows has changed ----------------------------------------------------------------
  const outdated = () => { stale = true; known = new Map(); talks = new Map(); hay = new Map(); later(); };
  for (const what of ['change', 'drafts', 'me']) app.on(what, outdated);
  app.on('page', () => { if (see.sheet) { stale = true; if (!el.hidden) grid.scrollTop = 0; } later(); });
  let docId = null;
  app.on('doc', () => {
    // Another drawing: what was looked for in the last one says nothing here. (The same one comes again when its pages change.)
    if (app.doc.id !== docId) { docId = app.doc.id; Object.assign(see, ALL); field.value = ''; at = from = null; spot = 0; grid.scrollTop = 0; }
    clearTimeout(pause);
    outdated();
    settle();
  });
  app.on('close', () => { docId = null; clearTimeout(pause); settle(); });
  app.on('state', () => {
    if (ours || el.hidden || !app.doc) return;
    const now = nameSheets();
    turn++;                               // the name in Settings, the name of a layer or a sheet: whatever it was, those in view are written again
    if (now !== names) { names = now; hay = new Map(); if (see.words.length) stale = true; }
    if (stale) return later();
    follow(); paint(); addUp();
  });
  app.on('look', () => { if (app.look.phone) return settle(); build(); stale = true; settle(); });
  new ResizeObserver(() => { if (el.hidden) return; setHeight(); paint(); addUp(); }).observe(document.getElementById('app'));
  new ResizeObserver(() => { if (el.hidden || stale || !app.doc) return; settleCols(); fresh(); paint(); addUp(); }).observe(grid);

  if (!app.look.phone) build();
  app.table = { toggle, get open() { return !el.hidden; } };
}
