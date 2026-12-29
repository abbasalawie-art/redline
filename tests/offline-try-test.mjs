// The offline copy keeps its hands off what stands under try/ below the app's address, and off nothing else.
// A real browser, the real app/sw.js, the app in a folder of a site the way GitHub Pages has it; the page under try/ is a stand-in.
//   node tests/offline-try-test.mjs
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const ok = (c, what) => { console.log(`${c ? 'ok   ' : 'FAIL '} ${what}`); if (!c) failed++; };

// ---- the site: /redline/ is the app, /redline/try/ something else ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.wasm': 'application/wasm' };
const asked = [];
let round = 1;
const site = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, give = (type, data) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(data); };
  asked.push(p);
  if (p === '/redline/try') { res.writeHead(301, { location: '/redline/try/' }); return res.end(); }
  if (p === '/redline/try/') return give('text/html', `<!doctype html><title>Stand-in</title><p id="stand-in">${round}</p><script src="try.js"></script>`);
  if (p === '/redline/try/try.js') return give('text/javascript', `window.tryRound = ${round};`);
  if (p === '/redline/tryout.txt') return give('text/plain', `out ${round}`);
  const file = path.join(app, p.replace(/^\/redline\//, '').replace(/\/$|^$/, '/index.html'));
  if (!p.startsWith('/redline/') || !file.startsWith(app) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  give(TYPES[path.extname(file)] || 'application/octet-stream', fs.readFileSync(file));
});
await new Promise(r => site.listen(0, '127.0.0.1', r));
const { port } = site.address(), home = `http://localhost:${port}/redline/`;
/** Nothing answers at that address any more, not even a connection that is still open. */
const stop = () => new Promise(r => { site.closeAllConnections(); site.close(r); });

// ---- the browser ----
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const cdp = await new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => res(n)); }); });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-try-'));
const chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${cdp}`, `--user-data-dir=${path.join(profile, 'redline-test')}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
async function end() {
  clearTimeout(dog);
  chrome.kill();
  if (site.listening) await stop();
  for (let i = 0; i < 12; i++) { await wait(250); try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { /* still letting go */ } }
  console.log(failed ? `${failed} FAILED` : 'all good');
  process.exit(failed ? 1 : 0);
}
const dog = setTimeout(() => { ok(false, 'gave up after 120 s'); end(); }, 120000);

try {
  let page = null;
  for (let i = 0; i < 80 && !page; i++) { await wait(150); try { page = (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map();
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let n = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); if (m.error) w.rej(new Error(m.error.message)); else w.res(m.result); } };
  const send = (method, params = {}) => new Promise((res, rej) => { waiting.set(++n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (fn, ...args) => { const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const until = async (fn, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(100)) { const v = await run(fn).catch(() => null); if (v) return v; } return null; };
  const go = async to => { await send('Page.navigate', { url: to }); await wait(300); };
  const isApp = () => until(() => !!(window.redline && window.redline.ui && document.title.startsWith('Redline') && document.getElementById('app')));
  const isTry = () => until(() => !!document.getElementById('stand-in') && window.tryRound === Number(document.getElementById('stand-in').textContent) && window.tryRound, 5000);

  // The app asks for its worker on https only, so here it is asked for by hand; from then on it is the real one.
  await go(home);
  ok(await isApp(), 'the app opens');
  await run(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => 1));
  ok(await until(() => !!navigator.serviceWorker.controller), 'its worker is in charge');
  await go(home); await isApp();
  asked.length = 0;
  await go(home);
  ok(await isApp() && !asked.some(p => p.endsWith('.js') && p !== '/redline/sw.js'), 'the app comes out of the offline copy');

  await go(`${home}try/`);
  ok(await isTry() === 1, 'try/ gives the page that stands there, not Redline');
  ok(asked.includes('/redline/try/') && asked.includes('/redline/try/try.js'), 'the page and its file were asked for at the site');
  ok(await run(() => navigator.serviceWorker.controller !== null), 'although the worker of the app is in charge there as well');
  round = 2;
  await go(`${home}try/?again`);
  ok(await isTry() === 2, 'a newer page and a newer file come at once');
  await go(`${home}try`);
  ok(await isTry() === 2 && (await run(() => location.pathname)) === '/redline/try/', 'the address without the last stroke leads there too');
  const kept = () => run(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
  ok(!(await kept()).some(p => /\/try(\/|$)/.test(p)), 'nothing of it is in the offline copy');

  // Everything else goes on as before, a name that only begins like it included.
  await go(home); await isApp();
  await run(() => fetch('tryout.txt').then(r => r.text()));
  round = 3;
  ok(await run(() => fetch('tryout.txt').then(r => r.text())) === 'out 2' && (await kept()).includes('/redline/tryout.txt'), 'a file called tryout.txt is kept as ever');

  await stop();
  await go(`${home}try/`);
  ok(!(await run(() => !!document.getElementById('app') || !!document.getElementById('stand-in')).catch(() => false)), 'with no site there is no try page, and Redline does not stand in for it');
  await go(home);
  ok(await isApp(), 'Redline opens without the site');
  await go(`${home}?file=nothing`);
  ok(await isApp(), 'and at an address of its own with something behind it');

  // Whatever is only fetched when it is needed is there as well: every file, and with them a count, the check of a set, stamps and the list for a trade.
  const files = fs.readdirSync(app, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !/^(sw\.js|\..*|LICENSE.*|.*\.(svg|md|map))$/.test(f.name)).map(f => path.relative(app, path.join(f.parentPath, f.name)).replaceAll('\\', '/'));
  const lacking = await run(async list => { const out = []; for (const f of list) { const r = await fetch(f).catch(() => null); if (!r || !r.ok) out.push(f); } return out; }, files);
  ok(files.length > 140 && !lacking.length, `all ${files.length} files are on the device${lacking.length ? `, but for ${lacking.slice(0, 5).join(', ')}` : ''}`);
  const did = await run(async b64 => {
    const app = window.redline, wait = async f => { for (let i = 0; i < 300; i++) { if (await f()) return true; await new Promise(r => setTimeout(r, 50)); } return false; }, $ = id => document.getElementById(id), out = {};
    await app.openBytes('Set.pdf', Uint8Array.from(atob(b64), c => c.charCodeAt(0))); await wait(() => app.doc && $('busy').hidden && app.sheets.named); app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); app.job.set({ number: 'NH-104', address: '45 Example Street', rev: 'A' });
    app.alike.start(); app.alike.tap({ x: 204.8, y: 214 }); out.count = await wait(() => app.alike.showing && !app.alike.run.busy && app.alike.run.items && app.alike.run.items.size > 0) ? app.alike.run.items.size : 0; app.alike.close(); app.setTool('select');
    app.reviewStamp.open(); await wait(() => document.querySelector('.rs-tile')); [...document.querySelectorAll('#sheet button')].find(b => /^Put on (all|both)/.test(b.textContent.trim())).click(); await wait(() => app.markups.some(m => m.rs)); out.stamps = app.markups.filter(m => m.rs).length; app.ui.closeSheet();
    app.setcheck.open(); await wait(() => app.setcheck.now && !app.work.on); out.check = app.setcheck.now ? app.setcheck.now.rows.length : 0; app.ui.closeSheet();
    app.markups.push({ id: 'PINOFFLINEAAAAAA', type: 'pin', page: 0, k: app.doc.pageInfo.k, n: 1, p: { x: 200, y: 200 }, color: '#e11d2a', size: 1, opacity: 1, photo: null, note: 'Loose cover', trade: 'Electrical' }); app.changed();
    const { buildLists } = await import(new URL('js/trade-lists.js', location.href)); for (const kind of ['pdf', 'docx', 'xlsx']) out[kind] = (await buildLists(app, ['Electrical'], { kind, sheets: kind === 'pdf' ? 'sheets' : 'pictures' }, { say() {}, breath: async () => true })).lists.length;
    return out;
  }, fs.readFileSync(new URL('test-symbols.pdf', import.meta.url)).toString('base64'));
  ok(did.stamps === 9 && did.check === 9 && did.pdf === 1 && did.docx === 1 && did.xlsx === 1 && did.count > 0, `without a connection: ${JSON.stringify(did)}`);
} catch (e) { ok(false, e.stack); }
await end();
