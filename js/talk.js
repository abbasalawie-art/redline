// What was said about a markup: the replies on it and the statuses in between, whoever wrote them and wherever.
// No DOM in here: it runs the same in the browser and in Node tests.
//
// What came with the file is in app.doc.revu[id].notes (foreign.js) and is never changed. What was done here since is on
// the markup itself, so that undo, saving and the exporter need to know nothing more about it:
//   m.talk = [{ id, by, at, text, edited },  a reply written here; `id` is the name it gets in the PDF (/NM), `edited` when it got other words, long after
//             { ref: '12R', text, at },      one's own reply in the file, in other words now
//             { ref: '12R', gone: true }]    one's own reply in the file, taken back
// The exporter writes these into the PDF (foreign-write.js) and leaves them out of Redline's own record of the markup: once
// the file is opened again the reply in the PDF is the only copy, so a change made to it in Revu counts.
//
// `me` in here is app.me (me.js): one person can have several names, "M. Tester" here and "Tester, M" in Revu.

const REMARK = new Set(['callout', 'cloudplus']);
const NOBODY = { name: '', is: () => false };
const EDITED = 10 * 60e3;            // Revu notes the time when the typing ended, some seconds after the reply was made: that is no change
const time = n => new Date(n.made || n.at || 0).getTime() || 0;
/** Changed, or only put right while it was being written? */
export const isLate = (made, at) => time({ at }) - time({ at: made }) >= EDITED;
const isTick = n => n.model === 'Marked' || n.state === 'Marked' || n.state === 'Unmarked';       // the tick box in Revu's own list
const wordsIn = v => (typeof v === 'string' ? v.trim() : '');

/** Sixteen capitals, the way Revu names its annotations. */
export const name16 = () => Array.from({ length: 16 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
/** The same person? Names are typed by hand, here and in Revu: capitals, dots and spaces do not make it somebody else. */
const plain = s => wordsIn(s).toLowerCase().replace(/[\s.]+/g, ' ').trim();
export const sameName = (a, b) => !!plain(a) && plain(a) === plain(b);
const letters = s => plain(s).replace(/[^\p{L}\p{N}]/gu, '');
/** "Tester, M" and "Mia Tester" are both called Tester. */
const surname = s => { const p = plain(s), c = p.indexOf(','); return letters((c > 0 ? p.slice(0, c) : p).split(' ').pop()); };
const initials = s => plain(s).split(' ').slice(0, -1).map(w => w[0]).join('');
/**
 * Could `other` be the person called `name`? The same letters, the same surname, or initials and surname written together (mtester, as
 * programs name people). It is only ever a reason to ask: A. Tester may well be somebody else.
 */
export function likeName(name, other) {
  const a = letters(name), b = letters(other), last = surname(name);
  if (!a || !b) return false;
  return a === b || (last.length > 2 && (surname(other) === last || [initials(name) + last, last + initials(name)].includes(b)));
}
/**
 * Is `b` the name `a` put right (J. Smth, J. Smith; A. Smith, Adam Smith), or somebody else who took over the device? What a
 * person wrote must not end up under another's name, so in doubt it is somebody else.
 */
export function corrected(a, b) {
  const [x, y] = [plain(a), plain(b)], last = s => s.split(' ').pop();
  if (!x || !y || x[0] !== y[0]) return false;
  if (last(x) === last(y) && last(x).length > 2) return true;
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { const next = [i]; for (let j = 1; j <= y.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); row = next; }
  return row[y.length] <= Math.min(2, Math.floor(x.length / 4));
}

/**
 * The conversation on a markup, oldest first: [{ key, by, at, made, text, state, to, here, edited }]. `entry` is its entry in
 * app.doc.revu, or null. `key` tells replies apart (there is none on those of a drawing kept from before 0.8: they can only
 * be read); `to` is the key of the reply it answers, if it is not the markup itself. A status given here since is the last.
 */
export function talkOf(m, entry, me = NOBODY) {
  const talk = Array.isArray(m.talk) ? m.talk : [], since = new Map(talk.filter(t => t && t.ref).map(t => [t.ref, t])), out = [];
  for (const n of (entry && Array.isArray(entry.notes) ? entry.notes : [])) {
    if (!n || typeof n !== 'object' || isTick(n) || !(n.state || wordsIn(n.text))) continue;
    const t = n.ref && since.get(n.ref);
    if (t && t.gone) continue;
    out.push({ ...n, key: n.ref || null, ...(t ? { text: t.text, at: t.at, made: n.made || n.at, edited: true } : n.made && !n.state && isLate(n.made, n.at) ? { edited: true } : null) });
  }
  for (const t of talk) if (t && t.id && wordsIn(t.text)) out.push({ ...t, key: t.id, here: true, ...(t.edited ? { made: t.at, at: t.edited, edited: true } : null) });
  out.sort((a, b) => time(a) - time(b));
  const s = m.review ? wordsIn(m.review.state) : '', now = s === 'None' ? '' : s, states = out.filter(n => n.state), last = states[states.length - 1];
  if (now && !states.some(n => n.state === now && n.at === m.review.at)) insert(out, { by: m.review.by, at: m.review.at, state: now });
  else if (!now && last && last.state !== 'None') out.push({ by: me.name, state: 'None' });                  // taken off here
  return out;
}
/** By its time, after what is as old. */
function insert(list, n) { const t = time(n); let i = list.length; while (t && i && time(list[i - 1]) > t) i--; list.splice(i, 0, n); }

export const isReply = n => !n.state && !!wordsIn(n.text);
/**
 * What was said about a markup names the replies in the file by their numbers: { ref, to }. Copied into another file those are others.
 * `needs`: an entry that is nothing without the reply it is about (one's own reply, changed or taken back) goes if that is not there.
 */
export const followRefs = (list, refs, needs = false) => (list || []).flatMap(n => {
  const c = { ...n };
  for (const k of ['ref', 'to']) if (c[k]) { if (refs.has(c[k])) c[k] = refs.get(c[k]); else delete c[k]; }
  return needs && n.ref && !c.ref ? [] : [c];
});
/** Written by the person at this device. Theirs can be changed and taken back, nobody else's. */
export const isMine = (n, me) => isReply(n) && !!n.key && me.is(n.by);

/**
 * Something somebody said about the drawing, not a part of it: a callout, a cloud with words, a note, or a text box with at
 * least three words. A set marked up in Revu is full of text boxes that are the design itself: C1, 2/GPO, 600 AFFL.
 */
export function isRemark(m, says) {
  const w = wordsIn(says);
  if (!w) return false;
  // Of what Redline has no tool for only the notes: under a line through words stand those words.
  if (m.type === 'ext' || m.type === 'stamp') return m.why === 'a note';
  return REMARK.has(m.type) || w.includes('?') || w.split(/\s+/).filter(x => /\p{L}{2}/u.test(x)).length >= 3;
}

/**
 * Is it this person's turn? Yes if the last words are somebody else's and nobody has given a status since: a reply to
 * something, or a remark with no reply at all. `by` is who made the markup, '' if it was made here.
 */
export function awaits(m, list, { me, by, says }) {
  const said = list.filter(n => isReply(n) || (n.state && n.state !== 'None')), last = said[said.length - 1];
  if (!last) return !!by && !me.is(by) && !m.review && isRemark(m, says);
  return isReply(last) && !me.is(last.by);
}
