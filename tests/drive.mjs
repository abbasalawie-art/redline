// Runs a script inside the app in a browser of its own (headless Chrome or Edge, empty profile), so checks can run
// side by side without touching anyone's stored drawings.
//
//   node tests/drive.mjs path/to/check.js [--size 1180x820] [--phone | --ipad] [--dark] [--safari] [--timeout 90]
//
// --phone is a phone standing up (390 x 844), --ipad an iPad lying down (1180 x 820), both with a touch screen; without
// either it is a window on a PC with a mouse. --safari takes away what Safari on iPadOS 17.4 does not have (tests/no-safari.js) before Redline starts.
//
// The script file is the body of an async function. It is given:
//   app            window.redline
//   T              the helpers in harness.js (T.fresh('/tests/x.pdf'), T.tap(x, y), T.drag(...), T.wait(ms), T.choose(...))
//   shot(name)     saves a picture of the screen to tests/out/<name>.png
//   log(...)       prints a line
//   ok(cond, what) prints a pass or a FAIL line and remembers failures
//   hand           a real hand on the keyboard, the mouse and the glass, through the browser itself. What T does are events a
//                  script makes up: they move no focus, press no button that has it, and Tab goes nowhere.
//                  hand.key('Tab'), hand.key('Alt+Shift+L'), hand.click(element) or (x, y), hand.move(x, y), hand.drag(x1, y1, x2, y2), hand.tap(...)
// What it returns is printed as JSON. Exit code 1 if anything failed, threw, or an error reached the page's console.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const file = args.find((a, i) => !a.startsWith('--') && !['--size', '--timeout'].includes(args[i - 1]));
if (!file) { console.error('Usage: node tests/drive.mjs <script.js> [--size WxH] [--phone | --ipad] [--dark] [--safari] [--timeout s]'); process.exit(2); }
const phone = args.includes('--phone'), touch = phone || args.includes('--ipad');
const [W, H] = (opt('--size', phone ? '390x844' : '1180x820')).split('x').map(Number);
const limit = Number(opt('--timeout', 90)) * 1000;

const browser = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(p => fs.existsSync(p));
if (!browser) { console.error('No Chrome or Edge found'); process.exit(2); }

const freePort = () => new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
const wait = ms => new Promise(r => setTimeout(r, ms));

const port = await freePort(), cdp = await freePort();
// Chrome names an entry of Windows after the folder of its profile, and that entry stays until the PC is restarted. There is room for 16,384 of them, for all
// programs together: so the folder itself has the same name every time.
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'redline-drive-'));
const server = spawn(process.execPath, [path.join(root, 'tools/serve.mjs'), '--port', String(port)], { stdio: 'ignore' });
const chrome = spawn(browser, [
  '--headless=new', `--remote-debugging-port=${cdp}`, `--user-data-dir=${path.join(profile, 'redline-test')}`, `--window-size=${W},${H}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--hide-scrollbars', '--mute-audio', 'about:blank',
], { stdio: 'ignore' });

let failed = 0, done = false;
async function finish(code) {
  if (done) return;
  done = true;
  try { chrome.kill(); } catch { /* gone */ }
  try { server.kill(); } catch { /* gone */ }
  for (let i = 0; i < 160; i++) { await wait(250); try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { /* still letting go of its files: on a busy PC that took over 10 s, and 28 MB stayed behind */ } }
  process.exit(code);
}
const watchdog = setTimeout(() => { console.error(`FAIL  gave up after ${limit / 1000} s`); finish(1); }, limit);

try {
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    await wait(150);
    try { target = (await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ }
  }
  if (!target) throw new Error('the browser did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const waiting = new Map();
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = async e => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w.rej(new Error(m.error.message)); else w.res(m.result);
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') {
      failed++;
      const d = m.params.exceptionDetails;
      console.log('FAIL  error in the page:', (d.exception && d.exception.description) || d.text);
    } else if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map(a => a.value ?? a.description ?? '').join(' ');
      if (m.params.type === 'error') { failed++; console.log('FAIL  console error:', text); }
      else if (m.params.type === 'warning') console.log('warn ', text);
    } else if (m.method === 'Runtime.bindingCalled' && m.params.name === '__say') {
      const s = JSON.parse(m.params.payload);
      if (s.fail) failed++;
      if (s.send) {
        const one = ([method, params]) => send(method, params).catch(err => { failed++; console.log('FAIL  the hand:', err.message); });
        if (s.atOnce) await Promise.all(s.send.map(one)); else for (const x of s.send) await one(x);          // at once: what one hand does in one go, however slow this PC is at it
        await send('Runtime.evaluate', { expression: `window.__shots[${JSON.stringify(s.key)}]()` });
        return;
      }
      if (s.shot) {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        fs.mkdirSync(path.join(root, 'tests/out'), { recursive: true });
        const out = path.join(root, 'tests/out', `${s.shot}.png`);
        fs.writeFileSync(out, Buffer.from(data, 'base64'));
        console.log('shot ', out);
        await send('Runtime.evaluate', { expression: `window.__shots[${JSON.stringify(s.key)}]()` });
      } else console.log(s.text);
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });       // it has the focus, whatever window is in front on this PC
  await send('Runtime.addBinding', { name: '__say' });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (args.includes('--dark')) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  if (args.includes('--safari')) await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(root, 'tests/no-safari.js'), 'utf8') });
  // The server may be slower to start than the browser: Chrome would show its page for errors, load again by itself a little later, and break off the script.
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* not up yet */ } await wait(100); }
  await send('Page.navigate', { url: `http://localhost:${port}/` });

  const body = fs.readFileSync(path.resolve(file), 'utf8');
  const expression = `(async () => {
    for (let i = 0; i < 200 && !(window.redline && window.redline.viewer && window.redline.ui); i++) await new Promise(r => setTimeout(r, 50));
    if (!window.redline || !window.redline.ui) throw new Error('the app did not start');
    const say = o => window.__say(JSON.stringify(o));
    window.__shots = {};
    const show = v => (typeof v === 'string' ? v : JSON.stringify(v));
    const log = (...a) => say({ text: a.map(show).join(' ') });
    const ok = (cond, what) => { say({ text: (cond ? 'ok    ' : 'FAIL  ') + what, fail: !cond }); return !!cond; };
    const answer = o => new Promise(res => { const key = Math.random().toString(36).slice(2); window.__shots[key] = res; say({ ...o, key }); });
    const spot = (e, y) => { if (!(e instanceof Element)) return [e, y]; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const mouse = (type, x, y, buttons = 0) => ['Input.dispatchMouseEvent', { type, x, y, buttons, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }];
    const glass = (type, at) => ['Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] }];
    const CODES = { Backspace: 8, Tab: 9, Enter: 13, Esc: 27, Space: 32, End: 35, Home: 36, Left: 37, Up: 38, Right: 39, Down: 40, Delete: 46 };
    const NAMES = { Esc: 'Escape', Space: ' ', Left: 'ArrowLeft', Up: 'ArrowUp', Right: 'ArrowRight', Down: 'ArrowDown' };
    const hand = {
      key(combo) {
        const parts = combo.split('+'), k = parts.pop(), modifiers = parts.reduce((n, m) => n | { Alt: 1, Ctrl: 2, Shift: 8 }[m], 0), letter = /^[A-Za-z]$/.test(k), f = /^F(\\d+)$/.exec(k);
        const key = NAMES[k] || (letter ? (modifiers & 8 ? k.toUpperCase() : k.toLowerCase()) : k), code = letter ? 'Key' + k.toUpperCase() : /^\\d$/.test(k) ? 'Digit' + k : k === 'Space' ? 'Space' : key;
        const windowsVirtualKeyCode = f ? 111 + Number(f[1]) : CODES[k] || k.toUpperCase().charCodeAt(0), text = modifiers & 3 ? undefined : k === 'Enter' ? '\\r' : key.length === 1 ? key : undefined;
        const what = { key, code, modifiers, windowsVirtualKeyCode };
        return answer({ send: [['Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...what }], ['Input.dispatchKeyEvent', { type: 'keyUp', ...what }]] });
      },
      click(e, y) { const p = spot(e, y); return answer({ send: [mouse('mouseMoved', ...p), mouse('mousePressed', ...p, 1), mouse('mouseReleased', ...p)] }); },
      drag(x1, y1, x2, y2, n = 6) {
        const way = Array.from({ length: n }, (_, i) => mouse('mouseMoved', x1 + ((x2 - x1) * (i + 1)) / n, y1 + ((y2 - y1) * (i + 1)) / n, 1));
        return answer({ send: [mouse('mouseMoved', x1, y1), mouse('mousePressed', x1, y1, 1), ...way, mouse('mouseReleased', x2, y2)] });
      },
      move(x, y) { return answer({ send: [mouse('mouseMoved', x, y)] }); },
      tap(e, y) { return answer({ send: [glass('touchStart', spot(e, y)), glass('touchEnd')] }); },
    };
    const shot = name => new Promise(res => { const key = Math.random().toString(36).slice(2); window.__shots[key] = res; requestAnimationFrame(() => requestAnimationFrame(() => say({ shot: name, key }))); });
    await import('/tests/harness.js');
    const T = window.T, app = window.redline;
    return await (async (app, T, shot, log, ok, hand) => {
${body}
    })(app, T, shot, log, ok, hand);
  })()`;
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) {
    failed++;
    const x = r.exceptionDetails;
    console.log('FAIL  the script stopped:', (x.exception && (x.exception.description || x.exception.value)) || x.text);
  } else if (r.result && r.result.value !== undefined) console.log('returned', JSON.stringify(r.result.value, null, 1));
  await wait(150);
} catch (e) {
  failed++;
  console.log('FAIL ', e.message);
}
clearTimeout(watchdog);
console.log(failed ? `${failed} FAILED` : 'all good');
finish(failed ? 1 : 0);
