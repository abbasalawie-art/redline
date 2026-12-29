// Defects by trade on the screen: the trade and the date of a pin, the panel with all of them, which of them the drawing shows, and what was handed
// over to whom. The rules are in trades.js, the lists in trade-lists.js, the box that sends them in send-lists.js.
//   app.defects.forNew()                               what the next pin gets: { trade, due }, without those it has not
//   app.defects.change(pins, { trade, due, status })   one step of Undo, however many pins
//   app.defects.fields(m, { before, after, isNew })    trade and date in the box of a pin
//   app.defects.choices(key, value, pick, live)        the chips of a trade or a date, for a list that drops down
//   app.defects.show({ trade, show, since })           which pins to see; null: all
//   app.defects.lists(trades)                          the box that makes the lists; without names for all of them
//   app.defects.saved(trade, list)                     a list is in a file, and nobody says it was sent: { at, pins: [[id, number], ...] }
//   app.defects.handedOver(trade, list)                it was; without `list` the one that was saved. Only this moves the day the next list counts from
//   app.defects.notSent(trade)                         and takes that back
import { icon } from './icons.js';
import { PIN_STATUS, statusOf, pinColour } from './shapes.js';
import { DUE_DAYS, SHOW, NO_TRADE, cleanTrade, sameTrade, tradeKey, ofTrade, tradeOf, dueOf, isTodo, daysLate, dueFrom, dueRule, setPinStatus, visitDays, lastVisit, passes, tally, tradesFor, walkOrder } from './trades.js';
import { today, isDay, addDays, dayText } from './days.js';
import { count, unlessPressed, walk } from './panel-parts.js';
import { initSendLists } from './send-lists.js';

const MANY = 200;                       // rows shown at first
const ALL = { trade: null, show: 'all' };
const firstLine = s => String(s || '').trim().split('\n')[0];
const lateWords = n => `${count(n, 'day')} late`;

export function initDefects(app) {
  const { h } = app.ui, pop = document.getElementById('pop');
  const kept = () => app.prefs.tools.pin;                 // { trade, due: { days } | { on } | null }: what the next pin gets
  const pins = () => app.markups.filter(m => m.type === 'pin').sort(walkOrder);
  const trades = () => tradesFor(app.prefs.trades, app.markups);

  // ---- what the next pin gets -----------------------------------------------------------------
  function forNew() { const due = dueFrom(kept().due), trade = cleanTrade(kept().trade); return { ...(trade && { trade }), ...(due && { due }) }; }
  /** Chosen on a pin that was just put down: the next ones are the same. In the bar with no pin picked it is main.js that keeps it. */
  function remember(key, value, days = 0) {
    if (key === 'trade') kept().trade = value; else kept().due = dueRule(value, days);
    app.savePrefs();
  }
  /** A trade that was typed: it stays in the list for the next time, spelled as it is there already if it is. */
  function addTrade(text) {
    const t = cleanTrade(app.font.clean(text)), all = trades(), known = all.find(x => sameTrade(x, t));
    if (!t || known) return known || '';
    app.prefs.trades = [...tradesFor(app.prefs.trades), t];
    app.savePrefs();
    return t;
  }

  /** What a value is called; where it stands by itself ("4 pins: no date") in small letters. */
  const says = (key, value) => (key === 'trade' ? value || 'no trade' : key === 'due' ? dayText(value) || 'no date' : PIN_STATUS[value].label.toLowerCase());
  function change(list, what) {
    const is = { trade: tradeOf, due: dueOf, status: statusOf }, keys = Object.keys(is).filter(k => what[k] !== undefined);
    const now = list.map(m => app.getMarkup(m.id)).filter(m => m && m.type === 'pin');
    if (now.some(m => keys.some(k => is[k](m) !== (what[k] || '')))) {
      app.pushUndo();
      for (const m of now) {
        if (what.trade !== undefined) { if (what.trade) m.trade = what.trade; else delete m.trade; }
        if (what.due !== undefined) { if (isDay(what.due)) m.due = what.due; else delete m.due; }
        if (what.status && what.status !== statusOf(m)) setPinStatus(m, what.status);
      }
      app.changed();
    }
    if (now.length > 1) app.ui.toast(`${now.length} pins: ${keys.map(k => says(k, what[k])).join(', ')}`);
  }

  // ---- the chips --------------------------------------------------------------------------------
  const chip = (on, name, onclick) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(on), onclick }, name);
  /**
   * The chips of a trade or a date. `value` null: several pins that differ. `pick(value, days)`: `days` is how many ahead, where a chip said so; the
   * chip that is on gives ''. `live(value)`: a day the calendar stands on while it is still open.
   */
  function choices(key, value, pick, live = null) {
    const row = h('div', { class: 'chips', role: 'group', 'aria-label': key === 'trade' ? 'Trade' : 'Due' });
    if (key === 'trade') {
      const on = t => value !== null && sameTrade(value, t), other = chip(false, 'Other', () => {
        const box = h('input', { type: 'text', class: 'chip-in', maxlength: 40, placeholder: 'Name of the trade', 'aria-label': 'Name of the trade', autocomplete: 'off' });
        const use = () => { const t = addTrade(box.value); if (t) pick(t); else box.focus(); };
        box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); use(); } });
        other.replaceWith(h('span', { class: 'chip-form' }, box, h('button', { class: 'btn slim', type: 'button', onclick: use }, 'Add')));
        box.focus();
      });
      row.append(...trades().map(t => chip(on(t), t, () => pick(on(t) ? NO_TRADE : t))), other);
      return row;
    }
    const day = today(), near = DUE_DAYS.find(n => addDays(day, n) === value), far = !!value && !near, words = v => dayText(v, { week: true, year: false });
    row.append(chip(value === '', 'No date', () => pick('')), ...DUE_DAYS.map(n => chip(n === near, `${n} days`, () => (n === near ? pick('') : pick(addDays(day, n), n)))));
    // The calendar of the device itself: it knows how one picks a day there. The field lies over the chip and cannot be seen, so that a finger
    // lands on the field: that opens the calendar on every iPad. A mouse needs to be told.
    const cal = h('input', { type: 'date', 'data-key': 'day', min: day, value: value || '', 'aria-label': far ? `Due ${dayText(value)}. Pick a date` : 'Pick a date' }), said = h('span', { class: 'chip', 'aria-hidden': 'true', 'aria-pressed': String(far) }, far ? words(value) : 'Pick a date');
    const look = () => { if (app.look.pc) try { cal.showPicker(); } catch { /* it opens by itself, or the day is typed */ } };
    cal.addEventListener('click', look);
    // On the iPad the calendar stays open while one looks for the day, and may say "changed" more than once: only when it is put away has the day
    // been chosen. `live` has each one meanwhile, for a box that is closed with the calendar still open. Opened on a pin without a date it says today at
    // once, and its Reset says no day at all: that takes the date away again, and so does Clear in the calendar of the PC.
    // Typed with the keys it says "changed" at every figure as well, and half a year is one: 2027 begins as 0002. There the day is chosen with Enter or
    // when the field is left; of two figures for the year it is this century, and a year that is none is not taken.
    let typed = false, last = value;          // `last`: what was picked here already. The field goes with that, which is leaving it as well
    const inFull = v => (/^00\d\d-/.test(v) ? `20${v.slice(2)}` : v), reset = v => !v && !typed, taken = v => (isDay(v) || reset(v)) && v !== (last || '') && !(typed && v < '2000');
    const use = () => {
      const v = inFull(cal.value), good = taken(v), byHand = typed;
      typed = false;
      if (good) { last = v; pick(v); } else if (byHand) { cal.value = value || ''; said.textContent = far ? words(value) : 'Pick a date'; }
    };
    cal.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (typed) use(); else look(); } else if (/^(\d|Backspace|Delete)$/.test(e.key) || (/^Arrow(Up|Down)$/.test(e.key) && !e.altKey)) typed = true; });
    cal.addEventListener('change', () => { if (!isDay(cal.value) && !reset(cal.value)) return; if (app.look.pc && !typed) return pick(cal.value); const v = inFull(cal.value); if (typed && !taken(v)) return; said.textContent = v ? words(v) : 'Pick a date'; if (live && !typed) live(v); });
    cal.addEventListener('blur', e => {
      if (app.look.pc && !typed) return;
      const to = e.relatedTarget, v = inFull(cal.value);
      // To a chip beside it: that one has the cursor first, or it would be gone. Pressed, it is the answer itself.
      if (row.contains(to)) { if (!to.matches(':active')) setTimeout(use); return; }
      // Something else in the box is being pressed: it is not drawn anew under the press. The day is kept at once, and shown when the press is over (not
      // "pointerup": a finger has been lifted already when the mouse it stands for comes down), or a moment later where no such word comes.
      if (!live || !cal.isConnected || !taken(v) || !document.documentElement.matches(':active')) return use();
      const shown = () => setTimeout(() => { if (cal.isConnected) use(); });
      live(v); addEventListener('mouseup', shown, { once: true, capture: true }); setTimeout(shown, 1000);
    });
    row.append(h('span', { class: 'chip-date' }, cal, said));
    return row;
  }

  /** Trade and date in the box of a pin. `before()` keeps what has been typed so far, `after()` hears of a change; what is chosen on a new pin is for those after it too. */
  function fields(m, { before = () => {}, after = () => {}, isNew = false } = {}) {
    const box = h('div', { class: 'pin-fields' }), now = () => app.getMarkup(m.id) || m;
    const keep = (key, value, days) => { before(); if (isNew) remember(key, value, days); change([m], { [key]: value }); after(); };          // the bar, which shows what the next pin gets, is drawn anew with the change
    const set = key => (value, days) => { keep(key, value, days); app.ui.redraw(box, paint); };
    function paint() {
      const p = now(), due = dueOf(p), late = daysLate(p);
      box.replaceChildren(choices('trade', tradeOf(p), set('trade')),
        h('p', { class: 'pin-field' }, h('b', {}, 'Due'), h('span', { class: late ? 'late' : 'muted' }, due ? `${dayText(due, { week: true })}${late ? `, ${lateWords(late)}` : ''}` : 'No date')), choices('due', due, set('due'), v => keep('due', v)));
    }
    paint();
    return box;
  }

  // ---- which pins to see ---------------------------------------------------------------------------
  // What is asked for: { trade: null (all) | name | '' (those without), show: a key of SHOW }. Not kept: a drawing opens with all its pins.
  let want = ALL, since = '', sinceSet = false, away = () => false, mine = false;
  const filtered = () => want.trade !== null || want.show !== 'all', asked = m => passes(m, { ...want, since });
  const nameOf = key => `${SHOW[key].name}${SHOW[key].since ? ` ${dayText(since, { year: false })}` : ''}`;
  const askedFor = () => [want.trade === '' ? 'No trade' : want.trade, want.show !== 'all' && nameOf(want.show)].filter(Boolean).map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t)).join(', ');
  /** Tell the drawing, and the chip on it. Another number is not another choice. It lets go of a picked pin that fades, which may bring us here once more before it is through. */
  function tellDrawing() {
    const outer = mine;
    mine = true;
    app.setAway(filtered() ? away : null, filtered() ? `${askedFor()}: ${pins().filter(asked).length} of ${pins().length}` : '');
    mine = outer;
  }
  /**
   * Which are left out is settled when one chooses. A pin that is fixed while "To do" is on stays where it is until one chooses again, or it would
   * slip away under the finger.
   */
  function show(what) {
    want = { ...ALL, ...what };
    if (want.since) { since = want.since; sinceSet = true; }
    const left = new Set(pins().filter(m => !asked(m)).map(m => m.id));
    away = m => left.has(m.id) && !asked(m);
    if (ticking) ticking = new Set([...ticking].filter(id => !left.has(id)));
    tellDrawing(); paint();
  }
  const all = () => { want = ALL; away = () => false; };
  // The cross of the chip, or somebody who goes to a faded pin.
  app.on('pins', () => { if (!mine && filtered()) { all(); paint(); } });

  // ---- the panel --------------------------------------------------------------------------------------
  const body = h('div', { class: 'defects' });
  let ticking = null, limit = MANY, opening = false;                       // the ids ticked, or null when not ticking
  function open() {
    if (!app.doc) return;
    opening = true;
    app.ui.openSheet('Defects', body, { panel: 'defects', onClose: () => { if (!opening) ticking = null; } });
    opening = false;
    draw();
  }
  const paint = () => { if (app.doc && body.isConnected && app.ui.panel === 'defects') unlessPressed([body, pop], draw); };
  body.addEventListener('keydown', e => walk(e, [...body.querySelectorAll('.df-row')]));

  /** The trades to choose from, with how many of each are to do. */
  function tradeMenu(at) {
    const list = pins(), row = (t, title) => ({ title, n: `${list.filter(m => isTodo(m) && (t === null || sameTrade(tradeOf(m), t))).length} to do`, checked: () => want.trade === t, onclick: () => show({ ...want, trade: t }) });
    const used = trades().filter(t => list.some(m => sameTrade(tradeOf(m), t)));
    app.menu.open([row(null, 'All trades'), '-', ...used.map(t => row(t, t)), list.some(m => !tradeOf(m)) ? row(NO_TRADE, 'No trade') : null], at);
  }
  const visitMenu = at => app.menu.open(visitDays(pins()).filter(d => d < today()).slice(0, 12).map(d => ({ title: dayText(d, { week: true }), checked: () => d === since, onclick: () => show({ ...want, since: d }) })), at);
  const NAMES = { all: 'All', closed: 'Fixed', fresh: 'New' };

  function draw() { app.ui.redraw(body, fill, [app.doc]); }
  function fill() {
    const list = pins(), touch = app.look.pc ? 'click' : 'tap';
    if (!list.length) return body.replaceChildren(h('p', { class: 'muted' }, `No pins on this drawing yet. Take the Pin tool and ${touch} where the defect is. Each pin on the drawing is one defect.`));
    const n = tally(list.filter(m => want.trade === null || sameTrade(tradeOf(m), want.trade)), { since }), seen = list.filter(m => !away(m));
    const filter = key => h('button', { class: 'pick', 'aria-pressed': String(want.show === key), 'data-key': `show-${key}`, 'data-show': key, onclick: () => show({ ...want, show: want.show === key ? 'all' : key }) },
      h('b', { class: key === 'late' && n.late ? 'late' : '' }, String(n[key])), h('span', {}, NAMES[key] || nameOf(key)));
    const drop = (name, words, onclick, cls) => { const b = h('button', { class: cls, 'data-key': name, 'aria-haspopup': 'menu', 'aria-label': `${name}: ${words}`, onclick: () => onclick(b), html: `<span></span>${icon('caret', 14)}` }); b.firstChild.textContent = words; return b; };
    // The panels at the side have no room for more than "Since".
    const sinceDrop = () => { const b = drop('Since', dayText(since, { year: false }), visitMenu, 'df-since'); b.firstChild.append(b.lastChild); b.prepend(app.look.phone ? 'Since your visit on' : 'Since'); b.setAttribute('aria-label', `Since your visit on ${dayText(since)}`); return b; };
    body.replaceChildren(
      h('div', { class: 'df-top' }, drop('Trade', want.trade === null ? 'All trades' : want.trade || 'No trade', tradeMenu, 'btn slim drop'), h('span', { class: 'spacer' }),
        h('button', { class: 'btn slim', 'data-key': 'ticking', 'aria-pressed': String(!!ticking), onclick: () => { ticking = ticking ? null : new Set(); paint(); } }, ticking ? 'Done' : 'Tick several')),
      h('div', { class: 'picks', role: 'group', 'aria-label': 'Which pins' }, ['all', 'todo', 'late', 'fixed'].map(filter)),
      ...(since ? [h('div', { class: 'picks since', role: 'group', 'aria-label': `Since your visit on ${dayText(since)}` }, sinceDrop(), ['closed', 'fresh', 'was'].map(filter))] : []),
      ...(n.rejected || want.show === 'rejected' ? [h('div', { class: 'picks one' }, filter('rejected'))] : []),
      seen.length ? h('div', { class: 'df-rows' }, seen.slice(0, limit).map(row)) : h('p', { class: 'muted df-none' }, 'No pins match.'),
      ...(seen.length > limit ? [h('button', { class: 'btn df-all', onclick: () => { limit = Infinity; paint(); } }, `Show all ${seen.length}`)] : []),
      ticking ? tickBar(seen) : foot(list));
  }
  /** What goes to whom is seen before anything is made. */
  function foot(list) {
    const todo = list.filter(isTodo), none = todo.filter(m => !tradeOf(m)).length;
    const each = [...trades().map(t => [t, todo.filter(m => sameTrade(tradeOf(m), t)).length]).filter(x => x[1]).map(x => x.join(' ')), ...(none ? [`no trade ${none}`] : [])].join(', ');
    return h('div', { class: 'df-foot' }, h('p', { class: 'df-each' }, each ? `To do: ${each}` : 'Nothing to do.'),
      h('button', { class: 'btn primary', 'data-key': 'lists', html: `${icon('share', 20)}<span>Lists for the trades</span>`, onclick: () => send.open(want.trade ? [want.trade] : null) }));
  }

  function dueWords(m) {
    const late = daysLate(m), due = dueOf(m);
    if (!due || !isTodo(m)) return null;
    return late ? h('span', { class: 'late' }, lateWords(late)) : h('span', { class: 'when' }, due === today() ? 'due today' : `due ${dayText(due, { year: false }).replace(due < addDays(today(), 300) ? / \d{4}$/ : '', '')}`);          // the row is short, and which year is plain
  }
  function row(m) {
    const st = statusOf(m), fixed = st === 'fixed', on = !!ticking && ticking.has(m.id), note = firstLine(m.note), trade = tradeOf(m) || 'No trade', due = dueWords(m);
    const go = () => {
      if (ticking) { if (on) ticking.delete(m.id); else ticking.add(m.id); return paint(); }
      app.ui.closeSheet({ soft: true });
      app.reveal(m);
    };
    const main = h('button', { class: 'df-row', 'data-key': `row-${m.id}`, 'data-pin': m.id, 'aria-pressed': ticking ? String(on) : null, 'aria-label': [`Pin ${m.n}`, note || 'No note', app.sheets.nameOf(m.page), trade, due && due.textContent, PIN_STATUS[st].label].filter(Boolean).join(', '), onclick: go },
      ticking ? h('span', { class: `tick${on ? ' on' : ''}`, html: on ? icon('check', 16) : '' }) : null,
      h('span', { class: `df-n ${st}`, style: `--c:${pinColour(m)}` }, String(m.n)),
      h('span', { class: 'df-words' }, h('span', { class: 'df-note' }, note || h('i', {}, 'No note')),
        h('span', { class: 'df-sub' }, h('span', { class: 'where' }, app.sheets.named ? app.sheets.short(m.page) : `p ${m.page + 1}`), h('span', { class: 'whose' }, trade), due)));
    const fix = ticking ? null : h('button', { class: 'df-fix', 'data-key': `fix-${m.id}`, 'aria-pressed': String(fixed), 'aria-label': `Pin ${m.n} is fixed`, title: app.look.pc ? (fixed ? 'Open it again' : 'Mark as fixed') : null, html: icon('check', 20), onclick: () => change([m], { status: fixed ? 'open' : 'fixed' }) });
    return h('div', { class: `df-line${fixed ? ' done' : ''}` }, main, fix);
  }

  /** The bar for what was ticked: one change for all of them. */
  function tickBar(seen) {
    for (const id of ticking) if (!app.getMarkup(id)) ticking.delete(id);
    const whole = seen.length > 0 && seen.every(m => ticking.has(m.id)), ms = () => [...ticking].map(id => app.getMarkup(id)).filter(Boolean), is = { trade: tradeOf, due: dueOf };
    const drop = (name, key) => {
      const b = h('button', { class: 'btn slim', 'data-key': `tick-${key}`, 'aria-haspopup': 'true', disabled: !ticking.size, onclick: () => {
        const vals = new Set(ms().map(is[key]));
        app.ui.openPop(b, h('div', { class: 'pop-chips' }, choices(key, vals.size === 1 ? [...vals][0] : null, v => { app.ui.closePop(); change(ms(), { [key]: v }); })));
      } }, name);
      return b;
    };
    const status = h('button', { class: 'btn slim', 'data-key': 'tick-status', 'aria-haspopup': 'menu', disabled: !ticking.size, onclick: () => app.menu.open(Object.entries(PIN_STATUS).map(([id, s]) => ({ title: s.label, onclick: () => change(ms(), { status: id }) })), status) }, 'Status');
    return h('div', { class: 'df-foot ticks' },
      h('div', { class: 'df-say' }, h('b', {}, `${ticking.size} ticked`), h('button', { class: 'link', 'data-key': 'tick-all', onclick: () => { ticking = new Set(whole ? [] : seen.map(m => m.id)); paint(); } }, whole ? 'None' : `All ${seen.length}`)),
      h('div', { class: 'row tight' }, drop('Trade', 'trade'), drop('Due', 'due'), status));
  }

  // ---- what was handed over ----------------------------------------------------------------------------------
  // Kept with the drawing, trade by trade: `saved` the list that was last put into a file, `last` the one that was last handed over, `before` the one
  // before that, for "Mark as not sent". `before` the same as `last`: that was taken back already.
  const entry = trade => { const t = app.doc.trades ||= {}, k = tradeKey(t, trade); return ofTrade(t, k) || (t[k] = {}); }, there = trade => ofTrade(app.doc && app.doc.trades, trade) || {}, told = () => { app.saveSoon(); app.emit('lists'); };
  const saved = (trade, { at, pins: on }) => { entry(trade).saved = { at, pins: on }; told(); };
  function handedOver(trade, list = there(trade).saved) {
    if (!list) return false;
    const e = entry(trade), { last } = e;
    if (last && last.at === list.at) return true;
    if (last) e.before = last; else delete e.before;
    e.last = { at: list.at, pins: list.pins };
    told();
    return true;
  }
  function notSent(trade) {
    const e = entry(trade);
    if (!taken(e)) return;
    if (e.before) e.last = e.before; else delete e.last;
    if (!Object.keys(e).length) delete app.doc.trades[tradeKey(app.doc.trades, trade)];
    told();
  }
  const taken = e => !!e.last && !(e.before && e.before.at === e.last.at);
  /** How things stand with the last list of a trade: { last, sent: may "Mark as not sent" be said, saved: it was put into a file since, and nobody says it was sent }. */
  const handed = trade => { const e = there(trade), last = e.last || null; return { last, sent: taken(e), saved: e.saved && !(last && last.at >= e.saved.at) ? e.saved : null }; };

  // ---- wiring ----------------------------------------------------------------------------------------------
  function visit() { if (!sinceSet || !visitDays(pins()).includes(since)) { since = lastVisit(pins()); sinceSet = false; } }
  app.defects = { ready: true, forNew, change, choices, fields, show, open, saved, handedOver, notSent, handed, lists: names => send.open(Array.isArray(names) ? names : null), get want() { return { ...want, since }; } };
  const send = initSendLists(app, { trades, pins });
  app.ui.registerPanel('defects', { title: 'Defects', icon: 'defects', there: () => app.defects.ready, open: () => app.defects.open() });
  app.on('doc', () => { all(); ticking = null; limit = MANY; sinceSet = false; visit(); });
  app.on('close', () => { all(); ticking = null; });
  app.on('state', () => { if (!app.doc) return; visit(); if (filtered()) tellDrawing(); paint(); });
  app.on('look', paint);
  // Put away with the panel on it and taken out again the next morning: what is overdue is counted from that day.
  let counted = today();
  document.addEventListener('visibilitychange', () => { if (document.hidden || counted === today()) return; counted = today(); if (app.doc) { visit(); paint(); } });
}
