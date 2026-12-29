// How much memory the lists for the trades take on dense sheets. It starts a Chrome of its own, asks Windows what the page ever had, and stops it again.
//   node tests/heavy/lists-memory.mjs                                   quick, two sheets of 30,000 lines: what viewer.spare() lets go of is free, and stays so while lists are made
//   node tests/heavy/lists-memory.mjs <folder of 0.7.1> [--touch]       four sheets of 300,000 lines: leafing through them there against six lists here. The peak here is to be at
//                                                                 most a quarter above. Three times each: what is cleared up when is up to the browser, and differs by a fifth. Needs 10 GB free
import http from 'node:http'; import net from 'node:net'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { PDFDocument } from '../../app/vendor/pdf-lib/pdf-lib.esm.min.js';

const args = process.argv.slice(2), other = args.find(a => !a.startsWith('--')), touch = args.includes('--touch'), here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), wait = ms => new Promise(r => setTimeout(r, ms));
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
let bad = 0; const ok = (c, what) => { console.log(`${c ? 'ok   ' : 'FAIL '} ${what}`); if (!c) bad++; };

/** Sheets full of short lines, the same ones each time. */
async function dense(sheets, lines) {
  const d = await PDFDocument.create();
  for (let p = 0; p < sheets; p++) {
    const page = d.addPage([2384, 1684]), a = ['0.3 w']; let s = p + 1; const r = m => (s = (s * 16807) % 2147483647) % m;
    for (let i = 0; i < lines; i++) { if (i % 500 === 0) a.push(`0.${r(6)} 0.${r(6)} 0.${r(6)} RG`); const x = 30 + r(2320), y = 30 + r(1620); a.push(`${x}.${r(10)} ${y}.${r(10)} m ${x + r(30) - 15} ${y + r(30) - 15} l S`); }
    page.node.addContentStream(d.context.register(d.context.flateStream(a.join('\n'))));
  }
  return Buffer.from(await d.save());
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ttf': 'font/ttf' };

/** Opens the drawing in the Redline of `root` and calls `work({ page, heap, peak })`. */
async function inChrome(root, pdf, work) {
  const server = http.createServer((q, s) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, 'app', p === '/' ? 'index.html' : p);
    if (p === '/dense.pdf') return s.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf);
    if (!fs.existsSync(f)) return s.writeHead(404).end();
    s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  const free = await new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); }), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-mem-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${free}`, `--user-data-dir=${path.join(profile, 'redline-test')}`, `--window-size=${touch ? '1180,820' : '1680,950'}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  const low = setInterval(() => { if (os.freemem() < 5e9) { console.log('under 5 GB free: stopped'); chrome.kill(); process.exit(3); } }, 500);
  const talk = async url => {
    const ws = new WebSocket(url), open = new Map(); let id = 0; await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; });
    ws.onmessage = e => { const m = JSON.parse(e.data), p = open.get(m.id); if (p) { open.delete(m.id); if (m.error) p[1](new Error(m.error.message)); else p[0](m.result); } };
    return (method, params = {}) => new Promise((a, b) => { open.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
  };
  try {
    let t; for (let i = 0; i < 80 && !t; i++) { await wait(150); try { t = (await (await fetch(`http://127.0.0.1:${free}/json/list`)).json()).find(x => x.type === 'page'); } catch { /* not up yet */ } }
    const send = await talk(t.webSocketDebuggerUrl), browser = await talk((await (await fetch(`http://127.0.0.1:${free}/json/version`)).json()).webSocketDebuggerUrl); await send('Runtime.enable'); await send('Page.enable');
    if (touch) { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }); }
    await send('Page.navigate', { url: `http://localhost:${server.address().port}/` }); await wait(2500);
    const page = async code => {
      const r = await send('Runtime.evaluate', { expression: `(async () => { const app = window.redline, wait = ms => new Promise(r => setTimeout(r, ms)), drawn = async () => { await wait(100); for (let i = 0; i < 3000 && /loading|turning/.test(app.el.layer.className.baseVal ?? app.el.layer.className); i++) await wait(20); }; ${code} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description); return r.result.value;
    };
    /** MB in the heaps of the page, after the browser has cleared up. */
    const heap = async () => { for (let i = 0; i < 3; i++) { await send('HeapProfiler.collectGarbage'); await wait(150); } const r = await send('Runtime.getHeapUsage'); return Math.round((r.usedSize + (r.embedderHeapUsedSize || 0)) / 1e6); };
    /** The most the page's process ever had, in MB, by Windows' own account. */
    const peak = async () => { const ids = (await browser('SystemInfo.getProcessInfo')).processInfo.filter(p => p.type === 'renderer').map(p => p.id); return Math.max(...execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process -Id ${ids.join(',')} | ForEach-Object { $_.PeakPagedMemorySize64 }`], { encoding: 'utf8' }).trim().split(/\r?\n/).map(Number)) / 1e6; };
    await page('await app.openBytes("Dense.pdf", new Uint8Array(await (await fetch("/dense.pdf")).arrayBuffer())); await drawn(); await wait(1500);');
    return await work({ page, heap, peak });
  } finally { clearInterval(low); chrome.kill(); server.close(); for (let i = 0; i < 10; i++) { await wait(300); try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { /* still closing */ } } }
}
const LISTS = sheets => `const { newId } = await import('/js/tools.js'), { k } = await app.viewer.pageInfo(0), T = ['Electrical', 'Communications', 'Fire', 'Mechanical', 'Hydraulic', 'Builder'];
  for (let n = 0; n < 24; n++) app.markups.push({ id: newId(), page: n % ${sheets}, type: 'pin', k, n: n + 1, p: { x: 200 + n * 80, y: 300 + (n % 6) * 180 }, color: '#e11d2a', size: 1, opacity: 1, note: 'Defect ' + (n + 1), trade: T[Math.floor(n / 4)] });
  app.changed(); const { buildLists } = await import('/js/trade-lists.js'), got = await buildLists(app, T, { kind: 'pdf', sheets: 'sheets' }, { stopped: false, say() {}, async breath() { await wait(0); return true; } }); return got.lists.length;`;

if (other) {
  if (os.freemem() < 10e9) { console.log('less than 10 GB free'); process.exit(3); }
  const pdf = await dense(4, 300000), was = [], now = [], mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  for (let i = 0; i < 3; i++) {
    was.push(Math.round(await inChrome(path.resolve(other), pdf, async ({ page, peak }) => { await page('for (let i = 1; i < 4; i++) { await app.goPage(i); await drawn(); await wait(1200); }'); return peak(); })));
    now.push(Math.round(await inChrome(here, pdf, async ({ page, peak }) => { await page(LISTS(4)); return peak(); })));
  }
  ok(mean(now) <= mean(was) * 1.25, `leafing ${was.join(', ')} MB, six lists ${now.join(', ')} MB: ${(mean(now) / mean(was)).toFixed(2)} times`);
} else await inChrome(here, await dense(2, 30000), async ({ page, heap }) => {
  const full = await heap(); await page('app.viewer.spare(0)'); const spared = await heap();
  ok(spared < full * 0.45, `the steps of the sheet are free after spare(): ${full} MB, then ${spared}`);
  const n = await page(LISTS(2)), after = await heap(); ok(n === 6 && after < spared + 12, `six lists later nothing of the sheets is held: ${after} MB`);
});
console.log(bad ? `${bad} FAILED` : 'all good');
process.exitCode = bad ? 1 : 0;
