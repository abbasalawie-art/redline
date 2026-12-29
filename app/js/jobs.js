// The job a drawing belongs to: number, site and revision, and the firms on it, trade by trade.
//
// The drawing itself holds the number, the site and the revision (doc.job, as before 0.8). What the next drawing of the same job can use is
// kept with the settings, prefs.jobs = [{ key, number, address, rev, at, firms: { Electrical: { firm, contact, email, phone, at } }, used }], so that
// it is typed once. A drawing with neither number nor site keeps its firms for itself, in doc.trades beside what is noted there of the lists.
//
// `used` is when a drawing of the job was last in view or worked on, and says only which job comes first. `at` is when the number and the site, or
// the firm for that trade, were last typed: of two copies of a job that says which one is right. A firm that was taken off stays as { at }.
import { ofTrade, tradeKey } from './trades.js';

const MOST = 40, SHOWN = 4, FIRM = ['firm', 'contact', 'email', 'phone'];
const words = v => String(v ?? '').trim().slice(0, 200);
/** Which job it is: the number, else the site. '' for a drawing that has neither. */
export const jobKey = job => (words(job && job.number) || words(job && job.address)).toLowerCase();
export const jobText = job => [words(job && job.number), words(job && job.address)].filter(Boolean).join(' · ');
const firmOf = f => Object.fromEntries(FIRM.map(k => [k, words(f && f[k])]).filter(([, v]) => v));
const named = f => Object.keys(firmOf(f)).length > 0;
/** The firms in `more` go to where there is none for that trade yet, nor one was taken off. Gives the trades that went. */
function addFirms(firms, more) { const went = []; for (const [t, f] of Object.entries(more || {})) if (!ofTrade(firms, t) && named(f)) { firms[t] = firmOf(f); went.push(t); } return went; }

const at = x => Number(x && x.at) || 0, sorted = list => list.sort((a, b) => (b.used || 0) - (a.used || 0)).slice(0, MOST);          // the one not used for longest goes first
/** Two lists of jobs as one, each job once: what was typed last counts, whichever was used last, and no firm is lost. */
export function mergeJobs(...lists) {
  const all = new Map();
  for (const j of sorted(lists.flat().filter(j => j && typeof j === 'object' && jobKey(j)))) {
    const key = jobKey(j), there = all.get(key);
    if (!there) { all.set(key, { ...j, key, number: words(j.number), address: words(j.address), firms: { ...(j.firms || {}) } }); continue; }
    if (at(j) > at(there)) for (const k of ['number', 'address', 'rev', 'at']) { if (words(j[k])) there[k] = j[k]; } else if (!there.address) there.address = words(j.address);
    for (const [t, f] of Object.entries(j.firms || {})) if (at(f) > at(ofTrade(there.firms, t))) there.firms[tradeKey(there.firms, t)] = { ...f };
    addFirms(there.firms, j.firms);
  }
  return [...all.values()];
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), fields = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** What changed on either side since `was`, field by field. Changed on both it is mine; the numbers in here are times, and of those it is the later one. */
function both(was, mine, theirs) {
  if (same(mine, theirs) || same(theirs, was)) return mine;
  if (same(mine, was)) return theirs;
  if (typeof mine === 'number' && typeof theirs === 'number') return Math.max(mine, theirs);
  if (!fields(mine) || !fields(theirs)) return mine;
  return Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(theirs)])].map(k => [k, both((was || {})[k], mine[k], theirs[k])]).filter(([, v]) => v !== undefined));
}
/** The jobs as two windows of the browser have them. `was`: as this window last read them, so that one that only goes on working does not undo what was put right in the other. */
export function joinJobs(was, mine, theirs) {
  const [w, m, t] = [was, mine, theirs].map(list => new Map((list || []).filter(jobKey).map(j => [jobKey(j), j]))), out = [];
  for (const k of new Set([...m.keys(), ...t.keys()])) {
    const [a, b, c] = [w, m, t].map(x => x.get(k)), gone = b && c && [b, c].flatMap(j => Object.entries(j.firms || {})).filter(([, f]) => !named(f));
    if (!b || !c) { if (!a || !same(a, b || c)) out.push(b || c); continue; }          // taken out in one of them, and not touched since in the other
    const j = both(a, b, c);
    // A firm is taken off, or it is there: never half of it.
    for (const [x] of gone) { const [f, g] = [b.firms[x], c.firms[x]]; j.firms[x] = same(f, g) || at(f) >= at(g) ? f || g : g; }
    out.push(j);
  }
  return sorted(out);
}

export function initJobs(app) {
  const h = (...a) => app.ui.h(...a);
  const job = () => (app.doc && app.doc.job) || {}, key = () => jobKey(job()), all = () => mergeJobs(app.prefs.jobs || []), find = (list, k) => list.find(j => j.key === k);
  // drawing → { key, used } of a job that was typed for the first time in it, as this drawing left it: typed anew it is that job put right, not another
  // one. Unless it has been used since by another drawing, here or in another window: then it is that one's job as well.
  const fresh = new Map();
  const store = list => { app.prefs.jobs = mergeJobs(list); app.savePrefs(); };
  const later = list => Math.max(Date.now(), ...list.map(j => (j.used || 0) + 1));          // two of the same moment still have an order

  /** Note the drawing's job among the jobs, as the one used last, and give that entry; storing the list is for whoever asks. `typed`: just now, so it counts for more than what is there. */
  function noted(list, k, typed = false) {
    let j = find(list, k);
    if (!j) list.unshift(j = { key: k, number: '', address: '', firms: {} });
    const { number, address, rev } = job(), f = fresh.get(app.doc.id), mine = f && f.key === k;
    for (const [f, v] of Object.entries({ number, address, rev })) if (words(v) && (typed || !words(j[f]))) j[f] = words(v);
    if (typed) j.at = Date.now();
    if (mine && f.used !== j.used) fresh.delete(app.doc.id);
    j.used = later(list);
    if (mine) f.used = j.used;
    return j;
  }

  function set({ number, address, rev } = {}) {
    if (!app.doc) return;
    const was = { ...job() }, k0 = key(), list = all(), now = { ...was };
    if (number != null) now.number = words(number);
    if (address != null) now.address = words(address);
    if (rev != null) { if (words(rev)) now.rev = words(rev); else delete now.rev; }
    // The number of a job that is known brings its site along.
    const known = now.number && now.number !== words(was.number) && find(list, now.number.toLowerCase());
    if (known && !now.address) now.address = known.address;
    if (['number', 'address', 'rev'].every(k => words(now[k]) === words(was[k]))) return;
    app.doc.job = now;
    const k = key();
    if (k) {
      const isNew = !find(list, k), f = fresh.get(app.doc.id), j = noted(list, k, true);
      if (k0 && k0 !== k) {
        const old = find(list, k0), mended = !!old && !!f && f.key === k0 && f.used === old.used;
        // Typed wrong a moment ago, or first the site and then the number: it is the same job, with what was noted for it.
        // Not if there was a job of that name already and firms are noted for this one: then somebody went over to another job, and its firms are not theirs.
        // (A number that is added to the site goes over to nothing.) What does not come along, as the job has another firm for that trade, stays where it is.
        const sited = !words(was.number) && words(was.address) === words(now.address), other = !isNew && !sited && mended && Object.values(old.firms).some(named);
        if (old && !other && (mended || sited)) { addFirms(j.firms, old.firms); if (mended && Object.entries(old.firms).every(([t, f]) => !named(f) || same(firmOf(f), firmOf(ofTrade(j.firms, t))))) list.splice(list.indexOf(old), 1); }
      }
      if (isNew) fresh.set(app.doc.id, { key: k, used: j.used }); else if (k !== k0) fresh.delete(app.doc.id);
      if (!k0) settleIn(j);
      store(list);
    }
    app.saveSoon();
    app.emit('job');
  }
  /** The drawing has a job now: its firms go there, and nothing there is written over. True if any went. */
  function settleIn(j) {
    const own = app.doc.trades;
    if (!own) return false;
    const went = addFirms(j.firms, own);
    for (const t of went) own[t] = Object.fromEntries(Object.entries(own[t]).filter(([k]) => !FIRM.includes(k)));
    clean();
    return went.length > 0;
  }
  function clean() { const own = app.doc.trades; if (!own) return; for (const t of Object.keys(own)) if (!Object.keys(own[t]).length) delete own[t]; if (!Object.keys(own).length) app.doc.trades = null; }

  const firmsIn = firms => Object.fromEntries(Object.entries(firms || {}).filter(([, f]) => named(f)).map(([t, f]) => [t, firmOf(f)]));
  /** The firms on the job of this drawing, or on another job that is asked for. What a drawing has of its own is known as well until the job has it (settleIn). */
  const firms = (other = null) => {
    if (!other && !app.doc) return {};
    const k = other ? jobKey(other) : key(), known = { ...(k && (find(all(), k) || {}).firms) };
    if (!other) addFirms(known, app.doc.trades);
    return firmsIn(known);
  };
  /** Change several firms in one go: { trade: { firm, contact, ... } }. What is not named stays, and what is named empty goes. */
  function change(more) {
    if (!app.doc) return;
    const was = JSON.stringify(firms()), k = key(), now = Date.now(), put = (into, name, f) => {
      const t = tradeKey(into, name), { firm, contact, email, phone, ...rest } = into[t] || {}, one = firmOf({ firm, contact, email, phone, ...f });
      if (k && same(one, firmOf({ firm, contact, email, phone }))) return;
      into[t] = { ...rest, ...one, ...(k && { at: now }) };
      if (!Object.keys(into[t]).length) delete into[t];
    };
    const list = k ? all() : null, j = k ? noted(list, k) : null;
    let went = false;          // from the drawing to the job: that has to be kept even if nothing else is new
    if (k) went = settleIn(j); else app.doc.trades ||= {};
    for (const [t, f] of Object.entries(more)) put(k ? j.firms : app.doc.trades, t, f);
    if (k) { if (!went && JSON.stringify(firmsIn(j.firms)) === was) return; store(list); } else { clean(); if (JSON.stringify(firms()) === was) return; app.saveSoon(); }
    app.emit('job');
  }

  app.job = {
    get key() { return key(); },
    get now() { const j = job(); return { number: words(j.number), address: words(j.address), rev: words(j.rev) }; },
    get recent() { return all().slice(0, SHOWN).map(({ number, address }) => ({ number, address })); },
    set, firms,
    setFirm: (trade, fields) => change({ [trade]: fields }),
    /** Names of firms that came with a PDF: only where there is none. */
    fill(names) { const has = firms(), more = Object.entries(names || {}).filter(([t, n]) => words(n) && !(ofTrade(has, t) || {}).firm); if (more.length) change(Object.fromEntries(more.map(([t, n]) => [t, { firm: n }]))); },
    /**
     * The last jobs as buttons, for above the boxes of number and site. One press fills both; `done` is told, so that the boxes show it. `typed()`:
     * what is in them now. Of a job that has only a number, a site that somebody typed for this drawing stays; one that came with another job goes with it.
     */
    chips(done, typed = () => ({})) {
      const others = all().filter(j => j.key !== key()).slice(0, SHOWN);
      let given = words(job().number) ? { ...job() } : {};          // what stands there because of a job
      const take = j => { const here = typed(), own = k => (words(here[k]) === words(given[k]) ? '' : words(here[k])), got = { number: words(j.number) || own('number'), address: words(j.address) || own('address') }; given = { number: j.number, address: j.address }; set(got); if (done) done(got); };
      return h('div', { class: 'field job-chips', hidden: !others.length }, h('label', {}, 'Recent jobs'), h('div', { class: 'names', role: 'group', 'aria-label': 'Recent jobs' }, others.map(({ number, address }) =>
        h('button', { type: 'button', class: 'btn slim', onclick: () => take({ number, address }) }, jobText({ number, address })))));
    },
  };
  // A drawing that comes up with a job, one of 0.7 as well: the next one can have it from here. Not from one that is only looked at in passing: a
  // folder of them would fill the list, and a drawing whose firms had gone to the job would no longer be as it came, and stay (passing.js).
  app.on('doc', () => { const k = key(); if (!k || (app.isPassing && app.isPassing(app.doc.id))) return; const list = all(); settleIn(noted(list, k)); store(list); });
}
