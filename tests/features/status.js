// The bar along the bottom (#status) on a day's work: the figures of the cursor against what the Length tool measures, in a view
// with a scale of its own too, and the next step, which stands there whole at the width of an ordinary laptop. Every drawing in
// here is invented. (What else is in the bar: table.js.)
//   node tests/drive.mjs tests/features/status.js [--size 1366x768 | --ipad]
const $ = id => document.getElementById(id), root = document.documentElement, pc = root.dataset.look === 'pc', status = $('status'), tag = `status-${root.dataset.look}-${innerWidth}`;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && app.viewer.shown === app.doc.pageIndex && !app.el.layer.classList.contains('loading')); await T.wait(150); };
const painted = () => new Promise(res => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = res; c.port2.postMessage(0); }));
const send = list => new Promise(res => { const key = Math.random().toString(36).slice(2); window.__shots[key] = res; window.__say(JSON.stringify({ send: list, key })); });
const seen = e => !!e && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
const to = async (x, y) => { const [cx, cy] = T.c(x, y); await send([['Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'none', buttons: 0 }]]); await painted(); await painted(); };
const val = q => { const e = status.querySelector(q); return seen(e) ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
/** What X and Y say, in metres. */
const XY = async (x, y) => { await to(x, y); return ['.st-x', '.st-y'].map(q => { const t = val(q); return / m$/.test(t) ? parseFloat(t.slice(2)) : NaN; }); };

// ---- the figures of the cursor ---------------------------------------------------------------------------------------
if (pc && innerWidth >= 1000) for (const quarters of [0, 1, 2, 3]) {
  const { PDFDocument, degrees } = app.PDFLib, pdf = await PDFDocument.load(new Uint8Array(await (await fetch('/tests/test-features.pdf')).arrayBuffer()));
  pdf.getPages()[0].setRotation(degrees(90 * quarters));
  await T.fresh('/tests/test-2page.pdf'); await app.openBytes(`turned ${quarters}.pdf`, await pdf.save()); await ready(); await app.scales.ensure(); app.setTool('pen'); await T.wait(60);          // with a short first step: X and Y give way to a long one in a small window
  const say = quarters ? `, sheet turned by ${quarters * 90}` : '', [big, small] = app.doc.vps[0], [a, b, c, d, e, f] = app.doc.pageInfo.matrix, det = a * d - b * c;
  /** A view of the PDF on the sheet as it is seen: left, right, top, bottom. */
  const seenBox = ({ box }) => { const at = [[0, 1], [2, 3]].map(([i, j]) => { const x = box[i] - e, y = box[j] - f; return [(d * x - c * y) / det, (a * y - b * x) / det]; }); return { l: Math.min(at[0][0], at[1][0]), r: Math.max(at[0][0], at[1][0]), t: Math.min(at[0][1], at[1][1]), b: Math.max(at[0][1], at[1][1]) }; };
  /** Two points in a view, as the cursor says and as the Length tool measures; the figures end at a hundredth, the mouse at a dot of the screen. */
  const both = async (v, name) => {
    const w = v.r - v.l, h = v.b - v.t, p = [v.l + w * 0.2, v.t + h * 0.3], q = [v.l + w * 0.8, v.t + h * 0.3], u = [v.l + w * 0.2, v.t + h * 0.7], from = await XY(...p), right = await XY(...q), down = await XY(...u), made = [];
    for (const end of [q, u]) { app.setTool('dim'); await T.wait(30); T.drag(...p, ...end); await T.wait(60); const m = app.markups.at(-1); made.push(Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y) * m.mpp); } app.select(null); app.setTool('pen');
    const got = [right[0] - from[0], from[1] - down[1]], near = got.every((g, i) => Math.abs(g - made[i]) <= 0.011 + 2 * app.scaleAt(0, [p]) / app.viewer.view.scale);
    ok(near && Math.abs(right[1] - from[1]) < 0.011 && Math.abs(down[0] - from[0]) < 0.011, `${name}${say}: across ${got[0].toFixed(2)} m by the cursor, ${made[0].toFixed(2)} m by the Length tool; up ${got[1].toFixed(2)} and ${made[1].toFixed(2)}`);
    return from;
  };
  const B = seenBox(big), S = seenBox(small), high = app.viewer.size.h, sheet = app.scaleOf(0);
  const inBig = await both(B, 'in the 1:100 view'); ok(Math.abs(inBig[0] - (B.l + (B.r - B.l) * 0.2) * sheet) < 0.1 && Math.abs(inBig[1] - (high - B.t - (B.b - B.t) * 0.3) * sheet) < 0.1, `counted from the corner of the sheet, whose scale that is${say}`);
  await both(S, 'in the 1:20 detail');
  const corner = await XY(S.l + 3, S.b - 3), one = 3 * app.scaleAt(0, [[S.l + 9, S.b - 9]]); ok(corner.every(v => Math.abs(v - one) < 0.03), `the detail is counted from its own lower left corner (${corner.join(', ')} beside it)${say}`);
  if (!quarters) {
    const out = [(B.r + S.l) / 2, (S.t + S.b) / 2]; ok(app.scaleAt(0, [out]) === null, '(a point between the views)'); const at = await XY(...out); ok(Math.abs(at[0] - out[0] * sheet) < 0.1, `between the views it is the sheet again (${at[0]} m)`);
    ok(val('.st-scale') === 'Scale 1:100 and 1:20', `the scale in the bar stays that of the sheet (${val('.st-scale')})`); await to(S.l + 30, S.b - 30); await shot(`${tag}-detail`);
    app.setScale(0.0254 / 72 * 50, false); await T.wait(60); const hand = await XY(S.l + 60, S.b - 40); ok(Math.abs(hand[0] - (S.l + 60) * 0.0254 / 72 * 50) < 0.06, `one scale set by hand goes for all of it, from the corner of the sheet (${hand[0]} m)`);
  }
}

// ---- the figures side by side -----------------------------------------------------------------------------------------
if (pc && innerWidth >= 1000) {
  await T.fresh('/tests/test-2page.pdf'); await ready(); app.setTool('pen'); await T.wait(60); const words = q => { const r = document.createRange(); r.selectNodeContents(status.querySelector(q)); return r.getBoundingClientRect(); }, gaps = [];
  for (const x of [40, 300, 700]) { await to(x, 500); gaps.push([val('.st-x'), Math.round((words('.st-y .q').left - words('.st-x .num').right) * 10) / 10]); }
  ok(gaps.every(([t, g]) => / mm$/.test(t) && g >= 8), `however wide the number of X, Y stands clear of it (${gaps.map(([t, g]) => `${t}: ${g} px`).join(', ')})`); await shot(`${tag}-xy`);
}

// ---- the next step, whole --------------------------------------------------------------------------------------------
{ const { TOOLS } = await import('/js/tooldefs.js'), box = $('app'), hint = $('hint'), range = document.createRange();
  await T.fresh('/tests/test-features.pdf', 'Level 1 power.pdf'); await ready(); await until(() => /E101/.test($('page-label').textContent), 6000); T.snaps(true); await until(() => app.snap.state !== 'reading', 6000); await T.wait(80);
  const whole = () => { range.selectNodeContents(hint); return range.getBoundingClientRect().width <= hint.getBoundingClientRect().width + 0.05; };
  const ORDER = ['.st-paper', '.sheet-name', '.st-x', '.st-mark', '.st-zoom'], there = () => ORDER.filter(q => seen(status.querySelector(q)));
  /** What is needed less goes first: whatever is still there, all that comes after it is there too. */
  const inOrder = list => ORDER.every((q, i) => !i || !list.includes(ORDER[i - 1]) || list.includes(q));
  const fits = () => status.scrollWidth <= status.clientWidth;
  if (pc) {
    for (const w of [1680, 1536, 1440, 1366]) { if (w > innerWidth) continue; box.style.width = `${w}px`; await T.wait(80);
      const cut = [], gone = {};
      for (const t of TOOLS.filter(x => !x.run)) { app.setTool(t.id); await painted(); if (!whole() || !fits()) cut.push(`${t.name} "${hint.textContent}"`); gone[t.id] = there(); }
      for (const id of ['retype', 'stamp', 'sig']) { app.tool = id; app.ui.hint(null); app.ui.refresh(); await painted(); if (!whole() || !fits()) cut.push(`${id} "${hint.textContent}"`); }
      app.setTool('select'); ok(!cut.length, `${w} wide: the first step of every tool is whole ${cut.join(', ')}`);
      ok(gone.pen.includes('.st-x') && gone.pen.includes('.st-mark') && (w < 1500 || gone.pen.includes('.st-paper')), `${w}: a short one leaves the rest where it was (${gone.pen})`);
      ok(Object.values(gone).every(inOrder), `${w}: what is needed less goes first: the paper, the name, X and Y, the snaps`);
      ok(TOOLS.filter(x => x.group === 4 && x.id !== 'pin').every(t => gone[t.id].includes('.st-mark') && gone[t.id].includes('.st-zoom')), `${w}: and what measures keeps the switches of its snaps`);
      if (w === 1366) { app.setTool('path'); await shot(`${tag}-1366-path`); }
      // A run going on, with real presses, after the first and the second point.
      app.setTool('path'); app.ui.closeSheet(); await T.wait(60); const press = async (x, y) => { const [cx, cy] = T.c(x, y); await hand.click(cx, cy); await T.wait(80); };
      const steps = []; for (const p of [[600, 700], [900, 700], [900, 900]]) { await press(...p); steps.push([hint.textContent, whole() && fits(), there().join()]); }
      ok(steps.every(s => s[1]) && /Esc to stop/.test(steps[2][0]), `${w}: with snaps on and a run going on too (${steps.map(s => `${s[1] ? '' : 'CUT '}${s[0]}`).join(' | ')})`);
      ok(steps.every(s => s[2].includes('.st-mark')), `${w}: the snaps can still be switched`); if (w === 1366) await shot(`${tag}-1366-run`);
      const kept = there().join(); await hand.key('Esc'); await T.wait(80); const after = there().join(); ok(after === kept, `${w}: nothing comes and goes while the tool is the same (${kept}; ${after})`);
      app.setTool('select'); await painted(); app.setTool('pen'); await painted(); ok(there().includes('.sheet-name') || w < 1500, `${w}: another tool, and the name of the sheet is back`); app.setTool('select'); app.markups = []; app.changed(); }
    // The words of the snaps are longer than the word they stand for.
    box.style.width = `${Math.min(1366, innerWidth)}px`; await T.wait(80); const own = Object.getOwnPropertyDescriptor(app.snap, 'state'); Object.defineProperty(app.snap, 'state', { configurable: true, get: () => 'none' }); app.emit('snap'); app.setTool('dim'); await painted(); ok(whole() && fits(), 'and beside "A picture, no lines to snap to"'); Object.defineProperty(app.snap, 'state', own); app.emit('snap');
    // Narrower than a laptop: what cannot be whole can be read by resting on it.
    box.style.width = '1024px'; await T.wait(80); app.setTool('callout'); await painted(); ok(whole() || hint.title === hint.textContent, `cut in a small window: the whole of it comes up by resting on it ("${hint.title}")`); app.setTool('pen'); await painted(); ok(whole() && !hint.title, 'and only then');
  }
  box.style.width = ''; app.setTool('select'); await T.wait(80); }
