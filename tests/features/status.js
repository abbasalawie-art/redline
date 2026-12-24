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
  await T.fresh('/tests/test-2page.pdf'); await app.openBytes(`turned ${quarters}.pdf`, await pdf.save()); await ready(); await app.scales.ensure(); await T.wait(60);
  const say = quarters ? `, sheet turned by ${quarters * 90}` : '', [big, small] = app.doc.vps[0], [a, b, c, d, e, f] = app.doc.pageInfo.matrix, det = a * d - b * c;
  /** A view of the PDF on the sheet as it is seen: left, right, top, bottom. */
  const seenBox = ({ box }) => { const at = [[0, 1], [2, 3]].map(([i, j]) => { const x = box[i] - e, y = box[j] - f; return [(d * x - c * y) / det, (a * y - b * x) / det]; }); return { l: Math.min(at[0][0], at[1][0]), r: Math.max(at[0][0], at[1][0]), t: Math.min(at[0][1], at[1][1]), b: Math.max(at[0][1], at[1][1]) }; };
  /** Two points in a view, as the cursor says and as the Length tool measures; the figures end at a hundredth, the mouse at a dot of the screen. */
  const both = async (v, name) => {
    const w = v.r - v.l, h = v.b - v.t, p = [v.l + w * 0.2, v.t + h * 0.3], q = [v.l + w * 0.8, v.t + h * 0.3], u = [v.l + w * 0.2, v.t + h * 0.7], from = await XY(...p), right = await XY(...q), down = await XY(...u), made = [];
    for (const end of [q, u]) { app.setTool('dim'); await T.wait(30); T.drag(...p, ...end); await T.wait(60); const m = app.markups.at(-1); made.push(Math.hypot(m.p2.x - m.p1.x, m.p2.y - m.p1.y) * m.mpp); } app.setTool('select'); app.select(null);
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
