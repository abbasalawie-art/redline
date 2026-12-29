// The frame: which look the app takes, where every region and every button stands in it, a panel beside the drawing, a box
// over it, and that the drawing never moves under the hand while the room for it changes.
//   node tests/drive.mjs tests/features/frame.js [--size 1680x950 | --ipad | --phone] [--dark]
// The six sizes are gone through in every run, each in a frame of its own; the rest is tried in the window as it is.
const $ = id => document.getElementById(id), root = document.documentElement;
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 25) { if (await f()) return true; await T.wait(25); } return false; };
const ready = (a = app) => until(() => a.doc && a.doc.pageInfo && !a.el.layer.classList.contains('loading'));
/** After the next picture has been painted: whatever was worked out for it is done. */
const painted = () => new Promise(res => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = res; c.port2.postMessage(0); }));
const key = (k, o = {}) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k.length > 1 ? k : '', bubbles: true, cancelable: true, ...o }));
const near = (a, b, d = 1) => Math.abs(a - b) <= d, coarse = matchMedia('(pointer: coarse)').matches;
const natural = (w, h) => (w <= 720 || h <= 500 ? 'phone' : coarse ? 'pad' : 'pc');
const tag = `frame-${natural(innerWidth, innerHeight)}-${innerWidth}`;
const button = (name, within = document) => [...within.querySelectorAll('button')].find(b => b.getClientRects().length && [b.textContent.trim(), b.getAttribute('aria-label')].includes(name));

// ---- every region and every button, at six sizes ---------------------------------------------------------
const REGIONS = ['menus', 'topbar', 'props', 'side', 'tabs', 'stage', 'overbar', 'table', 'rail', 'status'];
// [name, width, height, look, where each region has to be: [left, top, right, bottom]; null: not there]
const strip = (w, h, rail) => ({ side: [0, 76, 44, h - 30], tabs: [44, 76, w - rail, 110], stage: [44, 110, w - rail, h - 30], rail: [w - rail, 76, w, h - 30], status: [0, h - 30, w, h], menus: [0, 0, w, 32], overbar: null, table: null });
const SIZES = [
  ['pc 1680x950', 1680, 950, 'pc', { ...strip(1680, 950, 44), row: [32, 76] }],
  ['pc 1180x820', 1180, 820, 'pc', { ...strip(1180, 820, 80), row: [32, 76] }],
  ['iPad lying', 1180, 820, 'pad', { menus: null, tabs: [0, 0, 1180, 48], row: [48, 98], side: [0, 98, 60, 776], stage: [60, 98, 1062, 776], rail: [1062, 98, 1180, 776], status: [0, 776, 1180, 820], overbar: null, table: null }],
  ['iPad upright', 820, 1180, 'pad', { menus: null, tabs: [0, 0, 820, 48], row: [48, 98], side: [0, 98, 60, 1026], stage: [60, 98, 820, 1026], rail: [0, 1026, 820, 1136], status: [0, 1136, 820, 1180], overbar: null, table: null }],
  ['phone', 390, 844, 'phone', { menus: null, side: null, tabs: null, status: null, overbar: null, table: null, topbar: [0, 0, 390, 50], props: null, stage: [0, 50, 390, 782], rail: [0, 782, 390, 844] }],
  ['phone lying', 844, 390, 'phone', { menus: null, side: null, tabs: null, status: null, overbar: null, table: null, topbar: [0, 0, 844, 50], props: null, stage: [0, 50, 782, 390], rail: [782, 50, 844, 390] }],
];
// Where each button stands: look → the region it is in, or null for "not to be seen".
const PLACES = {
  'btn-files': { pc: 'topbar', pad: 'side', phone: null }, 'btn-save': { pc: 'topbar', pad: null, phone: null }, 'btn-export': { pc: 'topbar', pad: 'tabs', phone: null },
  'btn-undo': { pc: 'topbar', pad: 'topbar', phone: 'topbar' }, 'btn-redo': { pc: 'topbar', pad: 'topbar', phone: 'topbar' },
  'btn-more': { pc: null, pad: 'tabs', phone: 'topbar' }, 'btn-list': { pc: 'status', pad: 'status', phone: 'topbar' },
  'btn-prev': { pc: 'status', pad: 'status', phone: 'stage' }, 'btn-pages': { pc: 'status', pad: 'status', phone: 'topbar' }, 'btn-next': { pc: 'status', pad: 'status', phone: 'stage' },
  'btn-fit': { pc: 'status', pad: 'status', phone: 'stage' }, 'hint': { pc: 'status', pad: 'status', phone: 'stage' }, 'doc-name': { pc: 'tabs', pad: 'tabs', phone: 'topbar' },
};

let frame = null;
const A = () => frame.contentWindow.redline, F = id => frame.contentDocument.getElementById(id);
async function start(w, h, query = '') {
  if (frame) frame.remove();
  frame = document.createElement('iframe');
  frame.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;z-index:999;background:#fff`;
  frame.src = `/${query}`; document.body.append(frame);
  await until(() => A() && A().ui && A().doc); await ready(A()); await T.wait(250);
}
const rect = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
const seen = e => !!e && e.getClientRects().length > 0 && rect(e).w > 0 && rect(e).h > 0 && getComputedStyle(e).visibility !== 'hidden';
const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.6 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.6;
const say = r => [r.l, r.t, r.r, r.b].map(Math.round).join(' ');

/** The buttons at the end of a row that scrolls stay in view; the others go under them, on a ground of their own. */
function pinned(e, a, b) {
  const end = e.querySelector('.actions'), win = e.ownerDocument.defaultView;
  return !!end && end.contains(a) !== end.contains(b) && e.scrollWidth > e.clientWidth + 1 && win.getComputedStyle(end).position === 'sticky' && !/, 0\)|transparent/.test(win.getComputedStyle(end).backgroundColor);
}
/** Regions that lie over one another, buttons that do, and what sticks out of the window. */
function trouble(w, h, doc) {
  const out = [], R = REGIONS.map(id => [id, doc.getElementById(id)]).filter(([, e]) => seen(e)).map(([id, e]) => [id, rect(e), e]);
  for (const [i, [a, ra]] of R.entries()) {
    if (ra.l < -0.6 || ra.t < -0.6 || ra.r > w + 0.6 || ra.b > h + 0.6) out.push(`${a} is outside the window (${say(ra)})`);
    for (const [b, rb] of R.slice(i + 1)) if (meet(ra, rb)) out.push(`${a} lies over ${b}`);
  }
  for (const [id, ra, e] of R) {
    const scrolls = e.scrollWidth > e.clientWidth + 1;
    const all = [...e.querySelectorAll('button, #hint')].filter(b => seen(b) && !b.parentElement.closest('button')).map(b => [b.id || b.getAttribute('aria-label') || b.textContent.trim().slice(0, 20), rect(b), b]);
    for (const [i, [a, x, ea]] of all.entries()) {
      if (!scrolls && (x.l < ra.l - 1 || x.r > ra.r + 1 || x.t < ra.t - 1 || x.b > ra.b + 1)) out.push(`${a} sticks out of ${id} (${say(x)} in ${say(ra)})`);
      for (const [b, y, eb] of all.slice(i + 1)) if (meet(x, y) && !pinned(e, ea, eb)) out.push(`${a} lies over ${b} in ${id}`);
    }
  }
  const s = doc.scrollingElement; if (s.scrollWidth > w || s.scrollHeight > h) out.push(`the page is ${s.scrollWidth} x ${s.scrollHeight}`);
  return out;
}

await T.fresh('/tests/test-features.pdf', 'Example Apartments electrical rev C.pdf'); await ready(); await app.sheets.full; await T.wait(200);
app.setTool('select'); delete app.prefs.panel; app.savePrefs(); await app.saveNow();

for (const [name, w, h, look, want] of SIZES) {
  await start(w, h, natural(w, h) === look ? '' : `?look=${look}`);
  const a = A(), doc = frame.contentDocument;
  ok(a.look.name === look && doc.documentElement.dataset.look === look && a.look[look] === true && ['pc', 'pad', 'phone'].filter(l => a.look[l]).length === 1 && a.look.tall === h > w, `${name}: the look is "${a.look.name}"${a.look.tall ? ', upright' : ''}`);
  const off = REGIONS.filter(id => {
    if (!(id in want)) return false;
    const e = F(id); if (!want[id]) return seen(e);
    const r = rect(e); return !seen(e) || ![r.l, r.t, r.r, r.b].every((v, i) => near(v, want[id][i]));
  }).map(id => `${id} ${seen(F(id)) ? say(rect(F(id))) : 'is not there'}, not ${want[id] ? want[id].join(' ') : 'to be seen'}`);
  ok(!off.length, `${name}: every region is in its place${off.length ? `: ${off.join('; ')}` : ''}`);
  if (want.row) { const t = rect(F('topbar')), p = rect(F('props')); ok(near(t.t, want.row[0]) && near(p.b, want.row[1]) && near(p.t, want.row[0]) && near(t.l, 0) && near(t.r, p.l) && near(p.r, w), `${name}: the fixed buttons and the properties share one row (${say(t)}, ${say(p)})`); }
  const wrong = Object.entries(PLACES).filter(([id, at]) => {
    const e = F(id), r = at[look];
    if (!r) return seen(e);
    if (id === 'btn-save') return e.closest('[data-slot]').parentElement.closest('header, footer, nav, main, #menus, #tabs, #status, #side')?.id !== r && !F(r).contains(e);
    return !F(r).contains(e) || (id !== 'hint' && !seen(e));
  }).map(([id]) => `${id} (in ${F(id).closest('#menus, #topbar, #props, #side, #tabs, #stage, #rail, #status')?.id}, ${seen(F(id)) ? 'seen' : 'not seen'})`);
  ok(!wrong.length, `${name}: every button stands where it belongs${wrong.length ? `: ${wrong.join(', ')}` : ''}`);
  let bad = trouble(w, h, doc); ok(!bad.length, `${name}: nothing overlaps and nothing sticks out${bad.length ? `: ${bad.slice(0, 6).join('; ')}` : ''}`);
  const tools = [...F('rail').querySelectorAll('.tool')].filter(seen), small = tools.concat([...doc.querySelectorAll('#topbar button, #status button, #side button, #tabs button')].filter(seen)).filter(b => { const r = rect(b), least = look === 'pc' ? 24 : 44; return r.w < least - 0.6 || r.h < least - 0.6; });
  ok(tools.length === (look === 'phone' ? 6 : 24) && !small.length, `${name}: ${tools.length} tools, and every button is big enough${small.length ? `: ${small.map(b => `${b.id || b.getAttribute('aria-label')} ${say(rect(b))}`).join('; ')}` : ''}`);
  // With a tool in the hand, and with something picked, there is more to show.
  a.setTool('cloudplus'); await T.wait(80); bad = trouble(w, h, doc);
  const p = seen(F('props')) && rect(F('props')), s = rect(F('stage'));
  ok(!bad.length && p && (look !== 'phone' || (near(p.h, 52) && near(p.t, s.b))), `${name}: a tool in the hand${look === 'phone' ? ', its options between the drawing and the tools' : ''}${bad.length ? `: ${bad.slice(0, 6).join('; ')}` : ''}`);
  a.setTool('select'); await T.wait(60);
}
frame.remove(); frame = null;

// ---- which look, and when it is worked out again -----------------------------------------------------------
{ const mine = app.look.name, box = $('app'), looks = []; app.on('look', () => looks.push(app.look.name));
  ok(mine === natural(innerWidth, innerHeight), `here the look is "${mine}"`);
  if (mine !== 'phone') {
    box.style.width = '700px'; await painted(); await painted(); ok(app.look.phone && root.dataset.look === 'phone', 'the size that counts is that of the app, not of the window');
    ok($('btn-undo').closest('#topbar') && $('btn-fit').closest('#stage') && !seen($('btn-files')), 'and the buttons have moved with it');
    box.style.width = ''; await painted(); await painted(); ok(app.look.name === mine && looks.join() === `phone,${mine}` && $('btn-fit').closest('#status'), `back again, said once each (${looks.join()})`);
    // The keyboard of an iPad takes half the height away: that is no reason to become a phone while somebody types.
    app.setTool('text'); T.tap(700, 700); await until(() => app.editing); const ta = app.el.editor; ta.focus(); ta.value = 'half a word';
    box.style.height = '420px'; await painted(); await painted();
    ok(app.look.name === mine && !!app.editing && ta.value === 'half a word', `a note open for typing at a height of 420: the look stays "${app.look.name}"`);
    ta.dispatchEvent(new Event('input', { bubbles: true })); app.commitEdit(); await T.wait(300);
    ok(app.look.phone, 'and is worked out again when the field is left'); box.style.height = ''; await painted(); await painted(); ok(app.look.name === mine, 'and when the height is back');
    app.undo(); app.setTool('select'); app.select(null); app.viewer.fit();
  } }
await shot(`${tag}-${root.dataset.theme || 'none'}-resting`);

// ---- the strip, and a panel beside the drawing ---------------------------------------------------------------
const pan = name => [...$('side').querySelectorAll('button')].find(b => b.dataset.panel === name && seen(b));
/** Where a point of the page is on the screen, read off the page itself. */
const paper = () => rect($('layer'));
const zoomIn = () => { const f = app.viewer.fitScale; app.viewer.setView({ scale: f * 4, tx: -f * 4 * 500, ty: -f * 4 * 400 }, { settle: true }); };
const shift = (a, b) => Math.max(Math.abs(a.l - b.l), Math.abs(a.t - b.t), Math.abs(a.r - b.r), Math.abs(a.b - b.b));
const whole = () => { const v = app.viewer, s = rect($('stage')), p = paper(); return near(v.view.scale, v.fitScale, 1e-6) && near(p.l - s.l, s.r - p.r) && near(p.t - s.t, s.b - p.b); };
if (!app.look.phone) {
  const names = [...$('side').querySelectorAll('button')].filter(seen).map(b => b.getAttribute('aria-label'));
  ok(names.join() === `Files,Sheets,Layers,Symbols,Properties,Measurements,${app.defects.ready ? 'Defects,' : ''}Find,${app.replies.ready ? 'Replies,' : ''}${app.overlay.missing ? '' : 'Overlay,'}Settings`, `the strip: ${names.join(', ')}`);
  ok(app.ui.panel === null && !$('app').hasAttribute('data-panel'), 'at first no panel is open');
  zoomIn(); await painted(); const before = paper(), stage = rect($('stage'));
  pan('sheets').click(); await painted(); const during = paper(), now = rect($('stage')), sheet = rect($('sheet'));
  const wide = app.look.pc ? 236 : 300;
  ok(near(now.l - stage.l, wide) && near(sheet.l, stage.l) && near(sheet.w, wide) && near(sheet.r, now.l) && near(sheet.b, rect($('side')).b), `the panel takes ${Math.round(now.l - stage.l)} px beside the strip and the drawing makes room (${say(sheet)})`);
  ok(shift(before, during) < 0.01, `zoomed in, the drawing does not move by a hair when it opens (${shift(before, during).toFixed(3)} px, in the first picture)`);
  ok(pan('sheets').getAttribute('aria-pressed') === 'true' && $('sheet').dataset.dock === 'side' && !app.ui.boxOpen(), 'its button is lit, and there is no veil');
  await T.wait(300); await shot(`${tag}-${root.dataset.theme || 'none'}-panel`);
  pan('sheets').click(); await painted(); ok(shift(before, paper()) < 0.01 && app.ui.panel === null && near(rect($('stage')).l, stage.l), `nor when it closes (${shift(before, paper()).toFixed(3)} px)`);
  app.viewer.fit(); await painted(); const big = app.viewer.view.scale;
  pan('sheets').click(); await painted(); ok(whole() && app.viewer.view.scale <= big, 'with the whole sheet in view it is fitted into the room that is left');
  pan('layers').click(); await until(() => app.ui.panel === 'layers'); await painted();
  ok(!$('layerpanel').hidden && $('sheet').contains($('layerpanel')) && near(rect($('layerpanel')).r, rect($('stage')).l) && whole(), 'Layers stands in the same column, and the sheet is all in view beside it');
  pan('layers').click(); await painted(); ok(whole() && near(app.viewer.view.scale, big, 1e-6) && $('layerpanel').isConnected && $('layerpanel').hidden, 'closed, the sheet has all the room again');

  // Its width, on the PC, by dragging the edge.
  if (app.look.pc) {
    pan('sheets').click(); await painted(); zoomIn(); await painted(); const was = paper(), edge = rect($('sheet')).r, grip = document.elementFromPoint(edge - 1, 400);
    const pull = (type, x) => grip.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 400, pointerId: 5, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    pull('pointerdown', edge); pull('pointermove', edge + 60); await painted(); const mid = rect($('sheet')).w; pull('pointermove', edge + 900); pull('pointerup', edge + 900); await painted();
    ok(near(mid, 296) && near(rect($('sheet')).w, 420) && app.prefs.panelW === 420 && shift(was, paper()) < 0.01, `dragged by its edge it is ${Math.round(mid)}, at most ${Math.round(rect($('sheet')).w)} wide, and the drawing stays`);
    app.prefs.panelW = 236; app.savePrefs(); app.layout.arrange(); await painted(); app.ui.togglePanel('sheets'); app.viewer.fit();
  }

  // ---- working beside a docked panel
  await app.ui.togglePanel('find'); await T.wait(100); const field = $('sheet').querySelector('input'); field.value = 'ROOM'; field.focus(); key('Enter'); await until(() => /match/.test($('sheet').textContent)); field.blur();
  app.setTool('cloud'); key('v'); ok(app.tool === 'select' && app.ui.panel === 'find', 'a panel open and V: the arrow');
  app.setTool('rect'); T.drag(600, 700, 900, 900); await T.wait(60); const id = app.markups.at(-1).id; app.select(id); key('Delete'); ok(!app.getMarkup(id), 'Delete');
  key('z', { ctrlKey: true }); ok(!!app.getMarkup(id), 'Ctrl+Z'); key('z', { ctrlKey: true }); app.select(null);
  const found = () => $('findbar') && !$('findbar').hidden ? $('findbar').textContent : ''; key('F3'); const one = await until(() => found()) && found(); key('F3'); await until(() => found() !== one);
  ok(!!one && app.ui.panel === 'find', `F3 (${one.trim().slice(0, 40)})`); button('Stop finding')?.click();

  // ---- a box over it
  await app.ui.togglePanel('sheets'); await painted(); const spot = rect($('sheet')), tile = $('sheet').querySelector('.page-tile');
  app.ui.exportSheet(); await painted();
  ok(app.ui.boxOpen() && $('sheet').dataset.dock === 'box' && tile.isConnected && seen(tile) && near(rect($('waiting')).l, spot.l) && near(rect($('waiting')).w, spot.w) && near(rect($('stage')).l, spot.r), `a box over the panel: it stays where it was under the veil (${say(rect($('waiting')))})`);
  const card = rect($('sheet').querySelector('.sheet-card')); ok(near(card.l, innerWidth - card.r, 2) && card.t >= 0 && card.b <= innerHeight, `the box is in the middle of the window (${say(card)})`);
  await T.wait(150); await shot(`${tag}-${root.dataset.theme || 'none'}-box`);
  button('Close', $('sheet')).click(); await painted(); ok(!app.ui.boxOpen() && app.ui.panel === 'sheets' && $('sheet').contains(tile) && near(rect($('sheet')).l, spot.l) && near(rect($('sheet')).b, spot.b), 'closed, the panel is back as it was');

  // ---- what a docked panel outlives
  const doc = app.doc.id; await app.openBytes('Second drawing.pdf', new Uint8Array(await (await fetch('/tests/test-2page.pdf')).arrayBuffer())); await ready(); ok(app.ui.panel === 'sheets' && !app.ui.boxOpen(), 'another drawing opened: the panel is still there');
  await app.openStored(doc); await ready(); ok(app.ui.panel === 'sheets', 'and after going back to the first');
  const asked = app.ui.choose('A question', 'Which one?', ['This', 'That']); await T.wait(60); button('That', $('sheet')).click(); ok(await asked === 1 && app.ui.panel === 'sheets' && !app.ui.boxOpen(), 'and after a question has been answered');
  await app.saveNow(); await start(innerWidth, innerHeight); await until(() => A().ui.panel);
  ok(A().ui.panel === 'sheets' && F('sheet').dataset.dock === 'side' && !A().ui.boxOpen(), `after a restart it is open again (${A().ui.panel})`); frame.remove(); frame = null;
  pan('sheets').click(); await app.saveNow(); await start(innerWidth, innerHeight); await T.wait(300); ok(A().ui.panel === null, 'closed by the person it stays closed'); frame.remove(); frame = null;

  // ---- the rest of the strip
  pan('files').click(); await until(() => /Second drawing/.test($('sheet').textContent)); ok(app.ui.panel === 'files' && /rev C\.pdf/.test($('sheet').textContent) && /Second drawing/.test($('sheet').textContent) && button('Open a PDF', $('sheet')), 'Files lists the drawings on this device');
  pan('props').click(); await until(() => app.ui.panel === 'props'); ok(/Properties/.test($('sheet').querySelector('h2').textContent), 'Properties opens too'); pan('props').click();
  button('Settings', $('side')).click(); await until(() => $('set-author')); ok(app.ui.boxOpen() && !!$('set-author'), 'Settings is a box'); app.ui.closeSheet();
}
else {
  // ---- the phone: a row of six, and all of them behind the last ------------------------------------------------
  const dock = () => [...$('rail').querySelectorAll('.tool')].filter(seen).map(b => b.getAttribute('aria-label'));
  ok(dock().join() === 'Select,Cloud+,Callout,Length,Pin,All tools', `the row: ${dock().join(', ')}`);
  ok(!seen($('props')) && !seen($('hint')), 'with Select in hand and nothing picked there are no options and no prompt');
  button('All tools', $('rail')).click(); await T.wait(200); const all = [...$('sheet').querySelectorAll('.tool')], c = rect($('sheet').querySelector('.sheet-card'));
  ok(all.length === 24 && near(c.b, rect($('sheet')).b) && near(c.l, 0) && near(c.r, innerWidth), `All tools comes from below with ${all.length} of them (${say(c)})`); await shot(`${tag}-${root.dataset.theme || 'none'}-all`);
  all.find(b => b.getAttribute('aria-label') === 'Polygon').click(); await T.wait(80);
  ok(app.tool === 'polygon' && $('sheet').hidden && dock().join() === 'Select,Cloud+,Callout,Length,Polygon,All tools' && button('Polygon', $('rail')).getAttribute('aria-pressed') === 'true', `a tap takes the tool, and it stands in the last place while it is in hand (${dock().join(', ')})`);
  const h = rect($('hint')), s = rect($('stage')); ok(seen($('hint')) && near(h.l - s.l, 10) && near(h.t - s.t, 10) && near(h.h, 34) && /corner/.test($('hint').textContent), `the prompt is a plate on the drawing ("${$('hint').textContent}", ${say(h)})`); await shot(`${tag}-${root.dataset.theme || 'none'}-tool`);
  button('Polygon', $('rail')).click(); await T.wait(80); ok(app.tool === 'select' && dock().join() === 'Select,Cloud+,Callout,Length,Pin,All tools', 'pressed again it is put down, and the row is as it was');
  const [p, n, f] = ['btn-prev', 'btn-next', 'btn-fit'].map(id => rect($(id))); ok([p, n, f].every(r => near(r.w, 46) && near(r.h, 46)) && near(p.l - s.l, 10) && near(f.r, s.r - 10) && near(n.l, p.r, 12), 'back and on are a pair at the bottom left, the whole sheet at the right');
  ok(/E101/.test($('btn-pages').textContent) && /rev C\.pdf/.test($('btn-pages').textContent) && /1 of 3/.test($('btn-pages').textContent), `the heading: "${$('btn-pages').innerText.replace(/\s+/g, ' ')}"`);
  $('btn-pages').click(); await until(() => app.ui.panel === 'sheets'); ok(app.ui.boxOpen(), 'a tap on it opens the sheets, as a box'); app.ui.closeSheet();
  $('btn-more').click(); await T.wait(60); const lines = [...$('sheet').querySelectorAll('.choice b')].map(b => b.textContent); ok(lines[0] === 'Files' && lines.includes('Export') && lines.indexOf('Export') <= 2 && lines.includes('Settings'), `the menu begins with ${lines.slice(0, 3).join(', ')}`); app.ui.closeSheet();
  await T.fresh('/tests/test-features.pdf', 'One.pdf'); await ready();
}

// ---- the lock, and the tool in hand --------------------------------------------------------------------------
if (!app.look.phone) {
  const tool = name => [...$('rail').querySelectorAll('.tool')].find(b => b.getAttribute('aria-label') === name);
  tool('Ellipse').click(); await T.wait(50); ok(app.tool === 'ellipse' && tool('Ellipse').getAttribute('aria-pressed') === 'true' && $('props').firstElementChild.classList.contains('prop-title') && /^Ellipse$/.test($('props').firstElementChild.textContent.trim()), 'each tool has a button of its own, and the bar says what is in the hand');
  const lock = button('Keep this tool in the hand', $('props')); lock.click(); await T.wait(50); ok(app.lock === true && button('Keep this tool in the hand', $('props')).getAttribute('aria-pressed') === 'true', 'the lock is beside it'); T.drag(600, 700, 800, 800); ok(app.tool === 'ellipse', 'and keeps the tool'); button('Keep this tool in the hand', $('props')).click();
  tool('Ellipse').click(); ok(app.tool === 'select' && app.lock === false, 'pressed again the tool is put down'); while (app.undoStack.length) app.undo();
}

// ---- the room for the drawing changes in the middle of a stroke ------------------------------------------------
// The strip of a panel, a turned iPad, a keyboard: here the app itself gets a margin of 40 on the left and 30 above.
{ const box = $('app'), push = async () => { box.style.paddingLeft = '40px'; box.style.paddingTop = '30px'; await painted(); }, back = async () => { box.style.paddingLeft = box.style.paddingTop = ''; await painted(); };
  zoomIn(); await painted();
  const at = (x, y) => T.c(x, y), stageDown = (x, y, target) => T.ev('pointerdown', x, y, target || document.elementFromPoint(x, y) || app.el.stage);
  const P = (dx, dy) => { const s = rect($('stage')); const v = app.viewer.view; return [(s.w * dx - v.tx) / v.scale, (s.h * dy - v.ty) / v.scale]; };
  const a = P(0.3, 0.3), b = P(0.6, 0.6), before = paper();
  app.setTool('rect'); stageDown(...at(...a)); const half = at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); T.ev('pointermove', ...half); await push();
  ok(shift({ ...before }, { ...paper() }) < 0.01, `room taken in the middle of a stroke: the drawing stays (${shift(before, paper()).toFixed(3)} px)`);
  T.ev('pointermove', ...at(...b)); T.ev('pointerup', ...at(...b)); await back(); const r = app.markups.at(-1), rc = r && r.rect;
  ok(rc && near(rc.x, a[0], 0.6) && near(rc.y, a[1], 0.6) && near(rc.x + rc.w, b[0], 0.6) && near(rc.y + rc.h, b[1], 0.6), `the box is where it was drawn (${rc && [rc.x, rc.y, rc.x + rc.w, rc.y + rc.h].map(v => v.toFixed(1))} for ${[...a, ...b].map(v => v.toFixed(1))})`);
  // A corner of it.
  app.setTool('select'); app.select(r.id); await T.wait(60); const hs = [...document.querySelectorAll('[data-handle]')], corner = at(rc.x + rc.w, rc.y + rc.h);
  const hd = hs.map(e => [e, rect(e)]).sort((x, y) => Math.hypot((x[1].l + x[1].r) / 2 - corner[0], (x[1].t + x[1].b) / 2 - corner[1]) - Math.hypot((y[1].l + y[1].r) / 2 - corner[0], (y[1].t + y[1].b) / 2 - corner[1]))[0][0];
  const to = P(0.5, 0.7); T.ev('pointerdown', ...corner, hd); T.ev('pointermove', corner[0] - 20, corner[1] + 10); await push(); T.ev('pointermove', ...at(...to)); T.ev('pointerup', ...at(...to)); await back();
  const g = app.getMarkup(r.id).rect; ok(near(g.x, a[0], 0.6) && near(g.y, a[1], 0.6) && near(g.x + g.w, to[0], 1.5) && near(g.y + g.h, to[1], 1.5), `a corner dragged through it ends under the hand (${[g.x + g.w, g.y + g.h].map(v => v.toFixed(1))} for ${to.map(v => v.toFixed(1))})`);
  // The page itself.
  app.select(null); const free = P(0.75, 0.25), p0 = at(...free); stageDown(...p0, app.el.stage); T.ev('pointermove', p0[0] + 20, p0[1]); await push(); T.ev('pointermove', p0[0] - 60, p0[1] + 50); const hand = at(...free); T.ev('pointerup', p0[0] - 60, p0[1] + 50); await back();
  ok(near(hand[0], p0[0] - 60) && near(hand[1], p0[1] + 50), `the page moved by hand stays under the hand (${hand.map(Math.round)} for ${[p0[0] - 60, p0[1] + 50].map(Math.round)})`);
  // A note open for typing.
  zoomIn(); app.setTool('text'); const n = P(0.35, 0.3); T.tap(...n); await until(() => app.editing); await T.wait(80); const ta = app.el.editor; ta.value = 'Move this board'; ta.dispatchEvent(new Event('input', { bubbles: true }));
  const was = rect(ta), pageAt = paper(); await push(); const now = rect(ta); ok(near(now.l - was.l, paper().l - pageAt.l, 0.5) && near(now.t - was.t, paper().t - pageAt.t, 0.5) && !!app.editing && document.activeElement === ta, `a note being typed stays on its place of the page (${(now.l - was.l).toFixed(1)}, ${(now.t - was.t).toFixed(1)})`);
  await back(); app.commitEdit(); const m = app.markups.at(-1); ok(m.text === 'Move this board' && m.box && near(m.box.ax, n[0], 60), 'and is kept where it was put'); }

// ---- the properties come and go on the phone -----------------------------------------------------------------------
if (app.look.phone) {
  app.setTool('select'); app.select(null); app.viewer.fit(); await painted();
  const tall = rect($('stage')).h;
  app.setTool('callout'); ok(rect($('stage')).h < tall && whole(), 'a tool in hand: the sheet has made room for its properties at once');
  await T.wait(200); app.setTool('select'); app.select(app.markups[0].id); await painted(); await T.wait(60);
  ok(rect($('stage')).h < tall && whole(), 'put down and a markup picked in one go: the sheet stands in the middle of the room that is left');
  app.select(null); await painted(); await T.wait(60); ok(rect($('stage')).h === tall && whole(), 'and has all the room again with nothing picked');
}

// ---- the device is turned with work in hand ---------------------------------------------------------------------------
// The app itself is made narrow or low here: 'look' is said as when an iPad is turned.
{ const box = $('app'), size = async (w, h) => { box.style.width = w ? `${w}px` : ''; box.style.height = h ? `${h}px` : ''; await T.wait(200); }, turn = () => (app.look.tall ? size(0, 380) : size(innerHeight - 60)), square = () => size();
  const type = async words => { const e = app.el.editor; e.value = words; e.dispatchEvent(new Event('input', { bubbles: true })); await painted(); };
  app.setTool('select'); app.select(null); app.viewer.fit();
  if (!app.look.phone) {
    await app.ui.togglePanel('find'); await T.wait(100); const f = $('sheet').querySelector('input'); f.value = 'room'; const s = app.viewer.size; app.setTool('text'); T.tap(s.w * 0.3, s.h * 0.3); await until(() => app.editing); await type('Move'); const note = app.editing, tall = app.look.tall;
    await turn(); ok(app.look.tall !== tall && app.editing === note && document.activeElement === app.el.editor && $('sheet').contains(f) && f.value === 'room', `turned with a note open and a word in the panel: both are as they were (${app.look.name}${app.look.tall ? ', upright' : ''})`);
    await type('Move this board'); await square(); ok(app.editing === note && app.el.editor.value === 'Move this board' && f.isConnected && f.value === 'room', 'and turned back'); app.commitEdit(); app.undo(); app.setTool('select'); await app.ui.togglePanel('find');
    // A box over a panel, and the room for the panel goes and comes back.
    await app.ui.togglePanel('sheets'); await T.wait(100); app.ui.alert('A question', 'Something about this drawing.'); await turn(); await square(); const still = app.ui.boxOpen() && /A question/.test($('sheet').textContent); app.ui.closeSheet(); await T.wait(100); ok(still && app.ui.panel === 'sheets' && $('sheet').dataset.dock === 'side', 'a box over a panel, turned and turned back: the box is still there, and the panel after it');
    app.ui.alert('A question', 'Something about this drawing.'); await size(500); const small = app.look.phone && app.ui.boxOpen() && !app.ui.panel; await square(); await T.wait(100); const under = app.ui.boxOpen() && /A question/.test($('sheet').textContent) && app.ui.panel === 'sheets'; if (app.ui.boxOpen()) app.ui.closeSheet(); await T.wait(100);
    ok(small && under && app.ui.panel === 'sheets' && $('sheet').dataset.dock === 'side', `made as narrow as a phone and wide again under a box: the panel comes back under it (${[small, under, app.ui.panel]})`); await app.ui.togglePanel('sheets');
  } else {
    await app.ui.togglePanel('find'); await T.wait(100); const f = $('sheet').querySelector('input'), tall = app.look.tall; f.value = 'room'; await turn(); ok(app.look.phone && app.look.tall !== tall && app.ui.boxOpen() && $('sheet').contains(f) && f.value === 'room', 'turned with a word typed in Find: it is still open, with the word in it'); await square(); app.ui.closeSheet();
    await app.ui.togglePanel('layers'); await until(() => !$('layerpanel').hidden && $('layerpanel').querySelector('.lay-head, button')); await T.wait(200); await turn(); await T.wait(200); const p = rect($('layerpanel')), g = paper(); ok(app.ui.panel === 'layers' && !$('layerpanel').hidden && p.b <= innerHeight + 1, 'Layers stays open'); ok(g.t + g.h <= p.t + 1 || g.l >= p.r - 1, `and the sheet makes room for it anew (${say(p)}, sheet ${say(g)})`); await square(); await T.wait(100); await app.ui.togglePanel('layers');
  }
  app.viewer.fit(); await painted(); }

// ---- a markup picked with the finger on the phone ----------------------------------------------------------------------
if (app.look.phone) {
  app.setTool('select'); app.select(null); app.viewer.fit(); await painted(); await T.wait(60);
  const s = app.viewer.size, m = app.markups[0], r0 = JSON.stringify(m.rect), box = $('app'); let r = m.rect; const [x, y] = T.c(r.x, r.y + r.h / 2), was = paper(), target = document.elementFromPoint(x, y);
  T.finger('pointerdown', x, y, target); await painted(); await T.wait(80); const moved = shift(was, paper()); T.finger('pointermove', x + 1, y, target); await T.wait(30); T.finger('pointerup', x + 1, y, target); await T.wait(80);
  ok(app.picked().length === 1 && moved < 0.01 && shift(was, paper()) < 0.01 && JSON.stringify(app.getMarkup(m.id).rect) === r0, `a tap on a markup picks it: the sheet stays under the finger and the markup on its place (${moved.toFixed(1)} px)`);
  const undo = app.undoStack.length; await hand.tap(x, y); await T.wait(80); ok(app.picked().length === 1 && app.undoStack.length === undo, 'a second tap on the same spot finds it again');
  await hand.tap(4, rect($('stage')).t + 60); await T.wait(80); const free = !app.picked().length; await T.wait(60); ok(free && whole(), 'a tap beside it: nothing picked, and the whole sheet in the room there is');
  // Its measured value has to be read whole, however narrow the phone.
  app.setScale(0.0254 / 72 * 100, false); app.setTool('dim'); T.drag(s.w * 0.2, s.h * 0.5, s.w * 0.7, s.h * 0.5); await T.wait(100); app.ui.closeSheet(); const d = app.markups.at(-1); app.setTool('select'); app.select(d.id);
  for (const w of [390, 360]) { box.style.width = `${w}px`; await T.wait(200); const tip = $('props').querySelector('.tip.strong'), end = $('props').querySelector('.actions'), t = tip && rect(tip); ok(d.type === 'dim' && tip && /\d/.test(tip.textContent) && t.l >= rect($('props')).l && t.r <= rect(end).l + 0.6, `at ${w} the value of a length can be read whole (${tip && tip.textContent}, ${t && say(t)}, buttons from ${Math.round(rect(end).l)})`); }
  app.setTool('count'); T.tap(s.w * 0.2, s.h * 0.2); T.tap(s.w * 0.3, s.h * 0.2); app.setTool('select'); const c = app.markups.at(-1); c.label = 'Double socket outlets'; app.select(c.id);
  for (const w of [390, 360]) { box.style.width = `${w}px`; await T.wait(200); const e = $('props').querySelector('.prop-title'), n = e.querySelector('.n'); ok(c.type === 'count' && e.textContent === 'Double socket outlets: 2' && n && rect(n).r <= rect($('props').querySelector('.actions')).l + 0.6 && rect(e.querySelector('.words')).w > 50, `at ${w} the number of a count as well, however long its name (${e.textContent}, ${n && say(rect(n))})`); }
  box.style.width = ''; await T.wait(150); app.select(null); app.undo();
}

// ---- messages over what floats on the drawing, and small things a finger needs -------------------------------------------
{ app.setTool('polyline'); const s = app.viewer.size; T.tap(s.w * 0.4, s.h * 0.4); T.tap(s.w * 0.6, s.h * 0.5); await T.wait(50); app.ui.toast('Tool stays on until you change it, and this is a long message'); await T.wait(30); const t = rect($('toast')), p = rect($('polybar')); ok(seen($('toast')) && seen($('polybar')) && !meet(t, p), `a message stands clear of Undo point and Done (${say(t)}, ${say(p)})`); app.tools.cancelPending({ discard: true }); app.setTool('select');
  await app.layers.open(); await until(() => $('layerpanel').querySelector('.lay-flip, .lay-one')); $('layerpanel').querySelector('.lay-flip, .lay-one').click(); await T.wait(100); app.layers.close(); await until(() => seen($('layerchip'))); const wide = $('app').style.width; if (!app.look.phone) $('app').style.width = '740px'; await T.wait(200); app.ui.toast('Tool stays on until you change it, and this is a long message'); await T.wait(30); const c = rect($('layerchip')), t2 = rect($('toast')); ok(seen($('layerchip')) && !meet(t2, c), `and of the note about hidden layers (${say(t2)}, ${say(c)})`); $('app').style.width = wide; app.layers.reset(); await T.wait(200);
  await app.ui.pagesSheet(); await until(() => $('sheet').querySelector('.pages-find')); await T.wait(100); const segs = [...$('sheet').querySelectorAll('.seg button')].filter(seen), least = coarse ? 44 : 24, body = $('sheet').querySelector('.sheet-body');
  ok(segs.length && segs.every(b => rect(b).h >= least && rect(b).w >= least), `the halves of a switch are at least ${least} high (${segs.map(b => Math.round(rect(b).h))})`); ok(body.scrollWidth <= body.clientWidth, `and the list of sheets cannot be pushed sideways (${body.scrollWidth} in ${body.clientWidth})`); app.ui.closeSheet(); app.viewer.fit(); }

// ---- the drawing is taken off the device while a panel shows it ----------------------------------------------------
if (!app.look.phone) {
  app.setTool('select'); if (app.ui.panel !== 'sheets') await app.ui.togglePanel('sheets'); await T.wait(300);
  const stood = app.ui.panel, tiles = () => $('sheet').querySelectorAll('.page-tile').length;
  await app.removeStored(app.doc.id); await T.wait(200);
  ok(stood === 'sheets' && !app.doc && app.ui.panel === null && $('sheet').hidden && !$('app').dataset.panel, `with no drawing there is no panel left that shows the old one (${stood}, then ${app.ui.panel})`);
  await T.fresh('/tests/test-features.pdf', 'the next.pdf'); await until(() => app.ui.panel === 'sheets' && tiles() === 3);
  ok(app.ui.panel === 'sheets' && tiles() === 3, `the next drawing brings it back (${app.ui.panel}, ${tiles()} sheets)`);
  await app.ui.togglePanel('sheets');
  // A panel that has to read something first, and a question that comes up meanwhile: the question stays.
  await app.ui.togglePanel('files'); await until(() => $('sheet').querySelector('.doc-del'));
  let asked = false; app.on('doc', () => { if (!asked) setTimeout(() => app.ui.alert('A question', 'Something about this drawing.')); asked = true; });
  await app.openStored(app.doc.id); await T.wait(500);
  ok(asked && app.ui.boxOpen() && /A question/.test($('sheet').textContent) && app.ui.panel === 'files', `a panel filled again does not take a question away (${$('sheet').querySelector('h2') && $('sheet').querySelector('h2').textContent})`);
  if (app.ui.boxOpen()) button('OK', $('sheet')).click(); await T.wait(100);
  ok(!app.ui.boxOpen() && app.ui.panel === 'files' && !!$('sheet').querySelector('.doc-del'), 'and is there again after it');
  await app.ui.togglePanel('files');
}
