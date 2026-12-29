// The hour of a release: the address has the new list of files already (sw.js) and of some files still the old ones, as the servers of GitHub Pages may
// for ten minutes. A copy made of both would not start, and would stay so until the release after. Here it is not made at all: the version on the device
// goes on, and moves over once the address is whole. A real browser, the app in a folder of a site; the older version is this one under another number.
//   node tests/offline-mixed-test.mjs
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const ok = (c, what) => { console.log(`${c ? 'ok   ' : 'FAIL '} ${what}`); if (!c) failed++; };

// ---- two versions, each with a list of its own ----
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-mixed-'));
function version(name, number, css) {
  const dir = path.join(work, name), app = path.join(dir, 'app'), main = path.join(app, 'js/main.js'), look = path.join(app, 'css/app.css');
  fs.cpSync(path.join(root, 'app'), app, { recursive: true });
  fs.mkdirSync(path.join(dir, 'tools')); fs.copyFileSync(path.join(root, 'tools/build-sw.mjs'), path.join(dir, 'tools/build-sw.mjs'));
  fs.writeFileSync(main, fs.readFileSync(main, 'utf8').replace(/const VERSION = '[\d.]+'/, `const VERSION = '${number}'`));
  fs.appendFileSync(look, css);
  execFileSync(process.execPath, [path.join(dir, 'tools/build-sw.mjs')]);
  return app;
}
const before = version('before', '0.0.8', '\n:root{--mixed:before}\n'), after = version('after', '0.0.9', '\r\n:root{--mixed:after}\r\n');

// ---- the site ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.wasm': 'application/wasm' };
let from = before, late = [];          // `late`: still the ones of before
const site = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname.replace(/^\/redline\//, '') || 'index.html', file = path.join(late.includes(p) ? before : from, p);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); res.end(fs.readFileSync(file));
});
await new Promise(r => site.listen(0, '127.0.0.1', r));
const home = `http://localhost:${site.address().port}/redline/`;

// ---- the browser ----
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const cdp = await new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => res(n)); }); }), profile = path.join(work, 'profile');
const chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${cdp}`, `--user-data-dir=${path.join(profile, 'redline-test')}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', 'about:blank'], { stdio: 'ignore' });
async function end() {
  clearTimeout(dog); chrome.kill(); site.closeAllConnections(); site.close();
  for (let i = 0; i < 12; i++) { await wait(250); try { fs.rmSync(work, { recursive: true, force: true }); break; } catch { /* still letting go */ } }
  console.log(failed ? `${failed} FAILED` : 'all good'); process.exit(failed ? 1 : 0);
}
const dog = setTimeout(() => { ok(false, 'gave up after 120 s'); end(); }, 120000);
try {
  let page = null;
  for (let i = 0; i < 80 && !page; i++) { await wait(150); try { page = (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(); let n = 0;
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } };
  const send = (method, params = {}) => new Promise(res => { waiting.set(++n, res); ws.send(JSON.stringify({ id: n, method, params })); });
  const now = async what => { const m = await send('Runtime.evaluate', { expression: `(async () => (${what}))()`, awaitPromise: true, returnByValue: true }); return m.result && m.result.result ? m.result.result.value : null; };
  const until = async (what, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(150)) if (await now(what)) return true; return false; };
  const up = v => `window.redline && redline.version === '${v}' && redline.files && !document.getElementById('home').hidden`;
  const kept = `(async () => { const all = []; for (const k of await caches.keys()) { const c = await caches.open(k), m = await c.match('js/main.js'), s = await c.match('css/app.css'); all.push([m && (await m.text()).match(/VERSION = '([^']+)'/)[1], s && (await s.text()).match(/--mixed:(\\w+)/)[1]].join(' ')); } return all.join(', '); })()`;
  const look = `getComputedStyle(document.documentElement).getPropertyValue('--mixed').trim()`;

  // As the app does at every start (main.js, keepUpToDate); by itself it does so only at an https address.
  const start = async v => { await send('Page.reload'); await wait(300); const there = await until(up(v)); await now(`navigator.serviceWorker.register('sw.js').then(r => r.update()).then(() => 1, () => 0)`); await wait(2500); return there; };

  await send('Page.navigate', { url: home }); await until(up('0.0.8')); await start('0.0.8');
  ok(await until(`${up('0.0.8')} && navigator.serviceWorker.controller && caches.keys().then(k => k.length === 1)`), 'the version before is on the device');
  for (const some of [['css/app.css'], ['js/main.js', 'index.html'], ['js/tabs.js']]) {
    from = after; late = some;
    if (some[0] === 'js/tabs.js') { const p = path.join(after, 'js/tabs.js'); fs.renameSync(p, `${p}.x`); late = []; }          // a new file that is not to be had yet
    await start('0.0.8');
    ok(await start('0.0.8') && await now(look) === 'before', `${some.join(' and ')} not there yet: the version before goes on, whole (${await now(look)})`);
    if (some[0] === 'js/tabs.js') { const p = path.join(after, 'js/tabs.js'); fs.renameSync(`${p}.x`, p); }
  }
  late = [];
  // Hardly any room on the device: a part of the new version would only take the last of it from the drawings, at every start anew.
  const { usage } = await now('navigator.storage.estimate()'), origin = new URL(home).origin;
  await send('Storage.overrideQuotaForOrigin', { origin, quotaSize: usage + 4e5 });
  await start('0.0.8');
  ok(await start('0.0.8') && await now(kept) === '0.0.8 before' && await now('caches.keys().then(k => k.length)') === 1, `no room for it: the version before goes on, and nothing of the new one is left lying (${await now(kept)}; ${await now('navigator.storage.estimate().then(e => e.usage)') - usage} bytes more than before)`);
  await send('Storage.overrideQuotaForOrigin', { origin });
  await start('0.0.8');
  ok(await start('0.0.9') && await now(look) === 'after', `once the address is whole it moves over (${await now('redline.version')}, ${await now(look)})`);
  ok(await now(kept) === '0.0.9 after', `and one copy is kept, of the new version only (${await now(kept)})`);
} catch (e) { ok(false, `stopped: ${e.stack || e.message}`); }
await end();
