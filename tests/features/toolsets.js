// Revu tool sets in the Symbols tray: bringing them in, what a tap does, true sizes, and files that are not as they should be.
//   node tests/drive.mjs tests/features/toolsets.js [--phone] [--dark]
const R = 0.0254 / 72, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const phone = innerWidth < 600, tail = `${phone ? '-phone' : ''}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const sheetText = () => ($('#sheet').hidden ? '' : $('#sheet').textContent);
const until = async (f, ms = 20000) => { for (let i = 0; i < ms / 40; i++) { if (f()) return true; await T.wait(40); } return false; };
const near = (a, b, e = 0.02) => Math.abs(a - b) < e;
const revu = title => app.kit.entries().filter(e => e.revu && (!title || e.group === title));
const idle = () => until(() => $('#busy').hidden && !($('#toast') || {}).busy);
/** Give the app a file the way the picker does. */
function give(body, name) {
  const file = body instanceof File ? body : new File([body], name);
  const dt = new DataTransfer();
  dt.items.add(file);
  $('#file-kit').files = dt.files;
  $('#file-kit').dispatchEvent(new Event('change', { bubbles: true }));
}
/** The same, and wait until it has been dealt with. */
async function bring(body, name) {
  give(body, name);
  await T.wait(30);
  await until(() => $('#busy').hidden);
  await T.wait(120);
}
const fixture = async name => new File([await (await fetch(`/tests/${name}`)).blob()], name);
const tile = name => $$('.sym').find(b => b.title === name);
async function pick(name) {
  await app.kit.open(); await T.wait(60);
  const t = tile(name);
  if (!t) { ok(false, `a tile called ${name}`); return; }
  t.click(); await T.wait(80);
}

// ---- a writer of tool sets, for what the fixtures do not have ---------------------------------------
const latin = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
async function pack(s) {
  const b = new Uint8Array(await new Response(new Blob([typeof s === 'string' ? latin(s) : s]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const H = '0123456789abcdef', out = [];
  for (let i = 0; i < b.length; i += 4096) { let q = ''; for (const v of b.subarray(i, i + 4096)) q += H[v >> 4] + H[v & 15]; out.push(q); }
  return out.join('');
}
async function toolItem({ type = 'Square', mode = 'drawing', raw, id = 'AAAA', resources = [] }) {
  const res = await Promise.all(resources.map(async r => `<Resources><ID>${await pack(r.id)}</ID><Data>${await pack(r.data)}</Data></Resources>`));
  return `<ToolChestItem Version="1">${res.join('')}<Name>${id}</Name><Type>Bluebeam.PDF.Annotations.Annotation${type}</Type><Raw>${await pack(raw)}</Raw><X>0</X><Y>0</Y><Index>0</Index><Mode>${mode}</Mode></ToolChestItem>`;
}
const setOf = async (title, items, more = '') => `<BluebeamRevuToolSet Version="1"><Title>${await pack(title)}</Title>${more}${items.join('')}</BluebeamRevuToolSet>`;
const box = (subj, more = '') => `<</Subtype/Square/Rect[0 0 30 20]/C[0 0 0]/BS<</W 1/S/S/Type/Border>>/Subj(${subj})${more}>>`;

// ---- before a drawing is open -----------------------------------------------------------------------
await until(() => app.kit);
await bring(await fixture('sample2.btx'));
ok(revu('Sample Tools 2').length === 3 && /Left out: 1/.test(sheetText()) && /its picture is not in the file/.test(sheetText()), 'a set can be brought in with no drawing open, and says what was left out');
ok(!$$('#sheet button').some(b => b.textContent === 'Open symbols'), 'and does not offer a tray that cannot open');
app.ui.closeSheet();

await T.fresh('/tests/test-features-b.pdf');
await T.wait(700);
const own = JSON.stringify(app.prefs.tools);

// ---- the first fixture ------------------------------------------------------------------------------
await bring(await fixture('sample.btx'));
await shot(`toolsets-report${tail}`);
ok(/Drawn a little plainer/.test(sheetText()) && /its dashes/.test(sheetText()), 'what is drawn plainer is said');
$$('#sheet button').find(b => b.textContent === 'Open symbols').click();
await until(() => $('.kit .sym')); await T.wait(300);
const heading = $$('.kit h3').find(x => x.textContent.startsWith('Sample Tools ·')).getBoundingClientRect();
ok(heading.top > 0 && heading.bottom < innerHeight, 'the tray opens at the new set');
await shot(`toolsets-tray${tail}`);
const set1 = revu('Sample Tools');
ok(set1.length === 8, `7 tools make 8 tiles, the count brings its symbol (${set1.length})`);
ok(new Set(set1.map(e => `${e.tag} ${e.name}`)).size === set1.length, `no two tiles alike: ${set1.map(e => `${e.tag ? `${e.tag} ` : ''}${e.name}`).join(', ')}`);
ok($$('.ts-tool').length === revu().filter(e => e.use).length && $$('.ts-tool').length === 5, 'tools carry a small mark, symbols do not');
ok(set1.filter(e => !e.use).every(e => app.assets.get(e.asset)) && set1.some(e => app.assets.get(e.asset).kind === 'img'), 'every symbol has its drawing; the one made of a picture is a picture');
app.ui.closeSheet();

// ---- styles -----------------------------------------------------------------------------------------
const nameOf = tool => { const e = set1.find(x => x.use && x.use.tool === tool); return e.name; };
await pick(nameOf('cloud'));
ok(app.tool === 'cloud' && $('.ts-held') && $('.ts-held').textContent === `${nameOf('cloud')} from Sample Tools`, 'picking a cloud switches to Cloud and names the tool in the options bar');
await shot(`toolsets-held${tail}`);
ok(app.propValue('color') === '#ff8000' && app.propValue('width') === 1 && app.propValue('fill') === '#ffff00', 'the options show its look');
T.drag(200, 200, 420, 320); await T.wait(150);
let m = app.markups.at(-1);
ok(m.type === 'cloud' && m.color === '#ff8000' && m.width === 1 && m.k === 1 && m.fill === '#ffff00' && m.fillOpacity === 0.2 && m.bump === 2, `drawn with it: ${m.color}, ${m.width} pt, fill ${m.fill} at ${m.fillOpacity}`);
app.select(null); app.setTool('cloud'); await T.wait(60);
ok(!$('.ts-held') && app.propValue('color') === JSON.parse(own).cloud.color, 'choosing Cloud yourself brings your own settings back');
app.setTool('select');

await pick(nameOf('callout'));
app.setProp('width', 3); app.setProp('color', '#16a34a'); await T.wait(40);
ok(app.propValue('width') === 3 && app.propValue('color') === '#16a34a', 'its options can be changed while it is in hand');
T.drag(500, 420, 620, 340); await T.wait(200);
m = app.markups.at(-1);
if ($('.editor, textarea, [contenteditable]')) { const e = document.activeElement; if (e && 'value' in e) { e.value = 'Move this'; e.dispatchEvent(new Event('input', { bubbles: true })); } }
app.commitEdit && app.editing && app.commitEdit(); await T.wait(60);
ok(m.type === 'callout' && m.textColor === '#000080' && m.fontSize === 12 && m.width === 3 && m.color === '#16a34a' && m.head === 'open' && m.fill === '#ffffff', `callout: ${m.textColor}, ${m.fontSize} pt, ${m.head} arrow, line ${m.width} pt`);
ok(JSON.stringify(app.prefs.tools) === own, 'the user\'s own tool settings are as they were');

await pick(nameOf('cloud'));
$$('.prop.act').find(b => /My settings/.test(b.textContent)).click(); await T.wait(60);
ok(app.tool === 'cloud' && !$('.ts-held') && app.propValue('color') === JSON.parse(own).cloud.color, '"My settings" lets go of it and keeps the tool');

await pick('Sample Outlet');
ok(app.tool === 'count', 'the count tool counts');
T.tap(300, 420); T.tap(330, 430); T.tap(360, 440); await T.wait(100);
m = app.markups.at(-1);
ok(m.type === 'count' && m.pts.length === 3 && m.label === 'Type A' && m.color === '#008000' && m.k === 1, `counts ${m.pts.length} of ${m.label}`);
await shot(`toolsets-count${tail}`);
// Two counts one after the other: the taps go to the one in hand, not to the one before it.
await pick('Sample Count'); T.tap(300, 520); T.tap(330, 520); await T.wait(80);
const counts = () => app.markups.filter(x => x.type === 'count').map(x => `${x.label} ${x.pts.length} ${x.tick || 'tick'}`).join(', ');
ok(counts() === 'Type A 3 tick, Type B 2 square', `another count starts by itself: ${counts()}`);
$$('.prop.act').find(b => /My settings/.test(b.textContent)).click(); await T.wait(60);
T.tap(360, 520); await T.wait(80);
ok(app.markups.at(-1).pts.length === 1 && app.markups.at(-1).color === JSON.parse(own).count.color, 'and "My settings" starts one in your own colour');
app.setTool('select'); app.select(null);

// The options of a tool in hand: a text size that suits the sheet, and how a cloud is drawn, which is put back.
await pick(nameOf('callout')); app.setProp('fontSize', 'auto');
ok(app.propValue('fontSize') === 12 * app.doc.pageInfo.k, `Auto is ${app.propValue('fontSize')} pt on this sheet`);
await pick(nameOf('cloud')); app.setProp('shape', 'poly'); app.setTool('select'); await T.wait(40);
ok(JSON.stringify(app.prefs.tools) === own, 'drawing one cloud by its corners leaves your own Cloud as it was');

// ---- true sizes -----------------------------------------------------------------------------------------
app.setScale(R * 100, true); await T.wait(60);
await pick(nameOf('sketch'));
T.tap(700, 300); await T.wait(120);
m = app.markups.at(-1);
ok(m.type === 'sketch' && m.mm.w === 600 && near(m.rect.w, 0.6 / (R * 100), 1e-6) && m.color === '#0000ff' && m.width === 0.5 && m.fill === '#cce5ff', `a sketch to scale: ${m.mm.w} mm is ${m.rect.w.toFixed(2)} pt at 1:100`);
app.setScale(R * 50, true); await T.wait(60);
await pick(nameOf('sketch')); T.tap(700, 400); await T.wait(120);
m = app.markups.at(-1);
ok(near(m.rect.w, 0.6 / (R * 50), 1e-6), `and ${m.rect.w.toFixed(2)} pt at 1:50`);
app.setTool('select');

await pick('Sample Fan');
T.tap(560, 200); await T.wait(120);
m = app.markups.at(-1);
ok(m.type === 'stamp' && near(m.rect.w, (21 * 0.17639022945) / (R * 50), 0.02), `a symbol from a set with a scale: 3704 mm is ${m.rect.w.toFixed(1)} pt at 1:50`);
await pick('Sample Box');
T.tap(300, 250); await T.wait(120);
m = app.markups.at(-1);
const turned = app.shapesOf(m).parts[0].items.find(it => it.t === 'text');
ok(turned && turned.rot === -90 && near(turned.cx, m.rect.x + m.rect.w / 2, m.rect.w * 0.15) && near(turned.cy, m.rect.y + m.rect.h / 2, m.rect.h * 0.15), `turned letters stay turned, inside their box (${turned && turned.rot})`);
await pick('Sample Pump');
T.tap(420, 460); await T.wait(120);
m = app.markups.at(-1);
ok(m.type === 'stamp' && near(m.rect.w, 29.625) && near(m.rect.h, 43.125) && !m.tint, 'a symbol without a scale goes down at its own size, in its own colours');
app.setTool('select'); app.select(null); await T.wait(300);
await shot(`toolsets-page${tail}`);
ok((await app.buildPdf({})).length > 1000 && (await app.buildPdf({ flatten: true })).length > 1000, 'exports');

// ---- dropped on the window ------------------------------------------------------------------------------
const drop = new DataTransfer(), was = app.kit.entries().length;
drop.items.add(new File([await setOf('Dropped', [await toolItem({ raw: box('Panel') })])], 'dropped.btx'));
window.dispatchEvent(new DragEvent('drop', { dataTransfer: drop, bubbles: true, cancelable: true }));
await until(() => revu('Dropped').length === 1, 5000); await idle(); await T.wait(150);
ok(revu('Dropped').length === 1 && app.kit.entries().length === was + 1, 'a set dropped on the window comes in too');
app.ui.closeSheet();

// ---- the same set again, and another one of the same name ----------------------------------------------------
const before = app.kit.entries().length, ids = revu('Sample Tools').map(e => e.id).join();
await bring(await fixture('sample.btx')); app.ui.closeSheet();
ok(app.kit.entries().length === before && revu('Sample Tools').map(e => e.id).join() === ids, 'the same set again replaces the first');
const other = await setOf('Sample Tools', [await toolItem({ raw: box('Pit'), id: 'ZZZZ' })]);
const going = bring(`<?xml version="1.0"?>${other}`, 'other.btx');
await until(() => /Keep both/.test(sheetText()));
ok(/none of the same tools/.test(sheetText()), 'another set of the same name asks first');
$$('#sheet button').find(b => b.textContent === 'Keep both').click();
await going; await until(() => $('#busy').hidden); await T.wait(200); app.ui.closeSheet();
ok(revu('Sample Tools').length === 8 && revu('Sample Tools 2').length === 3 && revu('Sample Tools 3').length === 1, 'and both can be kept');

give(`<?xml version="1.0"?>${other}`, 'other.btx'); await T.wait(400); await until(() => $('#busy').hidden);
ok(!/Keep both/.test(sheetText()) && revu('Sample Tools 3').length === 1 && !revu('Sample Tools 4').length, 'the one that was kept as well replaces itself, without asking again');
app.ui.closeSheet();
const pasted = async subj => setOf('My Tools', [await toolItem({ raw: box(subj), id: 'CopyItem' })]);
await bring(await pasted('Panel'), 'a.btx'); app.ui.closeSheet();
give(await pasted('Pit'), 'b.btx'); await until(() => /Keep both/.test(sheetText()), 3000);
ok(/Keep both/.test(sheetText()) && revu('My Tools')[0].name === 'Panel', 'two sets of tools that Revu all calls "CopyItem" are not taken for one');
app.ui.closeSheet(); await T.wait(100);
const pic = revu('Sample Tools').find(e => app.assets.get(e.asset).kind === 'img').asset;
await bring(await fixture('sample.btx')); app.ui.closeSheet();
ok(revu('Sample Tools').some(e => e.asset === pic), 'a symbol made of a picture is the same symbol when it comes in again');

// ---- names with markup in them, a profile with several sets ----------------------------------------------------
const nasty = '<img src=x onerror="window.__hit=1"><b>Bold</b>';
const esc = s => s.replace(/([()\\])/g, '\\$1');
await bring(`<Profile><Any><ToolSets>${await setOf(nasty, [await toolItem({ raw: box(esc(nasty)) }), await toolItem({ type: 'Arc', mode: 'properties', raw: box(esc(nasty), '/IT/CircleArc').replace('/Square', '/Circle') })])}</ToolSets></Any>${await setOf('Second', [await toolItem({ raw: box('Panel') }), await toolItem({ raw: box('Panel') })])}</Profile>`, 'mine.bpx');
ok(/2 tool sets/.test(sheetText()) && /no arc tool/.test(sheetText()) && !$('#sheet img') && !$('#sheet li b b'), 'a profile brings in all its sets; markup in names is shown as words');
app.ui.closeSheet();
await app.kit.open(); await T.wait(150);
ok(!$('.sym-name img') && !$('.kit h3 img') && !window.__hit && $$('.sym-name').some(x => x.textContent.includes('<img')), 'in the tray too');
ok(revu('Second').map(e => e.name).join() === 'Panel 1,Panel 2', 'two tools of one name are numbered');

// ---- removing ---------------------------------------------------------------------------------------------------
const confirm = window.confirm; window.confirm = () => true;
$$('.kit-bar button').find(b => b.textContent === 'Edit').click(); await T.wait(80);
$$('.kit h3').find(x => x.textContent.startsWith('Second')).querySelector('button').click(); await T.wait(150);
window.confirm = confirm;
ok(!revu('Second').length && revu('Sample Tools').length === 8, 'a set can be removed like any other');
app.ui.closeSheet();

// ---- files that are not as they should be ----------------------------------------------------------------------------
const whole = await (await fetch('/tests/sample.btx')).text(), count = app.kit.entries().length;
await bring('this is not a tool set', 'words.btx');
ok(/not a Revu tool set/.test(sheetText()), 'something else altogether is refused');
await shot(`toolsets-refused${tail}`);
app.ui.closeSheet();
await bring('', 'empty.btx'); ok(/not a Revu tool set/.test(sheetText()), 'so is an empty file'); app.ui.closeSheet();
await bring('<Profile><a/></Profile>', 'none.bpx'); ok(/no tool sets in that profile/.test(sheetText()), 'a profile without sets says so'); app.ui.closeSheet();
await bring(await setOf('Nothing', []), 'nothing.btx'); ok(/That tool set is empty/.test(sheetText()), 'a set without tools says so'); app.ui.closeSheet();
ok(app.kit.entries().length === count, 'and nothing in the tray changed');
await bring(await setOf('Sample Tools', [`<ToolChestItem><Name>${/<Name>([^<]+)/.exec(whole)[1]}</Name><Type>AnnotationSquare</Type><Raw>78</Raw></ToolChestItem>`]), 'broken.btx');
ok(/still there/.test(sheetText()) && revu('Sample Tools').length === 8, 'a copy in which nothing can be read does not take the place of a good one');
app.ui.closeSheet();
await bring(whole.slice(0, whole.length * 0.6), 'sample.btx');
ok(/part of the way/.test(sheetText()) && revu('Sample Tools').length === 8, 'nor does half a file, and that is said');
await shot(`toolsets-half${tail}`);
app.ui.closeSheet();
await bring(await setOf('Numbers', [await toolItem({ raw: box('Panel'), id: 'a' }), await toolItem({ raw: box('Panel'), id: 'b' }), await toolItem({ raw: box('Panel 1'), id: 'c' })]), 'n.btx'); app.ui.closeSheet();
ok(new Set(revu('Numbers').map(e => e.name)).size === 3, `numbers do not make two of a name: ${revu('Numbers').map(e => e.name).join(', ')}`);
await bring(whole.slice(0, whole.length * 0.6).replace('<Title>', '<Title>Half '), 'half.btx');
ok(/some of its tools may be missing/.test(sheetText()) && revu().some(e => /^Half/.test(e.group)), `a file cut short still gives what is whole: ${revu().filter(e => /^Half/.test(e.group)).length} tiles`);
app.ui.closeSheet();

// ---- a lot of tools, and a lot of megabytes ----------------------------------------------------------------------------
const noise = new Uint8Array(52000), items = [];
for (let i = 0; i < noise.length; i += 65536) crypto.getRandomValues(noise.subarray(i, i + 65536));
for (let i = 0; i < 200; i++) {
  noise[i] ^= 255;
  const pic = new Uint8Array([...latin(`<</Subtype/Image/Width 104/Height 500/ColorSpace/DeviceGray/BitsPerComponent 8/Length ${noise.length}>>\nstream\n`), ...noise, ...latin('\nendstream')]);
  items.push(await toolItem(i % 10 === 3
    ? { id: `P${i}`, type: 'BRXStamp', raw: `<</Subtype/Stamp/Rect[0 0 26 125]/AP<</N/BBObjPtr_F>>/Subj(Plate ${i})>>`, resources: [{ id: 'F', data: '<</Subtype/Form/BBox[0 0 26 125]/Resources<</XObject<</I/BBObjPtr_I>>>>/Length 31>>\nstream\nq 26 0 0 125 0 0 cm /I Do Q   \nendstream' }, { id: 'I', data: pic }] }
    : { id: `P${i}`, mode: i % 2 ? 'drawing' : 'properties', raw: box(`Tool ${i}`), resources: [{ id: 'I', data: pic }] }));
}
const big = await setOf('A great many', items);
const t0 = performance.now();
const adding = bring(big, 'big.btx');
const saw = await until(() => /Adding \d+ of 200/.test($('#busy-text').textContent), 15000);
await adding; await until(() => $('#busy').hidden); await T.wait(200);
const took = Math.round(performance.now() - t0);
ok(big.length > 20e6 && revu('A great many').length === 200 && took < 30000, `${(big.length / 1e6).toFixed(0)} MB with 200 tools: ${revu('A great many').length} tiles in ${took} ms`);
ok(saw, 'and it says how far it is');
await T.wait(300); await shot(`toolsets-many${tail}`);
app.ui.closeSheet();
ok(app.assets.get(revu('A great many')[3].asset).kind === 'img', 'the pictures among them are pictures');
ok(JSON.stringify(app.prefs.tools) === JSON.stringify({ ...JSON.parse(own), stamp: app.prefs.tools.stamp }), 'after all that, the user\'s own settings are untouched');
return { tiles: app.kit.entries().filter(e => e.revu).length, markups: app.markups.length };
