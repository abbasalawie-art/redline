// The Replies panel (SPEC 5.1): what was said about a markup, by whom and when, with the statuses in between, a place to answer, and the way
// to the next one that waits for an answer. What there is to show is worked out in talk.js; what is written here stands on the markup as
// m.talk until the PDF is written (foreign-write.js).
//
//   app.replies.open(markup?)   the panel, on this markup or on what is picked
//   app.replies.next()          to the next one without an answer, across the sheets
//   app.replies.talk(m), count(m), waits(m), waiting()     everything said, how many replies, is it this person's turn, and all of those
//   app.replies.say(m, text)    a reply, under one's own name; it stands in m.talk when this returns
//   app.replies.reword(id, key, text), mine(id, key)     one's own reply on that markup in other words, true if it is; is it one's own?
//
// Two promises. Typed words are never lost: every letter goes to app.drafts at once, those of a reply that is being changed as well, and the
// box they are typed in is never drawn anew under the hand. Nobody can change the words of somebody else: Change and Delete are only under
// one's own, and are asked for once more before anything is done.
//
// Names and words come out of the PDF: they only ever go into text nodes.
import { icon } from './icons.js';
import { isoOf } from './foreign.js';
import { name16, talkOf, awaits, isMine, isReply, isLate } from './talk.js';
import { notSent } from './drafts.js';
import { timeText } from './days.js';
import { TOOL_NAME } from './tooldefs.js';
import { SUBJECT } from './shapes.js';
import { onceAFrame, unlessPressed } from './panel-parts.js';
import { aboveKeyboard } from './pins.js';

const MOST = 200;             // of one conversation, and of one list
const LONGEST = 20000;        // letters in one reply, as many as are read out of a file (foreign.js)
const cut = (v, most) => { const s = typeof v === 'string' ? v.trim() : ''; return s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s; };
const oneLine = (v, most) => cut(typeof v === 'string' ? v.replace(/\s+/g, ' ') : '', most);
const NS = 'http://www.w3.org/2000/svg';

export function initReplies(app) {
  const { h } = app.ui, entryOf = m => app.revu.entryOf(m), nothing = [];
  /** Everything said about a markup, oldest first (talk.js). Asked for every line of the table: quick where there is nothing. */
  const talk = m => { const e = entryOf(m); return e || m.talk || m.review ? talkOf(m, e, app.me) : nothing; };
  const count = m => talk(m).filter(isReply).length;
  /** Is it this person's turn? What came with the file is somebody's, also where the file gives no name. */
  const waits = m => m.type !== 'legend' && awaits(m, talk(m), { me: app.me, by: m.by || (app.report.fromFile(m) ? 'No name' : ''), says: app.report.wordsOf(m) });
  const waiting = () => app.markups.filter(waits).sort((a, b) => a.page - b.page);

  // ---- in which order they come ----------------------------------------------------------------------------------
  // Sheet by sheet, and on a sheet from the top. Worked out when it is asked for, and again only after something has changed.
  let line = null;                    // the ids of those that wait
  const stale = () => { line = null; };
  const placeOf = m => { const b = app.shapesOf(m).bbox; return [m.page, b.y, b.x]; };
  const before = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  function inLine() {
    if (!line) line = waiting().map(m => [m.id, placeOf(m)]).sort((a, b) => before(a[1], b[1])).map(x => x[0]);
    return line.map(app.getMarkup).filter(Boolean);
  }

  // ---- saying something -------------------------------------------------------------------------------------------
  /** One step of Undo. The markup is taken anew: what the panel has in its hand may be from before the last one. */
  function change(id, fn) {
    if (app.editing) app.commitEdit();                 // closed later, the editor would take this step for its own
    const m = app.getMarkup(id);
    if (!m) return false;
    app.pushUndo();
    const talk = Array.isArray(m.talk) ? m.talk.slice() : [];
    fn(talk);
    if (talk.length) m.talk = talk; else delete m.talk;
    app.changed();
    return true;
  }
  function say(m, text) {
    const words = String(text || '').trim().slice(0, LONGEST);
    if (words && app.me.name) change(m.id, l => l.push({ id: name16(), by: app.me.name, at: new Date().toISOString(), text: words }));
  }
  const mineNow = (id, key) => { const m = app.getMarkup(id), n = m && talk(m).find(x => x.key === key); return n && isMine(n, app.me) && !n.cut ? n : null; };
  /** One's own, in other words. As it was in the file: then there is nothing to change there. True if it says that now. */
  function reword(id, key, text) {
    const n = mineNow(id, key), words = String(text || '').trim().slice(0, LONGEST);
    if (!n || !words) return false;
    if (changing === key) changing = null;               // sent from somewhere else: its box is shut
    if (words === n.text) return true;
    const was = ((entryOf(app.getMarkup(id)) || {}).notes || []).find(x => x.ref === key);
    return change(id, l => {
      const i = l.findIndex(x => (n.here ? x.id : x.ref) === key);
      if (n.here) { const at = new Date().toISOString(); l[i] = { ...l[i], text: words, ...(isLate(l[i].at, at) ? { edited: at } : null) }; return; }
      if (i >= 0) l.splice(i, 1);
      if (!was || was.text !== words) l.push({ ref: key, text: words, at: new Date().toISOString() });
    });
  }
  function takeBack(id, key) {
    const n = mineNow(id, key);
    if (!n) return;
    app.drafts.drop(changeKey(id, key));
    change(id, l => { const i = l.findIndex(x => (n.here ? x.id : x.ref) === key); if (i >= 0) l.splice(i, 1); if (!n.here) l.push({ ref: key, gone: true }); });
    draw();
    if (writes) holds(writes.text);
    app.ui.toast('Reply deleted. Undo brings it back.');
  }

  // ---- what the panel is about ------------------------------------------------------------------------------------
  const root = h('div', { class: 'rp' }), top = h('div', { class: 'rp-top' }), body = h('div', { class: 'rp-body' }), foot = h('div', { class: 'rp-foot' });
  root.append(top, body, foot);
  let on = null, locked = null;       // the markup that was asked for, or the number of one that is locked in Revu
  let shown = '';                     // what stands in the panel now: a markup, a locked one or the overview
  let show = 'open';                  // which list of the overview
  let naming = false, changing = null;      // is the name being typed; the key of the reply whose words are being changed
  const replyKey = id => `reply:${id}`, changeKey = (id, key) => `change:${id}:${key}`;

  const lockedAll = () => (app.doc && Array.isArray(app.doc.lockedTalk) ? app.doc.lockedTalk : nothing), lockedNotes = l => talkOf({}, l, app.me);
  /** What kind it is, in the word for the same kind where it can be picked: Revu's Rectangle is a Box here. */
  const lockedKind = l => TOOL_NAME[Object.keys(SUBJECT).find(k => SUBJECT[k] === l.kind)] || l.kind || 'Markup';
  /** The markup that is picked. Of a group the one that was asked for, else the one something was said about; of several others none. */
  function markup() {
    const ms = app.picked().filter(m => m.type !== 'legend');
    if (ms.length < 2) return ms[0] || null;
    if (!ms[0].group || ms.some(m => m.group !== ms[0].group)) return null;
    return ms.find(m => m.id === on) || ms.find(m => count(m)) || ms.find(m => app.report.wordsOf(m)) || ms[0];
  }

  // ---- its parts ----------------------------------------------------------------------------------------------------
  const stateMark = s => h('span', { class: 'rv-state', 'data-state': s.toLowerCase() }, s);
  const tap = () => (app.look.pc ? 'Click' : 'Tap');
  const pageName = i => (app.sheets.named ? app.sheets.short(i) : `p ${i + 1}`);
  /** As high as the words, but no higher than leaves room for the button under it: with the keyboard on the glass a phone has little. */
  function grow(e) {
    const s = scroller(), act = e.nextElementSibling, most = s && s.clientHeight ? Math.max(76, Math.min(260, s.clientHeight - top.offsetHeight - act.offsetHeight - 30)) : 260;
    e.style.height = '';
    if (e.scrollHeight > e.clientHeight) e.style.height = `${Math.min(most, e.scrollHeight + e.offsetHeight - e.clientHeight)}px`;
  }
  /** The same while somebody types: that button is brought into sight, as far as the box stays there. At no other time does the panel move by itself. */
  function typing(e) {
    grow(e);
    const s = scroller(), act = e.nextElementSibling;
    if (s && e === document.activeElement) s.scrollTop += Math.max(0, Math.min(act.getBoundingClientRect().bottom + 8 - s.getBoundingClientRect().bottom, e.getBoundingClientRect().top - Math.max(s.getBoundingClientRect().top, top.getBoundingClientRect().bottom) - 2));
  }
  /** Ctrl+Enter sends; Enter is a new line, as in every other box for notes. */
  const sends = (e, fn) => e.addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && !ev.isComposing) { ev.preventDefault(); ev.stopPropagation(); fn(); } });
  const area = (id, label, value) => { const e = h('textarea', { class: 'note-in', id, rows: '3', maxlength: String(LONGEST), 'aria-label': label, placeholder: label }); e.value = value; return e; };

  /** How many are left, and the way to the next. */
  function nextBar(n) {
    return h('div', { class: 'rp-next' }, h('span', {}, n ? `${n} to answer` : 'Nothing left to answer'),
      n ? h('button', { type: 'button', class: 'btn slim', id: 'rp-next', title: app.look.pc ? 'Next one to answer   Alt+N' : null, 'aria-label': 'Next one to answer', onclick: next, html: `<span>Next one</span>${icon('right', 20)}` }) : null);
  }

  function noteRow(id, n, list, fixed) {
    const mine = isMine(n, app.me), you = app.me.is(n.by), to = n.to ? list.find(x => x.key === n.to && isReply(x)) : null;
    const box = h('div', { class: 'rv-note', 'data-key': n.key || '', role: 'group', 'aria-label': [cut(n.by, 80) || 'No name', timeText(n.made || n.at)].filter(Boolean).join(', ') },          // of whose reply Change and Delete are
      h('div', { class: 'rv-who' }, h('b', {}, cut(n.by, 80) || 'No name', you ? h('i', {}, ' (you)') : null), h('span', {}, [timeText(n.made || n.at), n.edited ? 'changed' : ''].filter(Boolean).join(', '))),
      to ? h('div', { class: 'rp-to' }, `to ${cut(to.by, 40) || 'No name'}: ${oneLine(to.text, 60)}`) : null,
      n.state ? h('div', { class: 'rv-set' }, stateMark(cut(n.state, 60))) : null);
    if (!mine || fixed || n.cut) { if (isReply(n)) box.append(h('div', { class: 'rv-text' }, cut(n.text, LONGEST))); return box; }
    const key = n.key, kept = app.drafts.get(changeKey(id, key));
    if (changing !== key && !kept) {
      box.append(h('div', { class: 'rv-text' }, cut(n.text, LONGEST)), h('div', { class: 'rp-own' },
        h('button', { type: 'button', class: 'link', 'aria-label': 'Change this reply', onclick: () => { changing = key; draw(); const e = boxOf(root, key); if (e) { e.focus(); e.setSelectionRange(e.value.length, e.value.length); e.closest('.rv-note').scrollIntoView({ block: 'nearest' }); } } }, 'Change'),
        h('button', { type: 'button', class: 'link danger', 'aria-label': 'Delete this reply', onclick: () => takeBack(id, key) }, 'Delete')));
      return box;
    }
    // What was typed here and not saved is kept like a reply that was not sent: another markup or another tab loses none of it.
    const text = area('rp-change', 'Your reply', kept || n.text), over = () => { changing = null; app.drafts.drop(changeKey(id, key)); };
    const done = () => { if (text.value.trim() && reword(id, key, text.value)) over(); draw(); holds(ownRow(key)); }, save = h('button', { type: 'button', class: 'btn primary', onclick: done }, 'Save');
    text.addEventListener('input', () => { changing = key; app.drafts.set(changeKey(id, key), text.value === n.text ? '' : text.value); save.disabled = !text.value.trim(); typing(text); });
    sends(text, done);
    box.append(text, h('div', { class: 'rp-do' }, save, h('button', { type: 'button', class: 'btn', onclick: () => { over(); draw(); holds(ownRow(key)); } }, 'Cancel')));
    queueMicrotask(() => { if (text.isConnected) grow(text); });
    return box;
  }

  /** The button that was pressed is gone: with the keys alone one goes on from here. Not where that would bring up a keyboard on the glass. */
  const holds = e => { if (e && app.look.pc && (document.activeElement === document.body || document.activeElement.disabled)) e.focus({ preventScroll: true }); };
  const ownRow = key => { const n = [...root.querySelectorAll('.rv-note')].find(x => x.dataset.key === key); return n && n.querySelector('.rp-own .link'); };

  /** What it is about, as it stands on the drawing: kind, who, when, its words. */
  const card = (kind, by, made, said, lock) => h('div', { class: 'rv-first' },
    h('div', { class: 'rv-about' }, h('b', {}, lock ? h('i', { class: 'rp-lock', html: icon('lock', 16) }) : null, cut(kind, 60)), h('span', {}, [cut(by, 60), made].filter(Boolean).join(', '))), said ? h('div', { class: 'rv-text' }, said) : null);
  const conversation = (id, notes, fixed) => {
    const some = notes.slice(-MOST);
    return [notes.length > some.length ? h('p', { class: 'muted small' }, `The last ${MOST} of ${notes.length}.`) : null, some.length ? h('div', { class: 'rv-notes' }, some.map(n => noteRow(id, n, notes, fixed))) : null];
  };

  /**
   * The box to answer in. There is one for as long as the panel is about this markup: it is not drawn anew while somebody writes in it, whatever
   * else changes. `freshen` brings what stands round it up to date.
   */
  function composer(id) {
    const text = area('rp-text', 'Write a reply', app.drafts.get(replyKey(id))), who = h('div', { class: 'rp-who' }), as = h('div', { class: 'rp-as' });
    const send = h('button', { type: 'button', class: 'btn primary', onclick: go }, 'Reply'), pick = h('select', { id: 'rp-status' });
    let asks = null, says = '', offered = '';
    function go() {
      const m = app.getMarkup(id), there = m && (m.talk || []).length;
      if (!m || !text.value.trim()) return;
      if (asks && !asks.take()) return;                     // the cursor is in the field that is still empty
      naming = false;
      say(m, text.value);
      // Only what really stands there now is done with.
      if (((app.getMarkup(id) || {}).talk || []).length > there) { app.drafts.drop(replyKey(id)); text.value = ''; }
      draw();
      toEnd();
      holds(text);
    }
    text.addEventListener('input', () => { app.drafts.set(replyKey(id), text.value); send.disabled = !text.value.trim(); typing(text); });
    sends(text, go);
    pick.addEventListener('change', () => { const m = app.getMarkup(id); if (m) app.setStatus(m, pick.value); });
    const named = () => { if (asks && asks.take()) { naming = false; draw(); holds(text); } };

    function freshen(m) {
      const kept = app.drafts.get(replyKey(id));
      if (text.value !== kept && (text.value.trim() || kept)) text.value = kept;             // sent from somewhere else, or the box was emptied
      send.disabled = !text.value.trim();
      grow(text);
      const st = app.statusFor(m), other = st.now && !st.choices.some(c => c.id === st.now) ? st.now : '', offer = JSON.stringify([other, ...st.choices.map(c => c.id)]);
      if (offer !== offered) {
        offered = offer;
        // One of a list somebody made in Revu is named as well, but cannot be given here.
        pick.replaceChildren(other ? h('option', { value: other, disabled: true }, other) : '', ...st.choices.map(c => h('option', { value: c.id }, c.id === 'None' ? 'No status' : c.name)));
      }
      if (pick.value !== st.now) pick.value = st.now;
      const need = !app.me.name || naming, now = `${need}${naming} ${app.me.name}`;
      if (now === says) return;
      says = now;
      asks = need ? app.me.fields() : null;
      if (asks) asks.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input')) { e.preventDefault(); named(); if (!asks && !text.value) text.focus(); } });
      who.replaceChildren(...(asks ? [asks, naming ? h('div', { class: 'rp-do' }, h('button', { type: 'button', class: 'btn', onclick: named }, 'Done'), h('button', { type: 'button', class: 'btn', onclick: () => { naming = false; draw(); holds(text); } }, 'Cancel')) : ''] : []));
      as.replaceChildren(...(asks ? [] : [h('span', {}, 'As ', h('b', {}, app.me.name)), h('button', { type: 'button', class: 'link', 'aria-label': 'Change your name', onclick: () => { naming = true; draw(); const e = who.querySelector('input'); if (e) { e.focus(); e.select(); } } }, 'Change')]));
    }
    return { id, text, freshen, box: h('div', { class: 'rp-write' }, who, text, h('div', { class: 'rp-do' }, send, h('label', { class: 'rp-state' }, h('span', {}, 'Status'), pick)), as) };
  }
  let writes = null;                  // the box there is now

  // ---- the panel -----------------------------------------------------------------------------------------------------------
  const drawn = new Map();
  /** Several of one's own can be half changed at once: which box belongs to which reply. */
  const keyOf = e => { const n = e.closest('.rv-note'); return n ? n.dataset.key : ''; }, boxOf = (part, key) => [...part.querySelectorAll('.rv-note textarea')].find(e => keyOf(e) === key) || null;
  /** Fill a part of the panel, if what it says is not what stands there already. */
  function fill(part, says, make) {
    const now = JSON.stringify(says);
    if (drawn.get(part) === now) return;
    drawn.set(part, now);
    const a = document.activeElement, held = a && part.contains(a) && a.id ? { id: a.id, key: keyOf(a), at: a.selectionStart, to: a.selectionEnd } : null;
    part.replaceChildren(...make().flat().filter(Boolean));
    const again = held && (held.key ? boxOf(part, held.key) : part.querySelector(`#${held.id}`));
    if (again) { again.focus({ preventScroll: true }); if (held.at != null && again.setSelectionRange) again.setSelectionRange(held.at, held.to); }
  }

  /** The conversation on one markup. */
  function one(m) {
    const n = inLine().length, notes = talk(m), said = cut(app.report.wordsOf(m), 600), by = m.by || (app.report.fromFile(m) ? 'No name' : app.me.name || 'Made here'), pc = app.look.pc;
    const back = app.look.phone && app.revuPanel.canPutBack(m), boxes = notes.map(x => (x.key && (changing === x.key || app.drafts.get(changeKey(m.id, x.key))) ? x.key : ''));          // those that stand in a box: the first letter typed there is no reason to draw it anew
    fill(top, ['next', n, pc], () => [nextBar(n)]);
    fill(body, [m.id, app.report.kindOf(m), by, m.made, said, notes, boxes, app.me.name, app.me.also], () => [card(app.report.kindOf(m), by, timeText(isoOf(m.made)), said), ...conversation(m.id, notes)]);
    if (!writes || writes.id !== m.id) writes = composer(m.id);
    fill(foot, ['write', m.id, back], () => [writes.box, back ? h('button', { type: 'button', class: 'btn slim', id: 'rp-back', onclick: () => app.revuPanel.putBack([app.getMarkup(m.id)].filter(Boolean)) }, 'Put it back as it was in the file') : null,
      h('p', { class: 'muted small' }, 'Your reply goes into the PDF when you save it. Send them that PDF so that they see it.')]);
    writes.freshen(m);
  }
  /** What was said about a markup that is locked in Revu. It is part of the page here: there is nothing to pick, and nothing to answer. */
  function lockedOne(l) {
    fill(top, ['locked'], () => [h('div', { class: 'rp-next' }, h('button', { type: 'button', class: 'btn slim', id: 'rp-all', html: `${icon('left', 20)}<span>Back</span>`, onclick: () => { locked = null; draw(); } }))]);
    const notes = lockedNotes(l);
    fill(body, ['locked', l, app.me.name], () => [card(lockedKind(l), l.by || 'No name', timeText(l.made), cut(l.text, 600), true), ...conversation('', notes, true), h('p', { class: 'rp-shut' }, 'Locked in Revu: you cannot reply to it here. Unlock it in Revu, or put a callout beside it.')]);
    fill(foot, ['locked'], () => []);
  }

  /** Nothing is picked: what was not sent, whether a name is one's own, those that wait, and every conversation there is. */
  function overview() {
    const unsent = app.drafts.list(), name = app.me.maybe(), open = inLine(), shut = lockedAll().filter(l => lockedNotes(l).some(isReply)), all = app.markups.filter(m => count(m) > 0).sort((a, b) => a.page - b.page);
    fill(top, ['overview', unsent.length, unsent[0] && unsent[0].id, name], () => [
      unsent.length ? h('div', { class: 'rp-ask' }, h('span', {}, notSent(unsent.length)), h('button', { type: 'button', class: 'btn slim', id: 'rp-unsent', 'aria-label': unsent.length === 1 ? 'Show it: the reply that is not finished' : 'Show the first: replies that are not finished', onclick: () => openOn(app.getMarkup(unsent[0].id)) }, unsent.length === 1 ? 'Show it' : 'Show the first')) : null,
      name ? h('div', { class: 'rp-ask' }, h('span', {}, `Is “${cut(name, 60)}” you?`), h('span', { class: 'rp-yes' }, [['Yes', true], ['No', false]].map(([t, yes]) => h('button', { type: 'button', class: 'btn slim', id: `rp-${t.toLowerCase()}`, 'aria-label': yes ? `Yes, I am ${name}` : `No, I am not ${name}`, onclick: () => app.me.claim(name, yes) }, t)))) : null]);
    const listed = show === 'open' ? open.map(m => ({ m, page: m.page })) : [...all.map(m => ({ m, page: m.page })), ...shut.map(l => ({ l, page: l.page }))].sort((a, b) => a.page - b.page);
    const row = ({ m, l, page }) => {
      const said = (m ? talk(m) : lockedNotes(l)).filter(isReply), last = said[said.length - 1], about = m ? app.report.wordsOf(m) || app.report.kindOf(m) : l.text || lockedKind(l), by = m ? m.by : l.by;
      return h('button', { type: 'button', class: 'rowbtn rp-row', onclick: () => (m ? openOn(app.getMarkup(m.id)) : showLocked(l.ref)) },
        l ? h('i', { class: 'rp-lock', role: 'img', 'aria-label': 'Locked', html: icon('lock', 18) }) : null,
        h('span', { class: 'row-main' }, h('span', { class: 'rp-about' }, oneLine(about, 90)), h('small', {}, last ? `${cut(last.by, 40) || 'No name'}: ${oneLine(last.text, 80)}` : cut(by, 40) || 'No name'), m && talk(m).length ? app.revuPanel.chip(m) : null),
        h('span', { class: 'row-p' }, pageName(page)));
    };
    const tab = (id, label, n) => h('button', { type: 'button', id: `rp-tab-${id}`, 'aria-pressed': String(show === id), onclick: () => { show = id; draw(); } }, `${label} ${n}`);
    fill(body, ['overview', show, listed.slice(0, MOST).map(({ m, l }) => (m ? [m.id, talk(m), app.report.wordsOf(m), m.by, m.page] : [l.ref, l.page])), open.length, all.length + shut.length, app.sheets.named], () => [
      h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Which ones' }, tab('open', 'To answer', open.length), tab('all', 'With replies', all.length + shut.length)),
      listed.length ? h('div', { class: 'rows' }, listed.slice(0, MOST).map(row)) : null,
      listed.length > MOST ? h('p', { class: 'muted small' }, `The first ${MOST} of ${listed.length}.`) : null]);
    fill(foot, ['overview', app.look.pc], () => [h('p', { class: 'muted small' }, `${tap()} a markup on the drawing to read what was said about it, or to reply.`)]);
  }

  const standing = () => app.ui.panel === 'replies' && root.isConnected, scroller = () => root.closest('.sheet-body');
  /** Down to the box to answer in: the last words are the ones to be answered. */
  function toEnd() { const s = scroller(); if (s && foot.childElementCount) { const f = writes && foot.contains(writes.box) ? writes.box : foot; s.scrollTop += Math.max(0, f.getBoundingClientRect().bottom + 10 - s.getBoundingClientRect().bottom); } }
  function draw() {
    if (!app.doc) return;
    const held = document.activeElement, keyed = root.contains(held) && held.matches('button:focus-visible');
    const m = markup(), l = !m && locked ? lockedAll().find(x => x.ref === locked) : null, now = m ? m.id : l ? `locked ${l.ref}` : '';
    if (m || !l) locked = null;
    if (!m) on = null;
    const other = now !== shown;
    if (other) { shown = now; naming = false; changing = null; drawn.clear(); }
    if (m) one(m); else if (l) lockedOne(l); else overview();
    outline(l);
    if (other) { const s = scroller(); if (s) s.scrollTop = 0; if (m && count(m)) toEnd(); }
    if (keyed && (other || !app.look.pc)) { app.ui.intoPanel(); app.ui.guard(); }          // what was pressed with the keys has gone: Tab goes on in the panel, and not to the next markup. After Save and Delete the PC knows better (holds)
  }
  const room = () => { const e = document.activeElement; if (standing() && root.contains(e) && e.matches('textarea')) typing(e); };
  addEventListener('resize', room);
  if (window.visualViewport) visualViewport.addEventListener('resize', () => requestAnimationFrame(room));          // the keyboard of an iPad does not change the window
  const paint = onceAFrame(() => { if (standing()) unlessPressed([root], () => { if (standing()) draw(); }); });

  // ---- on the drawing --------------------------------------------------------------------------------------------------------
  // A locked one cannot be picked: a line round it says which one it is.
  const ring = document.createElementNS(NS, 'g');
  ring.id = 'lockedring';
  app.el.svg.append(ring);
  function outline(l) {
    ring.replaceChildren();
    if (!l || l.page !== app.doc.pageIndex) return;
    const r = document.createElementNS(NS, 'rect'), pad = 4;
    for (const [k, v] of Object.entries({ x: l.rect.x - pad, y: l.rect.y - pad, width: l.rect.w + 2 * pad, height: l.rect.h + 2 * pad })) r.setAttribute(k, v);
    ring.append(r);
  }

  /** Is all of it to be seen, or as much as there is room for? */
  function inSight(b) {
    const st = app.el.stage.getBoundingClientRect(), v = app.viewer.view, x = b.x * v.scale + v.tx, y = b.y * v.scale + v.ty, w = b.w * v.scale, d = b.h * v.scale;
    return x + w / 2 > 0 && x + w / 2 < st.width && y + d / 2 > 0 && y + d / 2 < st.height;
  }
  /** Bring it into what the panel leaves free of the drawing on a phone. */
  function above(page, b) {
    const sheet = root.closest('.sheet-card'), st = app.el.stage.getBoundingClientRect(), v = app.viewer.view;
    if (app.ui.docks('replies') || !sheet || page !== app.doc.pageIndex) return;
    // Its height, not where it is: it may still be sliding up.
    const free = Math.max(80, st.height - Math.max(0, sheet.offsetHeight - (window.innerHeight - st.bottom))), y = b.y + b.h / 2;
    // The view keeps the sheet across the middle of the stage: one low on the sheet comes up far enough only if it is larger.
    const scale = Math.max(v.scale, Math.min(v.scale * 4, (st.height - free) / 2 / Math.max(1, app.doc.pageInfo.h - y)));
    app.viewer.setView({ scale, tx: st.width / 2 - (b.x + b.w / 2) * scale, ty: free / 2 - y * scale }, { settle: true });
  }
  function putUp() {
    draw();
    if (!standing()) { app.ui.openSheet('Replies', root, { panel: 'replies' }); aboveKeyboard(root); if (writes) grow(writes.text); if (markup()) toEnd(); }
  }

  let turn = 0, coming = null;               // the last time it was asked for, and the markup that is still on its way
  /** Show a markup, wherever it is, and what was said about it. `write`: the cursor goes to the box, where there is no keyboard on the glass that would cover the drawing. */
  async function bring(m, write) {
    const doc = app.doc, mine = ++turn;
    coming = m;
    if (m.page !== doc.pageIndex || !inSight(app.shapesOf(m).bbox)) await app.reveal(m);
    if (mine !== turn) return;
    coming = null;
    if (app.doc !== doc || !app.getMarkup(m.id)) return;
    if (markup() !== app.getMarkup(m.id)) { on = m.id; if (markup() !== app.getMarkup(m.id)) app.select(m.id); }
    on = m.id;
    putUp();
    above(m.page, app.shapesOf(app.getMarkup(m.id)).bbox);
    // Where words were left half typed, unless a reply was begun as well.
    const half = write && !app.drafts.get(replyKey(m.id)) && root.querySelector('.rv-note textarea');
    if (half) half.closest('.rv-note').scrollIntoView({ block: 'nearest' });
    if (write && app.look.pc && writes) (half || writes.text).focus({ preventScroll: true });
  }
  const openOn = m => (m ? bring(m, true) : draw());
  /** The panel, on this markup or on what is picked. A markup on another sheet brings that sheet up. */
  function open(what = null) {
    if (!app.doc) return undefined;
    if (app.editing) app.commitEdit();
    const m = (what && app.getMarkup(what.id)) || null;
    if (m && m.type !== 'legend') return openOn(m);
    putUp();
    const now = markup();
    if (now) above(now.page, app.shapesOf(now).bbox);
    return undefined;
  }
  async function showLocked(ref) {
    const l = lockedAll().find(x => x.ref === ref), doc = app.doc;
    if (!l) return;
    app.select(null);
    locked = ref;
    draw();
    if (l.page !== doc.pageIndex) await app.goPage(l.page);
    if (app.doc !== doc || locked !== ref) return;
    if (!inSight(l.rect)) app.viewer.fit();
    above(l.page, l.rect);
    outline(l);
  }

  /** To the next one that waits: after the one that is picked, or from the sheet in view. After the last comes the first that still waits. */
  async function next() {
    if (!app.doc) return;
    if (app.editing) app.commitEdit();
    const all = inLine(), now = (coming && app.getMarkup(coming.id)) || markup(), i = now ? all.indexOf(now) : -1;
    if (!all.length) { app.ui.toast('Nothing left to answer'); return; }
    if (i >= 0 && all.length === 1) app.ui.toast('This is the last one to answer');
    const at = now ? placeOf(now) : [app.doc.pageIndex, -Infinity, 0];
    await bring(i >= 0 ? all[(i + 1) % all.length] : all.find(m => before(placeOf(m), at) > 0) || all[0], false);
  }

  for (const what of ['change', 'me', 'doc']) app.on(what, stale);
  app.on('doc', () => { on = locked = coming = writes = null; turn++; shown = ''; drawn.clear(); outline(null); });
  app.on('close', () => { on = locked = coming = writes = null; turn++; shown = ''; drawn.clear(); outline(null); });
  for (const what of ['state', 'drafts', 'me', 'doc', 'page', 'sheets', 'look']) app.on(what, paint);
  app.on('panel', name => { if (name !== 'replies') { locked = null; outline(null); } });

  app.replies = { ready: true, open, next, talk, count, waits, waiting, say, reword, mine: (id, key) => !!mineNow(id, key) };
  app.ui.registerPanel('replies', { title: 'Replies', icon: 'reply', there: () => app.replies.ready, open: () => app.replies.open() });
}
