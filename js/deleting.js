// What somebody else wrote is not thrown away without a word: a markup with replies by others is only deleted after a question.
//   app.repliedTo(markup)       has somebody else replied to it?
//   app.mayDelete(markups)      may these be deleted? Asks if one of them has; true at once if none
import { talkOf, isReply } from './talk.js';

export function initDeleting(app) {
  // With no name given at this device nobody else's name is one's own. Only what was written here without one is.
  const own = n => app.me.is(n.by) || (!!n.here && !n.by);
  const repliesOn = m => { const entry = app.revu.entryOf(m); return entry || m.talk ? talkOf(m, entry, app.me).filter(isReply) : []; };
  app.repliedTo = m => repliesOn(m).some(n => !own(n));

  const listed = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  /** Who wrote them: the first to reply first, oneself last. Not more than three by name. */
  function writers(replies) {
    const names = new Map();
    for (const n of replies.filter(x => !own(x))) { const by = String(n.by || '').trim(), key = by.toLowerCase().replace(/\s+/g, ' '); if (by && !names.has(key)) names.set(key, by.length > 40 ? `${by.slice(0, 39)}…` : by); }
    const all = [...names.values()], shown = all.slice(0, all.length > 4 ? 3 : 4), more = all.length - shown.length, last = [];
    if (more) last.push(`${more} others`); else if (replies.some(n => !own(n) && !String(n.by || '').trim())) last.push(all.length ? 'somebody without a name' : 'somebody who gave no name');
    if (replies.some(own)) last.push('you');
    return listed([...shown, ...last]);
  }
  app.mayDelete = async list => {
    if (!list.some(app.repliedTo)) return true;
    const talks = list.map(repliesOn).filter(t => t.length), n = talks[0].length, some = talks.length, all = some === list.length, by = writers(talks.flat());
    const pick = list.length === 1
      ? await app.ui.choose(`Delete a markup with ${n} ${n === 1 ? 'reply' : 'replies'}?`, `By ${by}. ${n === 1 ? 'It is' : 'They are'} deleted with it.`, ['Delete', 'Keep it'])
      : await app.ui.choose(`Delete ${list.length} markups?`, `${all ? `${some === 2 ? 'Both' : 'All'} of them have` : `${some} of them ${some === 1 ? 'has' : 'have'}`} ${some === 1 && n === 1 ? 'a reply' : 'replies'}, by ${by}.`, ['Delete', 'Keep them']);
    return pick === 0;
  };
}
