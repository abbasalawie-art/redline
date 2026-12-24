// Runs a script inside the page of a running Redline.exe, through the debugging port that tests/desktop-test.ps1 opened
// (WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=N; the program itself never opens one).
//
//   node tests/desktop-drive.mjs --port N <script.js> [--shots <folder>] [--timeout s] [--bare]
//   node tests/desktop-drive.mjs --live <folder> --port N --pfx <file> [--say <file>]
//
// The first is the body of an async function, as in tests/drive.mjs. It is given:
//   app            window.redline
//   ok(cond, what) prints a pass or a FAIL line and remembers failures
//   log(...)       prints a line
//   shot(name)     saves a picture of the page to <folder>/<name>.png
//   cdp(name, {})  a command of the debugging protocol: real key presses and clicks
//   wait(ms), until(fn, ms)   until: tries fn until it gives something true
// --bare does not wait for the app and passes no `app`. Exit code 1 if anything failed.
//
// The second plays the app's own address on this PC, with a certificate of its own, so that the tests never touch the live site.
// It serves the folder under /redline/ and, before each answer, reads <say>: "ok", "off" (hang up), "500", "login" (send on to a sign-in page)
// or "slow" (no answer for 9 seconds).
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const port = Number(opt('--port'));
const wait = ms => new Promise(r => setTimeout(r, ms));

if (args.includes('--live')) {
  const dir = path.resolve(opt('--live')), say = opt('--say');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
  https.createServer({ pfx: fs.readFileSync(opt('--pfx')), passphrase: 'test' }, async (q, r) => {
    const how = say && fs.existsSync(say) ? fs.readFileSync(say, 'utf8').trim() : 'ok';
    fs.appendFileSync(`${say}.log`, `${how} ${q.method} ${q.headers.host}${q.url}\n`);
    if (how === 'off') return q.socket.destroy();
    if (how === 'slow') await wait(9000);
    if (how === '500') return r.writeHead(500, { 'Content-Type': 'text/html' }).end('<h1>broken</h1>');
    if (how === 'login') return r.writeHead(302, { Location: 'https://login.example/hotel' }).end();
    const p = decodeURIComponent(new URL(q.url, 'https://x').pathname);
    if (q.headers.host !== 'abbasalawie-art.github.io' || !p.startsWith('/redline/')) return r.writeHead(404).end();
    const f = path.join(dir, p.slice(9) || 'index.html');
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404, { 'Content-Type': 'text/html' }).end('not here');
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }).end(fs.readFileSync(f));
  }).listen(port, '127.0.0.1', () => console.log('listening'));
} else {
  const file = args.find((a, i) => !a.startsWith('--') && !['--port', '--shots', '--timeout'].includes(args[i - 1]));
  const limit = Number(opt('--timeout', 60)) * 1000, shots = opt('--shots', '.');
  let failed = 0, ws = null, over = false;
  const end = () => {
    if (over) return;
    over = true;
    console.log(failed ? `${failed} FAILED` : 'all good');
    process.exitCode = failed ? 1 : 0;
    if (ws) ws.close();
    setTimeout(() => process.exit(), 300).unref();
  };
  setTimeout(() => { if (over) return; failed++; console.log(`FAIL  gave up after ${limit / 1000} s`); end(); }, limit).unref();
  try {
    let target = null;
    for (let i = 0; i < 100 && !target; i++) {
      try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ }
      if (!target) await wait(150);
    }
    if (!target) throw new Error('no page behind that port');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const waiting = new Map();
    const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
    ws.onclose = () => { if (over) return; failed++; console.log('FAIL  the page went away'); end(); };
    ws.onmessage = async e => {
      const m = JSON.parse(e.data);
      if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.rej(new Error(m.error.message)); else w.res(m.result); return; }
      if (m.method !== 'Runtime.bindingCalled' || m.params.name !== '__desk') return;
      const s = JSON.parse(m.params.payload);
      if (s.text !== undefined) { if (s.fail) failed++; console.log(s.text); return; }
      let back = null, bad = null;
      try {
        if (s.shot) {
          const { data } = await send('Page.captureScreenshot', { format: 'png' });
          fs.mkdirSync(shots, { recursive: true });
          fs.writeFileSync(path.join(shots, `${s.shot}.png`), Buffer.from(data, 'base64'));
        } else back = await send(s.method, s.params);
      } catch (x) { bad = x.message; }
      await send('Runtime.evaluate', { expression: `window.__deskBack(${s.key}, ${JSON.stringify(back)}, ${JSON.stringify(bad)})`, contextId: m.params.executionContextId });
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Runtime.addBinding', { name: '__desk' });
    const bare = args.includes('--bare');
    // The first page may still make way for another one: the program changes over to its own files when there is no connection.
    for (let i = 0, up = bare; i < 300 && !up; i++) {
      try { up = (await send('Runtime.evaluate', { expression: '!!(window.redline && window.redline.viewer && window.redline.files)' })).result.value; } catch { /* just now changing */ }
      if (!up) await wait(100);
    }
    const expression = `(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const until = async (fn, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(50)) { const v = await fn(); if (v) return v; } return null; };
      if (!${bare} && !(await until(() => window.redline && window.redline.viewer && window.redline.files, 30000))) throw new Error('the app did not start');
      const say = o => window.__desk(JSON.stringify(o)), calls = [];
      window.__deskBack = (k, v, bad) => (bad ? calls[k].no(new Error(bad)) : calls[k].yes(v));
      const ask = o => new Promise((yes, no) => say({ ...o, key: calls.push({ yes, no }) - 1 }));
      const show = v => (typeof v === 'string' ? v : JSON.stringify(v));
      const log = (...a) => say({ text: a.map(show).join(' ') });
      const ok = (cond, what) => { say({ text: (cond ? 'ok    ' : 'FAIL  ') + what, fail: !cond }); return !!cond; };
      const shot = name => ask({ shot: name }), cdp = (method, params = {}) => ask({ method, params });
      const app = window.redline;
${fs.readFileSync(path.resolve(file), 'utf8')}
    })()`;
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) { failed++; const x = r.exceptionDetails; console.log('FAIL  the script stopped:', (x.exception && (x.exception.description || x.exception.value)) || x.text); }
    else if (r.result && r.result.value !== undefined) console.log('returned', JSON.stringify(r.result.value));
    await wait(80);
  } catch (e) { failed++; console.log('FAIL ', e.message); }
  end();
}
