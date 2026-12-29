// Two sheets side by side, and hands that are not careful: a palm on the glass while the Pencil writes on the other side, the other side pressed while Save
// reads its file, a message that is answered when the other drawing is in hand. Every drawing in here is invented.
//   node tests/drive.mjs tests/features/split-break.js [--size 1680x950 | --ipad] [--dark]
const L = app.PDFLib, $ = s => document.querySelector(s), { wait } = T;
if (app.look.phone) { await app.split.beside({ page: 0 }); ok(!app.split.on, 'the phone has one sheet'); return; }
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await wait(20); } return false; };
const calm = async () => { await until(() => $('#busy').hidden && !app.opening() && app.views.every(v => v.viewer.page && !v.viewer.turning && !v.viewer.working && !v.el.layer.classList.contains('loading'))); await wait(60); };
const told = [], toast0 = app.ui.toast; app.ui.toast = (t, act) => { told.push(t); return toast0(t, act); };
const made = async (word, n, size) => { const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); for (let i = 0; i < n; i++) d.addPage(size).drawText(`${word} ${i + 1}`, { x: 60, y: size[1] - 90, size: 40, font: f }); return d.save(); };
const mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const send = (by, id, type, x, y) => (type === 'pointerdown' ? document.elementFromPoint(x, y) : by === 'pen' ? app.el.stage : grabbed.get(id) || document.elementFromPoint(x, y)).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: by, isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, pressure: 0.5, clientX: x, clientY: y }));
const grabbed = new Map(), palm = (type, x, y) => { if (type === 'pointerdown') grabbed.set(51, document.elementFromPoint(x, y)); send('touch', 51, type, x, y); if (type === 'pointerup') grabbed.delete(51); };          // a finger stays with what it was put on
/** A stroke of the Pencil. `during(i)`: what the rest of the hand does meanwhile. */
const stroke = async (x, y, during = () => {}) => { send('pen', 7, 'pointerdown', x, y); for (let i = 1; i <= 10; i++) { send('pen', 7, 'pointermove', x + i * 7, y + i * 4); during(i); await wait(8); } send('pen', 7, 'pointerup', x + 70, y + 40); await wait(60); };
const places = () => JSON.stringify(app.views.map(v => { const { tx, ty, scale } = v.viewer.view; return [tx, ty, scale].map(n => Math.round(n * 100) / 100); }));
const whole = m => !!m && m.type === 'pen' && Math.abs(m.pts.at(-1)[0] - m.pts[0][0]) * app.viewer.view.scale > 60;

for (const t of app.tabs.list) await app.removeStored(t.id);
await app.openBytes('E101 Power.pdf', await made('Power', 4, [1200, 850])); await calm();
await app.split.beside({ page: 2 }); await calm();

// ---- the Pencil, and the palm of the hand that holds it ------------------------------------------------------------------------------------------
{
  const was = { pen: app.penSeen, draws: app.prefs.fingerDraws }; app.penSeen = true; app.prefs.fingerDraws = false; T.snaps(false); app.setTool('pen'); await wait(400);
  const start = () => ({ act: app.split.act, n: app.markups.length, at: places(), here: mid(app.el.stage), there: mid($('.glass')) });
  let s = start(); palm('pointerdown', s.here[0], s.here[1] + 120); await wait(400); await stroke(...s.there); palm('pointerup', s.here[0], s.here[1] + 120);
  ok(app.split.act !== s.act && app.markups.length === s.n + 1 && whole(app.markups.at(-1)) && app.markups.at(-1).page === app.doc.pageIndex, 'a palm lies on the side in hand: the Pencil still draws on the other one, at once');
  await wait(400); s = start(); palm('pointerdown', s.there[0] + 60, s.there[1] + 120); await wait(400);
  await stroke(...s.there, i => palm('pointermove', s.there[0] + 60 + i * 6, s.there[1] + 120 + i * 5)); palm('pointerup', s.there[0] + 120, s.there[1] + 170);
  ok(app.split.act !== s.act && app.markups.length === s.n + 1 && whole(app.markups.at(-1)), 'a palm and the Pencil on the other side: the stroke lies there');
  ok(places() === s.at, 'and the palm that goes along with it moves neither of the two sheets');
  await wait(400); s = start(); palm('pointerdown', s.there[0] + 60, s.there[1] + 120);
  await stroke(...s.there, i => { if (i === 2) palm('pointerup', s.there[0] + 60, s.there[1] + 120); });
  ok(app.split.act !== s.act && app.markups.length === s.n + 1 && whole(app.markups.at(-1)), 'a palm that touches the glass for a moment only before the Pencil does not change sides under it: the stroke is there, whole');
  await wait(400); s = start(); palm('pointerdown', ...s.there);
  await stroke(...s.here, i => { if (i === 2) palm('pointerup', ...s.there); });
  ok(app.split.act === s.act && app.markups.length === s.n + 1 && whole(app.markups.at(-1)), 'nor when it touches the other side while the Pencil begins on this one');
  await wait(400); s = start(); palm('pointerdown', ...s.there);
  await stroke(...s.here, i => palm('pointermove', s.there[0] + i * 6, s.there[1] + i * 5)); palm('pointerup', s.there[0] + 60, s.there[1] + 50);
  ok(app.split.act === s.act && places() === s.at, 'a palm on the other side does not push that sheet about while the Pencil writes on this one');
  await stroke(...s.here); palm('pointerdown', ...s.there); await wait(40); palm('pointerup', ...s.there); await wait(60);
  ok(app.split.act === s.act, 'nor does one that comes down as the Pencil is lifted change sides');
  await wait(400); palm('pointerdown', ...s.there); await wait(40); palm('pointerup', ...s.there); await wait(60);
  ok(app.split.act !== s.act, 'a tap of a finger when the Pencil is away does');
  // Two sides that change by a key while a finger is on the sheet: the finger had hold of the other one.
  s = start(); palm('pointerdown', ...s.there); palm('pointermove', s.there[0] + 30, s.there[1]); await wait(40); const at = places();
  app.split.take(1 - s.act); await wait(40); palm('pointermove', s.there[0] + 90, s.there[1] + 60); palm('pointerup', s.there[0] + 90, s.there[1] + 60);
  ok(places() === at, 'the sides change under a finger that moves the sheet: it lets go, and does not go on with the other one');
  app.penSeen = was.pen; app.prefs.fingerDraws = was.draws; app.setTool('select');
}

// ---- a sheet that is turned round before it is there ----------------------------------------------------------------------------------------------------
{
  const SIZES = [[1200, 850], [900, 600], [700, 1000]], d = await L.PDFDocument.create(); for (const s of SIZES) d.addPage(s); const bytes = await d.save();
  for (const two of [false, true]) {
    for (const t of app.tabs.list) await app.removeStored(t.id);
    await app.openBytes('E150 Details.pdf', bytes); app.markups = [{ id: 'k', type: 'rect', page: 2, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 100, y: 50, w: 80, h: 40 } }]; app.changed(); await calm();
    if (two) { await app.split.beside({ page: 1 }); await calm(); }
    const { pdf } = app.doc, real = pdf.getPage; let free; const gate = new Promise(r => { free = r; });
    pdf.getPage = async function (n) { if (n === 3) await gate; return real.call(pdf, n); };
    app.goPage(2).catch(() => {}); await wait(20); if (two) { app.split.take(0); app.split.take(1); }          // as one does who presses that side while its sheet is still coming
    const turned = app.pagesTool.turn(1); await wait(150); delete pdf.getPage; free(); await turned; await calm();
    const { x, y, w, h } = app.markups[0].rect; ok(!app.ui.boxOpen() && [x, y, w, h].join() === '910,100,40,80' && Math.round(app.doc.pageInfo.w) === 1000, `Turn pressed while the sheet is still on its way${two ? ', on the side that was just taken' : ''}: its markup turns with that sheet (${[x, y, w, h].join()}${app.ui.boxOpen() ? `; ${$('#sheet').innerText.slice(0, 60)}` : ''})`);
    if (app.ui.boxOpen()) app.ui.closeSheet();
  }
}

// ---- Save, and the other side pressed while it reads its file -----------------------------------------------------------------------------------------
if (app.look.pc) {
  const dir = await navigator.storage.getDirectory(), get = FileSystemFileHandle.prototype.getFile; let slow = '';
  FileSystemFileHandle.prototype.getFile = async function () { if (slow === this.name) await wait(500); return get.call(this); };          // the server of an office takes its time
  const put = async (name, bytes) => { const h = await dir.getFileHandle(name, { create: true }), w = await h.createWritable(); await w.write(bytes); await w.close(); return h; };
  const look = async h => { const d = await L.PDFDocument.load(new Uint8Array(await (await get.call(h)).arrayBuffer())), a = d.getPage(0).node.Annots(); return `${d.getPageCount()} sheets, ${a ? a.size() : 0} markups`; };
  for (const t of app.tabs.list) await app.removeStored(t.id);
  const A = await put('E201 Power.pdf', await made('Power', 2, [1200, 850])), D = await put('E202 Lighting.pdf', await made('Lighting', 3, [1200, 850]));
  await app.files.openHandle(D); await calm(); const other = app.doc.id; await app.files.openHandle(A); await calm();
  await app.split.beside({ id: other }); await calm(); app.split.take(0); await calm();
  app.setTool('rect'); T.drag(200, 200, 320, 300); app.setTool('select'); await wait(60);
  slow = A.name; told.length = 0; const saving = app.files.save(); await wait(120);
  const [gx, gy] = mid($('.glass')); for (const t of ['pointerdown', 'pointerup']) document.elementFromPoint(gx, gy).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1, clientX: gx, clientY: gy }));
  const done = await saving; slow = ''; await calm();
  ok(done === true && (await look(A)) === '2 sheets, 1 markups' && (await look(D)) === '3 sheets, 0 markups', `the other side pressed while Save reads its file: the drawing is saved all the same (${await look(A)}; ${told.join(' / ')})`);
  ok(app.split.take(1) && app.doc.id === other, 'and when it is saved the other side can be taken');
  FileSystemFileHandle.prototype.getFile = get; for (const h of [A, D]) { await app.removeStored((app.tabs.list.find(t => t.name === h.name) || {}).id); await dir.removeEntry(h.name).catch(() => {}); }
}

// ---- a message that is answered later --------------------------------------------------------------------------------------------------------------------
{
  for (const t of app.tabs.list) await app.removeStored(t.id);
  await app.openBytes('E302 Lighting.pdf', await made('Lighting', 3, [1200, 850])); await calm(); const other = app.doc.id;
  await app.openBytes('E301 Power.pdf', await made('Power', 4, [1200, 850])); await calm(); const mine = app.doc.id;
  await app.split.beside({ id: other }); await calm(); app.split.take(0); await calm();
  app.setTool('rect'); T.drag(200, 200, 320, 300); app.setTool('select'); await app.goPage(3); await calm(); await app.undo(); await wait(60);
  const show = [...document.querySelectorAll('#toast button')].find(b => b.textContent === 'Show');
  ok(!!show, `Undo on a sheet that is not in view says so, and offers to show it (${told.at(-1)})`);
  app.split.take(1); await wait(60); if (show) show.click(); await calm();
  ok(app.doc.id === mine && app.doc.pageIndex === 0 && app.split.act === 0 && app.split.other.page === 0, `Show, pressed when the other drawing is in hand by then, goes back to the one it is about (${app.doc.name}, sheet ${app.doc.pageIndex + 1})`);
}
// ---- a new revision, and the other side pressed while its overlay is laid on it --------------------------------------------------------------------------------
{
  for (const t of app.tabs.list) await app.removeStored(t.id);
  const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
  await app.openBytes('E502 Lighting.pdf', await made('Lighting', 3, [1200, 850])); await calm(); const other = app.doc.id;
  await app.openBytes('E-SET.pdf', await bytes('/tests/test-features.pdf')); await calm();
  app.markups = [0, 1].map(page => ({ id: `r${page}`, type: 'rect', page, k: 2, color: '#e11d2a', width: 4, opacity: 1, rect: { x: 300, y: 500, w: 100, h: 60 } })); app.doc.over = { on: true, layers: [{ id: 'arch', key: 'over.none', name: 'Architect.pdf', pages: {} }] }; app.changed();
  await app.split.beside({ id: other }); await calm(); app.split.take(0); await calm();
  const along = app.overlay.along; let laying = false; app.overlay.along = async () => { laying = true; await wait(600); laying = false; return null; };          // two large PDFs are compared for it
  T.choose('carry-file', '/tests/test-features-b.pdf', 'E-SET.pdf', 'application/pdf'); await until(() => !$('#sheet').hidden && !!$('.carry-rows'));
  [...document.querySelectorAll('.sheet-body button')].find(b => b.textContent.trim().startsWith('Bring over')).click();
  await until(() => laying); await wait(60); app.split.take(1); await until(() => !laying); await until(() => app.carry.active, 3000); await calm();
  ok(app.carry.active && app.markups.length === 2 && app.split.act === 0, `the other side pressed while a new revision gets its overlay: the markups come over all the same (${app.markups.length} of 2)`);
  app.overlay.along = along; if (app.carry.active) app.carry.stop(); app.split.end();
}
app.ui.toast = toast0;

// ---- a window that is narrow for a while: what is done to the other drawing in that time counts ----------------------------------------------------------------------
{
  const root = $('#app'), was = root.style.cssText, narrow = async () => { root.style.width = '420px'; await until(() => app.look.phone); await calm(); }, wide = async () => { root.style.cssText = was; await until(() => !app.look.phone); await wait(500); await calm(); };
  const ids = []; for (const w of ['Third', 'Second', 'First']) { await app.openBytes(`${w}.pdf`, await made(w, 2, [1200, 850])); await calm(); ids.unshift(app.doc.id); }
  const begin = async () => { if (app.split.on) app.split.end(); await app.tabs.show(ids[1]); await calm(); await app.tabs.show(ids[0]); await calm(); await app.split.beside({ id: ids[1] }); await calm(); app.split.take(0); await calm(); await wait(400); }, names = () => app.views.map(v => `${v.act && app.split.on ? '*' : ''}${v.doc.name.slice(0, -4)}`).join(' | ');
  await begin(); await narrow(); await app.tabs.show(ids[1]); await calm(); await wide();
  ok(names() === 'First | *Second', `narrow, the tab of the other side pressed, wide again: that side is in hand (${names()})`);
  await begin(); await narrow(); await app.tabs.close(ids[1]); await calm(); await wide();
  ok(names() === 'First' && !app.tabs.list.some(t => t.id === ids[1]), `narrow, the tab of the other side closed: it does not come back (${names()}, tabs ${app.tabs.list.map(t => t.name)})`);
  await begin(); await narrow(); await app.tabs.close(ids[0]); await calm(); await wide();
  ok(!app.split.on && !app.tabs.list.some(t => t.id === ids[0]), `nor the one that was in hand (${names()}, tabs ${app.tabs.list.map(t => t.name)})`);
  if (app.split.on) app.split.end();
}

// ---- closed with the keyboard: the cursor is not lost with the button it was on ---------------------------------------------------------------------------
if (app.look.pc) {
  await app.split.beside({ page: 1 }); await calm(); $('.half-name').focus(); for (let i = 0; i < 3; i++) await hand.key('Tab'); const x = document.activeElement.getAttribute('aria-label'); await hand.key('Enter'); await calm();
  ok(x === 'Close this side' && !app.split.on && document.activeElement === $('#btn-split'), `a side closed with the keyboard: the cursor is on the button that brings it back (${document.activeElement.id || document.activeElement.tagName})`);
  document.activeElement.blur();
}

// ---- drawn on, the other side pressed, and the page goes ------------------------------------------------------------------------------------------------
{
  const store = await import('/js/store.js'), f = Object.assign(document.createElement('iframe'), { src: '/', style: 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99' }); document.body.append(f);
  const up = async was => { await until(() => { const a = f.contentWindow.redline; return !!a && a !== was && !!a.started; }); const a = f.contentWindow.redline; await a.started; await until(() => a.split.on || !a.prefs.split || !a.prefs.split.on, 4000); await wait(300); return a; };
  let a = await up(null); const ids = []; for (const w of ['E401 Power', 'E402 Lighting']) { await a.openBytes(`${w}.pdf`, await made(w, 2, [1200, 850])); await wait(200); ids.push(a.doc.id); }
  await a.split.beside({ id: ids[0] }); await wait(500);
  let lost = 0; const add = id => { a.pushUndo(); a.markups.push({ id, type: 'rect', page: 0, k: 1, color: '#e11d2a', width: 2, opacity: 1, rect: { x: 100, y: 100, w: 60, h: 40 } }); a.changed(); };
  for (let i = 0; i < 3; i++) { const mine = a.doc.id; add(`before-${i}`); a.split.take(1 - a.split.act); await wait(20); f.contentWindow.location.reload(); a = await up(a); if (!(await store.getDoc(mine)).markups.some(m => m.id === `before-${i}`)) lost++; }
  ok(!lost && a.split.on, `what was drawn a moment before the other side was taken is there again after the page has gone (${lost} of 3 lost)`);
  f.remove();
}
