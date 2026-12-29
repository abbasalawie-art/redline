// Two people with one PDF: it goes back and forth ten times, and each time whoever has it does a handful of things with it, of everything there is: markups, pins with
// trades and dates, replies, stamps, counts, lists that go out, sheets turned, moved and added. After every hop the other sees what the first saw, letter for
// letter: nothing lost, nothing doubled, and what somebody made or said is still theirs. Words that one has begun and not sent wait for the file to come back, and
// who goes on in a copy that has been sent finds that copy beside the one that comes back.
//   node tests/heavy/two-people-test.mjs [--runs 4] [--hops 20] [--steps 7] [--seed 1] [--ipad | --phone] [--dark] [--size 1680x950] [-v]
import { begin, dice, report } from '../life.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; }, has = k => args.includes(k), RUNS = Number(opt('--runs', 4)), HOPS = Number(opt('--hops', 20)), STEPS = Number(opt('--steps', 7)), SEED = Number(opt('--seed', 1));
const life = await begin({ ipad: has('--ipad'), phone: has('--phone'), dark: has('--dark'), ...(opt('--size') ? { size: opt('--size').split('x').map(Number) } : null) }), r = report(has('-v')), { ok } = r;
const NAMES = ['M. Tester', 'A. Colleague'], WORDS = ['Move this light', 'Exit sign missing', 'Check with the architect', 'Is this the right fitting?', 'To be confirmed on site', 'Second one\nwith two lines', 'Größe 300 × 60 – ok'], TRADES = ['Electrical', 'Fire', 'Hydraulic'];

/** What differs between the two, in words. */
function differs(a, b) {
  const out = [], of = (l, m) => (m.group ? l.filter(y => y.group === m.group).map(y => y.id).sort().join() : '');          // a group may have another name afterwards: it is who is in it
  if (a.pages !== b.pages) out.push(`${b.pages} pages, not ${a.pages}`);
  for (const m of a.marks) {
    const x = b.marks.find(y => y.id === m.id), n = b.marks.filter(y => y.id === m.id).length; if (n !== 1) { out.push(`${m.t} "${m.says}" on ${m.page} is there ${n} times`); continue; }
    for (const k of Object.keys(m)) if (k === 'talk' ? JSON.stringify(a.said[m.id]) !== JSON.stringify(b.said[m.id]) : k === 'group' ? of(a.marks, m) !== of(b.marks, x) : k === 'x' || k === 'y' ? Math.abs(m[k] - x[k]) > 0.6 : JSON.stringify(m[k]) !== JSON.stringify(x[k])) out.push(`${m.t} "${m.says}" on ${m.page}: ${k} is ${JSON.stringify(k === 'talk' ? b.said[m.id] : x[k])}, not ${JSON.stringify(k === 'talk' ? a.said[m.id] : m[k])}`);
    if (a.whose[m.id] !== b.whose[m.id]) out.push(`${m.t} "${m.says}" on ${m.page} is of ${b.whose[m.id] || 'nobody'}, not of ${a.whose[m.id]}`);
  }
  for (const m of b.marks) if (!a.marks.some(y => y.id === m.id)) out.push(`${m.t} "${m.says}" on ${m.page} has come from nowhere`);
  const order = l => l.map((m, i) => [m, i]).sort((x, y) => x[0].page - y[0].page || x[1] - y[1]).map(x => x[0].id).join(); if (!out.length && order(a.marks) !== order(b.marks)) out.push('another order');
  if (JSON.stringify(a.scale) !== JSON.stringify(b.scale)) out.push(`scale ${JSON.stringify(b.scale)}, not ${JSON.stringify(a.scale)}`); if (JSON.stringify(a.handed) !== JSON.stringify(b.handed)) out.push(`lists ${JSON.stringify(b.handed)}, not ${JSON.stringify(a.handed)}`);
  // A PDF says what job it is of only where trades are in it.
  if (a.marks.some(m => m.trade) && ['number', 'rev'].some(k => a.job && a.job[k] && a.job[k] !== (b.job || {})[k])) out.push(`job ${JSON.stringify(b.job)}, not ${JSON.stringify(a.job)}`);
  return out;
}
const reading = p => p.run(() => { const { doc, job } = window.redline; return { ...window.W.read(), whose: window.W.whose(), said: window.W.said(), job: doc.job ? { number: doc.job.number || '', rev: doc.job.rev || '' } : job ? null : null }; });

const FILES = ['test-symbols.pdf', 'revu-reply.pdf', 'test-symbols.pdf', 'revu-like.pdf', 'test-symbols.pdf', 'defects-theirs.pdf', 'test-form.pdf'];
async function walk(both, seed) {
  const R = dice(seed), int = n => Math.floor(R() * n), any = l => l[int(l.length)]; let sent = null, trail = []; const base = FILES[seed % FILES.length], symbols = /symbols/.test(base);
  for (const [i, p] of both.entries()) await p.run(async name => { const app = window.redline; app.ui.closeSheet(); window.T.snaps(false); for (const d of await window.W.docs()) await app.removeStored(d.id); for (const k of ['me', 'jobs', 'trades', 'lists', 'reviewStamps', 'reviewStamp']) delete app.prefs[k]; app.savePrefs(); app.me.set({ name, firm: name === 'M. Tester' ? 'Example Engineers' : 'Emu Electrical' }); }, NAMES[i]);
  const on = [null, null], waits = [new Map(), new Map()];          // what each has begun to answer and not sent: by the markup
  for (let hop = 0; hop < HOPS; hop++) {
    const who = hop % 2, p = both[who], me = NAMES[who]; await p.send('Page.bringToFront');
    if (!sent) await p.run(async url => { await window.W.STEPS.open({ name: 'Rev A.pdf', url }); window.redline.job.set({ number: '2411', address: '45 Example Street', rev: 'A' }); }, `/tests/${base}`);
    else {
      await p.run(async b => { await window.redline.openBytes('Rev A.pdf', Uint8Array.from(atob(b), c => c.charCodeAt(0))); await window.W.still(); await window.redline.saveNow(); }, sent.file);
      const got = await reading(p), d = differs(sent.was, got); if (!ok(!d.length, `seed ${seed}, hop ${hop}, ${me} opens it: ${d.length ? d.slice(0, 4).join(' | ') : 'as it was sent'}`)) return console.log(`      after ${trail.slice(-9).join(' > ')}`);
      // The words begun here and not sent go to the same markups. If one of these is gone, or this copy was gone on with, that copy stays, with its words.
      const l = await p.run(() => window.W.kept()), now = l.find(x => x.id === got.id), old = l.filter(x => x !== now), stays = !!on[who] || [...waits[who].keys()].some(id => !got.marks.some(m => m.id === id)), words = [...waits[who]].map(([id, w]) => [`reply:${id}`, w]).sort();
      ok(!!now && l.length === (stays ? 2 : 1), `seed ${seed}, hop ${hop}: ${me} has it ${stays ? 'twice, with the copy that was gone on with or has words for what is gone' : 'once'} (${l.length})`);
      // Of a markup that was deleted there they are kept as well, for an Undo.
      const has = x => (x ? x.drafts.filter(([k]) => x.marks.some(m => k === `reply:${m.id}`)) : null); ok(JSON.stringify(has(stays ? old[0] : now)) === JSON.stringify(words) && (!stays || !now.drafts.length), `seed ${seed}, hop ${hop}: what ${me} has begun to write is there (${JSON.stringify(l.map(x => x.drafts))}, ${JSON.stringify(words)})`);
      if (on[who]) { ok(on[who].marks.every(id => old[0] && old[0].marks.some(m => m.id === id)) && on[who].more.every(id => !got.marks.some(m => m.id === id)), `seed ${seed}, hop ${hop}: all that ${me} went on with is in that copy`); on[who] = null; }
      if (stays) { waits[who].clear(); for (const x of old) await p.run(id => window.redline.removeStored(id), x.id); }
    }
    for (let i = 0; i < STEPS; i++) {
      const s = await p.run(() => ({ ...window.W.read(), whose: window.W.whose() })), free = s.marks.filter(m => m.t !== 'count'), pins = s.marks.filter(m => m.t === 'pin'), here = free.filter(m => m.page === s.at), at = { x: 120 + int(500), y: 120 + int(350) }, count = s.marks.find(m => m.t === 'count' && m.left.length), tried = {
        draw: [4, () => ({ tool: any(['rect', 'cloud', 'arrow']), ...at, w: 70, h: 50 })], text: [2, () => ({ ...at, says: any(WORDS) })], pin: [5, () => at], note: [4, () => pins.length && { id: any(pins).id, says: `${any(WORDS)} ${int(99)}` }],
        trade: [4, () => pins.length && { ids: [any(pins).id, any(pins).id], what: any([{ trade: any(TRADES) }, { due: `2031-0${1 + int(9)}-11` }, { status: any(['fixed', 'rejected']) }]) }], say: [8, () => free.length && { id: any(free).id, says: `${any(WORDS)} ${int(99)}`, open: R() < 0.3 }],
        half: [3, () => free.length && { id: any(free).id, says: `Half ${int(99)}` }], reword: [3, () => { const m = any(free.filter(x => x.talk.some(t => t[0] === me))); return m && { id: m.id, k: m.talk.findLastIndex(t => t[0] === me), says: `In other words ${int(99)}` }; }],
        pick: [3, () => here.length && { ids: [any(here).id] }], go: [4, () => ({ page: int(s.pages) })], stamps: [1, () => s.pages > 1 && s.marks.filter(m => m.set).length < 2 * s.pages && { which: int(3) }], count: [1, () => symbols && s.at === 0 && !s.marks.some(m => m.t === 'count') && hop < 2 && { truth: true }], answer: [3, () => count && { id: count.id, says: [true, false] }],
        unsay: [1, () => { const m = any(free.filter(x => x.talk.length && x.talk.at(-1)[0] === me)); return m && { id: m.id }; }], group: [2, () => here.length > 1 && { ids: [any(here).id, any(here).id] }], order: [2, () => here.length && { ids: [any(here).id], to: any(['front', 'back']) }], color: [2, () => { const m = any(here.filter(x => ['rect', 'cloud', 'arrow'].includes(x.t) && !x.group)); return m && { ids: [m.id], to: any(['#2563eb', '#16a34a']) }; }],
        paste: [2, () => { const m = any(here.filter(x => !x.set && x.t !== 'ext')); return m && { ids: [m.id], page: int(s.pages), same: true }; }], del: [1, () => free.length > 6 && here.length && { ids: [any(here).id] }], blank: [1, () => s.pages < 12 && {}], drop: [1, () => s.pages > 4 && {}], dim: [2, () => (s.scale[0] || s.scale[1].some(([i]) => Number(i) === s.at)) && { tool: 'dim', ...at, w: 90, h: 0 }],
        turn: [1, () => ({ q: 1 })], later: [1, () => s.at < s.pages - 1 && {}], add: [1, () => s.pages < 12 && { url: '/tests/test-2page.pdf' }], hand: [2, () => { const t = any(TRADES); return pins.some(m => m.trade === t) && { trade: t }; }], scale: [1, () => ({ mpp: 0.0176389 * (1 + int(3)), all: false })], undo: [2, () => s.undo > 1 && { n: 1 }],
      };
      let what, how = null; for (let k = 0; !how && k < 60; k++) { what = any(Object.keys(tried).flatMap(x => Array(tried[x][0]).fill(x))); how = tried[what][1](); } if (what === 'count') { const t = await p.run(async () => (await (await fetch('/tests/test-symbols.json')).json()).E101.D1[7]); how = { x: t[0], y: t[1] }; }
      trail.push(`${me.slice(0, 1)} ${what}`); if (has('-v')) console.log(`  ${me} ${what} ${JSON.stringify(how).slice(0, 100)}`);
      if (what === 'pick') { await p.run(async o => { await window.W.STEPS.pick(o); const all = window.redline.picked(); if (Math.random() < 2 && all.length === 1) window.redline.nudge(9, 6); }, how); continue; }
      if (['group', 'order', 'color', 'paste', 'del'].includes(what)) await p.run((n, o) => (async () => {          // of what is picked, with all that is grouped with it
        const { STEPS } = window.W; await STEPS.pick(o); if (n === 'paste') { await STEPS.copy(); await STEPS.go({ page: o.page }); } await STEPS[n](o);
      })(), what, how); else await p.run((n, o) => window.W.STEPS[n](o), what === 'dim' ? 'draw' : what, how); if (what === 'half') waits[who].set(how.id, how.says); if (what === 'say' && how.open) waits[who].delete(how.id);
      if (p.errors.length) return ok(false, `seed ${seed}, hop ${hop}, ${what}: error in the page: ${p.errors.splice(0)[0].slice(0, 400)}`);
    }
    const was = await reading(p), mine = await p.run(() => window.redline.markups.filter(m => m.by).length); void mine; await p.run(() => window.redline.saveNow());
    const file = await p.run(async () => { const app = window.redline, b = await app.buildPdf({ photoPages: false }); app.markSaved(b); await app.saveNow(); let s = ''; for (let i = 0; i < b.length; i += 3e4) s += String.fromCharCode(...b.subarray(i, i + 3e4)); return btoa(s); });
    for (const [id, w] of waits[who]) if (!was.drafts.some(([k, t]) => k === `reply:${id}` && t === w)) { if (was.marks.some(m => m.id === id)) ok(false, `seed ${seed}, hop ${hop}: "${w}" is no longer there`); else waits[who].delete(id); }
    sent = { was, file };
    if (hop && R() < 0.2) { const o = { tool: 'rect', x: 150 + int(300), y: 150 + int(200), w: 180, h: 130 }; trail.push(`${me.slice(0, 1)} goes on`); await p.run(async o => { await window.W.STEPS.draw(o); await window.redline.saveNow(); }, o); const now = await reading(p); on[who] = { id: now.id, marks: now.marks.map(m => m.id), more: now.marks.filter(m => !was.marks.some(y => y.id === m.id)).map(m => m.id) }; if (on[who].more.length !== 1) throw new Error('nothing was drawn'); }
  }
  return sent.was;
}
try {
  let p = await life.up(); p.with = { W: 'walk-set.js' };
  for (let i = 0; i < RUNS; i++) {
    const seed = SEED + i, t = Date.now(), was = r.failed; let both = [];
    try { both = [await life.somebody(p), await life.somebody(p)]; for (const q of both) await q.open(); const end = await walk(both, seed); console.log(`${r.failed === was ? 'good ' : 'FAIL '} seed ${seed}, ${Math.round((Date.now() - t) / 1000)} s${end ? `: ${end.marks.length} markups, ${end.marks.reduce((s, m) => s + m.talk.length, 0)} replies, ${end.pages} sheets after ${HOPS} hops` : ''}`); } catch (e) { ok(false, `seed ${seed}: ${e.stack || e.message}`); }
    for (const q of both) { await q.send('Page.close').catch(() => {}); q.end(); }
  }
  p.end();
} catch (e) { ok(false, e.stack || e.message); }
await life.end(); console.log(r.failed ? `${r.failed} of ${r.n} FAILED` : `all ${r.n} good`); process.exit(r.failed ? 1 : 0);
