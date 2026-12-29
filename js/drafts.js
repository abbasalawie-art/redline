// Words that were typed as a reply and not sent. They stay with the drawing at every letter, by markup, and are gone only when they are sent or
// the box is emptied: another markup, another tab or closing the app loses none of them. doc.drafts = { 'reply:<markup id>': { text, at, asked } },
// and 'change:<markup id>:<reply>' for one's own reply that is being changed: `reply` is its key (talkOf).
//
// They are no part of the markups: no step of Undo, and no change that would have to be saved into the PDF.
import { talkOf, isReply, sameName } from './talk.js';

const LEAD = 'reply:', CHANGE = 'change:', blank = t => !String(t || '').trim();
/** What words are for: the markup, and `of`, the reply on it that is being changed. */
const about = key => { const [lead, id, of] = key.split(':'); return `${lead}:` === CHANGE ? { id, of } : { id }; };
/** Is that reply there still? One written here stands on the markup; one in the file does until it was taken back. */
const stands = (m, of) => { const t = (Array.isArray(m.talk) ? m.talk : []).find(x => x && (x.id === of || x.ref === of)); return t ? !t.gone : /^\d/.test(of); };
/** Those of a drawing as it is stored, or of the open one: { drafts, markups }. One whose markup is deleted is not named, but stays for an Undo. */
export function draftsOf({ drafts, markups = [] }) {
  const there = new Map(markups.map(m => [m.id, m]));
  return Object.entries(drafts || {}).map(([key, d]) => ({ key, ...about(key), text: d.text, at: d.at })).filter(d => there.has(d.id) && !blank(d.text) && (!d.of || stands(there.get(d.id), d.of))).sort((a, b) => a.at - b.at);
}
export const notSent = n => `${n} ${n === 1 ? 'reply' : 'replies'} not finished`;
/**
 * The words of a drawing (as it is stored) for a newer copy of it, whose markups are `now`. A markup that has no name of its own in the file goes by its
 * number there (a.12), and in another file that may be somebody else's: there it has to be the same one, `same(one, other)`. A reply that is being
 * changed goes by who wrote it and when, `revu` is what was said in the newer copy. Gives { drafts, lost }: `lost` if some of them have no markup, or no
 * reply, any more.
 */
export function movedTo(doc, now, same, revu = null) {
  const said = (m, r) => talkOf(m, (r || {})[m.id]).filter(n => isReply(n) && n.key), sec = n => Math.floor(Date.parse(n.made || n.at) / 1000);
  const replyOn = (m, of, at) => { const n = said(m, doc.revu).find(x => x.key === of), l = n ? said(at, revu).filter(x => sameName(x.by, n.by) && !x.cut) : []; return l.find(x => sec(x) === sec(n) && x.text === n.text) || l.find(x => sec(x) === sec(n)) || l.find(x => x.text === n.text); };
  const drafts = {};
  let lost = false;
  for (const { id, of, key } of draftsOf(doc)) {
    const m = doc.markups.find(x => x.id === id), there = now.find(x => x.id === id);
    const at = !/^a\.\d+$/.test(id) || (there && same(there, m)) ? there : now.find(x => same(x, m));
    const n = at && of && replyOn(m, of, at);
    if (at && (!of || n)) drafts[of ? `${CHANGE}${at.id}:${n.key}` : LEAD + at.id] = doc.drafts[key]; else lost = true;
  }
  return { drafts, lost };
}

export function initDrafts(app) {
  const own = () => (app.doc && app.doc.drafts) || {}, list = (markups = app.markups) => (app.doc ? draftsOf({ drafts: own(), markups }) : []).filter(d => !d.of || app.replies.mine(d.id, d.of));
  const changed = () => { app.saveSoon(); app.emit('drafts'); };
  function drop(key) {
    if (!(key in own())) return;
    const { [key]: gone, ...rest } = own();
    app.doc.drafts = Object.keys(rest).length ? rest : null;
    changed();
  }
  function set(key, text) {
    if (!app.doc || (own()[key] || {}).text === text) return;
    if (blank(text)) return drop(key);
    app.doc.drafts = { ...own(), [key]: { text, at: Date.now() } };          // new words: they have not been asked about
    changed();
  }

  /** "To A. Colleague: “Agreed, changed to…”": whoever said the last thing there, else whoever made the markup. */
  function line({ id, text }) {
    const m = app.getMarkup(id), said = talkOf(m, app.revu.entryOf(m), app.me).filter(n => isReply(n) && !app.me.is(n.by)), to = said.length ? said[said.length - 1].by : m.by && !app.me.is(m.by) ? m.by : '';
    const short = text.replace(/\s+/g, ' ').trim();
    return `${to ? `To ${to}` : `On ${app.sheets.label(m.page).number || `page ${m.page + 1}`}`}: “${short.length > 90 ? `${short.slice(0, 89).trimEnd()}…` : short}”`;
  }
  /**
   * Before the drawing goes into a file: is there something that was meant to go with it? Asked once for the same words. False if the person
   * wants to see it first, or closed the box: then whoever asked does nothing more.
   */
  async function settle() {
    const doc = app.doc, open = list().filter(d => !own()[d.key].asked);
    if (!open.length) return true;
    const more = open.length - 3, says = open.slice(0, more > 1 ? 3 : 4).map(line);
    if (more > 1) says.push(`And ${more} more.`);
    const pick = await app.ui.choose(`${open.length === 1 ? '1 reply is' : `${open.length} replies are`} not finished`, says.flatMap((s, i) => (i ? [document.createElement('br'), s] : [s])), open.length === 1 ? ['Add it and go on', 'Leave it out', 'Show it'] : ['Add them and go on', 'Leave them out', 'Show the first']);
    if (app.doc !== doc || pick < 0) return false;
    if (pick === 2) { app.replies.open(app.getMarkup(open[0].id)); return false; }
    if (pick === 1) { for (const d of open) if (own()[d.key]) own()[d.key].asked = true; app.saveSoon(); return true; }
    if (!app.me.name && !(await app.me.ask())) return false;
    if (app.doc !== doc) return false;
    for (const d of open) {
      const m = app.getMarkup(d.id), before = m && (m.talk || []).length;
      if (!m) continue;
      if (d.of) { if (app.replies.reword(d.id, d.of, d.text)) drop(d.key); continue; }
      app.replies.say(m, d.text);
      if ((app.getMarkup(d.id).talk || []).length > before) drop(d.key);          // only what really stands there now is done with
    }
    return true;
  }

  /** Are there words for this one? The table asks at every row, so only this one is looked at. */
  const on = m => list([m]).length > 0;

  app.drafts = { get: key => (own()[key] || {}).text || '', set, drop, list: () => list(), settle, on };
}
