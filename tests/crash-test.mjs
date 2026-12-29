// Was Redline closed by the browser (app.crashed, js/alive.js), or did it only go? And what is left on the device of drawings that were looked at in passing
// (js/passing.js) when the page dies, the browser is closed, or another window opens them. A real browser that is crashed, killed, closed and started again
// on the same profile; the drawings are made here.
//   node tests/crash-test.mjs [-v]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), wait = ms => new Promise(r => setTimeout(r, ms)), loud = process.argv.includes('-v');
let failed = 0, n = 0;
const ok = (c, what) => { n++; if (!c) failed++; if (!c || loud) console.log(`${c ? 'ok   ' : 'FAIL '} ${what}`); };
const freePort = () => new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
if (!exe) { console.error('No Chrome or Edge found'); process.exit(2); }
const port = await freePort(), home = `http://localhost:${port}/`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-crash-'));
const server = spawn(process.execPath, [path.join(root, 'tools/serve.mjs'), '--port', String(port)], { stdio: 'ignore' });

// ---- the browser, and pages in it ----
let chrome = null, cdp = 0;
async function up() {
  cdp = await freePort();
  chrome = spawn(exe, ['--headless=new', `--remote-debugging-port=${cdp}`, `--user-data-dir=${path.join(dir, 'redline-test')}`, '--window-size=1400,900', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--mute-audio', '--hide-crash-restore-bubble', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { await wait(150); try { const t = (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()).find(x => x.type === 'page'); if (t) return page(t); } catch { /* not up yet */ } }
  throw new Error('the browser did not start');
}
const ended = p => new Promise(r => { if (p.exitCode !== null || p.signalCode) r(); else p.on('exit', r); });
/** The way a task manager does it, or the power going. What a page kept in its small storage is on the disk after five seconds. */
async function kill() { await wait(6500); const p = chrome; chrome = null; p.kill('SIGKILL'); await ended(p); await wait(500); }
/** The cross of the window. Then the browser itself, which without a screen goes on running without a window. (Told to close with a window open it does not wait
 *  for the page to hear of it: one that has only just started is then now and then taken for one that died.) */
async function close(p) {
  const c = chrome, { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${cdp}/json/version`)).json(); chrome = null;
  p.send('Page.close').catch(() => {}); await wait(1000);
  const ws = new WebSocket(webSocketDebuggerUrl); ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Browser.close' })); ws.onerror = () => {};          // it may be gone already
  await Promise.race([ended(c), wait(8000)]); if (c.exitCode === null) c.kill(); await ended(c); await wait(500);
}
async function page(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(), heard = new Map();
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data), w = waiting.get(m.id); if (w) { waiting.delete(m.id); if (m.error) w.rej(new Error(m.error.message)); else w.res(m.result); } else if (heard.has(m.method)) { heard.get(m.method)(); heard.delete(m.method); } };
  ws.onclose = () => { for (const w of waiting.values()) w.rej(new Error('closed')); waiting.clear(); };
  const send = (method, params = {}) => new Promise((res, rej) => { const me = ++id, late = setTimeout(() => { waiting.delete(me); rej(new Error(`no answer to ${method} ${(params.expression || '').slice(0, 160)}`)); }, 30000); waiting.set(me, { res: v => { clearTimeout(late); res(v); }, rej: e => { clearTimeout(late); rej(e); } }); ws.send(JSON.stringify({ id: me, method, params })); });
  const run = async (fn, ...args) => { const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text); return r.result.value; };
  const started = async () => {
    for (let i = 0; i < 200; i++) { try { if (await run(() => document.readyState === 'complete' && !!(window.redline && window.redline.started))) break; } catch { /* between two pages */ } await wait(60); }
    return run(async () => { await window.redline.started; for (let i = 0; i < 100 && document.getElementById('busy').hidden === false; i++) await new Promise(r => setTimeout(r, 50)); return window.redline.crashed; });
  };
  const p = {
    id: target.id, send, run, started,
    async open(url = home) { await send('Page.navigate', { url }); return url === home ? started() : wait(300); },
    async again() { await send('Page.reload'); await wait(300); return started(); },
    /** The page dies, as one does that takes too much memory; the browser starts it again. */
    async crash() { const gone = new Promise(r => heard.set('Inspector.targetCrashed', r)); send('Page.crash').catch(() => {}); await Promise.race([gone, wait(5000)]); await wait(300); },
    notes: () => run(() => Object.keys(JSON.parse(localStorage.getItem('redline.alive') || '{}')).length),
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Inspector.enable');
  return p;
}
/** Another tab, in front of the one before it. */
async function another(from, url) { const { targetId } = await from.send('Target.createTarget', { url: 'about:blank' }); await wait(300); const t = (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()).find(x => x.id === targetId), p = await page(t); if (url) await p.open(url); return p; }

// ---- done in the page ----
const help = () => {
  const app = window.redline, L = app.PDFLib;
  window.H = {
    made: async word => { const d = await L.PDFDocument.create({ updateMetadata: false }), f = await d.embedFont(L.StandardFonts.Helvetica); d.setTitle(word); d.addPage([842, 595]).drawText(word, { x: 60, y: 500, size: 40, font: f }); return d.save(); },
    open: async (name, how) => app.openBytes(name, await H.made(name), how),
    draw: () => { app.pushUndo(); app.markups.push({ id: `B${Math.random()}`, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 100, y: 100, w: 60, h: 40 } }); app.changed(); },
    names: async () => { const s = await import('/js/store.js'), l = await s.listDocs(); return (await Promise.all(l.map(async d => `${d.name}${d.markups.length ? `+${d.markups.length}` : ''}${d.passing ? '*' : ''}${await s.hasFile(d.id) ? '' : ' without pages'}`))).sort().join(', '); },
    tabs: () => app.tabs.list.map(t => t.name).join(', '),
  };
};
const does = async (p, fn, ...args) => { await p.run(help); return p.run(fn, ...args); };

let over = false;
async function end() {
  if (over) return; over = true;
  clearTimeout(dog);
  if (chrome) { chrome.kill(); await ended(chrome); }
  server.kill();
  for (let i = 0; i < 16; i++) { await wait(250); try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { /* still letting go */ } }
  console.log(failed ? `${failed} of ${n} FAILED` : `all ${n} good`);
  process.exit(failed ? 1 : 0);
}
const dog = setTimeout(() => { ok(false, 'gave up after 240 s'); end(); }, 240000);

try {
  let p = await up();
  // 1. Nothing out of the ordinary.
  const first = await p.open(); let there = 0; for (let i = 0; i < 40 && !there; i++) { there = await p.notes(); await wait(50); }          // a browser that has just started takes a moment to give the lock
  ok(first === false && there === 1, `the first start: nothing has crashed, and it is noted that it runs (${first}, ${there})`);
  await does(p, async () => { await H.open('Own.pdf'); H.draw(); await redline.saveNow(); });
  ok(await p.again() === false && await p.notes() === 1, 'loaded anew: no crash');
  await p.open('about:blank'); ok(await p.open() === false, 'gone to another page and back: no crash');
  // 2. It dies.
  await p.crash(); ok(await p.again() === true && await p.notes() === 1, `the page dies while it is in front: a crash, and the old note is gone (${await p.notes()})`);
  ok(await does(p, () => redline.doc && redline.doc.name) === 'Own.pdf', 'its drawing is back');
  await wait(16000); ok(await p.run(() => redline.crashed) === true, 'after 16 seconds it still counts'); await wait(5500); ok(await p.run(() => redline.crashed) === false, 'the drawing has stood for 20 seconds: over');
  ok(await p.again() === false, 'and the next start is an ordinary one');
  await p.crash(); await p.open('about:blank'); ok(await p.open() === true, 'dead, and only opened again later: a crash as well'); ok(await p.again() === false, 'said once');
  // 3. Two windows of Redline.
  const q = await another(p, home); const both = await q.run(() => redline.crashed);
  ok(both === false, 'a second one beside it: the first has not crashed');
  const hidden = await p.run(() => document.hidden); ok(hidden && await q.notes() === 1, `the one behind has taken its note away (hidden ${hidden}, ${await q.notes()} note)`);
  await p.crash(); await q.again(); ok(await q.run(() => redline.crashed) === false, 'one that dies out of sight took nothing too much: no crash');
  // Both to be seen: what the browser says of one that is behind another tab is put right by hand.
  const r = await another(q, home); await q.run(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); ok(await r.notes() === 2, `two side by side: a note each (${await r.notes()})`);
  ok(await r.again() === false && await r.notes() === 2, 'one loaded anew: the note of the other one stays, and is no crash'); await r.send('Target.closeTarget', { targetId: r.id }).catch(() => {}); await wait(500); ok(await q.notes() === 1, `one closed with its cross takes its note with it (${await q.notes()})`);
  await q.send('Page.bringToFront'); ok(await q.again() === false, 'and the one that is left has not crashed');
  // 4. The browser is closed, and killed.
  await close(q); p = await up(); ok(await p.open() === false, 'the browser closed: no crash'); await kill(); p = await up(); ok(await p.open() === true, 'the browser killed: it counts as one'); await wait(100);

  // 5. The Windows program has the page keep everything and closes it, and the page may not hear of that.
  const program = `window.redlineProgram = { version: '0.8.0' }; { const heard = []; chrome.webview = { postMessage: m => (window.__said = window.__said || []).push(m), addEventListener: (t, f) => heard.push(f) }; window.__tell = m => heard.forEach(f => f({ data: m })); }`;
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: program }); await p.again(); ok(await p.run(() => !!redline.desktop) && await p.notes() === 1, 'as in the Windows program');
  await p.run(() => window.__tell({ type: 'closing', id: 1 })); await wait(600); ok(await p.notes() === 0 && await p.run(() => window.__said.some(m => m.type === 'kept' && m.ok)), 'it is closing: the note is gone at once'); await p.crash(); ok(await p.again() === false, 'so what closes it then is no crash');
  await p.run(() => window.__tell({ type: 'closing', id: 2 })); await wait(300); await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 500, button: 'left', clickCount: 1 }); await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 500, button: 'left', clickCount: 1 }); ok(await p.notes() === 1, 'closed after all not: it runs again'); await p.crash(); ok(await p.again() === true, 'and if it dies now, it died'); await close(p);

  // 6. Drawings looked at in passing, and the page goes in the middle of it.
  p = await up(); await p.open();
  const own = 'Own.pdf+1'; ok(await does(p, () => H.names()) === own, `to begin with (${await does(p, () => H.names())})`);
  await does(p, async () => { await H.open('E101.pdf', { passing: true }); await H.open('E102.pdf', { passing: true }); }); await wait(700);
  ok(await does(p, () => H.names()) === `E102.pdf*, ${own}`, `two of a folder: ${await does(p, () => H.names())}`);
  await p.crash(); ok(await p.again() === true, 'it dies there');
  ok(await does(p, () => `${redline.doc && redline.doc.name} | ${H.tabs()}`) === 'E102.pdf | Own.pdf, E102.pdf', `both tabs are there again (${await does(p, () => H.tabs())})`);
  await does(p, async () => { await redline.saveNow(); await H.open('E103.pdf', { passing: true }); await redline.dropPassing(); });
  ok(await does(p, () => H.names()) === `E102.pdf, ${own}` && await does(p, () => H.tabs()) === 'Own.pdf, E102.pdf', `after that it is an ordinary drawing, and the next ones do not take it away (${await does(p, () => H.names())} | ${await does(p, () => H.tabs())})`);
  // Marked by a page that is gone, never opened since, and the very file comes by again.
  await does(p, async () => { await H.open('E104.pdf', { passing: true }); await redline.tabs.show(redline.tabs.list[0].id); }); await wait(700); await kill(); p = await up(); await p.open();
  ok(await does(p, () => H.names()) === `E102.pdf, E104.pdf*, ${own}`, `killed: ${await does(p, () => H.names())}`);
  await does(p, async () => { await redline.tabs.close(redline.tabs.list.find(t => t.name === 'E104.pdf').id); await H.open('E104.pdf', { passing: true }); await H.open('E105.pdf', { passing: true }); await redline.dropPassing(); }); ok(await does(p, () => H.names()) === `E102.pdf, E104.pdf*, ${own}` || await does(p, () => H.names()) === `E102.pdf, E104.pdf, ${own}`, `its tab is closed, and it is gone past again: it was there before, and stays (${await does(p, () => H.names())})`);
  // Something drawn in one, and the page gone the next moment.
  await does(p, async () => { await H.open('E106.pdf', { passing: true }); H.draw(); }); await p.again(); ok((await does(p, () => H.names())).includes('E106.pdf+1,') && !(await does(p, () => H.names())).includes('E106.pdf+1*'), `drawn in, loaded anew at once: the markup is there (${await does(p, () => H.names())})`);
  await does(p, async () => { await H.open('E107.pdf', { passing: true }); H.draw(); await redline.saveNow(); }); await kill(); p = await up(); await p.open(); await does(p, async () => { await H.open('E108.pdf', { passing: true }); await redline.dropPassing(); }); ok((await does(p, () => H.names())).includes('E107.pdf+1,'), `drawn in, and killed: it stays (${await does(p, () => H.names())})`);
  // 7. Another window opens one, from its list and from the file.
  await does(p, async () => { for (const d of await (await import('/js/store.js')).listDocs()) if (d.name !== 'Own.pdf') await redline.removeStored(d.id); await H.open('E201.pdf', { passing: true }); });
  const w = await another(p, home), id = await p.run(() => redline.doc.id);
  await does(w, async x => { await redline.openStored(x); }, id); ok(await w.run(() => redline.doc && redline.doc.name) === 'E201.pdf' && await p.run(() => !redline.doc), 'opened in the other window');
  await does(p, async () => { await H.open('E202.pdf', { passing: true }); await redline.dropPassing(); }); ok(await does(w, () => H.names()) === `E201.pdf, ${own}`, `it is not taken away from under it (${await does(w, () => H.names())})`);
  await does(p, async () => { await H.open('E203.pdf', { passing: true }); }); await does(w, async () => { await H.open('E203.pdf', { passing: true }); H.draw(); await redline.saveNow(); }); await does(p, async () => { await H.open('E204.pdf', { passing: true }); await redline.dropPassing(); });
  ok((await does(w, () => H.names())).includes('E203.pdf+1,'), `looked at in both, and drawn in there: it stays (${await does(w, () => H.names())})`); await does(w, () => redline.dropPassing()); ok((await does(w, () => H.names())).includes('E203.pdf+1,'), 'also when that one is through');
  await close(p);
} catch (e) { ok(false, e.stack || e.message); }
await end();
