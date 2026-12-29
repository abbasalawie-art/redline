// The update from 0.7.1, and the way back: a device with everything 0.7.1 could leave on it is opened with this version, is worked on with what is new, is opened by
// 0.7.1 again (a window of it that is still open, a copy that was not renewed), is worked on there, and comes back. Nothing is lost on the way and nothing
// breaks. Then the same with backups, from either to the other, and with a window of each side by side.
//   node tests/heavy/update-test.mjs [--old folder of the app 0.7.1, else it is taken from git] [--ipad] [-v]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { begin, report, root, wait } from '../life.mjs';
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; }, r = report(args.includes('-v')), { ok } = r;
let OLD = opt('--old'), tmp = null;
if (!OLD) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-old-')); const env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index') }; execFileSync('git', ['-C', root, 'read-tree', 'e540b52'], { env }); execFileSync('git', ['-C', root, 'checkout-index', '-a', `--prefix=${tmp.replaceAll('\\', '/')}/`], { env }); OLD = path.join(tmp, 'app'); }
const NEW = path.join(root, 'app'), life = await begin({ ipad: args.includes('--ipad'), from: OLD });

/** The same whatever order the keys come in, and without what is undefined. */
const plain = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) || 'nothing';
/** Which markups are not what they were: `but` gives the keys of one that may be others. What Redline looks up by itself (pictures of Revu's stamps, the rows of a legend) counts for nothing. */
const LOOKED = ['pic', 'why', 'rows', 'paper'];
const markups = (was, now, but = () => []) => was.flatMap(m => { const x = now.find(y => y.id === m.id), free = but(m) || []; if (free === true) return x ? [`${m.type} is still there`] : []; if (!x) return [`${m.type} ${(m.text || m.note || '').slice(0, 20)} is gone`]; return [...new Set([...Object.keys(m), ...Object.keys(x)])].filter(k => !LOOKED.includes(k) && !free.includes(k) && plain(m[k]) !== plain(x[k])).map(k => `${m.type} ${(m.text || m.note || '').slice(0, 20)}: ${k} is ${plain(x[k]).slice(0, 120)}, was ${plain(m[k]).slice(0, 120)}`); });
const entry = (was, now, free = []) => Object.keys(was).filter(k => !['markups', 'updated', 'pageIndex', 'synced', ...free].includes(k) && plain(was[k]) !== plain(now[k])).map(k => `${k} is ${plain(now[k]).slice(0, 160)}, was ${plain(was[k]).slice(0, 160)}`);
const none = (l, what) => ok(!l.length, `${what}${l.length ? `: ${l.slice(0, 4).join(' | ')}` : ''}`), nothingWrong = (p, what) => { none(p.errors.splice(0).map(e => e.slice(0, 300)), `${what}: no error in the page`); };
const side = b => ({ ...Object.fromEntries(Object.entries(b.docs).map(([id, d]) => [id, { ...d, ...b.more[id] }])) }), called = (b, n) => Object.values(side(b)).find(d => d.name === n);
try {
  let p = await life.up(); p.with = { U: 'update-set.js' };
  const on = async (folder, what) => { life.serve(folder); await p.open(); const is = await p.run(() => !!window.redline.defects); if (is !== (folder === NEW)) throw new Error('the wrong version is up'); await p.run(() => window.redline.doc && window.U.ready()); nothingWrong(p, `${what}, started`); };
  // ---- 0.7.1 -----------------------------------------------------------------------------------------------------
  await on(OLD, '0.7.1'); const sizes = await p.run(() => window.U.fill()); nothingWrong(p, '0.7.1'); const a = await p.run(() => window.U.dump());
  ok(Object.keys(a.docs).length === 7 && Object.values(a.docs).every(d => d.markups.length || Object.keys(d.form || {}).length), `0.7.1 leaves ${Object.keys(a.docs).length} drawings: ${Object.values(a.docs).map(d => `${d.name} ${d.markups.length}`).join(', ')}, ${a.library.length} in the tray, ${Object.keys(a.files).length} files`);
  // ---- opened with this version, and only looked at --------------------------------------------------------------
  await on(NEW, 'the update'); const up = await p.run(() => window.redline.doc && window.redline.doc.name); ok(up === a.docs[a.prefs.lastDoc].name, `the drawing used last is up (${up})`);
  const seen = await p.run(() => window.U.round()); nothingWrong(p, 'every drawing brought up'); const b = await p.run(() => window.U.dump());
  for (const [id, d] of Object.entries(a.docs)) { none([...markups(d.markups, b.docs[id].markups), ...(b.docs[id].markups.length !== d.markups.length ? ['there are more'] : []), ...entry(d, b.docs[id])], `${d.name}: as it was`); ok(!seen[id].missing.length, `${d.name}: all of it is drawn (${seen[id].missing})`); ok(seen[id].dirty === !!d.dirty, `${d.name}: whether it was saved is as it was`); ok(seen[id].size > 0 && sizes[id] > 0, `${d.name}: goes into a PDF, ${sizes[id]} and ${seen[id].size} bytes`); }
  none(Object.keys(a.files).filter(k => a.files[k] !== b.files[k]), 'the pages and the overlays are the same'); none(a.assets.filter(x => !b.assets.includes(x)), 'every picture is there'); ok(plain(a.library) === plain(b.library), 'the tray is the same');
  none(Object.keys(a.prefs).filter(k => !['lastDoc'].includes(k) && plain(a.prefs[k]) !== plain(b.prefs[k])).flatMap(k => (k === 'tools' ? Object.keys({ ...a.prefs.tools, ...b.prefs.tools }).filter(t => plain(a.prefs.tools[t]) !== plain({ ...b.prefs.tools[t], ...Object.fromEntries(Object.keys(b.prefs.tools[t] || {}).filter(o => !(o in (a.prefs.tools[t] || {}))).map(o => [o, undefined])) })).map(t => `tool ${t} is ${plain(b.prefs.tools[t])}, was ${plain(a.prefs.tools[t])}`) : [`${k} is ${plain(b.prefs[k]).slice(0, 200)}, was ${plain(a.prefs[k]).slice(0, 200)}`])), 'the settings are the same');
  // ---- what is new is used on them -------------------------------------------------------------------------------
  await p.run(() => window.U.news()); nothingWrong(p, 'what is new, used'); const c = await p.run(() => window.U.dump());
  { const l = called(c, 'Lighting.pdf'), s = called(c, 'Symbols.pdf'), has = { lists: l.trades, 'words not sent': l.drafts, replies: l.markups.some(m => m.talk), trades: l.markups.some(m => m.trade), stamps: s.markups.some(m => m.rs), 'a count': s.markups.some(m => m.alike), 'who one is': c.news.me, jobs: c.news.jobs }; none(Object.keys(has).filter(k => !has[k]), 'stored is all that was done of what is new'); }
  // ---- 0.7.1 again: an old window, or a copy that was not renewed --------------------------------------------------
  await on(OLD, '0.7.1 again'); const old = await p.run(() => window.U.round()); nothingWrong(p, '0.7.1 again, every drawing brought up'); const d1 = await p.run(() => window.U.dump());
  for (const [id, d] of Object.entries(c.docs)) { none(markups(d.markups, d1.docs[id].markups), `${d.name}, stored by 0.7.1: its markups are as they were`); ok(!old[id].missing.length, `${d.name}: 0.7.1 draws all of it (${old[id].missing})`); ok(old[id].size > 0, `${d.name}: 0.7.1 makes a PDF of it`); }
  const did = await p.run(() => window.U.goOn()); nothingWrong(p, 'worked on in 0.7.1'); const d2 = await p.run(() => window.U.dump());
  // ---- and back ----------------------------------------------------------------------------------------------------
  const after = async (what, was = c) => {
    const e = await p.run(() => window.U.dump()), eight = await p.run(() => window.U.round()); nothingWrong(p, what); const end = await p.run(() => window.U.dump());
    for (const x of [e, end]) for (const [id, d] of Object.entries(side(was))) {
      const n = side(x)[id]; if (!n) { ok(false, `${what}: ${d.name} is gone`); continue; }
      none([...markups(d.markups, n.markups, m => (m.id === did.deleted ? true : m.id === did.status ? ['status', 'statusAt', 'hist'] : m.id === did.note ? ['note'] : m.id === did.moved ? ['p'] : [])), ...entry(d, n, ['dirty', 'changedAt', 'handle', 'backAt', 'filed'])], `${what}, ${d.name}: all there`);
    }
    for (const id of Object.keys(eight)) ok(!eight[id].missing.length, `${what}, ${eight[id].name}: all of it is drawn (${eight[id].missing})`);
    const l = called(end, 'Lighting.pdf').markups, s = called(end, 'Symbols.pdf').markups;
    ok(l.some(m => m.id === did.drawn) && l.find(m => m.id === did.status).status === 'fixed' && /screws/.test(l.find(m => m.id === did.note).note) && s.some(m => m.id === did.pin) && !s.some(m => m.id === did.deleted), `${what}: what was done in 0.7.1 is there`);
    return end;
  };
  await on(NEW, 'this version again'); const e = await after('this version again');
  // A job that a drawing of 0.7.1 is for has come to the list when that was opened, and when it was last used is no matter.
  const jobs = (was, now) => none((was || []).filter(j => !(now || []).some(x => plain({ ...x, used: 0 }) === plain({ ...j, used: 0 }))).map(j => j.number), 'every job is there as it was, with its firms');
  jobs(c.news.jobs, e.news.jobs); none(['me', 'trades', 'reviewStamps', 'lists', 'reviewStamp'].filter(k => plain(c.news[k]) !== plain(e.news[k])).map(k => `${k} is ${plain(e.news[k]).slice(0, 200)}, was ${plain(c.news[k]).slice(0, 200)}`), 'who one is, trades and stamps are as they were'); ok(e.prefs.fingerDraws === did.finger, 'a setting changed in 0.7.1 stays');
  const files = await p.run(async () => { const k = Object.keys((await window.U.dump()).files).filter(k => !/^over\./.test(k)), d = Object.keys((await window.U.dump()).docs); return k.filter(x => !d.includes(x)); }); none(files, 'no pages of a drawing that is not there');

  // ---- a window of each, side by side ------------------------------------------------------------------------------
  // The one of this version has it last, then somebody comes back to the old one, which has it as it was before.
  life.serve(OLD); const w = await life.another(p); await w.send('Page.bringToFront'); await w.open(); await w.run(() => window.U.byName('Lighting.pdf')); life.serve(NEW); await p.send('Page.bringToFront');
  await p.run(async () => { await window.U.byName('Lighting.pdf'); const m = window.redline.markups.find(x => x.type === 'pin' && x.note === 'Tube is broken'); window.redline.replies.say(m, 'The new one came today'); window.redline.defects.change([m], { due: '2031-05-05' }); await window.redline.saveNow(); });
  await w.send('Page.bringToFront'); await w.run(async () => { await window.U.byName('Lighting.pdf'); await window.U.drag('rect', 640, 200, 700, 260); await window.redline.saveNow(); window.redline.prefs.snap = !window.redline.prefs.snap; window.redline.savePrefs(); }); nothingWrong(w, 'the old window');
  await p.send('Page.bringToFront'); await p.run(() => window.U.byName('Lighting.pdf')); nothingWrong(p, 'the new window'); await p.run(() => window.redline.saveNow());
  const f = await p.run(() => window.U.dump()), lf = called(f, 'Lighting.pdf'), le = called(e, 'Lighting.pdf'), tube = lf.markups.find(m => m.note === 'Tube is broken');
  ok(lf.markups.length === le.markups.length + 1 && tube.due === '2031-05-05' && tube.talk && tube.talk.some(t => /came today/.test(t.text)), `a window of each: what was said, the date and the box are all there (${lf.markups.length} of ${le.markups.length + 1})`);
  none(entry(le, lf, ['dirty', 'changedAt', 'backAt']), 'and what 0.7.1 does not know of'); ok(plain(f.news.me) === plain(e.news.me), 'who one is too'); jobs(e.news.jobs, f.news.jobs); await w.send('Page.close').catch(() => {}); w.end();

  // ---- backups: from here to 0.7.1, there on an empty device, and back ------------------------------------------------
  const mine = await p.run(() => window.U.backup()), before = await p.run(() => window.U.dump());
  await on(OLD, '0.7.1 on a new device'); await p.run(() => window.U.clear()); await p.run(s => window.U.restore(s), mine); const g = await p.run(() => window.U.dump()); nothingWrong(p, 'a backup of this version in 0.7.1');
  for (const [id, d] of Object.entries(before.docs)) none(g.docs[id] ? markups(d.markups, g.docs[id].markups) : ['is gone'], `a backup of this version in 0.7.1, ${d.name}`);
  const oldRound = await p.run(() => window.U.round()); nothingWrong(p, 'every one of them brought up in 0.7.1'); ok(Object.values(oldRound).every(x => !x.missing.length), 'all of them are drawn there');
  const theirs = await p.run(async () => { await window.U.byName('Lighting.pdf'); await window.U.drag('rect', 640, 300, 700, 360); await window.redline.saveNow(); return window.U.backup(); });
  // The device of this version as it was, and the backup that 0.7.1 made of it comes in.
  await on(NEW, 'this version'); await p.run(() => window.U.clear()); await p.run(s => window.U.restore(s), mine); const h0 = await p.run(() => window.U.dump()); for (const [id, d] of Object.entries(side(before))) none(side(h0)[id] ? [...markups(d.markups, side(h0)[id].markups), ...entry(d, side(h0)[id], ['dirty', 'changedAt', 'backAt', 'apart'])] : ['is gone'], `its own backup, ${d.name}`);
  await p.run(s => window.U.restore(s), theirs); nothingWrong(p, 'a backup of 0.7.1 comes in'); const h = await p.run(() => window.U.dump());
  ok(Object.keys(h.docs).length === Object.keys(before.docs).length, `a backup of 0.7.1 comes in: no drawing twice (${Object.values(h.docs).map(d => d.name).join(', ')})`); ok(called(h, 'Lighting.pdf').markups.length === lf.markups.length + 1, 'with what was drawn there');
  for (const [id, d] of Object.entries(side(before))) none(side(h)[id] ? [...markups(d.markups, side(h)[id].markups), ...entry(d, side(h)[id], ['dirty', 'changedAt', 'backAt', 'apart'])] : ['is gone'], `a backup of 0.7.1 comes in, ${d.name}: what that does not know of is still there`);
  p.end();
} catch (e) { ok(false, e.stack || e.message); }
await life.end(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); void wait;
console.log(r.failed ? `${r.failed} of ${r.n} FAILED` : `all ${r.n} good`); process.exit(r.failed ? 1 : 0);
