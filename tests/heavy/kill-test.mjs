// The page is killed in the middle of everything a person can do (tests/kill-set.js): it dies, its tab is closed, or the whole browser goes. Then Redline
// is started again. What was on the screen half a second before has to be there: nothing lost, nothing twice, nothing half, nothing on another sheet.
// With --how fails nothing is killed, but the device has no room while it is done: for anything (full), for what is large (files), or now and then (sometimes).
// Then what is on the screen stays right, what is stored is whole, and all of it is stored once there is room again.
// With --how between nothing is killed either: every state that is ever stored is looked at, as each is what a page leaves that dies just then.
//   node tests/heavy/kill-test.mjs [part of a name …] [--times 6] [--seed 1] [--ipad | --phone] [--dark] [--how crash|close|kill|fails|between] [-v]
import { begin as start, kept, report } from '../life.mjs';

const wait = ms => new Promise(r => setTimeout(r, ms)), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; }, OPTS = ['--times', '--seed', '--how'], names = args.filter((a, i) => !a.startsWith('-') && !OPTS.includes(args[i - 1]));
const HOW = opt('--how'), FAILS = { full: 1, files: 1, sometimes: 0.4 }, fails = HOW === 'fails', TIMES = Number(opt('--times', fails ? 4 : 6)), loud = args.includes('-v'), HALF = 500;
const HOWS = fails ? ['full', 'files', 'sometimes', 'sometimes'] : HOW ? [HOW] : ['crash', 'close', 'crash', 'kill', 'close', 'crash'];
let seed = Number(opt('--seed', 1)); const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, r = report(loud), { ok } = r;
const life = await start({ ipad: args.includes('--ipad'), phone: args.includes('--phone'), dark: args.includes('--dark') });
const file = async (what, name, make) => {
  const db = await new Promise((y, no) => { const r = indexedDB.open('files-for-the-test', 1); r.onupgradeneeded = () => r.result.createObjectStore('all'); r.onsuccess = () => y(r.result); r.onerror = () => no(r.error); }), t = make => new Promise((y, no) => { const x = db.transaction('all', 'readwrite'), r = make(x.objectStore('all')); x.oncomplete = () => y(r && r.result); x.onerror = () => no(x.error); });
  try { if (what === 'make') { const b = await window.K.FILES[name](); await t(o => o.put(b, name)); } else { window.__files = {}; for (const k of ['revision', 'backup', 'other', 'set']) window.__files[k] = await t(o => o.get(k)); } } finally { db.close(); }
};

/** Without what is another one every time: ids by the order in which they come, times. */
function plain(text) { const ids = new Map(); return text.replace(/\b\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)?/g, 'T').replace(/D:\d{14}[^"]*/g, 'T').replace(/\b1[6-9]\d{11}\b/g, 'N').replace(/(?<=[":])((?:[A-Za-z0-9_-]{16}|R[a-z0-9]{8,10}))(?=[":])/g, (_, id) => { if (!ids.has(id)) ids.set(id, `#${ids.size}`); return ids.get(id); }); }
const where = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `…${a.slice(Math.max(0, i - 60), i + 90)}…  but  …${b.slice(Math.max(0, i - 60), i + 90)}…`; };

try {
  let p = await life.up(); p.with = { K: 'kill-set.js' }; await p.open();
  const acts = await p.run(() => Object.entries(window.K.ACTS).map(([name, a]) => ({ name, from: a.from, whole: !!a.whole, opened: !!a.opened, shut: !!a.shut, goes: !!a.goes, pc: !!a.pc }))), mine = acts.filter(a => (!names.length || names.some(x => a.name.includes(x))) && !(a.pc && args.includes('--phone')));          // a phone has no two halves
  // to begin with
  for (const b of ['rich', 'bare', 'pins', 'empty']) {
    if (b !== 'rich' && !mine.some(a => a.from === b)) continue;
    await p.run(async b => { await window.K.BEGIN[b](); await window.redline.saveNow(); await window.K.wait(500); }, b);
    if (b === 'rich') for (const f of ['revision', 'backup', 'other', 'set']) await p.run(file, 'make', f);
    const wrong = await p.run(() => window.K.broken()); ok(!wrong.length, `to begin with, ${b}: ${wrong.join(', ') || 'whole'}`);
    await p.aside(); await p.run(kept, 'keep', b); await p.open();
  }
  const begin = async a => {
    await p.aside(); await p.run(kept, 'back', a.from); await p.open(); await p.run(file, 'all'); p.errors.length = 0;
    await p.run(async name => { const a = window.K.ACTS[name]; await window.K.until(() => { const app = window.redline; return app.doc && app.doc.pageInfo && !app.opening() && !app.el.layer.classList.contains('loading'); }); await window.K.wait(80); if (a.ready) await a.ready(); await window.K.wait(450); await window.redline.saveNow(); }, a.name);
  };
  /** The same with no room on the device. */
  async function short(p, a, how, fine, before) {
    await begin(a); p.told.length = 0; const own = 1 + Math.floor(random() * 1e6), tag = `${a.name}, ${how === 'sometimes' ? `now and then no room (${own})` : how === 'files' ? 'no room for what is large' : 'no room at all'}`;
    const did = await p.run(async (name, how, part, own) => {
      let n = own, on = true; const roll = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648 < part; }, { put } = IDBObjectStore.prototype, { warn, error } = console, bad = new Map();
      IDBObjectStore.prototype.put = function (...x) { const q = put.apply(this, x), t = this.transaction; if (!on || (how === 'files' && this.name !== 'files') || t.db.name !== 'redline') return q; if (!bad.has(t)) bad.set(t, roll()); if (bad.get(t)) try { t.abort(); } catch { /* it is gone already */ } return q; };
      console.error = () => {}; const K = window.K, seen = []; K.watch(o => seen.push(o)); let threw = '';
      try { await K.ACTS[name].act(); } catch (e) { threw = e.message; } await K.wait(900);
      const there = await K.onDevice(), wrong = await K.broken(), up = K.onScreen(); on = false; IDBObjectStore.prototype.put = put; Object.assign(console, { warn, error });
      const kept = await window.redline.saveNow(); await K.wait(300); const now = await K.onDevice(), wrongNow = await K.broken();
      return { threw, there, wrong, up, kept, now, wrongNow, seen };
    }, a.name, how, FAILS[how], own);
    ok(!did.wrong.length, `${tag}: what is stored is whole ${did.wrong.join(', ')}`); ok(did.kept && !did.wrongNow.length, `${tag}: with room again it is kept, and whole ${did.wrongNow.join(', ')}`);
    for (const id of Object.keys(before)) ok(did.now[id] !== undefined || did.up[id] === undefined, `${tag}: the drawing is there`);
    for (const [id, text] of Object.entries(did.there)) { const was = did.seen.filter(s => s.id === id); if (was.length) ok(was.some(s => s.text === text), `${tag}: what is stored was on the screen once ${was.some(s => s.text === text) ? '' : where(was.at(-1).text, text)}`); }
    for (const [id, text] of Object.entries(did.up)) { ok(did.now[id] === text, `${tag}: with room again it is all kept ${did.now[id] === text ? '' : where(text, did.now[id] || '')}`); if (a.whole) ok(fine.has(plain(text)), `${tag}: all of it or nothing is on the screen ${fine.has(plain(text)) ? '' : where([...fine].at(-1), plain(text))}`); }
    if (did.threw && how === 'sometimes') console.log(`      ${tag}: not carried out, ${did.threw}`);
    await p.open(); const again = await p.run(() => window.K.onScreen()); for (const [id, text] of Object.entries(again)) ok(did.now[id] === text, `${tag}: opened again it shows what is stored`); ok(a.shut || Object.keys(again).length, `${tag}: a drawing is open again`); ok(!p.errors.length, `${tag}: ${p.errors.slice(0, 2).join(' | ').slice(0, 300) || 'no error'}`); p.errors.length = 0;
  }
  for (const a of mine) {
    const t0 = Date.now(), was = r.failed;
    try {
      // Once with nothing in the way: how long it takes, and what it leaves.
    await begin(a);
    const [before, after, D] = await p.run(async name => { const before = window.K.onScreen(), t = Date.now(); await window.K.ACTS[name].act(); const D = Date.now() - t; await window.K.wait(700); return [before, window.K.onScreen(), D]; }, a.name);
    ok(JSON.stringify(before) !== JSON.stringify(after) || /backup|file/.test(a.name), `${a.name}: it does something`); ok(!p.errors.length, `${a.name}: no error ${p.errors.slice(0, 2).join(' | ').slice(0, 300)}`);
    const wrong0 = await p.run(() => window.K.broken()); ok(!wrong0.length, `${a.name}, undisturbed: ${wrong0.join(', ') || 'whole'}`);
    const fine = new Set([before, after].flatMap(o => Object.values(o)).map(plain));
    if (HOW === 'between') {
      await begin(a);
      const got = await p.run(async name => { const K = window.K, seen = [], told = new Set(), stop = await K.between(); K.watch(o => seen.push(o)); await K.ACTS[name].act(); await K.wait(700); await window.redline.saveNow(); const all = await stop(), out = []; for (const [i, at] of all.entries()) out.push({ i, wrong: await K.broken(at), there: await K.onDevice(at) }); void told; return { out, seen }; }, a.name), { out, seen } = got;
      ok(out.length, `${a.name}: something is stored (${out.length} times)`); const said = new Set();
      for (const { i, wrong, there } of out) {
        for (const w of wrong) if (!said.has(w)) { said.add(w); ok(false, `${a.name}, dead after ${i + 1} of ${out.length} times that something was stored: ${w}`); }
        for (const [id, text] of Object.entries(there)) {
          const was = seen.filter(s => s.id === id && s.text !== null); if (was.length && !said.has(id) && !was.some(s => s.text === text)) { said.add(id); ok(false, `${a.name}, dead after ${i + 1} of ${out.length} times: that was never on the screen: ${where(was.at(-1).text, text)}`); }
          if (a.whole && !said.has(`half ${id}`) && !fine.has(plain(text)) && !(a.opened && !before[id] && !JSON.parse(text).carried)) { said.add(`half ${id}`); ok(false, `${a.name}, dead after ${i + 1} of ${out.length} times: half: ${where([...fine].at(-1), plain(text))}`); }
        }
      }
      ok(!p.errors.length, `${a.name}: no error`); console.log(`${r.failed === was ? 'good ' : '     '} ${a.name}, ${out.length} states`); continue;
    }
    for (let i = 0; fails && i < TIMES; i++) await short(p, a, HOWS[i % HOWS.length], fine, before);
    for (let i = 0; !fails && i < TIMES; i++) {
      const how = HOWS[i % HOWS.length], ms = Math.round((D + 650) * (i + random()) / TIMES);
      await begin(a); p.told.length = 0;
      await p.run(name => { window.K.watch(o => window.__told(JSON.stringify(o))); window.__acting = window.K.ACTS[name].act().catch(e => console.error(e)); }, a.name); await wait(ms);
      const { told } = p; let t; [p, t] = await life.dies(p, how); try { await p.open(); } catch (e) { if (!e.hung) throw e; console.log(`      ${a.name}: the browser came back with a page that answers nothing, started once more`); p = await life.anew(p); await p.open(); }
      const tag = `${a.name}, ${how} after ${ms} of ${D} ms`, there = await p.run(() => window.K.onDevice()), seen = new Map();
      for (const s of told) { if (!seen.has(s.id)) seen.set(s.id, []); seen.get(s.id).push(s); }
      for (const [id, all] of seen) {
        const l = all.filter(s => s.text !== null), left = all.at(-1).text === null;          // not on the screen any more
        const from = l.findLastIndex(s => s.t <= t - HALF), now = there[id], late = l.slice(Math.max(0, from)).map(s => s.text);
        if (from < 0 && now === undefined) continue;          // it had only just come
        if (a.goes && left && now === undefined) { ok(Object.keys(there).length, `${tag}: it has gone, and what is there instead is there`); continue; }          // taken off, or the newer copy has its place
        if (now === undefined) { ok(false, `${tag}: a drawing is gone`); continue; }
        ok(late.includes(now), `${tag}: ${late.includes(now) ? 'all there' : `not what was on the screen (${l.findIndex(s => s.text === now) >= 0 ? `it is as it was ${t - l[l.findIndex(s => s.text === now) + 1].t} ms before the end` : `it never was so`}): ${where(l[from < 0 ? 0 : from].text, now)}`}`);
        if (a.whole && !(a.opened && !before[id] && !JSON.parse(now).carried)) ok(fine.has(plain(now)), `${tag}: ${fine.has(plain(now)) ? 'all or nothing' : `half: ${where([...fine].at(-1), plain(now))}`}`);
      }
      const wrong = await p.run(() => window.K.broken()); ok(!wrong.length, `${tag}: ${wrong.join(', ') || 'whole'}`);
      // Chrome writes what is in localStorage (which drawing was up) only some time later: after a kill it may be the start page, and one opens the drawing from there.
      if (how === 'kill') await p.run(async () => { const app = window.redline; if (app.doc) return; const l = await window.K.listed(); if (l.length) await app.openStored(l[0]); await window.K.until(() => app.doc && app.doc.pageInfo); });
      const again = await p.run(() => ({ up: window.K.onScreen(), says: !document.getElementById('sheet').hidden && document.getElementById('sheet').innerText.slice(0, 200) }));
      for (const [id, text] of Object.entries(again.up)) ok(text === there[id], `${tag}: opened again it shows what is stored ${text === there[id] ? '' : where(there[id] || '', text)}`);
      ok(a.shut || Object.keys(again.up).length, `${tag}: a drawing is open again ${again.says || ''}`); ok(!p.errors.length, `${tag}: ${p.errors.length ? p.errors.slice(0, 2).join(' | ').slice(0, 300) : 'no error'}`); p.errors.length = 0;
    }
    } catch (e) { ok(false, `${a.name}: ${e.stack || e.message}`); p = await life.anew(p); await p.open(); }
    console.log(`${r.failed === was ? 'good ' : '     '} ${a.name}, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
} catch (e) { ok(false, e.stack || e.message); }
await life.end(); console.log(r.failed ? `${r.failed} of ${r.n} FAILED` : `all ${r.n} good`); process.exit(r.failed ? 1 : 0);
