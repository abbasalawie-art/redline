// What belongs to a drawing besides its markups, in one list: scale, job, form answers, trades, overlay, words not sent.
//
// Whoever puts two copies of a drawing together goes through here, so that nothing is forgotten when something new is kept with a drawing:
// bringing markups to a new revision (carry.js), a backup (backup.js), later a newer copy in OneDrive. The rule is the same for all of it:
// mine goes along where the other side still has what I started from; where both have changed it theirs stays, and it is said which two there are.
import { scaleLabel } from './scales.js';
import { timeText } from './days.js';
import { jobText } from './jobs.js';
import { HANDED, onceEach } from './trades.js';

const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const none = v => v === undefined || v === null || v === '';
const same = (a, b) => (none(a) && none(b)) || JSON.stringify(a) === JSON.stringify(b);
const some = o => Object.keys(o || {}).length > 0;

/**
 * Field by field. `both` gets { name, mine, theirs, path, value }: the words for each side, where it stands in the whole, and mine as it is,
 * for whoever is told to take mine after all. `name(field)` and `say(value, field)` give the words; without a name nothing is asked.
 */
export function joinFields(was, mine, theirs, name, say = v => (none(v) ? 'nothing' : String(v))) {
  const value = copy(theirs) || {}, both = [];
  for (const k of new Set([was, mine, theirs].flatMap(o => Object.keys(o || {})))) {
    const [w, m, t] = [was, mine, theirs].map(o => (o || {})[k]);
    if (same(m, t) || same(m, w)) continue;
    if (!same(t, w)) { const n = name && name(k); if (n) both.push({ name: n, mine: say(m, k), theirs: say(t, k), path: [k], value: copy(m) }); continue; }
    if (m === undefined || (none(m) && !(k in value))) delete value[k]; else value[k] = copy(m);
  }
  return { value, both };
}
const inside = (k, both) => both.map(b => ({ ...b, path: [k, ...b.path] }));

/** Number and site are one thing: the site of one job is never put to the number of another. */
export function joinJob({ was = {}, mine = {}, theirs = {} }) {
  const w = was || {}, m = mine || {}, t = theirs || {}, parts = ['number', 'address'], of = j => Object.fromEntries(parts.filter(k => k in j).map(k => [k, j[k]]));
  const fits = !none(m.number) && same(m.number, t.number) ? true : parts.every(k => none(m[k]) || none(t[k]) || same(m[k], t[k])), here = parts.every(k => same(m[k], w[k])), there = parts.every(k => same(t[k], w[k]));
  let got = { value: of(t), both: [] };
  if (fits) got = joinFields(of(w), of(m), of(t), k => (k === 'number' ? 'Job number' : 'Site'));
  else if (!here && there) got = { value: of(m), both: [] };
  else if (!here) got.both.push({ name: 'Job', mine: jobText(m), theirs: jobText(t) || 'nothing', path: [], value: copy(of(m)) });
  const rev = joinFields({ rev: w.rev }, { rev: m.rev }, none(t.rev) ? {} : { rev: t.rev }, () => 'Revision');
  return { value: { ...got.value, ...rev.value }, both: [...got.both, ...rev.both] };
}

const when = l => (l && l.last && l.last.at ? timeText(l.last.at) : 'none');
/** The same with every trade written one way: theirs, or else mine. */
function alikeIn({ was, mine, theirs }) { const t = onceEach(theirs), m = onceEach(mine, t); return { was: onceEach(was, { ...m, ...t }), mine: m, theirs: t }; }
/** For each trade its firm, field by field, and what was handed over to it, which is one thing. */
export function joinTrades(sides) {
  const { was, mine, theirs } = alikeIn(sides), value = copy(theirs), both = [], cut = (t = {}, list) => Object.fromEntries(Object.entries(t).filter(([k]) => HANDED.includes(k) === list));
  for (const trade of new Set([was, mine, theirs].flatMap(o => Object.keys(o)))) {
    const [w, m, t] = [was, mine, theirs].map(o => o[trade] || {});
    const firm = joinFields(cut(w, false), cut(m, false), cut(t, false), k => `${trade}, ${k}`), [lw, lm, lt] = [w, m, t].map(x => cut(x, true));
    let list = lt;
    if (!same(lm, lt) && !same(lm, lw)) { if (same(lt, lw)) list = lm; else both.push({ name: `${trade}, last list`, mine: when(lm), theirs: when(lt), path: [trade], value: copy(lm) }); }
    const all = { ...firm.value, ...copy(list) };
    if (some(all)) value[trade] = all; else delete value[trade];
    both.push(...inside(trade, firm.both));
  }
  return { value, both };
}

/** A newer copy out of a file takes the place of one that was here: what the file says counts, but a list handed over later than the last one it knows of is the last. */
export function newerTrades(here, file) {
  const { mine, theirs } = alikeIn({ mine: here, theirs: file }), at = (o, t) => Number(((o[t] || {}).last || {}).at) || 0;
  const was = Object.fromEntries(Object.entries(theirs).filter(([t]) => at(mine, t) > at(theirs, t)).map(([t, x]) => [t, Object.fromEntries(Object.entries(x).filter(([k]) => HANDED.includes(k)))]));
  return joinTrades({ was, mine, theirs }).value;
}

/** Words that nobody has sent yet are never given up for others: two different ones on the same markup are both there, one under the other. */
export function joinDrafts({ was, mine, theirs }) {
  const value = copy(theirs) || {}, text = (o, k) => ((o || {})[k] || {}).text || '';
  for (const k of new Set([...Object.keys(was || {}), ...Object.keys(mine || {})])) {
    const [w, m, t] = [was, mine, theirs].map(o => text(o, k));
    if (m === t || m === w) continue;
    if (t === w || !t || m.includes(t)) { if (m) value[k] = copy(mine[k]); else if (t === w) delete value[k]; } else if (m && !t.includes(m)) value[k] = { text: `${t}\n${m}`, at: Math.max(mine[k].at || 0, theirs[k].at || 0) };
  }
  return { value, both: [] };
}

export function initKeeps(app) {
  const all = [], sheet = i => { const l = app.sheets.label(Number(i)); return l.number || l.name; }, laid = o => (o && Array.isArray(o.layers) ? o.layers.map(l => l.name).join(', ') : '') || 'none';
  /** Something else that is kept with a drawing: how it is read from one and put into one, and how two of them come together. */
  const add = keep => { all.push({ ...keep, join: keep.join || (({ was, mine, theirs }) => {
    if (same(mine, theirs) || same(mine, was)) return { value: copy(theirs), both: [] };
    return same(theirs, was) ? { value: copy(mine), both: [] } : { value: copy(theirs), both: [{ name: keep.name, mine: (keep.say || String)(mine), theirs: (keep.say || String)(theirs), path: [], value: copy(mine) }] };
  }) }); };

  add({ key: 'scale', name: 'Scale', of: d => d.scale || { def: null, pages: {} }, put: (d, v) => { d.scale = v; }, join({ was, mine, theirs }) {
    const [w, m, t] = [was, mine, theirs].map(s => s || {}), { pages: wp, settled: ws, ...wr } = w, { pages: mp, settled: ms, ...mr } = m, { pages: tp, settled: ts, ...tr } = t;
    const rest = joinFields(wr, mr, tr, k => (k === 'def' ? 'Scale for all sheets' : ''), scaleLabel), pages = joinFields(wp, mp, tp, i => `Scale for ${sheet(i)}`, scaleLabel), settled = joinFields(ws, ms, ts);
    return { value: { def: null, ...rest.value, pages: pages.value, ...(some(settled.value) ? { settled: settled.value } : {}) }, both: [...rest.both, ...inside('pages', pages.both)] };
  } });
  add({ key: 'job', name: 'Job', of: d => d.job || {}, put: (d, v) => { d.job = { number: '', address: '', ...v }; }, join: joinJob });
  add({ key: 'forms', name: 'Form answers', of: d => d.form || {}, put: (d, v) => { d.form = v; }, join: ({ was, mine, theirs }) => joinFields(was, mine, theirs, k => k, v => (v === true ? 'ticked' : v === false ? 'not ticked' : none(v) ? 'empty' : Array.isArray(v) ? v.join(', ') : String(v))) });
  add({ key: 'trades', name: 'Trades', of: d => d.trades || {}, put: (d, v) => { d.trades = some(v) ? v : null; }, join: joinTrades });
  // `of` says for how many pages it was stored (metaOf in main.js): it is no part of the overlay.
  add({ key: 'over', name: 'Overlay', of: d => { if (!d.over) return null; const { of, ...over } = d.over; return over; }, put: (d, v) => { d.over = v || null; }, say: laid });
  add({ key: 'drafts', name: 'Replies not finished', of: d => d.drafts || {}, put: (d, v) => { d.drafts = some(v) ? v : null; }, join: joinDrafts });

  app.keeps = {
    all, add,
    /** All of it as it stands in a drawing, open or as it is stored: copies. */
    standing: doc => Object.fromEntries(all.map(k => [k.key, copy(k.of(doc))])),
    /** `was`: what both came from ({} if that is not known), `mine` and `theirs`: standing() of each. Nothing is written anywhere. */
    join(was, mine, theirs) {
      const values = {}, both = [];
      for (const k of all) { const got = k.join({ was: (was || {})[k.key], mine: (mine || {})[k.key], theirs: (theirs || {})[k.key] }); values[k.key] = got.value; both.push(...got.both.map(b => ({ key: k.key, ...b }))); }
      return { values, both };
    },
  };
}
