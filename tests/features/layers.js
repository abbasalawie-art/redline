// Layers on and off:  node tests/drive.mjs tests/features/layers.js [--phone] [--dark]
const phone = innerWidth < 721, tag = `${phone ? 'phone' : 'ipad'}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const $ = s => document.querySelector(s), panel = $('#layerpanel'), chip = $('#layerchip');
const until = async (fn, ms = 6000) => { for (const t = performance.now(); performance.now() - t < ms;) { if (await fn()) return true; await T.wait(40); } return false; };
/** How many pixels of a picture are grey (walls, grid, and the soft edges of black), blue (lights), red (power) or purple (the note layer). */
const ink = c => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = { grey: 0, blue: 0, red: 0, purple: 0 };
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    if (Math.abs(r - g) < 8 && Math.abs(g - b) < 8) { if (r > 70 && r < 200) n.grey++; }
    else if (g - r > 20 && b - g > 30) n.blue++;               // not the link text, which has no green in it
    else if (r - g > 60 && Math.abs(g - b) < 40) n.red++;
    else if (r - g > 30 && Math.abs(r - b) < 25) n.purple++;
  }
  return n;
};
const cut = (page = 0) => app.viewer.renderRegion(page, { x: 60, y: 60, w: 1500, h: 1200 }, 1, { background: '#ffffff' }).then(ink);
const screen = () => ink(app.el.base);
const names = () => [...panel.querySelectorAll('.lay-one .lay-name > span')].map(e => e.textContent);
const line = text => [...panel.querySelectorAll('.lay-line')].find(e => (e.querySelector('.lay-name > :first-child, b') || {}).textContent === text);
const button = text => [...panel.querySelectorAll('button')].find(b => b.textContent === text && !b.hidden);
const flip = text => { const l = line(text); (l.matches('button') ? l : l.querySelector('.lay-flip')).click(); };
const isOn = text => { const l = line(text); return (l.matches('button') ? l : l.querySelector('.lay-flip')).getAttribute('aria-checked') === 'true'; };
const type = q => { const i = panel.querySelector('input'); i.value = q; i.dispatchEvent(new Event('input')); };
const covers = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.width && q.width && p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom; };

// ---- the made-up sheets -------------------------------------------------------
await T.fresh('/tests/test-features.pdf');
await until(() => screen().grey > 100);
// On screen small text has coloured edges, so there it is a matter of much less or much more than at first.
const id = app.doc.id, plain = await cut(), noWalls = s => s.grey < first.grey * 0.5;
let first = screen();
const gone = (s, ...kinds) => kinds.every(k => s[k] < first[k] * 0.55);
ok(plain.grey > 5000 && plain.blue > 50 && plain.red > 50 && !plain.purple, `as drawn: walls, lights and power, no note layer ${JSON.stringify(plain)}`);
ok(Object.keys(app.layers.renderOptions(app.doc.pdf)).length === 0 && !app.layers.active && app.layers.count === 0, 'nothing changed: pdf.js is left alone');
ok(chip.hidden && panel.hidden, 'no reminder and no panel to start with');

$('#btn-more').click(); await T.wait(80);
const more = [...document.querySelectorAll('#sheet .choice')].find(b => b.querySelector('b').textContent === 'Layers');
ok(!!more, 'it is in the More list');
more.click();
ok(await until(() => !panel.hidden && names().length > 0), 'opens');
ok(!$('#sheet .choice') && !app.ui.boxOpen(), 'the More list has gone');
ok(names().join() === '0,E-LIGHTING,E-NOTES,E-POWER' && !!line('XREF-GROUND') && !!line('XREF-GRID'), `own layers, then the two backgrounds (${names()})`);
ok(line('XREF-GROUND').querySelector('small').textContent === '2 layers' && !isOn('E-NOTES') && isOn('E-POWER'), 'counts and switches are right');
ok(app.viewer.view.scale * app.viewer.size.w <= app.el.stage.clientWidth, 'the whole page is in view');
const page = app.el.layer.getBoundingClientRect(), pr = panel.getBoundingClientRect();
ok(phone ? page.bottom <= pr.top + 1 : page.left >= pr.right - 1, 'and beside the panel, not under it');
await T.wait(300); await shot(`layers-${tag}`);
// In the room beside the panel the page is drawn smaller, with fewer pixels of every colour: that is what it is held against from here on.
if (!phone) { const wide = app.el.base.width; app.viewer.refresh(); await until(() => app.el.base.width !== wide); first = screen(); ok(first.red > 5 && first.blue > 5 && first.grey > 500, `drawn again beside the panel ${JSON.stringify(first)}`); }

button('Hide the background').click();
ok(await until(() => noWalls(screen())), 'hiding the background takes the walls off the screen');
let n = await cut();
ok(n.grey < plain.grey * 0.1 && n.blue === plain.blue && n.red === plain.red, `and off pictures cut from the page, services stay ${JSON.stringify(n)}`);
ok(app.layers.count === 3 && !!button('Show the background') && !isOn('XREF-GROUND'), '3 layers hidden, the button now shows them again');
ok(JSON.stringify(app.doc.layers) === JSON.stringify({ 'XREF-GROUND$0$A-ROOM-NAMES': false, 'XREF-GROUND$0$A-WALL': false, 'XREF-GRID|S-GRID': false }), 'kept by name, only what differs');
line('XREF-GROUND').querySelector('.lay-open').click(); await T.wait(250);
ok(names().includes('A-WALL') && names().includes('A-ROOM-NAMES'), 'a background opens to show its layers');
await shot(`layers-${tag}-hidden`);
panel.querySelector('[aria-label="Close"]').click(); await T.wait(300);
ok(!chip.hidden && chip.textContent === '3 layers hidden', `the reminder says "${chip.textContent}"`);
ok(Math.abs(app.viewer.view.scale - app.viewer.fitScale) < 1e-6, 'the page fits the screen again');
ok(!covers(chip, $('#btn-fit')), 'clear of the fit button');
await shot(`layers-${tag}-chip`);
app.ui.polyBar(true); await T.wait(80);
ok(!covers(chip, $('#polybar')), 'clear of the Done bar');
app.ui.polyBar(false); await T.wait(80);
ok(chip.style.bottom === '12px', 'and back down after it');

// Other pages, thumbnails, a restart.
ok((await cut(1)).grey < 1000, 'page 2 is without its background too');
app.ui.pagesSheet();
ok(await until(() => document.querySelectorAll('#sheet canvas').length === 3 && [...document.querySelectorAll('#sheet canvas')].every(c => c.width > 50)), 'thumbnails drawn');
await T.wait(300);
const withBg = async i => { const c = document.createElement('canvas'), p = await app.doc.pdf.getPage(i + 1), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(260 / v1.width, 200 / v1.height) }); c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise; return c; };
const dark = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) k += d[i + 3] ? 255 - d[i] : 0; return k; };
ok(dark(document.querySelectorAll('#sheet canvas')[1]) < dark(await withBg(1)) * 0.95, 'thumbnails are without the background');
app.ui.closeSheet();
await app.openStored(id);
ok(await until(() => screen().blue > 5) && noWalls(screen()) && app.layers.count === 3 && !chip.hidden, 'still hidden after opening the drawing again');

// The exported file.
const out = await app.loadPdfjs(await app.buildPdf({})), oc = await out.getOptionalContentConfig(), was = await app.doc.pdf.getOptionalContentConfig();
const list = c => [...c].map(([, g]) => `${g.name}:${g.visible}`).join();
ok(list(oc) === list(was) && [...oc].length === 7, 'the exported PDF has all its layers, set the way they were');
app.closePdf(out);

// One layer at a time, and the way back.
chip.click(); await until(() => names().length > 0);
ok(!panel.hidden && chip.hidden, 'the reminder opens the panel');
button('Show the background').click();
ok(!app.doc.layers && !app.layers.active, 'shown again: nothing differs any more');
flip('E-POWER'); flip('E-NOTES');
ok(await until(() => { const s = screen(); return gone(s, 'red') && s.purple > first.purple * 2; }) && !(await cut()).red, 'power off, and a layer the drawing keeps off is shown');
ok(app.layers.count === 1, 'only the one hidden here is counted');
flip('E-POWER');
ok(JSON.stringify(app.doc.layers) === '{"E-NOTES":true}' && panel.querySelector('.lay-status').textContent === '1 extra layer shown', 'an extra layer is told of as well');
button('All on').click(); ok(button('All on').disabled && JSON.stringify(app.doc.layers) === '{"E-NOTES":true}', 'all on');
button('Only the background').click();
ok(await until(() => { const s = screen(); return s.grey > first.grey * 0.6 && gone(s, 'red', 'blue'); }), 'only the background: no services');
ok(button('Only the background').getAttribute('aria-pressed') === 'true', 'and the button says so');
button('Only the background').click(); ok(!app.layers.active, 'pressing it again brings the services back');
button('Hide the background').click();
button('Back to how it was').click();
ok(!app.doc.layers && button('Back to how it was').disabled, 'back to how it was');
// (A page nobody is looking at gets no focus events of its own: hand them over.)
const input = panel.querySelector('input');
input.focus(); input.dispatchEvent(new Event('focus')); await T.wait(60);
ok(!phone || (panel.offsetHeight === app.el.stage.offsetHeight && !panel.querySelector('.lay-top').offsetHeight), 'on a phone the search gets the whole height');
type('wall'); await T.wait(60);
ok(names().join() === 'A-WALL' && !line('E-POWER'), 'the search looks in the backgrounds too');
type('a-'); await T.wait(60); await shot(`layers-${tag}-find`);
button('Hide').click(); input.blur(); input.dispatchEvent(new Event('blur'));
ok(JSON.stringify(Object.keys(app.doc.layers).sort()) === JSON.stringify(['XREF-GROUND$0$A-ROOM-NAMES', 'XREF-GROUND$0$A-WALL']), 'everything found goes at once');
button('Show').click(); ok(!app.doc.layers, 'and comes back at once');
await T.wait(350); ok(phone ? panel.offsetHeight < app.el.stage.offsetHeight : panel.getBoundingClientRect().bottom <= $('#sheet').getBoundingClientRect().bottom, 'and gives it back');      // beside the drawing it has a column of its own, and the search takes nothing
type('zzz'); await T.wait(60); ok(/No layer/.test(panel.querySelector('.lay-note').textContent), 'says when nothing is found');
type('');

// Quick changes, and changes while a picture is being drawn.
let renders = 0;
const proto = Object.getPrototypeOf(await app.doc.pdf.getPage(1)), real = proto.render;
proto.render = function (o) { renders++; return real.call(this, o); };
await T.wait(300); renders = 0;
for (let i = 0; i < 21; i++) { flip('E-LIGHTING'); await T.wait(15); }
await T.wait(900);
const quick = renders, look = () => { const c = app.el.base; let v = 0; for (const x of c.getContext('2d').getImageData(0, 0, c.width, c.height).data) v = (v * 31 + x) | 0; return v; }, seen = look();
app.viewer.refresh(); await T.wait(600);
ok(screen().blue < first.blue && !(await cut()).blue && seen === look(), 'after 21 quick taps the picture is right');
ok(quick <= 5, `without piling up (${quick} drawings)`);
proto.render = real;
app.layers.reset();
flip('E-NOTES'); await T.wait(600);
let begun = null;
const started = new Promise(res => { begun = res; });
proto.render = function (o) { const t = real.call(this, o); begun(); return t; };
const early = cut(); await started; proto.render = real;
flip('E-POWER'); flip('E-LIGHTING'); const late = cut();
const [e, l] = [await early, await late];
ok(e.red === plain.red && e.blue === plain.blue && e.purple, 'a picture being drawn keeps the layers it started with');
ok(!l.red && !l.blue && l.purple && l.grey > plain.grey * 0.9, 'the next one has the new ones');
const many = await Promise.all([0, 1, 2, 0, 1, 2].map(i => cut(i)));
ok(many.every(x => !x.red && !x.blue && x.grey), 'several pages at once share the settings');
app.layers.reset();

// Comparing with the next revision.
if (!panel.hidden) panel.querySelector('[aria-label="Close"]').click();
await app.goPage(1); await T.wait(400);
await app.compare.begin(new File([await (await fetch('/tests/test-features-b.pdf')).blob()], 'next.pdf'));
await until(() => !$('#comparebar').hidden); await T.wait(600);
const before = dark(app.el.base);
chip.hidden || ok(false, 'no reminder expected');
app.layers.open(); await until(() => names().length > 0);
ok(phone || !covers(panel, $('#comparebar')), 'the panel is clear of the comparing bar');
button('Hide the background').click(); await T.wait(1200);
ok(dark(app.el.base) < before * 0.9, 'comparing: the background is gone from both drawings');
app.layers.close(); await T.wait(300);
ok(!covers(chip, $('#comparebar')) && !covers(chip, $('#btn-fit')), 'the reminder is clear of the comparing bar');
await shot(`layers-${tag}-compare`);
app.compare.stop(); app.layers.reset(); await T.wait(300);
ok(chip.hidden, 'no reminder once everything is back');

// ---- a merged set: 1500 names, 4000 layers, 3 sheets --------------------------------
const { PDFDocument, PDFName, PDFString, PDFHexString, PDFOperator, rgb } = app.PDFLib;
async function made(perPage) {
  const pdf = await PDFDocument.create(), ctx = pdf.context, all = [];
  for (const layerNames of perPage) {
    const p = pdf.addPage([842, 595]), props = {};
    p.node.normalize();
    layerNames.forEach((name, i) => {
      const ref = ctx.register(ctx.obj(name === null ? { Type: 'OCG' } : { Type: 'OCG', Name: PDFHexString.fromText(String(name)) }));
      all.push(ref); props[`L${i}`] = ref;
    });
    p.node.Resources().set(PDFName.of('Properties'), ctx.obj(props));
    layerNames.forEach((_, i) => {
      p.pushOperators(PDFOperator.of('BDC', [PDFName.of('OC'), PDFName.of(`L${i}`)]));
      p.drawRectangle({ x: 10 + (i % 80) * 10, y: 10 + Math.floor(i / 80) * 10, width: 6, height: 6, color: rgb(0.35, 0.35, 0.35) });
      p.pushOperators(PDFOperator.of('EMC'));
    });
  }
  pdf.catalog.set(PDFName.of('OCProperties'), ctx.obj({ OCGs: all, D: { Order: all, ON: [], OFF: [all[0]] } }));
  return pdf.save();
}
const own = Array.from({ length: 600 }, (_, i) => `E-LAYER-${i}`), x = k => Array.from({ length: 300 }, (_, i) => `XREF-LEVEL-${k}$0$A-PART-${i}`);
await app.openBytes('merged set.pdf', await made([[...own, ...x(1)], [...own.slice(0, 300), ...x(2)], [...own, ...x(3), ...Array.from({ length: 700 }, (_, i) => `E-LAYER-${i % 600}`)]]));
await until(() => screen().grey > 500);
let t0 = performance.now(); app.layers.open(); await until(() => line('This drawing'));
log(`merged set opens in ${Math.round(performance.now() - t0)} ms`);
ok(!names().length && !!line('XREF-LEVEL-1'), 'a long list starts closed, so the backgrounds are in reach');
line('This drawing').querySelector('.lay-open').click();

ok(panel.querySelector('.lay-status').textContent === '900 layers on this page', `only this page: ${panel.querySelector('.lay-status').textContent}`);
ok(panel.querySelectorAll('.lay-line').length < 60, `few lines built (${panel.querySelectorAll('.lay-line').length})`);
ok(!isOn('E-LAYER-0') && isOn('E-LAYER-1'), 'a layer off on this sheet and on elsewhere: this sheet counts');
button('Whole drawing').click(); await T.wait(60);
ok(panel.querySelector('.lay-status').textContent === '1,500 layers', `the whole set: ${panel.querySelector('.lay-status').textContent}, same names once`);
for (const k of [1, 2, 3]) { type(''); panel.querySelector('.lay-body').scrollTop = 1e6; await T.wait(80); line(`XREF-LEVEL-${k}`).querySelector('.lay-open').click(); await T.wait(60); }
const box = panel.querySelector('.lay-body');
let worst = 0;
for (let y = 0; y < box.scrollHeight; y += 900) { t0 = performance.now(); box.scrollTop = y; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); worst = Math.max(worst, performance.now() - t0); }
ok(panel.querySelectorAll('.lay-line').length < 60 && names().at(-1) === 'A-PART-299', `scrolls to the last of ${box.scrollHeight} px, slowest step ${Math.round(worst)} ms`);
const mid = box.scrollHeight / 2; box.scrollTop = mid; await T.wait(80);
const order = [...panel.querySelectorAll('.lay-line')].map(q => parseInt(q.style.top, 10));
ok(order.every((v, i) => !i || v > order[i - 1]), 'lines stay in order, for the Tab key');
await shot(`layers-${tag}-many`);
t0 = performance.now(); type('part-29'); const tf = performance.now() - t0;
ok(names().length >= 10 && names().every(t => t.startsWith('A-PART-29')), `filters in ${Math.round(tf)} ms`);
t0 = performance.now(); button('Hide').click(); log(`hiding what was found: ${Math.round(performance.now() - t0)} ms`);
ok(app.layers.count === 33, `33 hidden (${app.layers.count})`);
type(''); t0 = performance.now(); button('Hide the background').click(); log(`hiding 900 background layers: ${Math.round(performance.now() - t0)} ms`);
ok(app.layers.count === 900, '900 hidden');
app.layers.close();
ok(chip.textContent === '900 layers hidden', chip.textContent);
app.layers.reset();
// Off on sheet 1 only, on elsewhere: switching it twice leaves no trace.
app.layers.open(); await until(() => names().length > 0);
flip('E-LAYER-0'); ok(app.doc.layers['E-LAYER-0'] === true, 'shown on this sheet'); flip('E-LAYER-0'); ok(!app.doc.layers, 'and back');
await app.goPage(1); await until(() => /600/.test(panel.querySelector('.lay-status').textContent));
ok(panel.querySelector('.lay-status').textContent === '600 layers on this page' && !!line('This drawing'), 'the list follows the page');
app.layers.close();

// ---- strange names, and none at all ----------------------------------------------------
const evil = '<img src=x onerror="window.__bad=1">';
await app.openBytes('strange.pdf', await made([['constructor', '__proto__', null, evil, '|', 'A|B|C', 'X'.repeat(5000), 7, '']]));
await until(() => screen().grey > 100);
app.layers.open(); ok(await until(() => names().length > 3), 'opens with strange names');
ok(names().includes(evil) && !window.__bad && !panel.querySelector('img'), 'names are only ever text');
ok(names().includes('Layer without a name') && isOn('__proto__') && !isOn('constructor'), 'unnamed and awkward names are listed');
flip('__proto__'); flip('constructor'); await T.wait(300);
ok(!isOn('__proto__') && isOn('constructor') && app.layers.count === 1, 'and can be switched');
const sid = app.doc.id;
await app.openStored(sid); await T.wait(200);
ok(app.layers.count === 1, 'and are remembered');

// Layers named by a rule about several of them, and on a drawing placed inside the page.
await app.openBytes('rules.pdf', await (async () => {
  const pdf = await PDFDocument.create(), ctx = pdf.context, p = pdf.addPage([400, 300]);
  p.node.normalize();
  const [a, b, c, d] = ['A', 'B', 'INSIDE', 'NOT USED'].map(t => ctx.register(ctx.obj({ Type: 'OCG', Name: PDFString.of(t) })));
  const rule = ctx.register(ctx.obj({ Type: 'OCMD', OCGs: [a, b], P: 'AnyOn' }));
  const form = ctx.register(ctx.stream('0 .3 .85 rg 200 50 80 80 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 400, 300], OC: c }));
  p.node.Resources().set(PDFName.of('Properties'), ctx.obj({ R: rule }));
  p.node.Resources().set(PDFName.of('XObject'), ctx.obj({ F: form }));
  p.node.addContentStream(ctx.register(ctx.stream('/OC /R BDC .85 .1 .1 rg 50 50 80 80 re f EMC /F Do')));
  pdf.catalog.set(PDFName.of('OCProperties'), ctx.obj({ OCGs: [a, b, c, d], D: {} }));
  return pdf.save();
})());
await until(() => screen().red > 100);
app.layers.open(); await until(() => names().length > 0);
ok(names().join() === 'A,B,INSIDE', `the page's layers are found inside rules and placed drawings (${names()})`);
flip('A'); await T.wait(300); ok(screen().red > 100, 'any of the two is enough for the rule');
flip('B'); flip('INSIDE'); ok(await until(() => { const s = screen(); return !s.red && !s.blue; }), 'both off, and the placed drawing off');

await app.openBytes('none.pdf', await (async () => { const p = await PDFDocument.create(); p.addPage([400, 300]).drawText('No layers here'); return p.save(); })());
await T.wait(200);
// Beside the drawing it is one of the panels, and those stay when another drawing is opened: it says there what is the matter.
ok(chip.hidden && (phone ? panel.hidden : !names().length && /came without layers/.test($('#sheet').innerText)), 'another drawing: panel and reminder are gone');
$('#btn-more').click(); await T.wait(80);
const none = [...document.querySelectorAll('#sheet .choice')].find(b => b.querySelector('b').textContent === 'Layers');
ok(/without layers/.test(none.textContent), 'the More list says there are none');
none.click(); await T.wait(100);
ok(panel.hidden === phone && /No layers in this PDF/.test($('#sheet').textContent), 'and tapping it says how to get them');
await shot(`layers-${tag}-none`);
app.ui.closeSheet();
await app.removeStored(app.doc.id); await T.wait(50);
ok(panel.hidden && chip.hidden && !Object.keys(app.layers.renderOptions(null)).length, 'fine with no drawing open');
ok(!window.__errs.length, `no errors on the way ${window.__errs}`);
