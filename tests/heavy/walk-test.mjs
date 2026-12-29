// A walk of random steps over everything a person can do with drawings, and beside it an account of what should be there, kept here and not by the app: which
// markups, on which sheet, at which place, in which order, with which words; what Undo and Redo bring back; which words are not sent yet. After every step
// the two are put side by side. In between the page is loaded anew or killed, and a second window takes the drawing over and gives it back. At the end all
// of it goes into a PDF and is opened from there.
//   node tests/heavy/walk-test.mjs [--runs 5] [--steps 200] [--seed 1] [--ipad | --phone] [--dark] [--size 1680x950] [--one step] [-v]
// Each run has a number of its own (its seed), said with every difference: --seed <that> --runs 1 walks it again.
import { begin, dice, report, wait } from '../life.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; }, has = k => args.includes(k);
const RUNS = Number(opt('--runs', 5)), STEPS = Number(opt('--steps', 200)), SEED = Number(opt('--seed', 1)), ipad = has('--ipad'), phone = has('--phone'), loud = has('-v'), r = report(false), { ok } = r;
const life = await begin({ ipad, phone, dark: has('--dark'), ...(opt('--size') ? { size: opt('--size').split('x').map(Number) } : null) });
const copy = o => JSON.parse(JSON.stringify(o)), COLOURS = ['#e11d2a', '#2563eb', '#16a34a'], TRADES = ['Electrical', 'Fire', 'Hydraulic'], WORDS = ['Move this light', 'Exit sign missing', 'Check with the architect', 'Is this the right fitting?', 'Cable tray clashes with duct', 'To be confirmed on site', 'Second one\nwith two lines', 'Größe 300 × 60 – ok'];

/** A drawing as it should be. */
const drawing = (got, pages) => ({ id: got.id, name: got.name, pages, at: got.at, marks: got.marks, scale: got.scale, drafts: new Map(got.drafts), handed: new Map(got.handed), over: got.over, undo: [], redo: [] });
const near = (a, b, d = 0.35) => Math.abs(a - b) <= d;
/** What differs, in words; '' if nothing does. */
function differs(d, got, { most = true } = {}) {
  if (!got) return 'no drawing is up';
  const out = [], line = m => `${m.t} ${m.says.slice(0, 16)} on ${m.page}`;
  if (got.id !== d.id) return `another drawing is up: ${got.name}, not ${d.name}`;
  if (got.pages !== d.pages.length) out.push(`${got.pages} pages, not ${d.pages.length}`);
  if (got.marks.length !== d.marks.length) out.push(`${got.marks.length} markups, not ${d.marks.length}: ${d.marks.filter(m => !got.marks.some(g => g.id === m.id)).map(m => `gone ${line(m)}`).concat(got.marks.filter(g => !d.marks.some(m => g.id === m.id)).map(m => `more ${line(m)}`)).slice(0, 4).join(', ')}`);
  else d.marks.forEach((m, i) => { const g = got.marks[i]; for (const k of Object.keys(m)) if (k === 'x' || k === 'y' ? !near(m[k], g[k]) : JSON.stringify(m[k]) !== JSON.stringify(g[k])) out.push(`${i}. ${line(m)}: ${k} is ${JSON.stringify(g[k])}, not ${JSON.stringify(m[k])}`); });
  if (most) {
    if (got.odd.length) out.push(`measured at another scale than that of its sheet: ${got.odd.slice(0, 3).join(', ')}`);
    if (got.undo !== d.undo.length) out.push(`${got.undo} steps to undo, not ${d.undo.length}`); if (got.redo !== d.redo.length) out.push(`${got.redo} to redo, not ${d.redo.length}`);
    if (JSON.stringify(got.scale) !== JSON.stringify(d.scale)) out.push(`scale ${JSON.stringify(got.scale)}, not ${JSON.stringify(d.scale)}`);
    if (JSON.stringify(got.over) !== JSON.stringify(d.over)) out.push(`overlays ${got.over}, not ${d.over}`);
    const hand = [...d.handed].sort(); if (JSON.stringify(got.handed) !== JSON.stringify(hand)) out.push(`lists ${JSON.stringify(got.handed)}, not ${JSON.stringify(hand)}`);
    const words = [...d.drafts].filter(([k]) => d.marks.some(m => k === `reply:${m.id}`)).sort(); if (JSON.stringify(got.drafts) !== JSON.stringify(words)) out.push(`not sent ${JSON.stringify(got.drafts)}, not ${JSON.stringify(words)}`);
  }
  return out.slice(0, 5).join('; ');
}

async function walk(p0, seed) {
  const R = dice(seed), int = n => Math.floor(R() * n), any = l => l[int(l.length)], some = (l, n) => { const a = l.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(int(a.length), 1)[0]); return out; };
  let p = p0, D = null, trail = [], nudged = '', n = 0; const all = new Map();
  await p.run(async () => { const app = window.redline; app.ui.closeSheet(); if (app.split.on) app.split.end(); await window.T.fresh('/tests/test-symbols.pdf', 'Rev A.pdf'); await window.W.still(); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); await window.W.until(() => app.sheets.named); app.job.set({ number: '2411', address: '45 Example Street', rev: 'A' }); });
  const learn = async () => { const [got, pages] = await p.run(async () => [window.W.read(), await window.W.sizes()]); const d = drawing(got, pages); all.set(d.id, d); return d; };
  D = await learn(); const symbols = D.id, truth = JSON.parse(await p.run(async () => (await fetch('/tests/test-symbols.json')).text())).E101.D1[7];
  const bad = what => { ok(false, `seed ${seed}, step ${n}: ${what}\n        after ${trail.slice(-7).join(' > ')}`); return false; };
  const act = async (name, o = {}, on = p) => { trail.push(`${on === p ? '' : 'other window: '}${name}${Object.keys(o).length ? ` ${JSON.stringify(o).slice(0, 90)}` : ''}`); const res = await on.run(async (name, o) => { const res = await window.W.STEPS[name](o); return [res, window.W.read()]; }, name, o); if (on.errors.length) { bad(`error in the page: ${on.errors.splice(0).slice(0, 2).join(' | ').slice(0, 400)}`); } return res; };
  const step = (d = D) => { d.undo.push(copy({ marks: d.marks, scale: d.scale, over: d.over })); if (d.undo.length > 100) d.undo.shift(); d.redo = []; };
  const travel = (d, from, to, k) => { for (let i = 0; i < k && d[from].length; i++) { d[to].push(copy({ marks: d.marks, scale: d.scale, over: d.over })); const s = d[from].pop(); d.marks = s.marks; d.scale = s.scale; d.over = s.over; } };
  /** Markups that have just been made: taken over from the app, once they are what they should be. */
  const news = (got, want) => { const l = got.marks.filter(g => !D.marks.some(m => m.id === g.id)); if (l.length !== want.length) return bad(`${l.length} new markups, not ${want.length}`); for (const [i, w] of want.entries()) for (const k of Object.keys(w)) if (k === 'x' || k === 'y' ? !near(w[k], l[i][k], w.far || 4) : k !== 'far' && JSON.stringify(w[k]) !== JSON.stringify(l[i][k])) bad(`the new ${l[i].t}: ${k} is ${JSON.stringify(l[i][k])}, not ${JSON.stringify(w[k])}`); D.marks.push(...copy(l)); return true; };
  const free = () => D.marks.filter(m => m.t !== 'count'), here = l => l.filter(m => m.page === D.at), pins = () => D.marks.filter(m => m.t === 'pin'), withGroup = ids => D.marks.filter(m => ids.includes(m.id) || (m.group && D.marks.some(x => ids.includes(x.id) && x.group === m.group && x.page === m.page))).map(m => m.id);
  const place = () => { const s = D.pages[D.at]; return { x: Math.round(s.w * (0.1 + 0.7 * R())), y: Math.round(s.h * (0.1 + 0.7 * R())) }; };
  /** Some of the sheet in view, picked with all that is grouped with them. */
  const picked = async (l, k) => { const ids = some(l, 1 + int(k)).map(m => m.id), want = withGroup(ids), [got] = await act('pick', { ids }); if (JSON.stringify(got) !== JSON.stringify(want)) bad(`picked ${got.length}, not ${want.length}`); return D.marks.filter(m => want.includes(m.id)); };
  const cleared = () => { D.undo = []; D.redo = []; };
  const pagesGo = map => { const gone = D.marks.filter(m => map(m.page) < 0), stay = D.marks.filter(m => map(m.page) >= 0); const open = m => m.left.map(map).filter(i => i >= 0).sort((a, b) => a - b); const was = new Map(stay.map(m => [m.id, open(m)])); for (const g of gone) if (g.t === 'count') { const next = stay.find(c => c.t === 'count' && c.says === g.says && c.alike !== false); if (next) was.set(next.id, [...open(g), ...was.get(next.id)].sort((a, b) => a - b)); } for (const m of stay) { m.page = map(m.page); m.left = was.get(m.id); } D.marks = stay; for (const k of [...D.drafts.keys()]) if (gone.some(m => k === `reply:${m.id}`)) D.drafts.delete(k); D.scale = [D.scale[0], D.scale[1].map(([i, v]) => [String(map(Number(i))), v]).filter(([i]) => Number(i) >= 0).sort((a, b) => a[0] - b[0])]; };

  const DO = {
    draw: [12, async () => { const o = { tool: any(['rect', 'cloud', 'ellipse', 'arrow', 'line', ...(D.scale[0] || D.scale[1].some(([i]) => Number(i) === D.at) ? ['dim'] : [])]), ...place(), w: Math.round(D.pages[D.at].w * (0.07 + 0.05 * R())), h: Math.round(D.pages[D.at].h * (0.08 + 0.05 * R())) }, [, got] = await act('draw', o); step(); news(got, [{ page: D.at, x: o.x + o.w / 2, y: o.y + o.h / 2, far: 12, left: [] }]); }],
    text: [6, async () => { const o = { ...place(), says: any(WORDS) }, [, got] = await act('text', o); step(); news(got, [{ t: 'text', page: D.at, says: o.says }]); }],
    words: [3, async () => { const m = any(here(D.marks.filter(x => x.t === 'text'))); if (!m) return 'no'; const says = any(WORDS) + int(9); const [, got] = await act('words', { id: m.id, says }); if (says !== m.says) step(); const g = got.marks.find(x => x.id === m.id) || {}; Object.assign(m, { says, x: g.x, y: g.y }); }],
    pin: [9, async () => { const o = place(); if (here(D.marks).some(m => Math.hypot(m.x - o.x, m.y - o.y) < 90)) return 'no';          // on another pin it opens that one; in line with one it goes into line, which is far when the sheet is shown small
      const [, got] = await act('pin', o); step(); news(got, [{ t: 'pin', page: D.at, ...o, far: 50, n: Math.max(0, ...pins().map(m => m.n)) + 1 }]); }],
    note: [6, async () => { const m = any(pins()); if (!m) return 'no'; const says = any(WORDS) + int(9); await act('note', { id: m.id, says }); if (says !== m.says) { step(); m.says = says; } D.at = null; }],
    trade: [6, async () => { const l = some(pins(), 1 + int(5)); if (!l.length) return 'no'; const what = any([{ trade: any(TRADES) }, { due: `2031-0${1 + int(9)}-11` }, { status: any(['fixed', 'rejected', 'open']) }]), k = Object.keys(what)[0], to = what[k] === 'open' ? '' : what[k]; await act('trade', { ids: l.map(m => m.id), what }); if (l.some(m => m[k] !== to)) step(); for (const m of l) m[k] = to; }],
    say: [7, async () => { const m = any(free()); if (!m) return 'no'; const says = any(WORDS), open = R() < 0.4; await act('say', { id: m.id, says, open }); step(); m.talk = [...m.talk, ['M. Tester', says]]; if (open) { D.drafts.delete(`reply:${m.id}`); D.at = null; } }],
    half: [4, async () => { const m = any(free()); if (!m) return 'no'; const says = any(WORDS); await act('half', { id: m.id, says }); D.drafts.set(`reply:${m.id}`, says); D.at = null; }],
    reword: [3, async () => { const m = any(free().filter(x => x.talk.some(t => t[0] === 'M. Tester'))); if (!m) return 'no'; const k = m.talk.findLastIndex(t => t[0] === 'M. Tester'), says = any(WORDS) + int(9); await act('reword', { id: m.id, k, says }); if (says !== m.talk[k][1]) { step(); m.talk[k] = ['M. Tester', says]; } }],
    unsay: [2, async () => { const m = any(free().filter(x => x.talk.length && x.talk.at(-1)[0] === 'M. Tester')); if (!m) return 'no'; await act('unsay', { id: m.id }); step(); m.talk = m.talk.slice(0, -1); D.at = null; }],
    del: [5, async () => { const l = await picked(here(free()), 3); if (!l.length) return 'no'; await act('del'); step(); D.marks = D.marks.filter(m => !l.includes(m)); }],
    nudge: [6, async () => { const l = await picked(here(free()), 3); if (!l.length) return 'no'; const o = { dx: int(21) - 10, dy: 1 + int(9) }, [, got] = await act('nudge', o); const who = `${D.id} ${l.map(m => m.id)}`, top = () => `${who} ${JSON.stringify(D.undo.at(-1))}`;          // one after another they are one step, whatever was tried in between that changed nothing
      if (!(got.undo === D.undo.length && nudged === top())) step(); nudged = top(); for (const m of l) { m.x += o.dx; m.y += o.dy; } }],
    twice: [3, async () => { const l = await picked(here(free().filter(m => !m.set && m.t !== 'ext')), 2); if (!l.length || l.some(m => m.set || m.t === 'ext')) return 'no'; const [, got] = await act('twice'); step(); const pin = Math.max(0, ...pins().map(m => m.n)); let k = 0; news(got, l.map(m => ({ t: m.t, page: m.page, says: m.says, x: m.x + 14, y: m.y + 14, far: 16, talk: [], n: m.t === 'pin' ? pin + ++k : 0, trade: m.trade }))); }],
    group: [2, async () => { const l = await picked(here(free()), 3); if (l.length < 2) return 'no'; const [, got] = await act('group'); step(); const g = (got.marks.find(m => m.id === l[0].id) || {}).group; if (!g) bad('no group'); for (const m of l) m.group = g; }],
    ungroup: [1, async () => { const l = await picked(here(free().filter(m => m.group)), 1); if (!l.length) return 'no'; await act('ungroup'); step(); for (const m of l) m.group = ''; }],
    order: [3, async () => { const l = await picked(here(D.marks.filter(m => m.t !== 'count')), 2); if (!l.length) return 'no'; const to = any(['front', 'back']), rest = D.marks.filter(m => m.page === D.at && !l.includes(m)), now = to === 'front' ? [...rest, ...l] : [...l, ...rest], was = D.marks.filter(m => m.page === D.at); await act('order', { to }); if (now.some((m, i) => m !== was[i])) { step(); let k = 0; const at = D.at, byId = new Map(D.marks.map(m => [m.id, m])), ids = now.map(m => m.id); D.marks = D.marks.map(m => (m.page === at ? byId.get(ids[k++]) : m)); } }],
    color: [2, async () => { const l = await picked(here(D.marks.filter(m => ['rect', 'cloud', 'ellipse', 'arrow', 'line'].includes(m.t) && !m.group)), 1); if (l.length !== 1) return 'no'; const to = any(COLOURS); await act('color', { to }); step(); l[0].color = to; }],
    paste: [4, async () => { const l = await picked(here(free().filter(m => !m.set && m.t !== 'ext')), 3); if (!l.length || l.some(m => m.set || m.t === 'ext')) return 'no'; await act('copy'); const from = D.at; if (R() < 0.5 && D.pages.length > 1) { const page = int(D.pages.length); await act('go', { page }); D.at = page; } const same = R() < 0.6, [, got] = await act('paste', { same }); step(); const pin = Math.max(0, ...pins().map(m => m.n)); let k = 0; const at = D.at; news(got, l.map(m => ({ t: m.t, page: at, says: m.says, ...(same ? { x: m.x, y: m.y } : null), talk: [], n: m.t === 'pin' ? pin + ++k : 0, trade: m.trade, due: m.due }))); return from; }],
    stamps: [2, async () => { if (D.pages.length < 2) return 'no'; const [, got] = await act('stamps', { which: int(3) }); step(); const at = got.marks.filter(g => !D.marks.some(m => m.id === g.id)); if (new Set(at.map(m => m.page)).size !== D.pages.length || new Set(at.map(m => m.set)).size !== 1) bad(`stamps on ${new Set(at.map(m => m.page)).size} of ${D.pages.length} sheets`); news(got, D.pages.map((_, i) => ({ t: 'stamp', page: i, talk: [] }))); }],
    stampsOff: [2, async () => { const m = any(here(D.marks.filter(x => x.set && !x.group && D.marks.filter(y => y.set === x.set).length > 1))); if (!m) return 'no'; await act('stampsOff', { id: m.id }); step(); D.marks = D.marks.filter(x => x.set !== m.set); }],
    count: [2, async () => { if (D.id !== symbols || D.marks.some(m => m.t === 'count') || D.pages[0].name !== 'E101' || D.turned) return 'no'; await act('go', { page: 0 }); D.at = 0; const [, got] = await act('count', { x: truth[0], y: truth[1] }); step(); const l = got.marks.filter(g => !D.marks.some(m => m.id === g.id)); if (!l.length || l.some(m => m.t !== 'count')) bad('nothing was counted'); D.marks = copy(got.marks); }],
    answer: [6, async () => { const m = any(D.marks.filter(x => x.t === 'count' && x.left.length)); if (!m) return 'no'; const says = Array.from({ length: Math.min(m.left.length, 1 + int(4)) }, () => R() < 0.6), sum = l => l.filter(x => x.t === 'count').reduce((s, x) => s + x.pts, 0), was = sum(D.marks), [k, got] = await act('answer', { id: m.id, says }); step(); const g = got.marks.find(x => x.id === m.id), others = got.marks.filter(x => x.t !== 'count'); if (!g || g.left.length !== m.left.length - k) bad(`${k} answers, and ${g && g.left.length} of ${m.left.length} left`); if (sum(got.marks) < was || sum(got.marks) > was + 4 * k) bad(`${was} counted, and now ${sum(got.marks)}`); if (JSON.stringify(others.map(x => x.id)) !== JSON.stringify(D.marks.filter(x => x.t !== 'count').map(x => x.id))) bad('something else has changed with the answers'); D.marks = copy(got.marks); D.at = got.at; }],
    go: [10, async () => { const page = int(D.pages.length); await act('go', { page }); D.at = page; }],
    turn: [2, async () => { const q = any([1, 3]), at = D.at, { w, h } = D.pages[at], [, got] = await act('turn', { q }); cleared(); D.turned = true; D.pages[at] = { ...D.pages[at], w: h, h: w }; for (const m of D.marks) if (m.page === at) { const [x, y] = q === 1 ? [h - m.y, m.x] : [m.y, w - m.x], g = got.marks.find(k => k.id === m.id); if (!g || !near(x, g.x, 6) || !near(y, g.y, 6)) bad(`turned, a ${m.t} is at ${g && [g.x, g.y]}, not ${[x, y].map(Math.round)}`); else { m.x = g.x; m.y = g.y; if (m.id.length !== 16 && [g.t, m.t].sort().join() === 'ext,text') { m.t = g.t; m.color = g.color; } } } }],          // a text of Revu that stands on its side is shown as the picture Revu made of it, and is a text again when it is level
    blank: [1, async () => { if (D.pages.length > 12) return 'no'; const at = D.at; await act('blank'); cleared(); D.pages.splice(at + 1, 0, { ...D.pages[at], name: '' }); pagesGo(i => (i > at ? i + 1 : i)); D.at = at + 1; }],
    later: [2, async () => { const at = D.at; if (at >= D.pages.length - 1) return 'no'; await act('later'); cleared(); [D.pages[at], D.pages[at + 1]] = [D.pages[at + 1], D.pages[at]]; pagesGo(i => (i === at ? at + 1 : i === at + 1 ? at : i)); D.at = at + 1; }],
    drop: [2, async () => { const at = D.at; if (D.pages.length < 4) return 'no'; await act('drop'); cleared(); D.pages.splice(at, 1); pagesGo(i => (i === at ? -1 : i > at ? i - 1 : i)); D.at = Math.min(at, D.pages.length - 1); }],
    add: [1, async () => { if (D.pages.length > 11) return 'no'; const first = D.pages.length, url = any(['/tests/test-2page.pdf', '/tests/defects-theirs.pdf']), [, got] = await act('add', { url }); cleared(); D.pages = await p.run(() => window.W.sizes()); const l = got.marks.filter(g => !D.marks.some(m => m.id === g.id)); if (l.some(m => m.page < first) || got.marks.length !== D.marks.length + l.length) bad('added markups lie on sheets that were there'); D.marks.push(...copy(l)); D.at = first; D.scale = got.scale; }],
    undo: [9, async () => { const k = R() < 0.15 ? 200 : 1 + int(4); if (!D.undo.length) return 'no'; await act('undo', { n: Math.min(k, D.undo.length) }); travel(D, 'undo', 'redo', k); }],
    redo: [7, async () => { const k = R() < 0.2 ? 200 : 1 + int(4); if (!D.redo.length) return 'no'; await act('redo', { n: Math.min(k, D.redo.length) }); travel(D, 'redo', 'undo', k); }],
    scale: [2, async () => { const mpp = 0.0176389 * (1 + int(4)), all = R() < 0.3, [none, got] = await act('scale', { mpp, all });          // none: sheets that do not take the scale of all, now they do
      const now = all ? [mpp, []] : [D.scale[0], [...D.scale[1].filter(([i]) => Number(i) !== D.at), [String(D.at), mpp]].sort((a, b) => a[0] - b[0])]; if (JSON.stringify(now) !== JSON.stringify(D.scale) || (all && none)) { step(); D.scale = now; } return got; }],
    hand: [3, async () => { const trade = any(TRADES), undo = R() < 0.3 && D.sent && D.sent.has(trade); if (!pins().some(m => m.trade === trade) && !undo) return 'no'; await wait(3); await act('hand', { trade, undo }); D.sent ||= new Map(); if (undo) { const was = D.sent.get(trade); if (was) D.handed.set(trade, was); else D.handed.delete(trade); D.sent.delete(trade); } else { D.sent.set(trade, D.handed.get(trade)); D.handed.set(trade, pins().filter(m => m.trade === trade).map(m => m.n)); } }],
    split: [3, async () => { if (phone) return 'no'; const [, got] = D.split ? await act('one') : await act('beside', R() < 0.5 || all.size < 2 ? { page: int(D.pages.length) } : { id: any([...all.keys()].filter(i => i !== D.id)) }); D = all.get(got.id); D.at = got.at; }],
    take: [6, async () => { if (!D.split) return 'no'; const other = D.split, [, got] = await act('take'); if (got.id !== other) bad('the other side was not taken'); D = all.get(got.id); D.at = got.at; }],
    across: [4, async () => { if (!D.split) return 'no'; const l = copy(await picked(here(free().filter(m => !m.set && m.t !== 'ext')), 2)); if (!l.length || l.some(m => m.set || m.t === 'ext')) return 'no'; const to = D.split, [, got] = await act('across'); if (got.id !== to) bad('the copy is on the wrong drawing'); D = all.get(to); step(); D.at = got.at; const pin = Math.max(0, ...pins().map(m => m.n)); let k = 0; news(got, l.map(m => ({ t: m.t, page: got.at, says: m.says, talk: [], n: m.t === 'pin' ? pin + ++k : 0 }))); }],
    second: [2, async () => { if (all.size > 2) return 'no'; const [name, url] = [['Other.pdf', '/tests/test-set.pdf'], ['Third.pdf', '/tests/defects-theirs.pdf']].find(([n]) => ![...all.values()].some(d => d.name === n)) || []; if (!name) return 'no'; await act('open', { name, url }); D = await learn(); }],
    cover: [1, async () => { if (D.over.length) return 'no'; await act('cover', { name: 'Plan.pdf' }); step(); D.over = ['Plan.pdf']; }],
    uncover: [1, async () => { if (!D.over.length) return 'no'; await act('uncover'); step(); D.over = []; }],
    backup: [1, async () => { const back = R() < 0.6; await act('backup', { back }); }],
    save: [2, async () => { if (ipad || phone) return 'no'; if (!(await act('save'))[0]) bad('it was not saved'); }],
    carry: [1, async () => {
      if (D.id !== symbols || all.size > 2 || D.marks.length < 3 || [...all.values()].some(d => d.name === 'Rev B.pdf')) return 'no'; const src = D, sheets = D.pages.map(s => s.name); if (sheets.slice(0, 9).join() !== 'E101,E102,E103,E104,E105,E106,E107,E108,E109' || D.marks.some(m => m.page > 8)) return 'no';          // on other sheets it asks which is which
      const goes = D.marks.filter(m => !m.set && m.t !== 'ext' && /^E10\d$/.test(sheets[m.page]) && sheets.indexOf(sheets[m.page]) === m.page); if (!goes.length) return 'no';
      const [, got] = await act('carry'), key = m => JSON.stringify([m.t, m.says, m.trade, m.due, m.status, m.talk]), left = goes.map(key), more = [];
      for (const g of got.marks) { const i = left.indexOf(key(g)); if (i < 0) more.push(key(g)); else left.splice(i, 1); } if (left.length || more.length) bad(`brought over (${got.said}): ${left.length} are missing (${goes.filter(m => left.includes(key(m))).slice(0, 4).map(m => `${key(m)} on ${sheets[m.page]}`)}), ${more.length} too many (${more.slice(0, 2)}); sheets ${sheets}, on ${src.marks.map(m => m.page)}`);
      D = await learn(); const w = p.errors.splice(0); if (w.length) bad(w[0]); void src;
      // What Undo goes back to on the new one is looked up once; from then on it is held against that.
      const n = got.undo, l = []; for (let i = 0; i < n; i++) { const [, g] = await act('undo', { n: 1 }); l.unshift(copy({ marks: g.marks, scale: g.scale, over: g.over })); } const own = l.length ? l[0].marks.filter(m => m.id !== 'handmade-d1') : []; if (own.length) bad(`all undone, ${own.length} of those brought over are still there`); await act('redo', { n }); D.undo = l; D.redo = [];
    }],
    show: [5, async () => { const id = any([...all.keys()].filter(i => i !== D.id)); if (!id) return 'no'; const [, got] = await act('show', { id }); D = all.get(id); D.at = got.at; }],
    anew: [2, async () => { trail.push('loaded anew'); if (R() < 0.5) { await wait(700); [p] = await life.dies(p, 'crash'); try { await p.open(); } catch (e) { if (!e.hung) throw e; p = await life.anew(p); await p.open(); if (!(await p.run(() => window.W.read()))) await p.run(id => window.W.STEPS.show({ id }), D.id); } } else await p.again(); await p.run(() => window.W.still()); for (const d of all.values()) { d.undo = []; d.redo = []; } const got = await p.run(() => window.W.read()); if (!got || !all.has(got.id)) { bad('no drawing after the start'); } else { D = all.get(got.id); D.at = got.at; } }],
  };
  async function look(what) {
    const got = await p.run(() => window.W.read()); if (got) { if (D.at === null) D.at = got.at; D.split = got.split; if (got.id === D.id && got.at !== D.at) bad(`${what}: sheet ${got.at} is up, not ${D.at}`); }
    const diff = differs(D, got); if (diff) bad(`${what}: ${diff}${(l => (l.length ? `\n        asked: ${l.slice(-4).join(' | ')}` : ''))(await p.run(() => window.W.asked))}`); return !diff;
  }
  async function stored(what) { const l = await p.run(() => window.W.kept()); if (l.length !== all.size) bad(`${what}: ${l.length} drawings are kept, not ${all.size}`); for (const k of l) { const d = all.get(k.id), diff = d ? differs(d, k, { most: false }) : `${k.name} is one that nobody made`; if (diff) return bad(`${what}, as it is stored: ${diff}`); } return true; }
  const names = Object.keys(DO).flatMap(k => Array(DO[k][0]).fill(k)), was = r.failed;
  for (n = 1; n <= STEPS; n++) {
    let what = opt('--one', null) || any(names), done = await DO[what][1](); for (let i = 0; done === 'no' && i < 30; i++) { what = any(names); done = await DO[what][1](); }
    if (loud) console.log(`  ${n}. ${trail.at(-1)}${opt('--see', false) ? `   ${await p.run(() => window.redline.drawings().map(d => `${d.doc.name} ${d.undo.length}`).join(', '))}` : ''}`);
    if (opt('--see', false) && r.failed !== was) console.log(JSON.stringify(await p.run(() => { const a = window.redline; return { tool: a.tool, toast: document.getElementById('toast')?.innerText, page: a.doc.pageInfo, at: a.doc.pageIndex, view: [a.viewer.scale, a.viewer.tx, a.viewer.ty], marks: a.markups.length, last: a.markups.at(-1), sheet: document.getElementById('sheet').hidden ? '' : document.getElementById('sheet').innerText.slice(0, 300), snap: a.snap.on }; })));
    if (!(await look(what))) return { p, good: false };
    if (n % 12 === 0 && !(await stored(what))) return { p, good: false };
    // The other window: it takes the drawing over, something is done to it there, and it comes back.
    if (n % 40 === 0) {
      const w = await life.another(p), first = p, id = D.id; await w.open(); await w.send('Page.bringToFront'); if (loud) console.log('  another window');
      p = w; trail.push('another window'); await act('show', { id }); D.undo = []; D.redo = []; D.at = null; await look('taken over'); { const said = await w.run(() => window.W.asked); if (said.length) bad(`the other window had to ask: ${said.join(' | ')}`); }
      for (let i = 0; i < 4; i++) { const k = any(['draw', 'pin', 'note', 'trade', 'say', 'del', 'undo', 'half', 'text', 'go']); if (await DO[k][1]() !== 'no' && !(await look(`${k} in the other window`))) return { p: first, good: false }; }
      p = first; await p.send('Page.bringToFront'); trail.push('back in the first'); await act('show', { id }); D.undo = []; D.redo = []; D.at = null; if (!(await look('given back'))) return { p, good: false }; if (!(await stored('given back'))) return { p, good: false };
      await w.send('Page.close').catch(() => {}); w.end();
    }
    if (r.failed !== was) return { p, good: false };
  }
  // To both ends and back.
  if (D.undo.length) { const k = D.undo.length; await act('undo', { n: k }); travel(D, 'undo', 'redo', k); if (!(await look('undone to the first step'))) return { p, good: false }; await act('redo', { n: k }); travel(D, 'redo', 'undo', k); if (!(await look('done again to the last'))) return { p, good: false }; }
  // Into a PDF and out of it.
  const plain = l => { const names = new Map(), name = g => { if (!g) return ''; if (!names.has(g)) names.set(g, names.size + 1); return names.get(g); }; return l.map((m, i) => [m, i]).sort((a, b) => a[0].page - b[0].page || a[1] - b[1]).map(([{ id, group, set, x, y, ...m }]) => ({ ...m, revu: id.length !== 16, group: name(group), set: name(set), x: Math.round(x / 2), y: Math.round(y / 2) })); };
  for (const id of all.keys()) await p.run(id => window.W.pack(id), id);
  for (const d of all.values()) for (const again of ['once', 'twice']) {
    const got = await p.run(id => window.W.through(id), again === 'once' ? d.id : ''), a = plain(d.marks), b = plain(got.marks); if (again === 'once') await p.run(() => window.W.pack()); let diff = got.pages !== d.pages.length ? `${got.pages} pages, not ${d.pages.length}` : a.length !== b.length ? `${b.length} markups, not ${a.length}` : '';
    a.forEach((m, i) => { if (m.revu && b[i] && [m.t, b[i].t].sort().join() === 'ext,text') { m.t = b[i].t; m.color = b[i].color; }          // as above: turned and turned back, it is a text again
      for (const k of Object.keys(m)) if (!diff && (k === 'x' || k === 'y' ? Math.abs(m[k] - b[i][k]) > 2 : JSON.stringify(m[k]) !== JSON.stringify(b[i][k]))) diff = `${m.t} "${m.says}" on ${m.page}: ${k} is ${JSON.stringify(b[i][k])}, not ${JSON.stringify(m[k])}`; });
    if (diff) { bad(`${d.name} through a PDF ${again}: ${diff}`); return { p, good: false }; } if (p.errors.length) bad(`error in the page: ${p.errors.splice(0)[0].slice(0, 300)}`);
  }
  return { p, good: r.failed === was, marks: [...all.values()].reduce((s, d) => s + d.marks.length, 0), pages: all.size };
}
let p = await life.up(); p.with = { W: 'walk-set.js' }; await p.open(); let good = 0;
for (let i = 0; i < RUNS; i++) {
  const seed = SEED + i, t = Date.now();
  try { const res = await walk(p, seed); p = res.p; if (res.good) good++; console.log(`${res.good ? 'good ' : 'FAIL '} seed ${seed}, ${Math.round((Date.now() - t) / 1000)} s${res.good ? `: ${res.marks} markups on ${res.pages} drawings at the end` : ''}`); if (!res.good) { p = await life.anew(p); await p.open(); } }
  catch (e) { ok(false, `seed ${seed}: ${e.stack || e.message}`); p = await life.anew(p); await p.open(); }
}
await life.end(); console.log(good === RUNS ? `all ${RUNS} walks good` : `${RUNS - good} of ${RUNS} walks FAILED`); process.exit(good === RUNS ? 0 : 1);
