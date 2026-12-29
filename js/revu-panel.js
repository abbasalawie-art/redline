// What can be done with a markup that came with the file, beyond what its tool offers: see who made it, give it a review
// status, put it back the way it was, and the way to what was said about it (replies.js). The status is Revu's own (its Review
// model), so it is there for everyone who opens the PDF in Revu. Markups made here take a status too; pins have one of their own.
//
// Names, notes and states come out of the PDF: they only ever go into text nodes.
import { icon } from './icons.js';
import { TOOL_NAME } from './tooldefs.js';
import { PIN_STATUS, statusOf as pinStatus } from './shapes.js';
import { setPinStatus } from './trades.js';
import { talkOf } from './talk.js';
import { isoOf } from './foreign.js';
import { dateText, timeText } from './days.js';

const STATES = ['None', 'Accepted', 'Rejected', 'Cancelled', 'Completed'];
const SIGN = new Map([['Accepted', 'check'], ['Completed', 'check'], ['Rejected', 'close'], ['Cancelled', 'none']]);
const PIN_SIGN = { open: 'open', fixed: 'check', rejected: 'close' };
const draw = d => `<svg class="ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const BUBBLE = draw('M4 5h16v11h-9l-5 4v-4H4zM8 9h8M8 12h5'), RING = draw('M20.500 12a8.500 8.500 0 1 1-17 0 8.500 8.500 0 0 1 17 0zM8.500 12.300l2.500 2.500 4.700-5.300');

const clone = o => JSON.parse(JSON.stringify(o));
const words = (v, most) => { const s = typeof v === 'string' ? v.trim() : ''; return s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** "14 Oct 2026", with the time if asked for; nothing if it is not a date. */
const when = (at, time = false) => (time ? timeText(at) : dateText(at));

export function initRevuPanel(app) {
  const { h } = app.ui, pop = document.getElementById('pop');

  // ---- what is known about a markup ---------------------------------------------

  const entryOf = m => app.revu.entryOf(m);
  /** Made by somebody else. (One of ours has an entry too once somebody has replied to it in Revu.) */
  const isTheirs = m => { const e = entryOf(m); return !!e && !e.own; };
  const kindOf = m => words(m.subj, 40) || (m.type === 'arrow' && m.head === 'none' ? 'Line' : m.type === 'stamp' ? words(m.name, 40) || 'Symbol' : TOOL_NAME[m.type] || 'Markup');
  /** What to call it. For a count that is what was counted and how many: there is nowhere else in the bar for the number. */
  const nameOf = m => (m.type === 'count' && Array.isArray(m.pts) ? `${words(m.label, 40) || kindOf(m)}: ${m.pts.length}` : kindOf(m));
  const byOf = m => words(m.by, 40);
  const stateOf = m => { const s = m.review ? words(m.review.state, 24) : ''; return s === 'None' ? '' : s; };
  const takesStatus = m => m.type !== 'pin';
  const isReply = n => !n.state && !!words(n.text, 9);
  /** The replies and statuses on a markup, oldest first; a status given here since is the last of them. */
  const notesOf = m => talkOf(m, entryOf(m), app.me);
  /** More than the panel over the Status button already says. */
  const worthReading = m => { const l = entryOf(m) || m.talk ? notesOf(m) : []; return l.length > 1 || l.some(isReply); };
  /** Can something be said about it? About everything but a legend. */
  const answerable = m => app.replies.ready && m.type !== 'legend';
  const canPutBack = m => { const e = entryOf(m); return isTheirs(m) && !!e.was && typeof e.was === 'object' && !app.revu.isGhost(m); };

  // ---- doing things -----------------------------------------------------------------

  /** Give these markups a status ('None' takes it off). One undo step. */
  function setStatus(ms, state) {
    if (app.editing) app.commitEdit();                 // closed later, the editor would take this step for its own
    const list = ms.filter(m => app.getMarkup(m.id) && takesStatus(m) && (state === 'None' ? m.review : stateOf(m) !== state));
    if (!list.length) return;
    app.pushUndo();
    const at = new Date().toISOString();
    for (const m of list) { if (state === 'None') delete m.review; else m.review = { state, by: app.me.name, at }; }
    app.changed();
  }

  // One door to both kinds of status, for menus, the table and the panel of properties: app.statusFor and app.setStatus.
  const listOf = what => (Array.isArray(what) ? what : [what]).filter(m => m && app.getMarkup(m.id));
  /**
   * The status of a markup, or of several, and what it can be set to. A pin is open, fixed or rejected; everything else has
   * Revu's own states. With both kinds picked the choices are those of the others, and pins keep what they have. `now` is
   * null where they differ.
   */
  function statusFor(what) {
    const ms = listOf(what), others = ms.filter(takesStatus);
    const pins = !others.length && ms.length > 0;
    const has = new Set(pins ? ms.map(pinStatus) : others.map(m => stateOf(m) || 'None'));
    return {
      now: has.size === 1 ? [...has][0] : null,
      choices: pins ? Object.entries(PIN_STATUS).map(([id, st]) => ({ id, name: st.label, sign: PIN_SIGN[id] })) : STATES.map(s => ({ id: s, name: s, sign: SIGN.get(s) || null })),
    };
  }
  /** Set it. One undo step. */
  function giveStatus(what, id) {
    const ms = listOf(what).map(m => app.getMarkup(m.id)), others = ms.filter(takesStatus);
    if (others.length) { if (STATES.includes(id)) setStatus(others, id); return; }
    const list = PIN_STATUS[id] ? ms.filter(m => pinStatus(m) !== id) : [];
    if (!list.length) return;
    if (app.editing) app.commitEdit();
    app.pushUndo();
    for (const m of list) setPinStatus(m, id);
    app.changed();
  }

  /** Make these the way they were in the file again. One undo step. Their status, what was said about them, group and picture are not part of that. */
  function putBack(ms) {
    if (app.editing) app.commitEdit();                 // closed later, the editor would write what was typed over it again
    const list = ms.filter(canPutBack);
    if (!list.length) return;
    app.pushUndo();
    for (const m of list) {
      const e = entryOf(m), keep = { id: m.id, page: Number.isInteger(e.page) ? e.page : m.page, review: m.review, talk: m.talk, group: m.group, pic: m.pic };
      for (const k of Object.keys(m)) delete m[k];
      Object.assign(m, clone(e.was), keep);
      for (const k of ['review', 'talk', 'group', 'pic']) if (m[k] === undefined) delete m[k];
      if (!app.getMarkup(m.id)) app.markups.push(m);   // all its words had just been rubbed out, and it went with them
    }
    app.changed();
    app.ui.toast(list.length === 1 ? 'Put back as it was in the file' : `${list.length} markups put back as they were in the file`);
  }

  /** One reply or status: who, when, what. */
  const noteLine = n => h('div', { class: 'rv-note' },
    h('div', { class: 'rv-who' }, h('b', {}, words(n.by, 80) || 'No name'), h('span', {}, when(n.at, true))),
    n.state ? h('div', { class: 'rv-set' }, stateMark(words(n.state, 60))) : null,
    isReply(n) ? h('div', { class: 'rv-text' }, words(n.text, 4000)) : null);
  /** What was said about it, and a place to answer: the Replies panel. */
  function showReplies(m) { app.ui.closePop(); return app.replies.open(m); }

  // ---- what it looks like ----------------------------------------------------------

  const stateMark = s => h('span', { class: 'rv-state', 'data-state': s.toLowerCase() }, s);
  /** The kind of markup, who made it and when. */
  function about(m) {
    const by = byOf(m) || (isTheirs(m) ? 'No name' : words(app.me.name, 40) || 'Made here'), made = when(isoOf(m.made));
    return h('div', { class: 'rv-about' }, h('b', {}, nameOf(m)), h('span', {}, [by, made].filter(Boolean).join(', ')));
  }
  /** A button for the options bar. Like act() in props.js, but the label may hold words out of the PDF. */
  function button(pic, label, hint, onclick, cls = '') {
    const b = h('button', { class: `prop act rv ${cls}`, 'aria-label': hint, html: pic.startsWith('<') ? pic : icon(pic, 22), onclick });
    b.append(h('span', {}, label));
    return b;
  }
  /** "2 replies", "History" where only statuses were given, else "Reply". */
  const readLabel = m => { const n = entryOf(m) || m.talk ? notesOf(m).filter(isReply).length : 0; return n ? plural(n, 'reply', 'replies') : worthReading(m) ? 'History' : 'Reply'; };

  /** The panel over the Status button. On a narrow screen it also holds the other two buttons, which have no room in the bar there. */
  function statusPanel(anchor, ids) {
    if (!pop.hidden && pop.dataset.key === 'review') return app.ui.closePop();
    pop.dataset.key = 'review';
    const now = () => ids.map(app.getMarkup).filter(Boolean), ms = now(), list = ms.filter(takesStatus), one = ms.length === 1 ? ms[0] : null;
    const states = new Set(list.map(stateOf)), cur = states.size === 1 ? [...states][0] : null;
    const chips = STATES.map(s => h('button', { class: 'chip', 'aria-pressed': String(cur !== null && (cur || 'None') === s), onclick: () => { app.ui.closePop(); setStatus(now(), s); } }, s));
    const set = one && cur ? [words(one.review.by, 40), when(one.review.at)].filter(Boolean).join(', ') : '';
    const more = [];
    if (one && answerable(one)) more.push(h('button', { class: 'btn slim', onclick: () => showReplies(one) }, readLabel(one)));
    if (ms.some(canPutBack)) more.push(h('button', { class: 'btn slim', onclick: () => { app.ui.closePop(); putBack(now()); } }, one ? 'Put it back' : 'Put them back'));
    app.ui.openPop(anchor, h('div', { class: 'rv-panel' },
      one ? about(one) : h('div', { class: 'rv-about' }, h('b', {}, plural(list.length, 'markup', 'markups')), list.length < ms.length ? h('span', {}, 'Pins keep their own status') : null),
      h('div', { class: 'pop-row', role: 'group', 'aria-label': 'Status' }, chips),
      set ? h('div', { class: 'rv-by' }, stateMark(cur), h('span', {}, set)) : null,
      !app.me.name && list.length ? h('div', { class: 'rv-by' }, 'Put your name in Settings so others can see who set it.') : null,
      more.length ? h('div', { class: 'rv-more' }, more) : null));
  }

  /** The buttons for the options bar: for one markup, or for several picked at once. */
  function actions(what) {
    const ms = (Array.isArray(what) ? what : [what]).filter(Boolean), ids = ms.map(m => m.id), out = [];
    const list = ms.filter(takesStatus), one = ms.length === 1 ? ms[0] : null, talks = one && answerable(one);
    // On the phone there is room for one button: it brings up the panel, which has the status as well.
    const read = () => showReplies(app.getMarkup(one.id) || one), says = talks ? readLabel(one) : '';
    if (list.length) {
      const states = new Set(list.map(stateOf)), cur = states.size === 1 ? [...states][0] : '';
      const status = button(SIGN.get(cur) || RING, cur || 'Status', cur ? `Status: ${cur}` : 'Status', () => (app.look.phone && talks ? read() : statusPanel(status, ids)));
      if (cur) status.dataset.state = cur.toLowerCase();
      out.push(status);
    }
    if (talks) {
      const b = button(BUBBLE, says, says === 'Reply' ? says : `${says}. Read and reply`, read, list.length ? 'rv-wide' : '');          // a pin has its status among its fields
      b.dataset.id = 'Reply';                         // it stays in the bar longer than the fields do (props.js)
      out.push(b);
    }
    if (!list.length) return out;
    if (ms.some(canPutBack)) out.push(button('undo', one ? 'Put it back' : 'Put them back', 'Put back as it was in the file', () => putBack(ids.map(app.getMarkup).filter(Boolean)), 'rv-wide'));
    return out;
  }

  /** "Callout · A. Colleague" for a markup somebody else made; '' for one made here. */
  const title = m => (m && (isTheirs(m) || byOf(m)) ? [m.type === 'pin' ? `Pin ${m.n}` : nameOf(m), byOf(m)].filter(Boolean).join(' · ') : '');

  /** Its status, how many replies it has and whether it waits for an answer, for a row in the list; null if there is nothing to tell. */
  function chip(m) {
    const s = stateOf(m), n = entryOf(m) || m.talk ? notesOf(m).filter(isReply).length : 0, turn = app.replies.ready && app.replies.waits(m);
    if (!s && !n && !turn) return null;
    const label = [n ? plural(n, 'reply', 'replies') : '', turn ? 'To answer' : ''].filter(Boolean).join('. ');
    return h('span', { class: 'rv-chip' }, s ? stateMark(s) : null, n || turn ? h('span', { class: turn ? 'rv-count turn' : 'rv-count', role: 'img', 'aria-label': label, title: turn && app.look.pc ? 'To answer' : null, html: BUBBLE }, n ? String(n) : null) : null);
  }

  app.statusFor = statusFor;
  app.setStatus = giveStatus;
  app.revuPanel = { actions, title, chip, setStatus, putBack, canPutBack: ms => [ms].flat().filter(Boolean).some(canPutBack), showReplies, notes: notesOf, note: noteLine };
}
