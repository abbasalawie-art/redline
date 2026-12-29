// A new version arrives while the app is open: it asks once, and not on top of what somebody has open. A box would close under the question, with what is in it (lists for the
// trades that are made and not saved yet, a set that was checked), and long work would break off. Just opened and nothing in hand, it moves over without a word.
//   node tests/offline-asks-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { begin, report, wait } from './life.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-asks-')), r = report(true), { ok } = r;
/** The app as it would be published, with this version. By itself it keeps up to date only at an https address. */
function version(v) {
  const to = path.join(tmp, v), main = path.join(to, 'app/js/main.js'); fs.cpSync(path.join(root, 'app'), path.join(to, 'app'), { recursive: true }); fs.mkdirSync(path.join(to, 'tools')); fs.copyFileSync(path.join(root, 'tools/build-sw.mjs'), path.join(to, 'tools/build-sw.mjs'));
  const was = fs.readFileSync(main, 'utf8'), now = was.replace("location.protocol === 'https:'", 'true').replace(/^const VERSION = '[\d.]+';/m, `const VERSION = '${v}';`); if (!now.includes(`'${v}'`) || now.includes("location.protocol === 'https:'")) throw new Error('main.js is not what this test knows');
  fs.writeFileSync(main, now); execFileSync(process.execPath, [path.join(to, 'tools/build-sw.mjs')], { stdio: 'ignore' }); return path.join(to, 'app');
}
const is = async (p, fn, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(60)) if (await p.run(fn).catch(() => false)) return true; return false; };
const update = p => p.run(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }), taken = p => is(p, async () => (await caches.keys()).length === 1 && window.__news > 0);
const asked = () => !document.getElementById('sheet').hidden && /^\s*Redline has been updated/.test(document.getElementById('sheet').innerText), press = (p, words) => p.run(w => [...document.querySelectorAll('#sheet button')].find(b => b.textContent.trim() === w).click(), words);
const heard = p => p.run(() => { window.__news = 0; navigator.serviceWorker.addEventListener('controllerchange', () => { window.__news++; }); });
const [one, two, three, four] = ['0.0.1', '0.0.2', '0.0.3', '0.0.4'].map(version), life = await begin({ from: one, ipad: process.argv.includes('--ipad') });
try {
  const p = await life.up(); await p.open(); ok(await is(p, () => !!navigator.serviceWorker.controller), 'the app is on the device'); await p.again();
  await p.run(async () => { await window.redline.openBytes('E101.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); }); await is(p, () => window.redline.doc && window.redline.doc.pageInfo && document.getElementById('busy').hidden); await p.run(() => window.redline.ui.closeSheet());

  // A box is open
  await heard(p); await p.run(() => { window.shut = 0; window.redline.ui.openSheet('2 lists are ready', ['Made, and not saved yet'], { onClose: () => { window.shut++; } }); });
  life.serve(two); await update(p); ok(await taken(p), 'the new version is on the device'); await wait(2500);
  ok(await p.run(() => window.shut === 0 && /2 lists are ready/.test(document.getElementById('sheet').innerText)), 'a box that is open stays, with what is in it');
  await p.run(() => window.redline.ui.closeSheet()); ok(await is(p, asked, 5000), 'once it is closed, it asks'); await press(p, 'Later'); await wait(1500); ok(await p.run(() => window.redline.version === '0.0.1' && document.getElementById('sheet').hidden), 'Later: it does not ask again');
  await p.again(); ok(await p.run(() => window.redline.version === '0.0.2' && window.redline.doc.name === 'E101.pdf'), 'the next start has it, with the drawing');

  // Long work, just after the app was opened
  await heard(p); await p.run(() => { const { redline: app } = window; window.work = app.work.run('Searching', async j => { for (let i = 0; i < 40; i++) { if (!await j.breath()) return 'stopped'; await new Promise(res => setTimeout(res, 100)); } return 'done'; }).then(x => { window.work = x; }); });
  life.serve(three); await update(p); ok(await is(p, () => window.work === 'done', 9000), 'long work comes to its end'); ok(await is(p, asked, 5000), 'and then it asks');
  const [n] = await Promise.all([p.run(() => window.redline.version)]); await press(p, 'Use it now'); ok(n === '0.0.2' && await is(p, () => window.redline.version === '0.0.3' && window.redline.doc && window.redline.doc.name === 'E101.pdf'), 'Use it now: it is there, with the drawing');

  // Nothing in hand
  await p.started(); await wait(300); life.serve(four); await update(p).catch(() => {}); ok(await is(p, () => window.redline.version === '0.0.4' && !!window.redline.doc), 'just opened and nothing in hand: it moves over by itself'); await wait(700); ok(await p.run(() => document.getElementById('sheet').hidden && document.getElementById('toast').hidden), 'without a word');
} catch (e) { ok(false, e.stack); }
await life.end(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(r.failed ? `${r.failed} of ${r.n} FAILED` : `all ${r.n} good`); process.exit(r.failed ? 1 : 0);
