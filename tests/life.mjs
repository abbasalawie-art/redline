// A real browser for the Node tests in which Redline has to come through something: it is loaded anew, dies, is closed or killed, and is started again on the
// same profile; two windows of it; or another version of the app under the same address.
//   const life = await begin({ ipad, phone, dark, size: [1400, 900], from: 'app' });
//   let p = await life.up(); await p.open();          p.run(fn, ...args)    p.send(method, params)    p.told    p.errors
//   [p, at] = await life.dies(p, 'crash' | 'close' | 'kill');    life.serve(folder);    await life.another(p);    await life.end();
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), wait = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.ttf': 'font/ttf' };
const freePort = () => new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
const ended = p => new Promise(r => { if (p.exitCode !== null || p.signalCode) r(); else p.on('exit', r); });

/** What is said, and how much of it was wrong. */
export function report(loud) {
  const r = { failed: 0, n: 0, ok(c, what) { r.n++; if (!c) r.failed++; if (!c || loud) console.log(`${c ? 'ok   ' : 'FAIL '} ${what}`); return !!c; } };
  return r;
}
/** The same seed gives the same walk. */
export const dice = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export async function begin({ ipad = false, phone = false, dark = false, size = phone ? [390, 844] : ipad ? [1180, 820] : [1400, 900], from = path.join(root, 'app') } = {}) {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  if (!exe) { console.error('No Chrome or Edge found'); process.exit(2); }
  let folder = from, chrome = null, cdp = 0;
  const site = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'), rel = decodeURIComponent(url.pathname), file = rel.startsWith('/tests/') ? path.join(root, rel) : path.join(folder, rel === '/' ? 'index.html' : rel);
    if (req.method === 'POST') { const all = []; req.on('data', c => all.push(c)); req.on('end', () => { const out = path.join(root, 'tests/out'); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, path.basename(url.searchParams.get('name') || 'out.pdf')), Buffer.concat(all)); res.end('saved'); }); return; }
    fs.readFile(file, (err, data) => { if (err) return void res.writeHead(404).end(); res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
  });
  await new Promise(r => site.listen(0, '127.0.0.1', r));
  const home = `http://localhost:${site.address().port}/`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-life-'));
  const list = async () => (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()).filter(t => t.type === 'page');

  async function up() {
    cdp = await freePort();
    chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${cdp}`, `--user-data-dir=${path.join(dir, 'redline-test')}`, `--window-size=${size.join()}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--mute-audio', '--hide-crash-restore-bubble', 'about:blank'], { stdio: 'ignore' });
    for (let i = 0; i < 150; i++) { await wait(100); try { const [t] = await list(); if (t) return page(t); } catch { /* not up yet */ } }
    throw new Error('the browser did not start');
  }
  async function page(target) {
    const ws = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(), p = { id: target.id, told: [], errors: [] };
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0, crashed = () => {};
    ws.onmessage = e => {
      const m = JSON.parse(e.data), w = waiting.get(m.id);
      if (w) { waiting.delete(m.id); if (m.error) w.rej(new Error(m.error.message)); else w.res(m.result); return; }
      if (m.method === 'Runtime.bindingCalled') p.told.push(JSON.parse(m.params.payload));
      else if (m.method === 'Inspector.targetCrashed') crashed();
      else if (m.method === 'Runtime.exceptionThrown') p.errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') p.errors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
      else if (m.method === 'Page.javascriptDialogOpening') p.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    };
    p.gone = new Promise(r => { p.left = r; });
    ws.onclose = () => { p.left(); for (const w of waiting.values()) w.rej(new Error('closed')); waiting.clear(); };
    p.send = (method, params = {}) => new Promise((res, rej) => { const me = ++id, late = setTimeout(() => { waiting.delete(me); rej(new Error(`no answer to ${method} ${(params.expression || '').slice(0, 160)}`)); }, 90000); waiting.set(me, { res: v => { clearTimeout(late); res(v); }, rej: e => { clearTimeout(late); rej(e); } }); ws.send(JSON.stringify({ id: me, method, params })); });
    p.run = async (fn, ...a) => { const r = await p.send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text); return r.result.value; };
    /** The app is up, with its last drawing; then these modules of tests/ are there as well, under these names: { K: 'kill-set.js' }. */
    p.with = {};
    p.started = async () => {
      const quick = fn => Promise.race([p.run(fn).catch(() => false), wait(8000).then(() => 'late')]); let up = false, late = 0;
      for (const t = Date.now(); !up && Date.now() - t < 40000; await wait(40)) { const now = await quick(() => document.readyState === 'complete' && !!(window.redline && window.redline.started)); up = now === true; if (now === 'late' && ++late > 1) break; }
      if (!up) throw Object.assign(new Error('the page did not start'), { hung: true });          // after a kill Chrome itself sometimes comes back with a page that answers nothing
      await p.run(async mods => { await window.redline.started; const { opening } = window.redline; for (let i = 0; i < 400 && (document.getElementById('busy').hidden === false || (opening && opening())); i++) await new Promise(r => setTimeout(r, 25)); await import('/tests/harness.js'); for (const [k, m] of Object.entries(mods)) window[k] = await import(`/tests/${m}`); }, p.with);
    };
    p.open = async () => { await Promise.race([p.send('Page.navigate', { url: home }), wait(20000)]); await p.started(); };
    p.again = async () => { await p.send('Page.reload'); await wait(150); await p.started(); };
    /** A page of the same address on which nothing runs: here what is stored can be changed. */
    p.aside = async () => { await p.send('Page.navigate', { url: `${home}manifest.webmanifest` }); await wait(120); };
    p.crash = async () => { const gone = new Promise(r => { crashed = r; }); p.send('Page.crash').catch(() => {}); await Promise.race([gone, wait(5000)]); await wait(150); };
    p.end = () => ws.close();
    for (const d of ['Page', 'Runtime', 'Inspector']) await p.send(`${d}.enable`);
    await p.send('Runtime.addBinding', { name: '__told' }); await p.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (ipad || phone) { await p.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 2, mobile: true }); await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    if (dark) await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    return p;
  }
  /** Somebody else's device, with nothing on it: what is stored there and what is stored here are two things. */
  async function somebody(p) {
    // Only the browser itself may do this, not a page of it.
    const ws = new WebSocket((await (await fetch(`http://127.0.0.1:${cdp}/json/version`)).json()).webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const ask = (id, method, params = {}) => new Promise((res, rej) => { ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id === id) { if (m.error) rej(new Error(m.error.message)); else res(m.result); } }); ws.send(JSON.stringify({ id, method, params })); });
    const { browserContextId } = await ask(1, 'Target.createBrowserContext'), { targetId } = await ask(2, 'Target.createTarget', { url: 'about:blank', browserContextId }); ws.close(); await wait(200);
    const q = await page((await list()).find(x => x.id === targetId)); q.with = p.with; return q;
  }
  /** A second window beside it. */
  async function another(p) { const { targetId } = await p.send('Target.createTarget', { url: 'about:blank' }); await wait(200); const q = await page((await list()).find(x => x.id === targetId)); q.with = p.with; return q; }
  /** It goes, in one of three ways, and there is a page again. Gives that page, and the time at which the first was told to go. */
  async function dies(p, how) {
    let t = Date.now(), q = p;
    if (how === 'crash') { await p.crash(); return [p, t]; }
    if (how === 'kill') { const c = chrome; c.kill('SIGKILL'); await ended(c); p.end(); await wait(250); q = await up(); } else {
      q = await another(p); t = Date.now();
      await p.send('Target.closeTarget', { targetId: p.id }).catch(() => {}); await Promise.race([p.gone, wait(4000)]); p.end(); await wait(100);          // what it still does until it is gone was on the screen as well
      await q.send('Page.bringToFront');
      // The one that was closed is still at its last words for a moment, and holds its drawing for as long: a person does not start it again as fast as this.
      await q.aside(); for (let i = 0; i < 100 && await q.run(async () => (await navigator.locks.query()).held.some(l => /^redline drawing/.test(l.name))); i++) await wait(100);
    }
    q.with = p.with;
    return [q, t];
  }
  /** Whatever became of the browser: a new one. */
  async function anew(p) { if (chrome) { chrome.kill(); await ended(chrome); await wait(300); } const q = await up(); q.with = p.with; return q; }
  async function end() {
    if (chrome) { chrome.kill(); await ended(chrome); chrome = null; }
    site.closeAllConnections(); site.close();
    for (let i = 0; i < 16; i++) { await wait(250); try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { /* still letting go */ } }
  }
  return { up, dies, another, somebody, anew, end, home, serve: f => { folder = f; } };
}

// ---- done in the page: what is on the device, kept under a name and put back ----
export const kept = async (what, name) => {
  const open = (n, v, up) => new Promise((y, no) => { const r = indexedDB.open(n, v); r.onupgradeneeded = () => up && up(r.result); r.onsuccess = () => y(r.result); r.onerror = () => no(r.error); }), done = t => new Promise((y, no) => { t.oncomplete = y; t.onerror = t.onabort = () => no(t.error); }), get = r => new Promise((y, no) => { r.onsuccess = () => y(r.result); r.onerror = () => no(r.error); });
  const db = await open('redline', 2), side = await open('kept-for-the-test', 1, d => d.createObjectStore('all')), STORES = ['docs', 'files', 'assets', 'library'];
  try {
    if (what === 'keep') {
      const t = db.transaction(STORES), out = { local: { ...localStorage } }; for (const s of STORES) { const o = t.objectStore(s); out[s] = [await get(o.getAllKeys()), await get(o.getAll())]; }
      const w = side.transaction('all', 'readwrite'); w.objectStore('all').put(out, name); await done(w);
    } else {
      const all = await get(side.transaction('all').objectStore('all').get(name)), t = db.transaction(STORES, 'readwrite');
      for (const s of STORES) { const o = t.objectStore(s); o.clear(); all[s][0].forEach((k, i) => (o.keyPath ? o.put(all[s][1][i]) : o.put(all[s][1][i], k))); } await done(t);
      localStorage.clear(); for (const [k, v] of Object.entries(all.local)) localStorage.setItem(k, v);
    }
  } finally { db.close(); side.close(); }
};
