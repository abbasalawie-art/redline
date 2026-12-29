// Who sits at this device: the name that goes on markups, replies, stamps and reports, the firm, and the other names that are the same person.
//
// A name is typed by hand, here and in Revu, and one person soon has three: "M. Tester", "Tester, M", "mtester". What is written is always
// the one from Settings (prefs.author, as before 0.8). The others are only asked about, each of them once: Redline never decides by itself
// that somebody else's words are one's own.
import { sameName, likeName, corrected } from './talk.js';
import { icon } from './icons.js';
import { aboveKeyboard } from './pins.js';

const NOBODY = 'Redline';          // the name a file gets from somebody who has not given one
const OFFER = 4;                   // so many names from the drawing are offered at once
const parts = n => n.toLowerCase().split(/[\s,.]+/).filter(Boolean);
/** Does a name, or a later word of it, begin with what is typed? */
const begins = (n, typed) => { const words = parts(n), t = parts(typed).join(' '); return words.some((_, i) => words.slice(i).join(' ').startsWith(t)); };
const tidy = (v, most = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, most);

/** What is known of one person on two devices. What was answered here stands: a name that is not this person's does not come in as one. */
export function joinMe(here, there) {
  const a = { also: [], not: [], ...here }, b = { also: [], not: [], ...there }, asked = n => [...a.also, ...a.not].some(x => sameName(x, n));
  return { ...b, ...a, also: [...a.also, ...b.also.filter(n => !asked(n))], not: [...a.not, ...b.not.filter(n => !asked(n))], phone: a.phone || b.phone || '', email: a.email || b.email || '' };
}

export function initMe(app) {
  const h = (...a) => app.ui.h(...a);
  // Asked for anew each time: another window, or a backup, may have changed them.
  const name = () => tidy(app.prefs.author), more = () => app.prefs.me || {}, also = () => (Array.isArray(more().also) ? more().also : []), not = () => (Array.isArray(more().not) ? more().not : []);
  const firm = () => tidy((app.prefs.report || {}).company);
  const within = (list, n) => list.some(x => sameName(x, n));
  const is = n => !!name() && (sameName(name(), n) || within(also(), n));
  const keep = part => { app.prefs.me = { also: also(), not: not(), ...more(), ...part }; };
  const said = () => { app.savePrefs(); app.emit('me'); if (app.doc) app.ui.refresh(); };

  /** What was written here and is in no file yet goes out under one's name as it is now. In a file it is out of our hands. */
  const sign = list => { for (const m of list || []) for (const t of (Array.isArray(m.talk) ? m.talk : [])) if (t && t.id && t.by !== name() && within(also(), t.by)) t.by = name(); };
  const signAll = () => { if (name() && also().length) for (const r of app.drawings()) sign(r.markups || (r.doc === app.doc ? app.markups : [])); };

  /** Put right, the old spelling is still this person. Somebody else at this device has other names, and none of the words written so far. */
  function others(was, now) {
    const same = corrected(was, now), left = list => list.filter(n => !sameName(n, now) && (same || likeName(now, n)));
    const next = { also: [...left(also()), ...(same && !sameName(was, now) && !within(also(), was) ? [was] : [])], not: left(not()) };
    if (next.also.length !== also().length || next.not.length !== not().length) keep(next);
  }
  function set(to = {}) {
    const was = { name: name(), firm: firm(), phone: more().phone || '', email: more().email || '' }, now = { ...was };
    for (const k of Object.keys(was)) if (to[k] != null) now[k] = tidy(to[k], k === 'name' ? 80 : 120);
    if (JSON.stringify(now) === JSON.stringify(was)) return;
    if (now.firm !== was.firm) (app.prefs.report ||= {}).company = now.firm;
    if (now.phone !== was.phone || now.email !== was.email) keep({ phone: now.phone, email: now.email });
    if (now.name !== was.name) {
      app.prefs.author = now.name;
      if (now.name) others(was.name, now.name);
      signAll();
    }
    said();
  }

  /** The names on what is in the open drawing, the one that is there most often first. */
  function here() {
    const seen = [], hear = n => { n = tidy(n, 200); if (!n || n === NOBODY) return; const it = seen.find(x => sameName(x.n, n)); if (it) it.times++; else seen.push({ n, times: 1 }); };
    if (!app.doc) return [];
    for (const m of app.markups) {
      hear(m.by); if (m.review) hear(m.review.by);
      const e = app.revu.entryOf(m);
      for (const n of [...((e && e.notes) || []), ...(Array.isArray(m.talk) ? m.talk : [])]) if (n) hear(n.by);
    }
    for (const t of app.doc.lockedTalk || []) { hear(t.by); for (const n of t.notes || []) hear(n.by); }
    return seen.sort((a, b) => b.times - a.times).map(x => x.n);
  }

  /** The boxes to type it in, for whoever needs it: a reply, a stamp, a list. `take()` of what comes back keeps it, and says no while there is no name. */
  function fields({ firm: withFirm = false, phone: withPhone = false } = {}) {
    const line = (id, label, value, attrs = {}) => { const input = h('input', { type: 'text', id, value, ...attrs }); return { input, box: h('div', { class: 'field' }, h('label', { for: id }, label), input) }; };
    const who = line('me-name', 'Your name', name(), { placeholder: 'e.g. A. Smith', autocomplete: 'name' }), others = here().filter(n => !sameName(n, name()));
    if (others.length) {
      // On a drawing of many hands one's own may not be among the first: it comes up as one types, and there is a button for all of them.
      const names = h('div', { class: 'names', role: 'group', 'aria-label': 'Names in this drawing' });
      const offer = (typed = '', most = OFFER) => {
        const fit = others.filter(n => begins(n, typed)), more = fit.length > most;
        names.replaceChildren(h('span', {}, 'In this drawing:'), ...fit.slice(0, most).map(n => h('button', { type: 'button', class: 'btn slim', onclick: () => { who.input.value = n; who.input.focus(); } }, n)), ...(more ? [h('button', { type: 'button', class: 'btn slim more-names', onclick: () => { offer(typed, Infinity); names.querySelectorAll('button')[most].focus(); } }, 'More names')] : []));
        names.hidden = !fit.length;
      };
      who.input.addEventListener('input', () => offer(who.input.value));
      who.box.append(names); offer(name());                    // one that is filled in is not asked about
    }
    who.box.append(h('small', {}, 'Asked once. Others see it in Revu, so use the same name there.'));
    const works = withFirm ? line('me-firm', 'Your firm', firm(), { autocomplete: 'organization' }) : null, phone = withPhone ? line('me-phone', 'Phone', more().phone || '', { inputmode: 'tel', autocomplete: 'tel' }) : null, email = withPhone ? line('me-email', 'Email', more().email || '', { inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: 'false' }) : null;
    const box = h('div', { class: 'me-fields' }, who.box, works && works.box, phone && h('div', { class: 'field-pair' }, phone.box, email.box));
    box.take = () => {
      if (!tidy(who.input.value)) { who.input.focus(); return false; }
      set({ name: who.input.value, ...(works ? { firm: works.input.value } : {}), ...(phone ? { phone: phone.input.value, email: email.input.value } : {}) });
      return true;
    };
    return box;
  }

  let firmAsked = false;          // a firm may be left empty: then it is not asked for again until the next start
  /** Ask for the name if there is none, and with `firm` for that. True once it is known, false if the box was closed. */
  function ask({ firm: withFirm = false } = {}) {
    if (name() && (!withFirm || firm() || firmAsked)) return Promise.resolve(true);
    return new Promise(res => {
      let known = false;
      const box = fields({ firm: withFirm }), done = () => { if (!box.take()) return; known = true; firmAsked ||= withFirm; app.ui.closeSheet(); };
      box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); done(); } });
      app.ui.openSheet(withFirm ? 'Your name and firm' : 'Your name', [box, h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: done }, 'Done'))], { onClose: () => res(known) });
      aboveKeyboard(box);
      const first = [...box.querySelectorAll('input')].find(i => !i.value);
      if (first) first.focus();
    });
  }

  app.me = {
    get name() { return name(); }, get firm() { return firm(); }, get phone() { return more().phone || ''; }, get email() { return more().email || ''; }, get also() { return [...also()]; },
    set, is, fields, ask, sign,
    /** Mine: made here, or under a name of mine. What came with the file and bears no name is nobody's. */
    wrote: m => { if (m.by) return is(m.by); const e = app.revu.entryOf(m); return !e || !!e.own; },
    /** A name in the open drawing that may be this person's too, and has not been asked about. One at a time. */
    maybe: () => (name() ? here().find(n => !is(n) && !within(not(), n) && likeName(name(), n)) : null) || null,
    claim(n, mine) {
      const rest = list => list.filter(x => !sameName(x, n));
      keep(mine ? { also: [...rest(also()), tidy(n)], not: rest(not()) } : { also: rest(also()), not: [...rest(not()), tidy(n)] });
      if (mine) signAll();
      said();
    },
    /** Redline's own markups as they come out of a PDF: whoever made them in Redline keeps the name that stands there. `names`: id → the name in the PDF. */
    credit(list, names = new Map()) { for (const m of list) { const n = tidy(names.get(m.id) ?? m.by, 200); if (n && n !== NOBODY && !is(n)) m.by = n; else delete m.by; } return list; },
  };
  app.on('doc', signAll);

  app.ui.addSetting({ order: 2, build() {
    const line = (id, label, value, key, note, attrs = {}) => {
      const input = h('input', { type: 'text', id, value, ...attrs });
      input.addEventListener('change', () => { set({ [key]: input.value }); input.value = { name, firm: () => app.me.firm, phone: () => app.me.phone, email: () => app.me.email }[key](); paint(); });
      return h('div', { class: 'field' }, h('label', { for: id }, label), input, note ? h('small', {}, note) : null);
    };
    const list = h('div', { class: 'field', id: 'set-also' });
    function paint() {
      list.hidden = !also().length;
      list.replaceChildren(h('label', {}, 'Also you'), h('div', { class: 'names' }, also().map(n => h('span', { class: 'name-chip' }, h('span', {}, n), h('button', { type: 'button', 'aria-label': `${n} is not you`, html: icon('close', 16), onclick: () => { app.me.claim(n, false); paint(); (list.querySelector('button') || document.getElementById('set-author')).focus(); } })))),
        h('small', {}, 'Names on markups and replies that are yours as well.'));
    }
    paint();
    return app.ui.settingGroup({ id: 'set-you', title: 'You', says: name() && [name(), firm()].filter(Boolean).join(', '), change: 'Change your name and firm' },
      line('set-author', 'Your name', name(), 'name', 'It goes on your markups, replies and stamps, and on the reports. Use the same name as in Revu.', { placeholder: 'e.g. A. Smith', autocomplete: 'name' }),
      line('set-firm', 'Your firm', firm(), 'firm', 'On review stamps, the site report and the lists for the trades.', { autocomplete: 'organization' }),
      h('div', { class: 'field-pair' }, line('set-phone', 'Phone', more().phone || '', 'phone', null, { inputmode: 'tel', autocomplete: 'tel' }), line('set-email', 'Email', more().email || '', 'email', null, { inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: 'false' }), h('small', {}, 'Only on the lists you send to trades.')), list);
  } });
}
