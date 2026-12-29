// What somebody meets who uses the app for the first time: one scale for a sheet with several, Undo after a wrong one,
// messages that say what happened, and buttons that do what they say.
//   node tests/drive.mjs tests/features/first-use.js [--phone] [--dark]
const R = 0.0254 / 72, $ = id => document.getElementById(id);
const phone = innerWidth < 720, tag = `first-use${phone ? '-phone' : ''}${matchMedia('(prefers-color-scheme: dark)').matches ? '-dark' : ''}`;
const until = async (test, ms = 8000) => { for (let t = 0; t < ms; t += 50) { if (test()) return true; await T.wait(50); } return false; };
const sheet = () => ($('sheet').hidden ? '' : $('sheet').innerText.replace(/\s+/g, ' '));
const toast = () => ($('toast').hidden ? '' : $('toast').textContent);
const hint = () => ($('hint').hidden ? '' : $('hint').textContent);
// With nothing to say the line shows the first step of the tool in hand; on a phone Select has none.
const { PROMPT } = await import('/js/tooldefs.js'), resting = () => hint() === (innerWidth < 720 ? '' : PROMPT.select[matchMedia('(pointer: coarse)').matches ? 'tap' : 'click']);
const button = (label, root = document) => [...root.querySelectorAll('button')].find(b => b.getClientRects().length && [b.textContent.trim(), b.getAttribute('aria-label')].includes(label));
const press = async (label, root) => { const b = button(label, root); if (!b) return ok(false, `there is a button "${label}"; the sheet says: ${sheet()}`); b.click(); await T.wait(80); };
const more = async line => { $('btn-more').click(); await T.wait(80); const b = [...$('sheet').querySelectorAll('.choice')].find(x => x.querySelector('b').textContent === line); if (b) b.click(); else app.ui.closeSheet(); await T.wait(80); return !!b; };
const open = async (file, name) => { app.ui.closeSheet(); await T.fresh(`/tests/${file}`, name); await until(() => app.doc && app.doc.pageInfo && !app.el.layer.classList.contains('loading')); await T.wait(400); };
/** Draw a length by hand, and say how long it reads. */
const measure = async (x1, y1, x2, y2) => { app.setTool('dim'); await T.wait(500); T.drag(x1, y1, x2, y2); await T.wait(80); return app.markups.at(-1); };
const metres = m => { const d = app.getMarkup(m.id); return (Math.hypot(d.p2.x - d.p1.x, d.p2.y - d.p1.y) * d.mpp).toFixed(2); };

// ---- one scale for a sheet with several ------------------------------------------------------------
// E101 has a plan at 1:100 and a detail at 1:20.
await open('test-features.pdf');
const onPlan = await measure(200, 500, 500, 500), inDetail = await measure(1580, 700, 1700, 700);
const both = () => `${metres(onPlan)} and ${metres(inDetail)}`;
ok(both() === '10.58 and 0.85', `a length on the plan and one in the detail (${both()} m)`);
app.select(inDetail.id); await press('Calibrate');
$('cal-len').value = '0.9'; await press('Set for this page');
ok(/1:100 and 1:20/.test(sheet()) && /already drawn/.test(sheet()), `calibrating in the detail asks before it changes the plan: "${sheet()}"`);
ok(both() === '10.58 and 0.85', `and nothing has changed yet (${both()} m)`);
await shot(`${tag}-one-scale`);
if (sheet()) await press('Keep the drawing\'s scales');
ok(!sheet() && both() === '10.58 and 0.85' && !app.doc.scale.pages[0], 'no: both lengths stay as they were');
app.ui.scaleSheet(); await until(() => /1:100 @ A1/.test(sheet())); await press('1:100'); await press('Use on this page');
ok(/1:100 and 1:20/.test(sheet()) && both() === '10.58 and 0.85', 'a scale picked from the list asks as well');
if (sheet()) { await press('Close', $('sheet')); ok(both() === '10.58 and 0.85' && !app.doc.scale.pages[0], 'closing the question changes nothing'); }
app.select(inDetail.id); await press('Calibrate'); $('cal-len').value = '0.9'; await press('Set for this page');
if (sheet()) await press($('sheet').querySelectorAll('.row button')[1].textContent);
ok(metres(inDetail) === '0.90' && metres(onPlan) === '2.25', `yes: the whole sheet goes by it (${both()} m)`);

// ---- undo after a scale ----------------------------------------------------------------------------
app.undo(); await T.wait(80);
ok(both() === '10.58 and 0.85' && !app.doc.scale.pages[0], `undo gives back the lengths and the page's scale (${both()} m, ${app.scales.label(0)})`);
const next = await measure(200, 700, 500, 700);
ok(metres(next) === '10.58', `so the next length on the plan is right too (${metres(next)} m)`);
app.undo(); app.redo(); app.undo(); app.redo(); await T.wait(50);
ok(app.scales.label(0) === '1:100 and 1:20', 'undo and redo of a length leave the scale alone');
// With nothing measured yet, a scale is a step as well.
await app.goPage(1); await T.wait(400); app.ui.scaleSheet(); await until(() => /1:50/.test(sheet())); await press('1:200'); await press('Use on this page');
ok(!app.ui.boxOpen() && app.scales.label(1) === '1:200', 'a sheet with one scale is not asked about'); app.ui.closeSheet();
app.undo(); ok(app.scales.label(1) === '1:50', 'a scale set on a sheet with nothing on it can be undone');
app.redo(); ok(app.scales.label(1) === '1:200', 'and redone');

// ---- outside the views -----------------------------------------------------------------------------
await open('test-features.pdf', 'outside.pdf');
const inside = await measure(1580, 700, 1700, 700); app.ui.toast(''); await T.wait(30);
ok(inside && !/Outside/.test(toast()), 'a length in a view: nothing to say');
const below = await measure(1560, 800, 1700, 800);
ok(metres(below) === '4.94' && /^Outside the views on this sheet: measured at 1:100/.test(toast()), `just below the detail it says which scale it took: "${toast()}"`);
app.setTool('sketch'); app.ui.toast(''); const n = app.markups.length;
T.tap(1200, 1350); await T.wait(150);
ok(app.markups.length === n && !sheet() && /outside the scaled views/.test(toast()), `To scale outside the views says so and does not ask for a scale: "${toast()}" ${sheet().slice(0, 60)}`);
app.ui.closeSheet(); app.setTool('sketch'); T.tap(800, 900); await T.wait(150);
ok(app.markups.at(-1).type === 'sketch' && Math.abs(app.markups.at(-1).mpp - 100 * R) < 1e-9, 'inside one it is placed');
await T.choose('file-kit', '/tests/sample2.btx', 'Sample 2.btx'); await until(() => /Left out/.test(sheet())); app.ui.closeSheet();
await app.kit.open(); await T.wait(150); [...document.querySelectorAll('.sym')].find(b => b.title === 'Sample Fan').click(); await T.wait(80);
app.ui.toast(''); T.tap(1200, 1350); await T.wait(150);
ok(/outside the scaled views/.test(toast()) && !/Set the drawing scale/.test(toast()), `a symbol of a true size as well: "${toast()}"`);
await open('test-features-b.pdf'); app.setTool('sketch'); await T.wait(100); T.tap(800, 900); await T.wait(150);
ok(/Drawing scale|Set the scale/.test(sheet()), 'a sheet with no scale at all still asks for one');
app.ui.closeSheet(); app.setTool('select');

// ---- the tap that opens a sheet does not press it --------------------------------------------------
// On a touch screen the browser sends the click after the finger has gone, to whatever is there by then.
const touch = async (x, y) => {
  const at = () => document.elementFromPoint(x, y), send = (type, to) => to.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0 }));
  send('pointerdown', at()); send('pointerup', app.el.stage); await T.wait(60); send('click', at()); await T.wait(120);
};
await open('test-features.pdf', 'touch.pdf');
let gone = 0; const really = window.open; window.open = () => { gone++; return null; };
await touch(...T.c(640, 1634));
ok(/Open this web page\?/.test(sheet()) && /example\.com/.test(sheet()) && !gone, `a web link: the question stays up: "${sheet().slice(0, 40)}"`);
if (sheet()) { const b = button('Open', $('sheet')).getBoundingClientRect(); await touch(b.left + b.width / 2, b.top + b.height / 2); }
ok(gone === 1 && !sheet(), 'and its button works');
window.open = really;
app.setTool('pin'); await touch(...T.c(1200, 60));
ok(/Pin 1/.test(sheet()) && app.markups.length === 1, 'a new pin: its sheet stays open');
await touch(4, Math.min(innerHeight / 2, $('sheet').querySelector('.sheet-card').getBoundingClientRect().top - 30));
ok(!sheet(), 'a tap beside it puts it away');
app.pins.open(app.markups[0]); await T.wait(50); button('Close', $('sheet')).click();
ok(!sheet(), 'a key or a mouse presses its buttons as always');

// ---- links -----------------------------------------------------------------------------------------
await more('Show links on this page'); await T.wait(300);
const note = [$('hint'), $('toast')].find(e => !e.hidden && /6 links/.test(e.textContent)), over = note && note.getBoundingClientRect();
const under = over ? [...document.querySelectorAll('#links .lnk')].filter(l => { const r = l.getBoundingClientRect(); return r.left < over.right && r.right > over.left && r.top < over.bottom && r.bottom > over.top; }).length : -1;
ok(under === 0 && note === $('hint'), `the links are lit and the message is not on top of them (${under} covered by "${note ? note.textContent : 'nothing'}")`);
ok(await until(() => resting() && !$('links').classList.contains('show'), 6500), `it goes when the lights go (then: "${hint()}")`);

// ---- counting --------------------------------------------------------------------------------------
app.setTool('count'); await T.wait(100);
ok(!/null|undefined/.test($('props').textContent) && !button('New count'), `Count, before the first tick: "${$('props').textContent.slice(0, 60)}"`);
T.tap(400, 600); await T.wait(80); ok(!!button('New count') && /Counted: 1/.test($('props').textContent), 'after it, New count is offered');
app.setTool('select');

// ---- tapping out a run -----------------------------------------------------------------------------
if (!phone) { $('app').style.width = '390px'; app.viewer.resized(); await T.wait(300); }       // as wide as a phone
app.setTool('path'); await T.wait(300); app.ui.closeSheet(); T.tap(300, 900); T.tap(700, 900); await T.wait(100);
const bar = $('polybar').getBoundingClientRect(), done = button('Done', $('polybar')).getBoundingClientRect(), undo = button('Undo point', $('polybar')).getBoundingClientRect();
ok(done.right <= bar.right && undo.left >= bar.left && bar.left >= 0 && bar.right <= 390, `both buttons are inside their bar (Done ends at ${Math.round(done.right)}, the bar at ${Math.round(bar.right)})`);
await shot(`${tag}-run`);
await press('Done', $('polybar'));

// ---- the name in the top bar -----------------------------------------------------------------------
// It stands in the tab of the drawing now. What happens when there are more tabs than room is for tabs.js.
const name = $('doc-name');
$('app').style.width = phone ? '700px' : ''; await T.wait(100);
ok(name.textContent === 'touch.pdf' && name.scrollWidth <= name.clientWidth, `with room the file name is there, all of it (${name.clientWidth} px)`);
// The sheet is named too, clear of what stands beside it: on a phone the menu and Undo, in the narrowest of the others Files.
const apart = (...ids) => { const r = ids.map(id => $(id).getBoundingClientRect()); return r.every((a, i) => a.width > 0 && a.height > 0 && r.every((b, j) => i === j || a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5)); };
$('app').style.width = '390px'; await T.wait(100);
ok(app.look.phone && apart('btn-more', 'btn-pages', 'btn-undo') && /E101/.test($('page-label').textContent), 'on a phone the sheet is named between the menu and Undo');
$('app').style.width = '740px'; await T.wait(100);
ok(!app.look.phone && apart('btn-files', 'btn-pages', 'btn-undo', 'btn-next') && /E101/.test($('page-label').textContent), `and with a little more room clear of Files (${app.look.name})`);
$('app').style.width = ''; app.viewer.resized(); await T.wait(300);

// ---- a new revision --------------------------------------------------------------------------------
await open('test-features.pdf', 'set A.pdf');
ok(await more('Bring markups to a new revision') && /no markups on this drawing yet/.test(sheet() + toast()), `with nothing marked up it is in the list and says why there is nothing to do: "${sheet() || toast()}"`);
app.ui.closeSheet();
for (const x of [300, 500, 700]) { app.setTool('rect'); T.drag(x, 850, x + 100, 930); await T.wait(60); }
await T.choose('carry-file', '/tests/test-features-b.pdf', 'set B.pdf', 'application/pdf'); await until(() => /Bring over 3/.test(sheet())); await press('Bring over 3 markups');
await until(() => app.carry.active && app.markups.length === 3); await T.wait(500);
const keep = async () => { document.querySelector('#carrybar .carry-keep').click(); await T.wait(300); };
await keep(); await keep(); app.ui.toast('');
$('btn-undo').click(); await T.wait(200);
ok(!app.markups.length && /all 3 markups/.test(toast()) && /Redo/.test(toast()), `Undo while checking says what it took away and how to get it back: "${toast()}"`);
$('btn-redo').click(); await T.wait(200);
ok(app.markups.length === 3 && app.carry.left === 1, 'Redo does, and what was kept stays kept');

// ---- the words of a markup made in Revu ------------------------------------------------------------
await open('revu-like.pdf'); await until(() => app.markups.length > 40); await T.wait(600);
const { layoutText } = await import('/js/shapes.js'), id = 'CLOUDPLUSTEXTXXX', theirs = app.getMarkup(id), was = JSON.stringify(theirs), words = layoutText(theirs, app.font);
/** How much ink of the page itself there is where the note's words are. */
const ink = () => {
  const cv = $('base'), s = cv.width / app.doc.pageInfo.w, d = cv.getContext('2d').getImageData(Math.floor(words.x * s), Math.floor(words.y * s), Math.ceil(words.w * s), Math.ceil(words.h * s)).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 700) sum++;
  return sum;
};
const full = ink();
app.undoStack.length = 0; app.select(id); await press('Edit', $('props')); await until(() => ink() < full / 4, 3000);          // not the Edit of the menus
ok(full > 40 && ink() < full / 4, `while a Revu note is being edited its old words are not under the new ones (${full} dark dots before, ${ink()} now)`);
$('editor').value = 'Move it 500 mm clear'; $('editor').dispatchEvent(new Event('input')); await T.wait(100);
await shot(`${tag}-revu-words`);
$('editor').value = theirs.text = JSON.parse(was).text; app.commitEdit(); await until(() => ink() === full, 3000);
ok(ink() === full && JSON.stringify(app.getMarkup(id)) === was && app.revu.isGhost(app.getMarkup(id)) && !app.undoStack.length, 'left as it was: Revu\'s own is back on the page, and there is nothing to undo');
app.startEdit(app.getMarkup(id)); $('editor').value = 'Move it 500 mm clear'; $('editor').dispatchEvent(new Event('input')); app.commitEdit(); await T.wait(600);
ok(app.getMarkup(id).text === 'Move it 500 mm clear' && ink() < full / 4 && app.undoStack.length === 1, 'changed: only the new words');
app.undo(); await until(() => ink() === full, 3000); ok(ink() === full, 'and undo brings the old ones back');

// ---- the report ------------------------------------------------------------------------------------
let file = null; app.ui.deliver = async (bytes, called, mime, says) => { file = { bytes, called, says }; };
const build = async kind => { file = null; app.report.open(); await T.wait(80); await press(kind, $('sheet')); await until(() => file); return file; };
const { unzip } = await import('/js/office.js');
const word = async () => new TextDecoder().decode(unzip(new Uint8Array((await build('Word report')).bytes)).get('word/document.xml')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const pdf = async () => { const d = await app.loadPdfjs(new Uint8Array((await build('PDF report')).bytes)), t = (await (await d.getPage(1)).getTextContent()).items.map(i => i.str).join(' ').replace(/\s+/g, ' '); app.closePdf(d); return t; };
// One of the 46 was answered in Revu: since 0.8 it stands among the comments and answers, whoever made it, and only the rest is left out.
const talked = t => /45 markups that came with the PDF are not in this report\. Excel lists them\./.test(t) && /1 comment with replies/.test(t) && /Comments and replies/.test(t);
{ const t = await word(); ok(app.markups.filter(m => app.replies.count(m)).length === 1 && talked(t), `the Word report says that Revu's markups are not in it, but for the one with a reply (${(t.match(/\d+ markups? that came[^.]*/) || [''])[0]})`); }
ok(talked(await pdf()), 'so does the PDF report');
ok(!/not in this report/.test((await build('Excel')).says), 'Excel has them and says nothing');

// ---- which version this is -------------------------------------------------------------------------
app.ui.closeSheet(); await app.ui.settingsSheet(); await T.wait(80);
const v = (/Redline (\d+)\.(\d+)\.(\d+)/.exec(sheet()) || []).slice(1).map(Number);
ok(v.join('.') === app.version && v[0] * 100 + v[1] >= 6, `Settings says which version this is, and it is not the last one's number: ${v.join('.')}`);
