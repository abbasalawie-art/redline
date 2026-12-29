// The tools and the bar of properties: what is there for each tool, each kind of markup and several of them, and that all of
// it can be reached in every look and at every width: in the bar itself, or behind "More options".
//   node tests/drive.mjs tests/features/tools-bar.js [--size 1680x950 | --ipad | --phone] [--dark]
// The widths are gone through in frames of their own; wheel, keys and fingers are tried in the window as it is.
const $ = id => document.getElementById(id), root = document.documentElement, coarse = matchMedia('(pointer: coarse)').matches;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = (a = app) => until(() => a.doc && a.doc.pageInfo && !a.el.layer.classList.contains('loading'));
const near = (a, b, d = 1) => Math.abs(a - b) <= d;
const rect = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
const say = r => [r.l, r.t, r.r, r.b].map(Math.round).join(' ');
const seen = e => !!e && e.getClientRects().length > 0 && rect(e).w > 2 && rect(e).h > 2 && e.ownerDocument.defaultView.getComputedStyle(e).visibility !== 'hidden';
const nameOf = b => b.getAttribute('aria-label') || b.textContent.trim();
const button = (name, within) => [...within.querySelectorAll('button')].find(b => seen(b) && nameOf(b) === name);
const look = app.look.name, tag = `bar-${look}-${innerWidth}`;

// ---- what 0.6.1 had, read off it by a script: for each kind of markup, for several, and for each tool ----------------------
// What can be set, then what can be done. "Colour" is the first field, whether it is called Line or Colour.
const WAS = {
  cloud: ['Colour, Fill, Width, Opacity', 'Status, Copy, Delete'],
  cloudplus: ['Colour, Fill, Text, Size, Bold, Align, Width, Arrow, Opacity', 'Edit, Status, Copy, Delete'],
  callout: ['Colour, Fill, Text, Size, Bold, Align, Width, Arrow, Border, Opacity', 'Edit, Status, Copy, Delete'],
  text: ['Text, Size, Bold, Align, Fill, Border', 'Edit, Status, Copy, Delete'],
  arrow: ['Colour, Width, Arrow, Style, Opacity', 'Status, Copy, Delete'],
  line: ['Colour, Width, Arrow, Style, Opacity', 'Status, Copy, Delete'],
  polyline: ['Colour, Width, Arrow, Style, Opacity', 'Status, Copy, Delete'],
  pen: ['Colour, Width, Opacity', 'Status, Copy, Delete'],
  hl: ['Colour, Width', 'Status, Copy, Delete'],
  rect: ['Colour, Fill, Fill opacity, Width, Style, Opacity', 'Status, Copy, Delete'],
  ellipse: ['Colour, Fill, Width, Style, Opacity', 'Status, Copy, Delete'],
  polygon: ['Colour, Fill, Fill opacity, Width, Style, Opacity', 'Status, Copy, Delete'],
  symbol: ['Markup, Design, Size, Turn, Opacity', 'Status, Copy, Delete'],
  'symbol in a colour': ['Markup, Design, Colour, Size, Turn, Opacity', 'Status, Copy, Delete'],
  picture: ['Size, Turn, Opacity', 'Status, Copy, Delete'],
  pin: ['Status, Colour, Size', 'Note, Copy, Delete'],
  'pin fixed': ['Status, Size', 'Note, Copy, Delete'],
  count: ['Colour, Size', 'Name, Add more, Status, Copy, Delete'],
  dim: ['Colour, Width, Size', 'Check scale, Calibrate, Status, Copy, Delete'],
  path: ['Colour, Width, Style, Size', 'Check scale, Status, Copy, Delete'],
  area: ['Colour, Fill, Fill opacity, Width, Style, Size', 'Check scale, Status, Copy, Delete'],
  sig: ['Colour, Width', 'Status, Copy, Delete'],
  sketch: ['Shape, True size, Colour, Fill, Width, Style, Show size, Opacity', 'Check scale, Status, Copy, Delete'],
  legend: ['This sheet, Whole drawing, Title, Size', 'Edit, Copy, Delete'],
  'six of them': ['Colour, Width, Style, Opacity', 'Status, Line up, Group, Ungroup, Copy, Delete'],
  'a group': ['Colour, Width, Style, Opacity', 'Status, Line up, Ungroup, Copy, Delete'],
};
const WAS_TOOL = {
  text: 'New text, Retype, Text, Size, Bold, Align, Fill, Border, Save', retype: 'New text, Retype', hl: 'Colour, Width, Save', pen: 'Colour, Width, Opacity, Save', eraser: 'Size',
  cloud: 'Shape, Colour, Fill, Width, Opacity, Save', cloudplus: 'Colour, Fill, Text, Size, Bold, Align, Width, Arrow, Opacity, Save',
  callout: 'Colour, Fill, Text, Size, Bold, Align, Width, Arrow, Border, Opacity, Save', stamp: 'Choose a symbol, Row, Size, Turn, Opacity', sig: 'New signature, Colour, Width', snip: '',
  line: 'Colour, Width, Style, Opacity, Save', arrow: 'Colour, Width, Arrow, Style, Opacity, Save', polyline: 'Colour, Width, Arrow, Style, Opacity, Save',
  rect: 'Colour, Fill, Width, Style, Opacity, Save', ellipse: 'Colour, Fill, Width, Style, Opacity, Save', polygon: 'Colour, Fill, Width, Style, Opacity, Save',
  path: 'Scale, Colour, Width, Style, Size, Check scale, Save', area: 'Scale, Colour, Fill, Fill opacity, Width, Style, Size, Check scale, Save', dim: 'Scale, Colour, Width, Size, Check scale, Save',
  count: 'Counting, Colour, Size', sketch: 'Scale, Shape, True size, Colour, Fill, Width, Style, Show size, Opacity, Check scale, Save', pin: 'Colour, Size', select: '', lasso: '',
};
const list = s => s.split(', ').filter(Boolean);

// ---- one of each kind on the sheet ------------------------------------------------------------------------------------------
await T.fresh('/tests/test-features.pdf', 'Bar.pdf'); await ready(); await app.sheets.full; await T.wait(200);
Object.assign(app.prefs, { dock: undefined, toolSide: undefined, panel: null });
for (const t of ['text', 'cloudplus', 'callout', 'rect', 'ellipse', 'polygon', 'cloud', 'sketch']) Object.assign(app.prefs.tools[t], { fill: null, bold: false, border: t === 'callout' });
app.savePrefs();
app.setScale(0.0254 / 72 * 100, true);          // other than the views say, so "Check scale" is one of the things to press
{
  await app.assets.put({ id: 'tEXIT', kind: 'vec', w: 30, h: 22, items: [{ d: [['M', 1, 8], ['L', 29, 8], ['L', 29, 21], ['L', 1, 21], ['Z']], stroke: '#16a34a', w: 0.72 }] });
  const cv = document.createElement('canvas'); cv.width = cv.height = 8; cv.getContext('2d').fillRect(2, 2, 4, 4);
  await app.assets.put({ id: 'tPHOTO', kind: 'img', mime: 'image/png', w: 8, h: 8, alpha: false, bytes: new Uint8Array(await (await new Promise(r => cv.toBlob(r))).arrayBuffer()) });
  const base = { page: 0, k: 1, opacity: 1, width: 2, color: '#e11d2a', fill: null, textColor: '#e11d2a', fontSize: 12, head: 'closed', border: false }, mpp = 0.0352778, box = (x, y, w = 90, h = 60) => ({ x, y, w, h });
  const one = (id, type, more) => ({ ...base, id: id.replaceAll(' ', '-'), type, ...more });
  app.pushUndo();
  app.markups.push(
    one('cloud', 'cloud', { rect: box(100, 100, 200, 120) }), one('cloudplus', 'cloudplus', { head: 'none', rect: box(400, 100, 200, 120), box: { ax: 500, ay: 300, align: 'c', w: null }, text: 'Move this board' }),
    one('callout', 'callout', { border: true, tip: { x: 700, y: 100 }, box: { ax: 760, ay: 200, align: 'l', w: null }, text: 'Check cable size' }), one('text', 'text', { box: { ax: 1000, ay: 100, align: 'l', w: null }, text: 'To be confirmed on site' }),
    one('arrow', 'arrow', { p1: { x: 100, y: 400 }, p2: { x: 200, y: 450 } }), one('line', 'arrow', { head: 'none', p1: { x: 300, y: 400 }, p2: { x: 400, y: 450 } }),
    one('polyline', 'polyline', { pts: [[500, 400], [600, 400], [600, 450]] }), one('pen', 'pen', { pts: [[700, 400], [720, 420], [740, 400]] }), one('hl', 'hl', { color: '#facc15', width: 14, opacity: 0.45, pts: [[800, 400], [900, 400]] }),
    one('rect', 'rect', { fill: '#ffffff', fillOpacity: 0.5, rect: box(100, 550) }), one('ellipse', 'ellipse', { rect: box(300, 550) }), one('polygon', 'polygon', { fill: '#ffffff', fillOpacity: 0.5, pts: [[500, 550], [590, 550], [560, 610]] }),
    one('symbol', 'stamp', { sym: 'tEXIT', name: 'Exit sign', rect: box(700, 550, 45, 33), rot: 0, tint: null }), one('symbol in a colour', 'stamp', { sym: 'tEXIT', name: 'Exit sign', rect: box(800, 550, 45, 33), rot: 0, tint: '#e11d2a' }),
    one('picture', 'stamp', { sym: 'tPHOTO', name: 'Photo', rect: box(900, 550, 45, 33), rot: 0, tint: null }),
    { id: 'pin', page: 0, k: 1, type: 'pin', n: 1, p: { x: 100, y: 750 }, color: '#e11d2a', opacity: 1, note: 'A light is missing', photos: [] }, { id: 'pin-fixed', page: 0, k: 1, type: 'pin', n: 2, p: { x: 200, y: 750 }, color: '#e11d2a', opacity: 1, note: '', photos: [], status: 'fixed', statusAt: 1795000000000 },
    { id: 'count', page: 0, k: 1, type: 'count', color: '#16a34a', size: 1, opacity: 1, label: 'Emergency downlights with a long name', pts: [[300, 750], [320, 750], [340, 750]] },
    one('dim', 'dim', { color: '#1d4ed8', width: 1.5, fontSize: 10, mpp, p1: { x: 500, y: 750 }, p2: { x: 800, y: 750 } }), one('path', 'path', { color: '#1d4ed8', width: 1.5, fontSize: 10, mpp, pts: [[100, 900], [300, 900], [300, 950]] }),
    one('area', 'area', { color: '#1d4ed8', fill: '#1d4ed8', fillOpacity: 0.15, width: 1.5, fontSize: 10, mpp, pts: [[500, 900], [1200, 900], [1200, 1300], [500, 1300]] }),
    one('sig', 'sig', { color: '#111111', width: 1.2, rect: box(100, 1100, 110, 40), strokes: [[[0.02, 0.7], [0.2, 0.1], [0.6, 0.8]]] }),
    one('sketch', 'sketch', { shape: 'rect', mm: { w: 600, h: 600 }, tag: true, fontSize: 10, mpp, rect: box(300, 1100, 17, 17) }),
    one('g1', 'rect', { rect: box(100, 1250), group: 'G1' }), one('g2', 'ellipse', { rect: box(220, 1250), group: 'G1' }));
  app.changed();
}
const legendId = await (async () => { const was = app.markups.length; await app.legend.add(); await T.wait(100); const m = app.markups.find(x => x.type === 'legend'); while (app.ui.boxOpen()) app.ui.closeSheet(); return app.markups.length > was && m ? m.id : null; })();
await app.toolsets.importFile(new File([await (await fetch('/tests/sample.btx')).arrayBuffer()], 'sample.btx')); while (app.ui.boxOpen()) app.ui.closeSheet();
app.select(null); app.setTool('select'); await app.saveNow();
const PICK = { ...Object.fromEntries(Object.keys(WAS).map(k => [k, [k.replaceAll(' ', '-')]])), legend: legendId ? [legendId] : null, 'six of them': ['cloud', 'arrow', 'dim', 'text', 'g1', 'g2'], 'a group': ['g1', 'g2'] };
ok(!!legendId, 'there is one of each kind on the sheet, a legend among them');

let frame = null, asked = false;         // asked: the question about the scale that comes with the first measuring tool has been
const A = () => frame.contentWindow.redline, F = id => frame.contentDocument.getElementById(id);
async function start(w, h) {
  if (frame) frame.remove();
  frame = document.createElement('iframe'); frame.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;z-index:999;background:#fff`;
  frame.src = '/'; document.body.append(frame); asked = false;
  await until(() => A() && A().ui && A().doc); await ready(A()); await T.wait(300);
  await until(() => A().scales.warn(0), 3000);
}
/** Names as in the lists above. */
const plain = b => { const n = nameOf(b); return /^(Line|Colour)$/.test(n) && !b.matches('.fam button') ? 'Colour' : n.startsWith('Status') ? 'Status' : /^Save/.test(n) ? 'Save' : n === 'Counting' || /^Counting/.test(n) ? 'Counting' : /^Scale/.test(n) ? 'Scale' : n; };
/** Can be pressed where it stands: all of it is in view and nothing lies over its middle. */
const free = (b, box) => { const r = rect(b), v = rect(box), x = r.l + r.w / 2, y = r.t + r.h / 2; return !b.disabled && r.l >= v.l - 1 && r.r <= v.r + 1 && r.t >= v.t - 1 && r.b <= v.b + 1 && b.contains(b.ownerDocument.elementFromPoint(x, y)); };
/** All that can be pressed for what is in the hand or picked, and behind which button: { name: 'bar' | 'More options' | ... }. */
async function reach(opened = []) {
  const out = {}, props = F('props'), pop = F('pop');
  const take = (box, where) => { for (const b of box.querySelectorAll('button')) if (seen(b) && free(b, box)) out[plain(b)] ??= where; };
  take(props, 'bar');
  for (const name of ['More options', 'More actions']) {
    const b = button(name, props); if (!b) continue;
    b.click(); await T.wait(0); take(A().look.phone ? props : pop, name); opened.push(...trouble(A().look.phone ? props : pop).map(t => `behind ${name} ${t}`));
    if (!A().look.phone && pop.hidden) out[`${name} opens nothing`] = name;
    button(name, props).click(); await T.wait(0);
  }
  return out;
}
/** What is cut off, sticks out or lies over something else in the bar. */
function trouble(props = F('props')) {
  const box = rect(props), out = [], all = [...props.querySelectorAll('button, .words, .n, .tip.strong')].filter(seen);
  if (props.scrollWidth > props.clientWidth + 1) out.push(`the bar is ${props.scrollWidth} wide in ${props.clientWidth}`);
  for (const b of all) {
    const r = rect(b), n = nameOf(b);
    if (r.l < box.l - 1 || r.r > box.r + 1 || r.t < box.t - 1 || r.b > box.b + 1) out.push(`${n} sticks out (${say(r)} in ${say(box)})`);
    if (b.matches('button') && b.scrollWidth > b.clientWidth + 1) out.push(`${n} is cut off`);
  }
  const tops = all.filter(b => b.matches('button, .tip.strong') && !b.parentElement.closest('button'));
  for (const [i, a] of tops.entries()) for (const b of tops.slice(i + 1)) { const x = rect(a), y = rect(b); if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 0.6 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 0.6) out.push(`${nameOf(a)} lies over ${nameOf(b)}`); }
  return out;
}
const put = async what => { const a = A(); if (typeof what === 'string') { a.select(null); if (what === 'sig') a.prefs.signature = { strokes: [[[0, 0], [1, 1]]], w: 10, h: 5 }; a.setTool('select'); a.setTool(what); if (!asked && list(WAS_TOOL[what]).includes('Check scale')) { asked = true; await until(() => a.ui.boxOpen(), 1500); } a.ui.closeSheet({ soft: true }); } else { a.setTool('select'); a.select(null); pick(a, what); } await T.wait(20); };
function pick(a, ids) { a.select(ids[0]); for (const id of ids.slice(1)) if (!a.picked().some(m => m.id === id)) a.toggleSelect(id); }

// ---- nothing is lost and nothing is cut off, at every width --------------------------------------------------------------------
const WIDTHS = { pc: [[1680, 950], [1536, 864], [1490, 900], [1366, 768], [1280, 800], [1180, 820], [1024, 768]], pad: [[1180, 820], [820, 1180], [1024, 768], [744, 1133]], phone: [[390, 844], [360, 780], [844, 390]] }[look];
for (const [w, h] of WIDTHS) {
  await start(w, h);
  const a = A(), lost = [], bad = [], behind = {}, no = [];
  const cases = [...Object.entries(WAS).filter(([k]) => PICK[k]).map(([k, [set, act]]) => [k, PICK[k], [...list(set), ...list(act)]]), ...Object.entries(WAS_TOOL).map(([k, v]) => [`tool ${k}`, k, list(v)])];
  for (const [name, what, want] of cases) {
    await put(what);
    if (typeof what === 'string' ? a.tool !== what : a.picked().length !== what.length) { no.push(`${name} (${a.tool}, ${a.picked().length} picked)`); continue; }
    bad.push(...trouble().map(t => `${name}: ${t}`));
    const all = await reach(bad), miss = want.filter(n => !(n in all));
    if (miss.length) lost.push(`${name}: ${miss.join(', ')}`);
    for (const n in all) if (/nothing$/.test(n)) lost.push(`${name}: ${n}`);
    behind[name] = Object.entries(all).filter(([, at]) => at !== 'bar').map(([n]) => n);
  }
  ok(!no.length, `${w}x${h}: every tool and every kind could be tried${no.length ? `, but not ${no.join('; ')}` : ''}`);
  ok(!lost.length, `${w}x${h}: what 0.6.1 had for ${cases.length} cases can all be pressed${lost.length ? `, but not ${lost.slice(0, 8).join('; ')}${lost.length > 8 ? ` and ${lost.length - 8} more` : ''}` : ''}`);
  ok(!bad.length, `${w}x${h}: nothing is cut off, sticks out or lies over something else${bad.length ? `: ${bad.slice(0, 8).join('; ')}${bad.length > 8 ? ` and ${bad.length - 8} more` : ''}` : ''}`);
  log(`        behind "More options" at ${w}: cloudplus picked ${behind.cloudplus.join(', ') || 'nothing'}; Cloud+ in hand ${behind['tool cloudplus'].join(', ') || 'nothing'}`);

  // Which pin it is: a site has more than nine, and "Not accepted" is long.
  if (look === 'phone') {
    const said = [], pin = a.getMarkup('pin'), was = { n: pin.n, status: pin.status, by: pin.by };
    for (const by of [undefined, 'A. Colleague']) for (const n of [9, 21, 108]) for (const status of ['open', 'fixed', 'rejected']) {
      a.select(null); Object.assign(pin, { n, status, by }); a.changed(); await put(['pin']); const title = F('props').querySelector('.prop-title'), what = title.querySelector(by ? '.what' : '.words'), r = rect(what), box = rect(title), name = `Pin ${n}, ${status}${by ? ', of a colleague' : ''}`;
      if (what.textContent !== `Pin ${n}` || (!by && what.scrollWidth > what.clientWidth + 1) || r.r > box.r + 0.5 || r.h > (by ? 24 : 28)) said.push(`${name}: "${what.textContent}" is cut (${say(r)} in ${say(box)})`);
      said.push(...trouble().map(t => `${name}: ${t}`)); const all = await reach(said); for (const b of ['Status', 'Note', 'Reply', 'Copy', 'Delete', ...(status === 'open' ? ['Colour'] : [])]) if (!(b in all)) said.push(`${name}: no ${b}`); if (all.Status !== 'bar' || all.Note !== 'bar') said.push(`${name}: Status or Note is not in the row`);
      const more = button('More options', F('props')), at = rect(more); more.click(); await T.wait(0); const then = rect(button('More options', F('props'))); if (!near(at.t, then.t) || !near(at.l, then.l)) said.push(`${name}: "More options" jumps out of its row when it is pressed (${say(at)} to ${say(then)})`); button('More options', F('props')).click(); await T.wait(0);
      if (status === 'rejected' && w === 390) await shot(`${tag}-pin-${n}${by ? '-theirs' : ''}`);
    }
    a.select(null); Object.assign(pin, was); a.changed(); ok(!said.length, `${w}: a picked pin says which one it is, and nothing is cut off beside it${said.length ? `: ${said.slice(0, 8).join('; ')} (${said.length})` : ''}`);
  }

  // A count that is going on, with a long name, and a tool of a Revu tool set in the hand: both say something first.
  {
    const spots = () => [...F('props').querySelectorAll('[data-place]')].filter(seen).map(e => `${e.dataset.place} ${rect(e).l.toFixed(1)}`).join(), said = [], props = F('props');
    await put('callout'); const still = spots();
    const look2 = async (name, want) => { said.push(...trouble().map(t => `${name}: ${t}`)); const all = await reach(said); for (const n of want) if (!(n in all)) said.push(`${name}: no ${n}`); if (w >= 1490 && spots() !== still && !button('All alike', props)) said.push(`${name}: the places have moved`); };
    a.select(null); a.setTool('count'); a.tools.continueCount('count'); a.ui.refresh(); await T.wait(0);
    const n = props.querySelector('.tip.strong .n'), tip = n && n.parentElement;
    ok(n && n.textContent === ': 3' && rect(n).w > 8 && rect(n).r <= rect(tip).r + 0.5 && rect(tip.querySelector('.words')).w > 40, `${w}: a running count says how many, however long its name (${tip && tip.textContent})`);
    await look2('counting', ['Keep this tool in the hand', 'New count', 'Counting', 'Size', 'Colour']);
    a.setTool('select'); a.tools.resetCount();
    const tool = a.kit.entries().find(e => e.use && e.use.tool === 'callout'); a.toolsets.pick(tool); await T.wait(0);
    await look2('a tool of a tool set', ['Keep this tool in the hand', 'My settings', 'Colour', 'Fill', 'Size', 'Border']); if (w === WIDTHS[0][0]) await shot(`${tag}-held`);
    a.toolsets.pick(a.kit.entries().find(e => e.use && e.use.tool === 'count')); a.tools.continueCount('count'); a.ui.refresh(); await T.wait(0);
    const both = [...props.querySelectorAll('.tip.strong .n')].find(seen);
    if (!both || both.textContent !== ': 3') said.push('a tool of a tool set that is counting: no number');
    await look2('a tool of a tool set that is counting', ['Keep this tool in the hand', 'My settings', 'New count', 'Counting', 'Size', 'Colour']);
    a.tools.resetCount();
    ok(!said.length, `${w}: with a count going on, or a tool of a tool set in the hand, nothing is lost or moves${said.length ? `: ${said.slice(0, 6).join('; ')}` : ''}`);
    a.setTool('select');
  }

  // One by one, or all alike: the two ways take no room from what the Count tool had. On the PC the grey places give way to them, and what
  // does apply stays where it is. On the phone its relatives stay one tap away.
  {
    const said = [], props = F('props'), had = a.alike.ready, names = () => [...props.querySelectorAll('button')].filter(b => seen(b) && free(b, props)).map(plain);
    const want = (name, all) => { said.push(...trouble().map(t => `${name}: ${t}`)); const no = all.filter(n => !names().includes(n)); if (no.length) said.push(`${name}: ${no.join(', ')} not in the bar (${names()})`); };
    let where = ''; const line = () => { const e = props.querySelector('[data-key="color"]'); return e && seen(e) ? rect(e).l.toFixed(1) : ''; }; a.alike.ready = false; await put('count'); const colour = line(); a.alike.ready = true;
    for (const t of ['count', 'alike']) {
      await put(t); if (look === 'pc' && w >= 1490) { want(t, t === 'count' ? ['One by one', 'All alike', 'Counting', 'Size'] : ['One by one', 'All alike']); if (t === 'count' && line() !== colour) said.push(`Colour has moved from ${colour} to ${line()}`); }
      if (look === 'pc' && w >= 1360) { const x = rect(button('One by one', props)).l.toFixed(1); if (t === 'count') where = x; else if (where !== x) said.push(`the two ways move from ${where} to ${x} when one is taken`); }
      if (look === 'phone') want(t, ['Length', 'Run', 'Area', 'Count']); const all = await reach(said), no = ['One by one', 'All alike', ...(t === 'count' ? ['Counting', 'Size', 'Colour'] : [])].filter(n => !(n in all)); if (no.length) said.push(`${t}: ${no.join(', ')} nowhere`); if (w === WIDTHS[0][0]) await shot(`${tag}-ways-${t}`);
    }
    a.setTool('count'); a.tools.continueCount('count'); a.ui.refresh(); await T.wait(0); if (look === 'pc' && w >= 1490) { want('counting', ['One by one', 'All alike', 'Counting', 'New count', 'Size']); if (line() !== colour) said.push(`while counting Colour has moved from ${colour} to ${line()}`); }
    if (w === WIDTHS[0][0]) await shot(`${tag}-ways-on`); a.tools.resetCount(); a.alike.ready = had; a.setTool('select'); ok(!said.length, `${w}: with the two ways of counting there the rest of the Count tool stays in reach${said.length ? `: ${said.slice(0, 5).join('; ')}` : ''}`);
  }
  // What a feature adds for the one that is picked is there to be seen: it is not the first to leave.
  if (look !== 'phone') {
    const said = [], props = F('props'), least = look === 'pc' ? 1280 : 1024, there = n => { const b = button(n, props); return !!b && free(b, props); }; let on = true;
    a.on('props', ({ m, actions, act }) => { if (!on || !m) return; actions.unshift(act('reply', '2 replies', () => {}, '', 'Reply')); if (m.type === 'count') actions.unshift(act('check', 'Check the 3 left', () => {}, '', 'Check')); if (m.type === 'cloud') actions.push(act('check', 'Something new', () => {})); });
    // Beside the fixed places there is room for three until the window is a little wider, at their narrowest for one: Check, or the status as ever.
    const tight = look === 'pc' && w >= 1490 && w < 1600; for (const [what, all] of [['count', ['Check the 3 left', '2 replies']], ['callout', ['Edit', '2 replies']], ['dim', ['Check scale', '2 replies']], ['cloud', ['2 replies', 'Something new']]]) { await put([what]); said.push(...trouble().map(t => `${what}: ${t}`)); const no = all.slice(0, !tight ? 2 : w > 1490 || what === 'count' || what === 'dim' ? 1 : 0).filter(n => !there(n)); if (w >= least && no.length) said.push(`${what}: ${no.join(', ')} not in the bar`); if (w === WIDTHS[1][0]) await shot(`${tag}-added-${what}`); }
    on = false; a.select(null); a.setTool('select'); ok(!said.length, `${w}: "Check the 3 left", "2 replies" and what else is added stand in the bar${said.length ? `: ${said.join('; ')}` : ''}`);
  }

  // Which symbol the next tap places is what matters most with that tool: it stays in the bar, its picture whole, its name cut if need be.
  {
    const said = [], name = a.kit.entries().find(e => !e.use && e.name.length > 12) || a.kit.entries().find(e => !e.use), was = a.prefs.tools.stamp.lib;
    for (const lib of [null, name.id]) {
      a.prefs.tools.stamp.lib = lib; await put('stamp'); const b = F('props').querySelector('.sym-now'), pic = b && b.querySelector('svg, img');
      if (!b || !seen(b) || !pic || rect(pic).w < 14 || rect(pic).r > rect(b).r + 0.5) said.push(`${lib ? name.name : 'none chosen'}: ${b ? `picture ${say(rect(pic))} in ${say(rect(b))}` : 'not in the bar'}`);
      else if (look === 'pc' && lib && !b.title.includes(name.name)) said.push(`${name.name}: the name is not under the mouse`);
      said.push(...trouble());
    }
    ok(!said.length, `${w}: the symbol in the hand stays in the bar${said.length ? `: ${said.join('; ')}` : ''}`); a.prefs.tools.stamp.lib = was; a.setTool('select');
  }

  // ---- the PC: fixed places in a wide window, fewer in a narrow one
  if (look === 'pc') {
    const places = () => Object.fromEntries([...F('props').querySelectorAll('[data-place]')].filter(seen).map(e => [e.dataset.place, rect(e)])), first = [];
    let moved = [], wrong = [], drawn = 0;
    for (const [name, what] of cases) {
      await put(what); const now = places(); drawn = Math.max(drawn, [...F('props').querySelectorAll('.prop-off')].filter(seen).length);
      const base = first[0] || (first[0] = now, now);
      if (name === 'tool count' && button('All alike', F('props'))) continue;          // SPEC 0.8, 3.1: the two ways of counting stand there instead of the grey places; see above
      if (name === 'legend') { const own = ['This sheet', 'Whole drawing', 'Title', 'Size'].filter(n => !button(n, F('props'))); if (own.length) wrong.push(`legend: ${own.join(', ')} not in the bar`); continue; }       // it has none of the places: they make room for what it has
      if (w >= 1490) for (const k of new Set([...Object.keys(base), ...Object.keys(now)])) if (!base[k] || !now[k] || !near(base[k].l, now[k].l, 0.1) || !near(base[k].r, now[k].r, 0.1)) moved.push(`${name}: ${k} ${base[k] ? say(base[k]) : 'not there'} to ${now[k] ? say(now[k]) : 'not there'}`);
      for (const e of F('props').querySelectorAll('.prop-off')) if (!e.disabled || e.classList.contains('prop')) wrong.push(`${name}: ${nameOf(e)}`);
    }
    ok(!wrong.length, `${w}: what does not apply is grey, cannot be pressed and is no .prop${wrong.length ? `: not ${wrong.slice(0, 5).join('; ')}` : ''}`);
    if (w >= 1490) ok(Object.keys(first[0]).length === 15 && !moved.length, `${w}: ${Object.keys(first[0]).length} places (${Object.keys(first[0]).join(', ')}) that do not move, whatever is in the hand or picked${moved.length ? `: ${moved.slice(0, 5).join('; ')} (${moved.length})` : ''}`);
    await put('dim'); const props = F('props'), off = [...props.querySelectorAll('.prop-off[data-place]')].filter(seen).map(e => e.dataset.place), words = seen(props.querySelector('[data-key="color"] .lbl')), ends = ['Line up', 'Group', 'Copy', 'Delete'].filter(n => button(n, props));
    ok(w >= 1490 ? off.includes('fill') && off.includes('dash') : !off.some(k => ['fill', 'dash', 'head', 'opacity', 'textColor', 'bold', 'talign'].includes(k)), `${w}: with Length in hand ${w >= 1490 ? 'the other places are grey' : 'only what applies is drawn'} (${off.join(', ') || 'nothing grey'})`);
    ok(words === w >= 1360, `${w}: the word Colour is ${words ? 'there' : 'gone'}`);
    ok(ends.length === (w >= 1280 ? 4 : 0), `${w}: with nothing picked ${ends.length ? ends.join(', ') : 'none of the four'} at the end`);
    await put(['cloud']); ok(['Copy', 'Delete'].every(n => { const b = button(n, props); return b && !b.disabled; }) && ['Line up', 'Group'].every(n => { const b = button(n, props); return !b || b.disabled; }), `${w}: one picked: Copy and Delete can be pressed, Line up and Group not yet`);
    await put(['cloud', 'arrow']); ok(['Line up', 'Group', 'Copy', 'Delete'].every(n => { const b = button(n, props); return b && !b.disabled; }), `${w}: two picked: all four`);
    await put(['g1', 'g2']); ok(button('Ungroup', props) && !button('Group', props), `${w}: a group: Group reads Ungroup`);
    // A picture alone says what it is under the mouse.
    const bare = []; for (const [name, what] of cases) { await put(what); for (const b of F('props').querySelectorAll('button')) if (seen(b) && !b.innerText.trim() && !b.title) bare.push(`${name}: ${nameOf(b)}`); } ok(!bare.length, `${w}: every button that is only a picture has a tooltip${bare.length ? `: not ${bare.slice(0, 5).join('; ')}` : ''}`);
  }
  // ---- the iPad: only what applies, Copy, Delete and the rest behind one button
  if (look === 'pad') {
    await put('cloudplus'); const props = F('props'); ok(![...props.querySelectorAll('.prop-off')].some(seen), `${w}: only what applies`);
    const more = button('More options', props), star = [...props.querySelectorAll('button')].find(b => /^Save/.test(nameOf(b)) && seen(b)), end = more || star;
    ok(end && near(rect(end).r, rect(props).r, 12), `${w}: ${more ? 'More options' : 'the star'} stands at the right-hand end`);
    await put(['cloudplus']); ok(button('Copy', props) && button('Delete', props) && button('More actions', props) && ![...props.querySelectorAll('button')].some(b => /^Save/.test(nameOf(b)) && seen(b)), `${w}: with one picked Copy, Delete and "…" take the place of the star`);
    await put('dim'); const small = [...props.querySelectorAll('button')].filter(b => seen(b) && (rect(b).w < 43.4 || rect(b).h < 43.4)); ok(!small.length, `${w}: everything is big enough for a finger${small.length ? `: not ${small.map(nameOf)}` : ''}`);
  }
}
frame.remove(); frame = null;

// ---- the tools --------------------------------------------------------------------------------------------------------------------
const ORDER = 'Select,Lasso,Text,Highlight,Pen,Eraser,Cloud,Cloud+,Callout,Symbols,Image,Snapshot,Line,Arrow,Polyline,Box,Ellipse,Polygon,Run,Area,Length,Count,To scale,Pin';
const inRail = () => [...$('rail').querySelectorAll('.tool')].filter(seen), named = (n, box = $('rail')) => [...box.querySelectorAll('.tool')].find(b => seen(b) && nameOf(b) === n);
const byEye = bs => bs.map(b => [rect(b), nameOf(b)]).sort(([a], [b]) => (near(a.t, b.t, 6) ? a.l - b.l : a.t - b.t)).map(x => x[1]).join();
if (look !== 'phone') {
  ok(byEye(inRail()) === ORDER, `24 tools, read from the top left, in the order of the person's own strip (${byEye(inRail())})`);
  if (look === 'pc') {
    const tips = Object.fromEntries(inRail().map(b => [nameOf(b), b.title])); ok(tips.Run === 'Run, Polylength in Revu   Alt+Shift+Q' && tips.Box === 'Box, Rectangle in Revu   R' && tips.Length === 'Length   Alt+Shift+L' && Object.values(tips).every(Boolean), `the tooltip says the name, Revu's where it differs, and the key ("${tips.Run}", "${tips.Box}")`);
    const g = [...$('rail').querySelectorAll('.tool-group')].map(x => rect(x)), last = rect(named('Lasso')), next = rect(named('Text')); ok(g.length === 4 && near(next.t - last.b, 14, 1.5), `four groups, ${Math.round(next.t - last.b)} px between them`);
  } else ok(inRail().every(b => !b.title && rect(b).h >= 43.4), 'names under the pictures, no tooltips, big enough for a finger');
  await hand.click(named('Ellipse')); await T.wait(40); const on = app.tool; await hand.click(named('Ellipse')); await T.wait(40); ok(on === 'ellipse' && app.tool === 'select', 'pressed again the tool is put down');
}
/** Hold a finger on a button for so long, and lift it. */
const holdOn = async (b, ms = 650) => { const r = rect(b), at = [r.l + r.w / 2, r.t + r.h / 2]; T.finger('pointerdown', ...at, b); await T.wait(ms); T.finger('pointerup', ...at, b); b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: at[0], clientY: at[1] })); await T.wait(80); };
const rows = () => [...$('menu').querySelectorAll('.menu-row')];
if (look === 'phone') {
  const dock = () => inRail().map(nameOf).join();
  ok(dock() === 'Select,Cloud+,Callout,Length,Pin,All tools', `the row to begin with: ${dock()}`);
  await hand.tap(named('All tools')); await T.wait(200); const all = () => [...$('sheet').querySelectorAll('.tool')].filter(seen);
  ok(byEye(all()) === ORDER && /Hold one/.test($('sheet').querySelector('.sheet-head').textContent), `All tools: 24, six to a row, and it says what holding does ("${$('sheet').querySelector('.sheet-head').textContent.trim()}")`); await shot(`${tag}-all-tools`);
  await holdOn(all().find(b => nameOf(b) === 'Polygon')); const offer = rows().map(b => b.textContent.trim());
  ok(app.menu.isOpen && app.tool === 'select' && offer[0] === 'Put Polygon in the row' && offer.slice(1).join() === 'In place of Cloud+,In place of Callout,In place of Length,In place of Pin', `holding Polygon offers the four that can go, and does not take the tool (${offer.join(' | ')})`); await shot(`${tag}-hold`);
  const inWindow = rows().every(b => { const r = rect(b); return r.l >= 0 && r.r <= innerWidth && r.t >= 0 && r.b <= innerHeight && r.h >= 43.4; }); ok(inWindow, 'the list is all in the window and big enough for a finger');
  await hand.tap(rows()[2]); await T.wait(120); ok(app.prefs.dock.join() === 'select,cloudplus,polygon,dim,pin' && dock() === 'Select,Cloud+,Polygon,Length,Pin,All tools' && app.tool === 'select', `Callout chosen: Polygon stands in its place (${dock()})`);
  await hand.tap(all().find(b => nameOf(b) === 'Callout')); await T.wait(120); ok(app.tool === 'callout' && $('sheet').hidden && dock() === 'Select,Cloud+,Polygon,Length,Callout,All tools', `a tap takes one, and it stands in the last place while it is in the hand (${dock()})`);
  await hand.tap(named('Callout')); await T.wait(60); ok(app.tool === 'select' && dock() === 'Select,Cloud+,Polygon,Length,Pin,All tools', 'and goes with it');
  await hand.tap(named('All tools')); await T.wait(150); await holdOn(all().find(b => nameOf(b) === 'Select')); const sel = rows().map(b => b.textContent.trim()); app.menu.close(); if (!all().length) { await hand.tap(named('All tools')); await T.wait(150); } await holdOn(all().find(b => nameOf(b) === 'Polygon')); const has = rows().map(b => [b.textContent.trim(), b.getAttribute('aria-disabled')]); app.menu.close(); app.ui.closeSheet();
  ok(!sel.length && has.length === 1 && has[0][1] === 'true', `one that stands in the row already can only be told so (${sel.join() || 'nothing for Select'}; ${has.map(x => x[0]).join()})`);
  const kept = JSON.parse(localStorage.getItem('redline.prefs')).dock; ok(kept && kept.join() === 'select,cloudplus,polygon,dim,pin', `it is kept on the device (${kept})`);
  delete app.prefs.dock; app.savePrefs(); app.ui.refresh();
}

// ---- the options on the phone ---------------------------------------------------------------------------------------------------------
const props = $('props'), clear = () => { app.menu.close(); app.ui.closePop(); app.ui.closeSheet({ soft: true }); app.setTool('select'); app.select(null); };
if (look === 'phone') {
  const visible = () => [...props.querySelectorAll('button, .words, .tip.strong')].filter(seen).filter(e => free2(e)).sort((a, b) => rect(a).t - rect(b).t || rect(a).l - rect(b).l), line = () => visible().filter(e => near(rect(e).t + rect(e).h / 2, rect(props).t + 26, 14)).sort((a, b) => rect(a).l - rect(b).l).map(nameOf);
  function free2(e) { const r = rect(e), v = rect(props); return r.b <= v.b + 1 && r.t >= v.t - 1; }
  clear(); await T.wait(60); ok(!seen(props), 'with Select in hand and nothing picked there are no options');
  app.setTool('dim'); await until(() => app.ui.boxOpen(), 1500); clear(); app.setTool('dim'); await T.wait(80); let l = line();         // the first measuring tool asks about the scale once
   ok(l.slice(0, 5).join() === 'Length,Run,Area,Count,Snap' && l[5] === 'Colour' && l.at(-1) === 'More options' && near(rect(props).h, 52), `Length: ${l.join(', ')}`); await shot(`${tag}-length`);
  const snap = () => button('Snap', props), was = app.snap.on; await hand.tap(snap()); await T.wait(60); const other = app.snap.on; ok(other === !was && snap().getAttribute('aria-pressed') === String(other), `Snap switches the snaps ${other ? 'on' : 'off'}`); await hand.tap(snap()); await T.wait(60); ok(app.snap.on === was, 'and back');
  await hand.tap(button('Run', props)); await T.wait(80); ok(app.tool === 'path', 'one step to a relative');
  for (const [t, words, withSnap] of [['cloudplus', 'Cloud,Cloud+,Callout,Text', false], ['arrow', 'Line,Arrow,Polyline', true], ['ellipse', 'Box,Ellipse,Polygon', false], ['hl', 'Pen,Highlight,Eraser', false], ['lasso', 'Select,Lasso', false], ['text', 'Cloud,Cloud+,Callout,Text', false], ['count', 'Length,Run,Area,Count', false]]) { app.setTool(t); await T.wait(60); l = line(); ok(l.join().startsWith(words) && l.includes('Snap') === withSnap, `${t}: ${l.join(', ')}`); }
  // The rest opens inside the bar, upwards, and the same button puts it away.
  app.setTool('callout'); await T.wait(80); const low = rect(props), more = () => button('More options', props); await hand.tap(more()); await T.wait(120); const up = rect(props);
  ok(more().getAttribute('aria-expanded') === 'true' && near(up.b, low.b) && up.t < low.t - 40 && up.h <= innerHeight / 2 + 1 && $('pop').hidden, `More options opens the rest in the bar itself, upwards (${say(low)} to ${say(up)})`); await shot(`${tag}-open`);
  const inside = visible().map(nameOf); ok(['Width', 'Fill', 'Text', 'Size', 'Bold', 'Align', 'Arrow', 'Border', 'Opacity', 'Keep this tool in the hand'].every(n => inside.includes(n)), `there: ${inside.join(', ')}`);
  await hand.tap(button('Bold', props)); await T.wait(80); ok(app.optionsOf('callout').bold === true && more().getAttribute('aria-expanded') === 'true' && button('Bold', props).getAttribute('aria-pressed') === 'true', 'what is switched there stays in view'); app.setProp('bold', false);
  await hand.tap(more()); await T.wait(120); ok(near(rect(props).h, 52) && more().getAttribute('aria-expanded') === 'false', 'and the same button puts it away');
  await hand.tap(more()); await T.wait(80); app.setTool('rect'); await T.wait(80); ok(near(rect(props).h, 52), 'another tool begins with the short row');
  // A key goes on into what is hidden: then it comes up.
  props.querySelector('.keep').focus(); await T.wait(80); ok(more().getAttribute('aria-expanded') === 'true' && seen(props.querySelector('.keep')) && document.activeElement === props.querySelector('.keep'), 'the cursor goes into the rest: it opens'); clear(); await T.wait(60);
  // Picked.
  const order = async (id, want) => { clear(); app.select(id); await T.wait(80); const names = line(); ok(want.every((n, i) => (n instanceof RegExp ? n.test(names[i]) : names[i] === n)) && names.at(-1) === 'More options' && near(rect(props).h, 52), `${id} picked: ${names.join(' | ')}`); };
  await order('text', ['Text', 'Edit', /^Status/, 'Copy', 'Delete', 'Text']); await shot(`${tag}-picked-text`);
  await order('dim', [/^[\d.]+ m$/, /^Status/, 'Copy', 'Delete', 'Colour']); await shot(`${tag}-picked-length`);
  await order('area', [/^[\d.]+ m²/, /^Status/, 'Copy', 'Delete', 'Colour']);
  await order('count', [/^Emergency/, /^Status/, 'Copy', 'Delete', 'Colour']);
  await order('pin', ['Pin 1', /^Status/, 'Note', 'Reply', 'Copy', 'Delete', 'Colour']);
  await hand.tap(more()); await T.wait(80); ok(['Select', 'Lasso'].every(n => button(n, props)), 'with something picked Lasso is one step behind More options'); await hand.tap(button('Lasso', props)); await T.wait(60); ok(app.tool === 'lasso', 'and is taken'); clear();
  app.select('count'); await T.wait(60); const n = props.querySelector('.prop-title .n'); ok(n && seen(n) && n.textContent === ': 3' && props.querySelector('.prop-title').textContent === 'Emergency downlights with a long name: 3', 'a long name is cut before its number'); clear();
}

// ---- a number: the wheel, and typing ------------------------------------------------------------------------------------------------------
{
  clear(); app.prefs.tools.rect.width = 2; app.prefs.tools.rect.opacity = 1; app.setTool('rect'); await T.wait(60);
  const field = key => props.querySelector(`.prop[data-key="${key}"]`), wheel = async (key, by) => { const b = field(key), r = rect(b), e = new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true, clientX: r.l + r.w / 2, clientY: r.t + r.h / 2 }); b.dispatchEvent(e); await T.wait(60); return e.defaultPrevented; };
  const taken = await wheel('width', -100); const up = app.optionsOf('rect').width; await wheel('width', 100); await wheel('width', 100); const down = app.optionsOf('rect').width;
  ok(taken && up === 2.5 && down === 1.5, `the wheel over Width: up is ${up}, down is ${down}`);
  await wheel('opacity', 100); ok(near(app.optionsOf('rect').opacity, 0.95, 0.001), `over Opacity: ${app.optionsOf('rect').opacity}`); await wheel('opacity', -100); await wheel('opacity', -100); ok(app.optionsOf('rect').opacity === 1, 'and it stops at 100%');
  for (let i = 0; i < 12; i++) await wheel('width', 100); const least = app.optionsOf('rect').width; ok(least > 0 && least <= 0.5, `the width never goes to nothing (${least})`); app.setProp('width', 2);
  await wheel('width', -30); const little = app.optionsOf('rect').width; await wheel('width', -30); await wheel('width', -30); ok(little === 2 && app.optionsOf('rect').width === 2.5, 'small pushes of a touchpad add up to one step'); app.setProp('width', 2);
  app.setTool('text'); await T.wait(60); app.prefs.tools.text.fontSize = 'auto'; app.ui.refresh(); await wheel('fontSize', -100); const real = Math.round(12 * app.doc.pageInfo.k) + 1; ok(near(app.optionsOf('text').fontSize, real, 1), `over Size: from Auto to ${app.optionsOf('text').fontSize}`); app.setProp('fontSize', 'auto');
  // One turn of the wheel is one step back.
  clear(); app.select('ellipse'); await T.wait(60); const m = () => app.getMarkup('ellipse'), steps = app.undoStack.length; for (let i = 0; i < 4; i++) await wheel('width', -100); ok(m().width === 4 && app.undoStack.length === steps + 1, `four notches with a markup picked: ${m().width} wide, ${app.undoStack.length - steps} step to undo`);
  app.undo(); await T.wait(60); ok(m().width === 2, 'and Undo takes them back together'); app.redo(); app.undo();
  app.select('ellipse'); await T.wait(40); await wheel('width', -100); await T.wait(1100); await wheel('width', -100); ok(app.undoStack.length === steps + 2, 'after a pause it is another step'); app.undo(); app.undo();
  clear(); pick(app, ['cloud', 'ellipse']); await T.wait(60); await wheel('opacity', 100); ok(near(app.getMarkup('cloud').opacity, 0.95, 0.001) && near(app.getMarkup('ellipse').opacity, 0.95, 0.001), 'several picked: the wheel is for all of them'); app.undo(); clear();
  // Typing: the field opened, a number and Enter.
  app.setTool('rect'); await T.wait(60); const pop = $('pop'), press = b => (coarse ? hand.tap(b) : hand.click(b));
  await press(field('width')); await T.wait(80); const input = () => pop.querySelector('input'); ok(!pop.hidden && input() && input().value === '2' && pop.querySelectorAll('.chip').length === 7, `Width opens with today's choices and a field for any other (${input() && input().value})`); await shot(`${tag}-width`);
  if (look === 'pc') ok(document.activeElement === input() && input().selectionStart === 0 && input().selectionEnd === 1, 'opened with the mouse, one can type at once'); else { ok(document.activeElement !== input(), 'on touch the keyboard waits until the field is tapped'); input().focus(); input().select(); }
  await hand.key('3'); await hand.key('Enter'); await T.wait(80); ok(app.optionsOf('rect').width === 3 && pop.hidden, `3 typed: ${app.optionsOf('rect').width}`);
  const type = async (key, text) => { field(key).click(); await T.wait(40); const i = input(); i.focus(); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); await hand.key('Enter'); await T.wait(60); app.ui.closePop(); };
  await type('width', '2,75'); ok(app.optionsOf('rect').width === 2.75, 'a comma will do'); await type('width', 'x'); ok(app.optionsOf('rect').width === 2.75, 'what is no number changes nothing'); await type('width', '9999'); ok(app.optionsOf('rect').width <= 100, `too much is brought to the most there is (${app.optionsOf('rect').width})`); app.setProp('width', 2);
  await type('opacity', '40%'); ok(near(app.optionsOf('rect').opacity, 0.4, 0.001), `40% typed: ${app.optionsOf('rect').opacity}`); app.setProp('opacity', 1);
  app.setTool('callout'); await T.wait(40); await type('fontSize', '13.5 pt'); ok(app.optionsOf('callout').fontSize === 13.5 && /13\.5 pt/.test(field('fontSize').textContent), `13.5 pt typed: "${field('fontSize').textContent}"`); app.setProp('fontSize', 'auto');
  // A key on the field itself begins the number.
  if (look === 'pc') { app.setTool('rect'); await T.wait(60); field('width').focus({ focusVisible: true }); await hand.key('Tab'); await hand.key('Shift+Tab'); await hand.key('4'); await T.wait(60); const open = !pop.hidden && document.activeElement === input() && input().value === '4'; await hand.key('Enter'); await T.wait(60); ok(open && app.optionsOf('rect').width === 4 && document.activeElement === field('width'), `with the cursor on Width, 4 and Enter set it (${app.optionsOf('rect').width})`); app.setProp('width', 2); document.activeElement.blur(); }
  // A note being typed keeps the cursor.
  clear(); app.setTool('text'); await T.wait(40); T.tap(600, 1300); await until(() => app.editing); await T.wait(80); if (seen(field('fontSize')) && look === 'pc') { await hand.click(field('fontSize')); await T.wait(80); ok(!pop.hidden && document.activeElement === app.el.editor, 'a list opened over a note being typed leaves the cursor in the note'); } app.ui.closePop(); app.commitEdit(); clear();
}

// ---- a number with its unit, and the wheel over several that differ ---------------------------------------------------------------------
{
  clear(); app.setTool('rect'); await T.wait(60); const pop = $('pop'), info = app.doc.pageInfo, was = info.k, width = () => app.optionsOf('rect').width;
  const field = key => props.querySelector(`.prop[data-key="${key}"]`), type = async (key, text) => { field(key).click(); await T.wait(40); const i = pop.querySelector('.any-number input'); i.focus(); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); await hand.key('Enter'); await T.wait(60); const open = !pop.hidden; app.ui.closePop(); return open; };
  info.k = 1; app.setProp('width', 2); field('width').click(); await T.wait(40); ok(/pt or mm/.test(pop.querySelector('.any-number').textContent), `beside the field it says what is meant: "${pop.querySelector('.any-number').textContent}"`); app.ui.closePop();
  await type('width', '0.35 mm'); ok(near(width(), 0.99, 0.005), `0.35 mm typed is ${width()} pt`); await type('width', '0,5mm'); ok(near(width(), 1.42, 0.005), `0,5mm: ${width()}`); await type('width', '3 pt'); ok(width() === 3, `3 pt: ${width()}`);
  let open = await type('width', '4 metres'); ok(width() === 3 && open, `with any other word nothing is changed, and the field stays open (${width()})`); open = await type('width', '50%'); ok(width() === 3 && open, 'nor with one of another kind'); await type('opacity', '40 mm'); ok(app.optionsOf('rect').opacity === 1, 'an opacity has no millimetres'); await type('opacity', '40'); ok(near(app.optionsOf('rect').opacity, 0.4, 0.001), '40 is 40%'); app.setProp('opacity', 1);
  // On an A1 sheet every width is drawn twice as wide: what is typed in millimetres is still what is on the paper.
  info.k = 2; app.ui.refresh(); await type('width', '0.35 mm'); app.setTool('select'); app.setTool('rect'); await T.wait(60); T.drag(700, 700, 860, 800); await T.wait(60); const m = app.markups.at(-1), mm = (m.width * 25.4) / 72; ok(m.type === 'rect' && m.k === 2 && near(mm, 0.35, 0.01), `on an A1 sheet 0.35 mm is ${mm.toFixed(3)} mm on the paper`); info.k = was; app.undo(); app.setProp('width', 2); clear();
  // Several that differ: a dash, and no notch makes them all the same.
  const base = { page: 0, k: 1, opacity: 1, color: '#e11d2a', fill: null, type: 'rect' }; app.pushUndo(); app.markups.push(...[1.5, 6, 1].map((w, i) => ({ ...base, id: `nw${i}`, width: w, rect: { x: 100 + 120 * i, y: 900, w: 90, h: 60 } }))); app.changed();
  const widths = () => [0, 1, 2].map(i => app.getMarkup(`nw${i}`).width).join(), wheel = async by => { const b = field('width'), r = rect(b); b.dispatchEvent(new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true, clientX: r.l + r.w / 2, clientY: r.t + r.h / 2 })); await T.wait(60); };
  pick(app, ['nw0', 'nw1', 'nw2']); await T.wait(60); const steps = app.undoStack.length; if (field('width')) { await wheel(-100); await wheel(100); ok(widths() === '1.5,6,1' && app.undoStack.length === steps, `the wheel over Width while they differ: ${widths()}`); }
  app.setProp('width', 3); await T.wait(60); ok(widths() === '3,3,3', 'the list still sets them all'); await wheel(-100); ok(widths() === '3.5,3.5,3.5', 'and then the wheel does'); app.undo(); app.undo(); clear();
  // The star keeps the way a cloud was drawn, whatever the tool is set to.
  const star = async id => { app.select(id); await T.wait(60); let b = [...props.querySelectorAll('button')].find(x => /^Save/.test(nameOf(x)) && seen(x)); if (!b) { const more = button('More actions', props) || button('More options', props); more.click(); await T.wait(60); b = [...(look === 'phone' ? props : pop).querySelectorAll('button')].find(x => /^Save/.test(nameOf(x))); } const ask = window.prompt; window.prompt = (q, d) => d; b.click(); window.prompt = ask; await T.wait(40); clear(); return app.prefs.favourites.pop(); };
  const had = app.prefs.favourites || [], cloud = { ...base, type: 'cloud', color: '#7c3aed', width: 2 }; app.pushUndo(); app.markups.push({ ...cloud, id: 'ncp', pts: [[600, 900], [700, 900], [650, 960]] }, { ...cloud, id: 'ncb', rect: { x: 800, y: 900, w: 90, h: 60 } }); app.changed();
  app.prefs.tools.cloud.shape = 'box'; const poly = await star('ncp'); app.prefs.tools.cloud.shape = 'poly'; const box = await star('ncb'); app.prefs.tools.cloud.shape = 'box'; app.prefs.favourites = had; app.savePrefs();
  ok(poly && poly.style.shape === 'poly' && poly.style.color === '#7c3aed', `a cloud drawn by points, saved with the star, is drawn by points (${poly && poly.style.shape})`); ok(box && box.style.shape === 'box', `and a box is a box (${box && box.style.shape})`);
  // Picked on two sheets.
  app.onOneSheet ??= () => new Set(app.picked().map(x => x.page)).size < 2;
  app.markups.push({ ...base, id: 'ns1', width: 2, rect: { x: 100, y: 1000, w: 90, h: 60 } }, { ...base, id: 'ns2', page: 1, width: 2, rect: { x: 300, y: 1000, w: 90, h: 60 } }); app.changed(); app.selectMany(['ns1', 'ns2']); await T.wait(60);
  const off = name => { const all = [...props.querySelectorAll('button')], b = all.find(x => nameOf(x) === name && seen(x)); return b; }, lined = off('Line up');
  if (lined) { ok(lined.disabled && /2 sheets/.test(lined.title), `picked on two sheets: Line up is grey, "${lined.title}"`); const g = off('Group'); ok(!g || (g.disabled && /2 sheets/.test(g.title)), `and Group, "${g && g.title}"`); } else ok(false, 'picked on two sheets: no Line up to be seen');
  ok(['Copy', 'Delete'].every(n => off(n) && !off(n).disabled), 'Copy and Delete are for any sheet');
  if (look !== 'phone') { if (app.ui.panel !== 'props') await app.ui.togglePanel('props'); await T.wait(80); ok($('sheet').querySelector('.props-panel h3').textContent === '2 picked on 2 sheets', `Properties says "${$('sheet').querySelector('.props-panel h3').textContent}"`); await app.ui.togglePanel('props'); }
  app.selectMany(['ns1', 'ellipse']); await T.wait(60); ok(off('Line up') && !off('Line up').disabled, 'on one sheet Line up can be pressed'); clear();
  // One on a sheet that is not in view, picked in the table: what is done to it is done where one sees it.
  const act = async name => { let b = off(name); if (!b) { const more = button('More actions', props) || button('More options', props); if (more) more.click(); await T.wait(60); b = [...props.querySelectorAll('button'), ...pop.querySelectorAll('button')].find(x => nameOf(x) === name); } if (b) b.click(); await until(() => app.doc.pageIndex === 1, 1500); await T.wait(80); return !!b; };
  app.markups.push({ ...base, id: 'nst', page: 1, type: 'text', text: 'Riser', textColor: '#e11d2a', fontSize: 12, border: false, box: { ax: 300, ay: 700, align: 'l', w: 120 } }, { ...base, id: 'nsd', page: 1, type: 'dim', width: 2, fontSize: 12, mpp: 0.03, p1: { x: 200, y: 800 }, p2: { x: 400, y: 800 } }); app.changed();
  for (const [id, name, done] of [['nst', 'Edit', () => app.editing === 'nst'], ['nsd', 'Calibrate', () => app.ui.boxOpen()]]) {
    app.selectMany([id]); await T.wait(60); const had = await act(name); ok(had && app.doc.pageIndex === 1 && done(), `${name} of one on sheet 2 while sheet 1 is in view: sheet ${app.doc.pageIndex + 1} comes up first`);
    if (app.editing) app.commitEdit(); while (app.ui.boxOpen()) app.ui.closeSheet(); await app.goPage(0); await T.wait(60);
  }
  app.markups = app.markups.filter(x => x.id !== 'nst' && x.id !== 'nsd'); clear(); app.markups = app.markups.filter(x => !/^n[wcs]/.test(x.id)); app.changed(); await T.wait(40);
}

// ---- a press counts, whatever is drawn anew under it -------------------------------------------------------------------------------------
{
  clear(); const base = { page: 0, k: 1, opacity: 1, width: 2, color: '#e11d2a', fill: null }, marks = app.markups.length, inIt = id => !!app.getMarkup(id), bar = name => button(name, props), press = b => (coarse ? hand.tap(b) : hand.click(b));
  app.pushUndo(); app.markups.push({ ...base, id: 'pr1', type: 'rect', rect: { x: 420, y: 160, w: 90, h: 60 } }, { ...base, id: 'pr2', type: 'rect', rect: { x: 560, y: 160, w: 90, h: 60 } }); app.changed();
  /** Meanwhile: between the moment something goes down and the moment it comes up again. */
  const when = (type, fn) => window.addEventListener(type, () => setTimeout(fn, 5), { capture: true, once: true }), n = 30;
  /** A slow press with the mouse, as a hand gives one: some thirty messages long. */
  const slow = (b, x2, y2) => { const r = rect(b), x = r.l + r.w / 2, y = r.t + r.h / 2; return hand.drag(x, y, x2 ?? x, y2 ?? y, n); };
  // Straight from a comment being typed. (On the phone the panel is a box over the bar.)
  if (look !== 'phone') {
    const said = () => $('sheet').querySelector('.pp-says'), words = async id => { clear(); app.select(id); if (app.ui.panel !== 'props') await app.ui.togglePanel('props'); await until(() => seen(said())); await T.wait(60); await press(said()); await hand.key('a'); await T.wait(40); };
    await words('pr1'); const typed = app.getMarkup('pr1').says; await press(bar('Copy')); await T.wait(80); ok(typed === 'a' && app.markups.length === marks + 3, `a comment typed, then Copy: at the first press (${app.markups.length - marks - 2} copy)`); if (app.markups.length > marks + 2) app.deleteSelected();
    await words('pr1'); await press(props.querySelector('[data-key="color"]')); await T.wait(80); ok(!$('pop').hidden && $('pop').querySelector('.swatch'), 'then Colour: its choices are there'); const c = $('pop').querySelector('.swatch[aria-label="Blue"]') || $('pop').querySelectorAll('.swatch')[4]; if (c) await press(c); await T.wait(80); ok(app.getMarkup('pr1').color !== '#e11d2a' && $('pop').hidden, `and one of them is taken (${app.getMarkup('pr1').color})`);
    await words('pr1'); await press(bar('Delete')); await T.wait(80); ok(!inIt('pr1'), 'then Delete: it is gone'); app.undo(); await T.wait(40);
    if (app.ui.panel) await app.ui.togglePanel(app.ui.panel); clear();
  }
  // A number typed beside the list of a field, and straight on.
  app.select('pr1'); await T.wait(60);
  if (look === 'pc') { await hand.click(props.querySelector('[data-key="width"]')); await T.wait(60); await hand.key('5'); await hand.click(bar('Copy')); await T.wait(80); ok(app.getMarkup('pr1').width === 5 && app.markups.length === marks + 3, `a width typed, then Copy: both count (${app.getMarkup('pr1').width}, ${app.markups.length - marks - 2} copy)`); if (app.markups.length > marks + 2) app.deleteSelected(); }
  // Whatever else draws the bar in between: a drawing that has been saved, names that have been read.
  if (!coarse) {
    app.select('pr1'); await T.wait(60); when('pointerdown', () => app.ui.refresh()); await slow(bar('Copy')); await T.wait(60); ok(app.markups.length === marks + 3, 'the bar was to be drawn while the mouse was down on Copy: the press counts'); if (app.markups.length > marks + 2) app.deleteSelected();
    app.select('pr1'); await T.wait(60); const old = bar('Copy'); when('pointerdown', () => app.setProp('width', 7)); const r = rect($('stage')); await slow(old, r.l + r.w / 2, r.t + r.h / 2); await T.wait(60);
    ok(app.markups.length === marks + 2 && bar('Copy') !== old && /7/.test(props.querySelector('[data-key="width"]').textContent), 'let go beside it nothing is copied, and the bar is drawn then');
    app.setProp('width', 2); await T.wait(60); ok(/2/.test(props.querySelector('[data-key="width"]').textContent), 'and at once again after that');
  }
  { app.select('pr1'); await T.wait(60); const b = bar('Copy'), r = rect(b), at = [r.l + r.w / 2, r.t + r.h / 2]; T.finger('pointerdown', ...at, b); app.setProp('width', 8); const kept = b.isConnected; T.finger('pointercancel', ...at, b); await T.wait(20); ok(kept && !b.isConnected, 'a finger that turns out to be scrolling: the bar is drawn as soon as that is known'); app.setProp('width', 2); }
  // With the keys: Space acts when it comes up.
  for (const k of ['Space', 'Enter']) { clear(); app.select('pr1'); await T.wait(60); bar('Copy').focus({ focusVisible: true }); when('keydown', () => app.ui.refresh()); window.addEventListener('keydown', () => queueMicrotask(() => app.ui.refresh()), { capture: true, once: true }); await hand.key(k); await T.wait(80); ok(app.markups.length === marks + 3 && document.activeElement === bar('Copy'), `${k} on Copy, the bar drawn in between: one copy, and the cursor is still on it (${app.markups.length - marks - 2}, ${document.activeElement && nameOf(document.activeElement).slice(0, 20)})`); if (app.markups.length > marks + 2) app.deleteSelected(); }
  // In the list behind a field, and at the tools at the side.
  if (!coarse) {
    app.select('pr1'); await T.wait(60); props.querySelector('[data-key="opacity"]').click(); await T.wait(40); when('pointerdown', () => app.ui.refresh()); await slow($('pop').querySelectorAll('.chip')[2]); await T.wait(60); ok(app.getMarkup('pr1').opacity === 0.5, `in the list of a field as well (${app.getMarkup('pr1').opacity})`); app.setProp('opacity', 1); clear();
    when('pointerdown', () => app.ui.refresh()); await slow([...$('rail').querySelectorAll('.tool')].find(b => nameOf(b) === 'Box')); await T.wait(60); ok(app.tool === 'rect', 'and at the tools');
  }
  clear(); app.markups = app.markups.filter(m => !/^pr/.test(m.id)); app.changed(); await T.wait(40);
}

// ---- whose it is, and which sheet ---------------------------------------------------------------------------------------------------------
{
  const cut = e => e.scrollWidth > e.clientWidth + 1, m = app.getMarkup('ellipse');
  for (const [name, by] of [['ellipse', 'Daniel Henderson'], ['cloud', innerWidth >= 1490 ? 'Peter Wetherill' : 'R. Vandenberg-Smith']]) {
    clear(); app.getMarkup(name).by = by; app.select(name); await T.wait(80); const t = props.querySelector('.prop-title'), whose = t.querySelector('.whose'), words = t.querySelector('.words');
    ok(whose && seen(whose) && whose.textContent === by && !cut(whose) && !cut(t.querySelector('.what')) && (look !== 'phone' || !cut(words)) && rect(whose).b <= rect(props).b && rect(t).w <= 260.5, `${innerWidth}: "${t.textContent}" can be read (${Math.round(rect(t).w)} wide)`); await shot(`${tag}-whose-${name}`); delete app.getMarkup(name).by;
  }
  clear(); await T.wait(300);
  const s = document.querySelector('#page-label .sheet-name'), over = s && s.closest('.sheet');
  if (s) ok(rect(s).r <= rect(over).r + 0.5 && (!cut(s) || getComputedStyle(s).textOverflow === 'ellipsis'), 'the name of the sheet ends in dots where there is no room for it');
  await shot(`${tag}-heading`);
}

// ---- what stands behind "More options", and what stays open ------------------------------------------------------------------------------------
if (look !== 'phone') {
  const box = $('app'), wide = box.style.width; box.style.width = '760px'; await T.wait(200); app.setTool('callout'); await T.wait(100);
  const more = button('More options', props), pop = $('pop'), press = b => (coarse ? hand.tap(b) : hand.click(b)); ok(!!more, 'at 760 a callout has more than fits');
  await press(more); await T.wait(80); const names = [...pop.querySelectorAll('button')].map(nameOf), r = rect(pop); ok(!pop.hidden && names.length > 2 && r.t >= rect(props).b - 1 && r.r <= innerWidth - 7, `it opens under its button: ${names.join(', ')}`); await shot(`${tag}-more`);
  app.ui.refresh(); await T.wait(60); ok(!pop.hidden, 'a drawing that is saved meanwhile does not close it');
  const border = button('Border', pop), was = !!app.optionsOf('callout').border; if (border) { await press(border); await T.wait(80); ok(!pop.hidden && !!app.optionsOf('callout').border === !was && button('Border', pop).getAttribute('aria-pressed') === String(!was), 'a switch in it is thrown and shows it, and it stays open'); app.setProp('border', was); }
  await press(button('Opacity', pop) || button('Align', pop)); await T.wait(80); ok(!pop.hidden && pop.querySelector('.chip'), 'a field in it opens its choices'); await press([...pop.querySelectorAll('.chip')].at(-1)); await T.wait(80); ok(pop.hidden, 'and one of them closes it'); app.setProp('opacity', 1); app.setProp('talign', 'left');
  await press(button('More options', props)); await T.wait(60); await press(button('More options', props)); await T.wait(60); ok(pop.hidden, 'its button puts it away again');
  await press(button('More options', props)); await T.wait(60); app.setTool('select'); await T.wait(60); ok(pop.hidden, 'and so does another tool'); box.style.width = wide; await T.wait(200); clear();
  // The lock and the star.
  app.setTool('rect'); await T.wait(60); const ask = window.prompt; let asked = ''; window.prompt = q => { asked = q; return null; }; const star = [...props.querySelectorAll('button')].find(b => /^Save/.test(nameOf(b)) && seen(b)); star?.click(); window.prompt = ask; ok(star && star.textContent.trim() === 'Save' && /Name this tool/.test(asked), 'the star saves the tool with its settings as one of the person\'s own'); clear();
}
if (look === 'pc') {
  pick(app, ['cloud', 'ellipse', 'arrow']); await T.wait(60); await hand.click(button('Line up', props)); await T.wait(80); const at = [...$('pop').querySelectorAll('button')].map(nameOf); ok(at.length === 8 && at.includes('Left') && at.includes('Space across'), `Line up: ${at.join(', ')}`); await hand.click(button('Left', $('pop'))); await T.wait(80); const x = id => Math.round(app.shapesOf(app.getMarkup(id)).bbox.x); ok(near(x('cloud'), x('ellipse'), 2) && $('pop').hidden, 'and Left lines them up'); app.undo();
  pick(app, ['cloud', 'ellipse']); await T.wait(60); await hand.click(button('Group', props)); await T.wait(80); ok(app.getMarkup('cloud').group && app.getMarkup('cloud').group === app.getMarkup('ellipse').group && button('Ungroup', props), 'Group groups, and reads Ungroup then'); await hand.click(button('Ungroup', props)); await T.wait(80); ok(!app.getMarkup('cloud').group && button('Group', props), 'and back'); app.undo(); app.undo(); clear();
  app.select('rect'); await T.wait(60); const ask = window.prompt; let sug = ''; window.prompt = (q, d) => { sug = d; return null; }; [...props.querySelectorAll('button')].find(b => /^Save/.test(nameOf(b)) && seen(b))?.click(); window.prompt = ask; if (innerWidth >= 1490) ok(/box/i.test(sug), `the star with a box picked saves a tool like it ("${sug}")`); clear();
}

// ---- left-handed ---------------------------------------------------------------------------------------------------------------------------------
{
  app.ui.settingsSheet(); await until(() => $('set-author')); await T.wait(60); const seg = $('set-tools');
  if (look !== 'pad') ok(!seg, 'which side the tools stand on is asked on the iPad alone');
  else {
    ok(seg && [...seg.querySelectorAll('button')].map(nameOf).join() === 'Right,Left' && button('Right', seg).getAttribute('aria-pressed') === 'true', 'Settings asks which side the tools stand on; to begin with the right');
    seg.scrollIntoView({ block: 'center' }); await T.wait(60);          // who you are stands above it
    await hand.tap(button('Left', seg)); await T.wait(200); app.ui.closeSheet(); await T.wait(100); const side = rect($('side')), rail = rect($('rail')), stage = rect($('stage'));
    ok(app.prefs.toolSide === 'left' && root.dataset.tools === 'left' && (app.look.tall ? near(side.r, innerWidth) : near(rail.l, 0) && near(rail.r, stage.l) && near(side.r, innerWidth) && near(side.l, stage.r)), `left: the tools at the left, the strip at the right (${say(rail)}, ${say(side)})`); await shot(`${tag}-left`);
    await app.ui.togglePanel('files'); await T.wait(200); const p = rect($('sheet')); ok(near(p.r, side.l) && near(rect($('stage')).r, p.l), `a panel comes out beside the strip (${say(p)})`); await shot(`${tag}-left-panel`); await app.ui.togglePanel('files');
    ok(byEye(inRail()) === ORDER, 'the order of the tools is the same');
    app.ui.settingsSheet(); await until(() => $('set-tools')); $('set-tools').scrollIntoView({ block: 'center' }); await T.wait(60); await hand.tap(button('Right', $('set-tools'))); await T.wait(150); app.ui.closeSheet(); ok(root.dataset.tools === 'right' && near(rect($('rail')).r, innerWidth), 'and back');
  }
  while (app.ui.boxOpen()) app.ui.closeSheet();
}
clear();
