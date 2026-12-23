// Bringing markups to the next revision and checking them one by one. Rev A and rev B have the same file name here,
// which is what people have. In rev B the sheets are in another order and the plan on E101 sits 43 right, 27 lower (view units).
const phone = innerWidth < 720, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `carry${phone ? '-phone' : ''}${dark ? '-dark' : ''}`;
const store = await import('/js/store.js'), assets = await import('/js/assets.js'), { newId } = await import('/js/tools.js');
const NAME = 'E-SET.pdf', $ = s => document.querySelector(s), until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 50) { if (f()) return true; await T.wait(50); } return false; };
const near = (a, b, t = 0.02) => Math.abs(a - b) <= t, press = (root, text) => [...$(root).querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent).trim().startsWith(text) || b.textContent.trim().startsWith(text)).click();
const more = async () => { app.ui.closeSheet(); $('#btn-more').click(); await T.wait(60); const t = [...document.querySelectorAll('#sheet .choice b')].map(b => b.textContent); return t; };
const say = () => ($('#carrybar .carry-say b') || {}).textContent || '';
const choose = (url, name = NAME) => T.choose('carry-file', url, name, 'application/pdf');
const sheetOpen = () => !$('#sheet').hidden && !!$('.carry-rows');
const R = 0.0254 / 72, base = { color: '#e11d2a', opacity: 1, width: 4, k: 2 }, g1 = newId();

await T.fresh('/tests/test-features.pdf', NAME);
await until(() => app.doc && app.doc.pageInfo);
ok((await more()).includes('Bring markups to a new revision'), 'always in the list');
app.setScale(R * 100, false);                                   // by hand on E101
await assets.put({ id: 'aTESTSYMBOL', kind: 'vec', w: 20, h: 20, items: [{ t: 'path', d: [['M', 0, 0], ['L', 20, 20], ['M', 20, 0], ['L', 0, 20]], stroke: '#000000', w: 1 }] });
const M = [
  { ...base, id: newId(), page: 0, type: 'cloud', rect: { x: 100, y: 780, w: 170, h: 100 } },                         // round UNIT 101-1
  { ...base, id: newId(), page: 0, type: 'callout', head: 'closed', border: true, text: 'Move this light', textColor: '#e11d2a', fontSize: 24, tip: { x: 420, y: 700 }, box: { ax: 520, ay: 600, align: 'l' } },
  { ...base, id: newId(), page: 0, type: 'rect', group: g1, rect: { x: 700, y: 760, w: 60, h: 60 } },
  { ...base, id: newId(), page: 0, type: 'ellipse', group: g1, rect: { x: 790, y: 760, w: 60, h: 60 } },
  { ...base, id: newId(), page: 0, type: 'dim', fontSize: 20, mpp: R * 100, p1: { x: 300, y: 900 }, p2: { x: 580, y: 900 } },
  { ...base, id: newId(), page: 0, type: 'count', size: 1, label: 'Downlights', pts: [[222, 614], [506, 614], [790, 614]] },
  { ...base, id: newId(), page: 0, type: 'stamp', sym: 'aTESTSYMBOL', name: 'Test symbol', rect: { x: 1000, y: 850, w: 20, h: 20 }, nw: 20, nh: 20, rot: 0, tint: '#e11d2a' },
  { ...base, id: newId(), page: 0, type: 'pin', n: 4, size: 1, note: 'Check this', p: { x: 1700, y: 400 } },
  { ...base, id: newId(), page: 0, type: 'rect', rect: { x: 1965, y: 1595, w: 170, h: 26 } },                          // REVISION A, in the title block
  { ...base, id: newId(), page: 1, type: 'arrow', head: 'closed', p1: { x: 300, y: 500 }, p2: { x: 420, y: 700 } },
  { ...base, id: newId(), page: 2, type: 'rect', rect: { x: 800, y: 300, w: 90, h: 70 } },                             // the turned sheet
];
const ext = { ...base, id: newId(), page: 0, type: 'ext', pic: null, rect: { x: 900, y: 300, w: 80, h: 40 } };
app.pushUndo(); app.markups.push(...JSON.parse(JSON.stringify(M)), ext); app.changed(); app.saveNow(); await T.wait(150);
const oldId = app.doc.id;

// ---- which sheet goes where
ok((await more()).includes('Bring markups to a new revision'), 'offered in the More list');
await shot(`${tag}-more`);
app.ui.closeSheet();
await choose('/tests/test-features.pdf');
ok(await until(() => $('#sheet h2') && /That is the drawing/.test($('#sheet h2').textContent)), 'choosing the open drawing itself is refused');
app.ui.closeSheet();
await choose('/tests/test-features-b.pdf');
ok(await until(sheetOpen), 'the list of sheets opens');
const rows = [...document.querySelectorAll('.carry-row')];
ok(rows.length === 3 && rows.map(r => r.querySelector('select').value).join() === '2,1,3', `matched by name: ${rows.map(r => r.querySelector('.carry-old b').textContent.slice(0, 4) + '>' + r.querySelector('select').value).join(' ')}`);
ok(rows.every(r => r.querySelector('.carry-guess').hidden), 'none of them is a guess');
ok(/1 stamp or picture made in Revu/.test($('.sheet-body').textContent), 'says what cannot come along');
await shot(`${tag}-sheets`);
press('.sheet-body', 'Cancel'); await T.wait(50);
ok(app.doc.id === oldId && app.markups.length === 12, 'cancel changes nothing');
await choose('/tests/test-features-b.pdf'); await until(sheetOpen);
press('.sheet-body', 'Bring over 11 markups');
ok(await until(() => app.carry.active && /of 11/.test(say())), `brought over, and the check begins: "${say()}"`);
await T.wait(500);

// ---- where they landed
const doc = app.doc, ids = Object.keys(doc.carried.ids);
ok(doc.id !== oldId && doc.name === NAME && doc.pageCount === 4, 'the new revision is a drawing of its own under its own name');
ok(ids.length === 11 && doc.carried.from === NAME && ids.every(id => doc.carried.ids[id] === 'todo'), 'eleven to check');
ok(app.markups.every(m => !M.some(o => o.id === m.id)), 'with ids of their own');
const of = (type, page) => app.markups.filter(m => m.type === type && m.page === page);
const cloud = of('cloud', 2)[0], call = of('callout', 2)[0], pair = app.markups.filter(m => m.group), dim = of('dim', 2)[0], count = of('count', 2)[0], pin = of('pin', 2)[0];
ok(near(cloud.rect.x, 143) && near(cloud.rect.y, 807), `the cloud moved with the plan (${cloud.rect.x}, ${cloud.rect.y})`);
ok(near(call.tip.x, 463) && near(call.box.ay, 627) && near(count.pts[2][0], 833) && near(dim.p1.x, 343) && near(pin.p.x, 1743) && near(pin.p.y, 427), 'so did the callout, the count, the length and the pin');
ok(pair.length === 2 && pair[0].group === pair[1].group && pair[0].group !== g1 && near(pair[1].rect.x - pair[0].rect.x, 90), 'the group is still one group');
const inTitle = of('rect', 2).find(m => m.rect.y > 1500);
ok(inTitle && near(inTitle.rect.x, 1965) && near(inTitle.rect.y, 1595), 'the one in the title block stayed');
ok(near(of('arrow', 1)[0].p2.x, 420) && near(of('rect', 3)[0].rect.x, 800) && near(of('rect', 3)[0].rect.y, 300), 'E102 and the turned E201 did not move');
ok(near(dim.mpp, R * 100, 1e-9) && near(app.scaleOf(2), R * 100, 1e-9), 'the scale set by hand came along');
ok(pin.n === 4 && doc.carried.skipped === 1, 'the pin kept its number, the Revu picture was counted');
await app.saveNow(); await T.wait(200);
const before = await store.getDoc(oldId);
ok(before && before.markups.length === 12 && before.name === NAME, 'the old drawing is still there with its markups');
ok(app.undoStack.length === 1, 'one undo step');
app.undo(); await T.wait(120);
ok(app.markups.length === 0 && !app.carry.active, 'undo takes them all off again and puts the bar away');
app.redo(); await T.wait(120);
ok(app.markups.length === 11 && (await more()).includes('Go on checking (11 left)'), 'redo brings them back');
press('.sheet-body', 'Go on checking'); await until(() => app.carry.active && app.picked().length); await T.wait(400);

// ---- looking at each one
const onScreen = m => { const b = app.shapesOf(m).bbox, v = app.viewer.view, st = app.el.stage.getBoundingClientRect(), bar = $('#carrybar').getBoundingClientRect(); const x = b.x * v.scale + v.tx, y = b.y * v.scale + v.ty; return x >= 0 && y >= 0 && x + b.w * v.scale <= st.width && y + b.h * v.scale <= bar.top - st.top + 1; };
ok(say() === '1 of 11 from the old revision' && app.doc.pageIndex === 1 && app.selected().type === 'arrow' && onScreen(app.selected()), `starts on the first sheet that has any, in view: "${say()}"`);
await shot(`${tag}-check`);
press('#carrybar', 'Next'); await until(() => app.doc.pageIndex === 2 && app.picked().length); await T.wait(300);
ok(/^2 of 11/.test(say()) && app.picked().every(onScreen), `next: "${say()}"`);
press('#carrybar', 'Previous'); await until(() => app.doc.pageIndex === 1 && app.picked().length); await T.wait(200);
ok(/^1 of 11/.test(say()), 'and back');
press('#carrybar', 'Keep'); await until(() => /^2 of/.test(say())); await T.wait(200);
ok(doc.carried.ids[ids[0]] === 'kept' && /10 left/.test($('#carrybar').textContent), 'Keep marks it and goes on');

// Tapping another one makes it the one in hand; dragging it is just moving it.
const pos = id => ids.indexOf(id) + 1, tapped = async id => { app.select(id); app.el.stage.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); await T.wait(100); };
await app.reveal(dim); await T.wait(300);
app.select(null); T.tap(420, 927); await T.wait(100);
ok(app.sel === dim.id && say().startsWith(`${pos(dim.id)} of 11`), `tapping a markup makes it the one in hand: "${say()}"`);
T.drag(420, 927, 420, 967); await T.wait(150);
ok(near(app.getMarkup(dim.id).p1.y, 967, 8) && app.carry.active && say().startsWith(`${pos(dim.id)} of 11`), 'it can be moved on the spot');
await tapped(pin.id);
press('#carrybar', 'Delete'); await T.wait(250);
ok(!app.getMarkup(pin.id) && !say().startsWith(`${pos(pin.id)} `) && app.carry.active, `Delete takes it off and goes on: "${say()}"`);
app.undo(); await T.wait(300);
ok(app.getMarkup(pin.id) && say().startsWith(`${pos(pin.id)} of 11`), 'undo brings it back, and us back to it');
press('#carrybar', 'Delete'); await T.wait(250);

// A group is one stop.
await tapped(pair[0].id);
ok(/^\d+ to \d+ of 11/.test(say()), `a group is looked at as one: "${say()}"`);
await shot(`${tag}-group`);

// ---- the old revision underneath
ok(!!$('.carry-under'), 'the old revision can be laid under');
await tapped(cloud.id);
press('#carrybar', 'Old revision'); await until(() => $('.carry-under').getAttribute('aria-pressed') === 'true'); await T.wait(900);
/** How much of the picture is grey (in both), blue (only new) and red (only old), in a part of the page in view units. */
const inks = async r => {
  const c = $('#base'), f = c.width / app.viewer.size.w, d = c.getContext('2d').getImageData(r.x * f, r.y * f, r.w * f, r.h * f).data, n = { both: 0, blue: 0, red: 0 };
  for (let i = 0; i < d.length; i += 4) { if (d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245) continue; if (d[i + 2] - d[i] > 40) n.blue++; else if (d[i] - d[i + 2] > 40) n.red++; else n.both++; }
  return n;
};
let ink = await inks({ x: 130, y: 400, w: 1300, h: 800 });
ok(ink.both > 6 * (ink.blue + ink.red), `the old plan lies right on the new one (${JSON.stringify(ink)})`);
await shot(`${tag}-under`);
await tapped(inTitle.id); await T.wait(900);
ink = await inks({ x: 1960, y: 1400, w: 380, h: 240 });
ok(ink.both > 6 * (ink.blue + ink.red), `for the one in the title block, the title blocks line up instead (${JSON.stringify(ink)})`);
app.compare.start(); await T.wait(100);
ok($('.carry-under').getAttribute('aria-pressed') === 'false', 'ordinary comparing switches ours off');

// ---- put away, and gone on with
press('#carrybar', 'Stop checking'); await T.wait(150);
const n = app.carry.left;
ok(!app.carry.active && $('#carrybar').hidden && (await more()).includes(`Go on checking (${n} left)`), `closing keeps the state (${n} left)`);
press('.sheet-body', 'Go on checking'); await until(() => app.carry.active && say()); await T.wait(300);
app.saveNow(); await T.wait(300);
const where = say();

// A fresh start of the whole app on the same storage, closed in the middle of checking.
const frame = document.createElement('iframe');
frame.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:999`;
frame.src = '/'; document.body.append(frame);
const A = () => frame.contentWindow.redline;
await until(() => A() && A().doc && A().carry.active && A().picked().length);
ok(A().doc && A().doc.id === doc.id && A().carry.left === n, `after a restart it goes on where it was (${A().carry.left} left)`);
ok(frame.contentDocument.querySelector('#carrybar .carry-say b').textContent === where, `at the same one: "${where}"`);
frame.contentDocument.querySelector('.carry-under').click();
ok(await until(() => frame.contentDocument.querySelector('.carry-under[aria-pressed="true"]')), 'and the old revision can still be laid under');
frame.remove();

// ---- the end
press('#carrybar', 'Keep'); await T.wait(300);
for (let i = 0; i < 12 && app.carry.left; i++) { press('#carrybar', 'Keep'); await T.wait(350); }
ok(/All 11 checked/.test(say()) && /10 kept, 1 deleted/.test($('#carrybar').textContent), `at the end: "${$('.carry-say').innerText.replace(/\n/g, ' / ')}"`);
await shot(`${tag}-done`);
press('#carrybar', 'Look again'); await T.wait(400);
ok(/^1 of 11/.test(say()) && /All are checked/.test($('#carrybar').textContent), 'they can be looked at again');
press('#carrybar', 'Stop checking'); await T.wait(100);
ok(!app.carry.active && !(await more()).some(t => /Go on checking/.test(t)), 'then it is over');
app.ui.closeSheet();

// ---- the same again: the new revision is on this device already
await app.openStored(oldId);
await choose('/tests/test-features-b.pdf');
ok(await until(() => $('#sheet h2') && /brought over before/.test($('#sheet h2').textContent)), 'a second time it says they are there already');
press('.sheet-body', 'Open the new'); await until(() => app.doc.id === doc.id && $('#busy').hidden);
ok(app.doc.id === doc.id && app.markups.length === 10, 'and opens it');

// ---- the old drawing removed: symbols live on, no old sheet to lay under
await app.removeStored(oldId); await T.wait(300);
ok(assets.get('aTESTSYMBOL') && !!(await store.getAsset('aTESTSYMBOL')), 'the symbol is kept for the new drawing');
await app.carry.review(); await T.wait(300);
ok(app.carry.active && !$('.carry-under'), 'without the old drawing there is no switch for it');
app.carry.stop();
const bytes = await app.buildPdf({});
ok(bytes.length > 10000, `exports (${bytes.length} bytes)`);

// ---- no bookmarks or page labels: the numbers on the sheets; another file name; one sheet gone
const { PDFDocument, PDFName, degrees } = app.PDFLib;
const cut = async (url, edit) => { const p = await PDFDocument.load(await (await fetch(url)).arrayBuffer()); for (const k of ['Outlines', 'PageLabels']) p.catalog.delete(PDFName.of(k)); if (edit) edit(p); return URL.createObjectURL(new Blob([await p.save()], { type: 'application/pdf' })); };
const bareA = await cut('/tests/test-features.pdf'), bareB = await cut('/tests/test-features-b.pdf', p => { p.removePage(3); p.getPage(2).setRotation(degrees(90)); });
await T.fresh(bareA, 'REV-A.pdf');
// A box made in another program, as revu.js keeps those: part of the file here, an ordinary markup once brought over.
const { canon } = await import('/js/revu.js'), box = { ...base, id: 'THEIRBOX', page: 0, type: 'rect', rect: { x: 1100, y: 640, w: 100, h: 60 } };
app.markups.push(box); app.doc.revu = { THEIRBOX: { ref: '999R', page: 0, pure: canon(box) } };
ok(app.revu.isGhost(box), 'rev A has a box from another program in it');
app.markups.push(...JSON.parse(JSON.stringify(M)), { id: newId(), page: 0, type: 'legend', k: 2, at: { x: 1300, y: 900 }, size: 20, title: 'Legend', scope: 'page', show: { counts: true, colours: true }, rows: [], paper: { w: 2384, h: 1684 }, color: '#16181d', opacity: 1 });
app.changed(); app.saveNow(); await T.wait(100);
ok(app.markups.find(m => m.type === 'legend').rows.length === 2, 'and a legend with two lines');
await choose(bareB, 'REV-B.pdf');
ok(await until(sheetOpen), 'a set without bookmarks');
const r2 = [...document.querySelectorAll('.carry-row')];
ok(r2.map(r => r.querySelector('select').value).join() === '2,1,-1', `matched by the numbers printed on the sheets: ${r2.map(r => r.querySelector('select').value)}`);
ok(!r2[2].querySelector('.carry-guess').hidden && r2[0].querySelector('.carry-guess').hidden, 'the sheet that is gone is pointed out');
await shot(`${tag}-guess`);
r2[2].querySelector('select').value = '0'; r2[2].querySelector('select').dispatchEvent(new Event('change')); r2[2].querySelector('select').value = '-1'; r2[2].querySelector('select').dispatchEvent(new Event('change'));
press('.sheet-body', 'Bring over 12');
await until(() => app.carry.active && app.picked().length); await T.wait(400);
ok(/from REV-A$/.test(say()), `named after the old file: "${say()}"`);
const c2 = app.markups.find(m => m.type === 'cloud');
ok(near(c2.rect.w, 100) && near(c2.rect.x, 1684 - 807 - 100, 0.1) && near(c2.rect.y, 143, 0.1), `a sheet that came turned: the markups turned with it (${c2.rect.x.toFixed(1)}, ${c2.rect.y.toFixed(1)})`);
const mid = m => { const b = app.shapesOf(m).textBox; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }, w1 = mid(M[1]), w2 = mid(app.markups.find(m => m.type === 'callout'));
ok(near(w2.x, 1684 - w1.y - 27, 0.1) && near(w2.y, w1.x + 43, 0.1), `and words have their middle where it was on the plan (${w2.x.toFixed(1)}, ${w2.y.toFixed(1)})`);
const lg = app.markups.find(m => m.type === 'legend');
ok(lg && lg.page === 2 && lg.rows.length === 2 && lg.rows.every(r => r.n > 0 || r.count > 0) && near(lg.at.x, 1684 - 927, 0.1), `the legend came along and counts its new page (${lg && JSON.stringify(lg.rows.map(r => r.label))})`);
const their = app.markups.find(m => m.color && m.type === 'rect' && near(Math.min(m.rect.w, m.rect.h), Math.min(box.rect.w, box.rect.h), 0.1) && m.page === 2 && m.rect.y > 1100);
ok(their && !app.revu.isGhost(their) && !(app.doc.revu || {})[their.id], 'the box from the other program is an ordinary markup now');
app.carry.stop();

// ---- a different drawing altogether: nothing lines up, and it says so
await T.fresh('/tests/test-a1.pdf', 'PLAN.pdf').catch(() => {});
app.markups.push({ ...base, id: newId(), page: 0, type: 'rect', rect: { x: 400, y: 400, w: 90, h: 60 } }); app.changed(); app.saveNow(); await T.wait(100);
await choose('/tests/test-features-b.pdf', 'OTHER.pdf'); await until(sheetOpen);
ok(!$('.carry-guess').hidden, 'a match by place is marked as a guess');
press('.sheet-body', 'Bring over 1 markup'); await until(() => app.carry.active && app.picked().length); await T.wait(300);
ok(!!$('.carry-say .warn'), `says it could not tell: "${$('.carry-say').innerText.replace(/\n/g, ' / ')}"`);
await shot(`${tag}-lost`);

// ---- a damaged file changes nothing
const here = app.doc.id;
const quiet = console.error; console.error = () => {};
await choose(URL.createObjectURL(new Blob(['not a pdf'])), 'BAD.pdf');
ok(await until(() => $('#sheet h2') && /did not work/.test($('#sheet h2').textContent)) && app.doc.id === here, 'a damaged file is turned away');
console.error = quiet;
app.ui.closeSheet();
