// The ground that the six parts of 0.8 stand on, as far as hands go: pins that are faded, deleting what somebody else has replied to, Undo on a sheet that is
// not in view, messages with a button, files put on the device, PDFs opened without asking for a password, drawings that are only looked at in passing.
// Every drawing, name and firm in here is invented.
//   node tests/drive.mjs tests/features/shared-hands.js [--size 1680x950 | --ipad | --phone] [--dark]
const store = await import('/js/store.js'), $ = id => document.getElementById(id), L = app.PDFLib, { pc, phone } = app.look;
const dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `hands-${app.look.name}${innerWidth}${dark ? '-dark' : ''}`;
const until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 20) { try { if (await f()) return true; } catch { /* not there yet */ } await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(80); };
const press = async e => { if (!e) throw new Error('nothing to press'); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(80); };
const box = () => ($('sheet').hidden || !app.ui.boxOpen() ? '' : $('sheet').querySelector('.sheet-card').innerText.replace(/\s+/g, ' ').trim());
const button = words => [...$('sheet').querySelectorAll('button')].find(b => b.textContent.trim() === words);
const said = () => ($('toast').hidden ? '' : $('toast').textContent);
const quiet = () => { $('toast').hidden = true; };
const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { app.setAway(null); app.ui.closeSheet(); app.menu.close(); app.select(null); app.setTool('select'); quiet(); await T.wait(60); } };
const at = (x, y) => T.c(x, y), page = () => app.doc.pageIndex, has = id => !!app.getMarkup(id), K = () => app.doc.pageInfo.k;
/** A finger or the mouse on a point of the sheet. */
const poke = async (x, y) => { const p = at(x, y); if (pc) await hand.click(...p); else await hand.tap(...p); await T.wait(80); };
const pin = (id, x, y, n, more) => ({ id, type: 'pin', page: page(), k: K(), n, p: { x, y }, color: '#e11d2a', size: 1.4, opacity: 1, note: '', photo: null, status: 'open', ...more });
const rect = (id, x, y, more) => ({ id, type: 'rect', page: page(), k: K(), color: '#1d4ed8', width: 2 * K(), opacity: 1, fill: '#1d4ed8', fillOpacity: 0.2, rect: { x, y, w: 60, h: 40 }, ...more });
const pen = (id, x, y, more) => ({ id, type: 'pen', page: page(), k: K(), color: '#e11d2a', width: 3 * K(), opacity: 1, pts: Array.from({ length: 21 }, (_, i) => [x + i * 8, y]), ...more });
const reply = (by, text, id) => ({ id: id || `R${text.replace(/\W/g, '')}`, by, at: '2026-12-24T10:00:00.000Z', text });
const put = ms => { app.pushUndo(); app.markups.push(...ms); app.changed(); };
const clear = () => { app.markups = []; app.undoStack.length = 0; app.redoStack.length = 0; app.changed(); };
const faint = id => Number(getComputedStyle(app.el.marks.querySelector(`[data-id="${id}"]`)).opacity) < 0.3;
let pins = 0; app.on('pins', () => pins++);
app.prefs.author = 'M. Tester';

await T.fresh('/tests/test-features.pdf', 'Level 1 power.pdf'); await ready();

// ---- a message with a button --------------------------------------------------------------------------------------
await part('messages', async () => {
  let went = 0, over = 0;
  app.ui.toast('Something is said', { label: 'Go there', go: () => went++, gone: () => over++ });
  await press($('toast').querySelector('button')); ok(went === 1 && over === 1 && !said(), `the button does what it says, once, and the message goes (${went}, ${over})`);
  app.ui.toast('As in 0.7', { label: 'Undo', run: () => went++ }); await press($('toast').querySelector('button')); ok(went === 2, 'a button given the old way works too');
  const t0 = performance.now(); app.ui.toast('It stays', { label: 'Show', go() {} }); await T.wait(5400); const still = said(); await until(() => !said(), 3000); const t = performance.now() - t0;
  ok(still && t > 5800 && t < 6700, `with a button it stays for six seconds (${Math.round(t)} ms)`);
});

// ---- some of the pins -----------------------------------------------------------------------------------------------
await part('faded pins', async () => {
  clear(); put([pin('P1', 150, 150, 1), pin('P2', 260, 150, 2), pin('P3', 370, 150, 3), pin('P4', 480, 150, 4), pen('INK', 150, 300), rect('BOX', 150, 380)]);
  const shown = new Set(['P1', 'P3', 'BOX']), chip = $('pinchip');
  await poke(260, 150); app.ui.closeSheet(); ok(app.sel === 'P2', `before: a pin is picked with a ${pc ? 'click' : 'tap'} (${app.sel})`); app.selectMany(['P1', 'P2']);
  pins = 0; app.setAway(m => !shown.has(m.id), 'Overdue: 2 of 4');
  ok(pins === 1 && app.away(app.getMarkup('P2')) && !app.away(app.getMarkup('P1')) && app.picked().map(m => m.id).join() === 'P1', `"pins" is said once, and what is faded is not picked any more (${pins}, ${app.picked().map(m => m.id)})`);
  ok(faint('P2') && faint('P4') && faint('INK') && !faint('P1') && !faint('BOX'), 'the others are faint');
  ok(!chip.hidden && chip.innerText.trim() === 'Overdue: 2 of 4' && chip.querySelector('button').getAttribute('aria-label') === 'Show all pins', `a chip says so ("${chip.innerText.trim()}")`);
  const c = chip.getBoundingClientRect(), b = chip.querySelector('button').getBoundingClientRect(), st = app.el.stage.getBoundingClientRect(), under = [...document.querySelectorAll('#stage > .slot > .tb, #layerchip, #hint')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top; });
  ok(c.left >= st.left && c.right <= st.right && c.bottom <= st.bottom && !under.length && b.width >= (pc ? 24 : 44) && b.height >= (pc ? 24 : 44), `it lies in its corner over nothing else, and its cross can be pressed (${under.map(e => e.id)}, ${Math.round(b.width)} x ${Math.round(b.height)})`);
  app.select(null); await shot(`${tag}-faded`);
  await poke(260, 150); ok(!app.sel && !app.ui.boxOpen(), 'the hand goes through a faint one');
  await poke(150, 150); ok(app.sel === 'P1', `and takes one that is not (${app.sel})`); app.ui.closeSheet();
  app.selectAll(); ok(app.picked().map(m => m.id).join() === 'P1,P3,BOX', `Select all leaves them out (${app.picked().map(m => m.id)})`);
  app.select(null); const by = []; for (let i = 0; i < 4; i++) { if (pc) await hand.key('Tab'); else app.selectNext(1); by.push(app.sel); } ok([...new Set(by)].join() === 'P1,P3,BOX', `Tab goes past them (${by})`);
  app.select(null); app.setTool('lasso'); T.drag(120, 120, 520, 120, 8); app.select(null);
  { const [x1, y1] = at(110, 110), loop = [[540, 110], [540, 440], [110, 440], [110, 112]].map(p => at(...p)); T.ev('pointerdown', x1, y1); for (const p of loop) T.ev('pointermove', ...p); T.ev('pointerup', ...loop[3]); await T.wait(60); }
  ok(app.picked().map(m => m.id).join() === 'P1,P3,BOX', `so does the lasso (${app.picked().map(m => m.id)})`); app.setTool('select'); app.select(null);
  if (pc) { const [x1, y1] = at(110, 110), [x2, y2] = at(540, 440); const e = (t, x, y) => app.el.stage.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 5, pointerType: 'mouse', button: 0, buttons: t === 'pointerup' ? 0 : 1, isPrimary: true, shiftKey: true })); e('pointerdown', x1, y1); e('pointermove', x2, y2); e('pointerup', x2, y2); await T.wait(60); ok(app.picked().map(m => m.id).join() === 'P1,P3,BOX', `and the box drawn with Shift (${app.picked().map(m => m.id)})`); app.select(null); }
  app.setTool('eraser'); T.drag(150, 300, 320, 300, 12); await T.wait(60); ok(has('INK') && app.getMarkup('INK').pts.length === 21, 'the eraser goes over a faint stroke and leaves it'); app.setTool('select');
  ok((await app.buildPdf()).length > 0 && app.markups.length === 6, 'nothing is gone');
  { const { importPdf } = await import('/js/pdf-export.js'), out = await importPdf(L, await app.buildPdf()); ok(out.markups.length === 6 && out.markups.filter(m => m.type === 'pin').length === 4, `an export has all of them (${out.markups.length})`); }

  // The cross, and whoever goes to one of them.
  pins = 0; await press(chip.querySelector('button')); ok(chip.hidden && !faint('P2') && pins === 1 && !app.away(app.getMarkup('P2')), `the cross brings them back (${pins})`); quiet();
  const again = () => { app.select(null); quiet(); app.setAway(m => !shown.has(m.id), 'Overdue: 2 of 4'); pins = 0; };
  again(); await app.reveal(app.getMarkup('P4')); ok(chip.hidden && app.sel === 'P4' && pins === 1 && said() === 'Showing all pins', `gone to from a list: all are back, and it is said ("${said()}")`); app.viewer.fit();
  again(); await app.reveal(app.getMarkup('P1')); ok(!chip.hidden && app.sel === 'P1' && !said(), 'gone to one that is to be seen: nothing changes'); app.viewer.fit();
  if (pc) {
    again(); app.table.toggle(true); await T.wait(300); const row = [...document.querySelectorAll('#table .tl-row')].filter(r => r.offsetParent)[1]; if (row) await hand.click(row); await T.wait(300);
    ok(app.sel && (shown.has(app.sel) ? !chip.hidden : chip.hidden && said() === 'Showing all pins'), `a line of the table: ${app.sel}, ${chip.hidden ? 'all are back' : 'still some'} ("${said()}")`); app.table.toggle(false); await T.wait(100); app.viewer.fit();
  }
  again(); app.selectMany(['P2']); ok(chip.hidden && app.sel === 'P2', 'whatever picks one');
  // A group of which some are faint is not taken in half.
  clear(); put([pin('P1', 150, 150, 1, { group: 'G' }), pin('P2', 260, 150, 2, { group: 'G' }), pin('P3', 370, 150, 3)]); app.setAway(m => m.id === 'P2', 'Overdue: 2 of 3');
  app.selectAll(); ok(app.picked().map(m => m.id).join() === 'P3' && !chip.hidden, `a group with a faint one in it is left out as a whole (${app.picked().map(m => m.id)})`);
  // What is made meanwhile is seen.
  app.select(null); app.setTool('pin'); await poke(420, 300); await T.wait(200); app.ui.closeSheet(); await T.wait(100); const made = app.markups[app.markups.length - 1];
  ok(app.markups.length === 4 && !app.away(made) && !faint(made.id) && !chip.hidden, 'a pin put down meanwhile is not faint'); app.setTool('select');
  app.setAway(() => true, 'Nothing: 0 of 4'); app.duplicateSelected(); ok(app.picked().every(m => !app.away(m)), 'nor a copy');
  // The same again is nothing new.
  const f = m => m.id === 'P1'; app.setAway(f, 'One'); pins = 0; app.setAway(f, 'One'); ok(!pins, 'the same choice again says nothing'); app.setAway(f, 'Another'); ok(pins === 1 && chip.innerText.trim() === 'Another', 'another text does');
  // The number in the chip goes on while one works. That is no new choice: what was put down since is not faded, and is still picked.
  const only = m => m.type === 'pin' && m.trade !== 'Fire', says = () => app.setAway(only, `Fire: ${app.markups.filter(m => m.type === 'pin' && !only(m)).length} of ${app.markups.filter(m => m.type === 'pin').length}`);
  app.setAway(null); clear(); put([pin('F1', 150, 150, 1, { trade: 'Fire' }), pin('E1', 260, 150, 2, { trade: 'Electrical' })]); says(); put([pin('E2', 370, 150, 3, { trade: 'Electrical' })]); app.select('E2'); says(); await T.wait(40);
  ok(chip.innerText.trim() === 'Fire: 1 of 3' && app.away(app.getMarkup('E1')) && !app.away(app.getMarkup('E2')) && !faint('E2') && app.sel === 'E2', `another number in the chip leaves the new pin as it is (${chip.innerText.trim()}, ${app.sel}, ${faint('E2') ? 'faint' : 'seen'})`);
  app.setAway(null); pins = 0; app.setAway(null); ok(!pins, 'nor does none after none');
});
await part('the chip and the bars', async () => {
  clear(); put([pin('P1', 150, 150, 1), pin('P2', 260, 150, 2)]); app.setAway(m => m.id === 'P2', 'Due in the next fortnight, Electrical and Fire: 127 of 1304'); app.setTool('polyline'); await poke(200, 260); await poke(320, 300); await T.wait(300);
  const c = $('pinchip').getBoundingClientRect(), p = $('polybar').getBoundingClientRect(), st = app.el.stage.getBoundingClientRect(); app.ui.toast('Something is said', { label: 'Show', go() {} }); await T.wait(60); const t = $('toast').getBoundingClientRect(), hit = (a, b) => a.width && b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  ok(p.width && !hit(c, p) && !hit(t, c) && !hit(t, p) && c.right <= st.right && c.width < st.width, `a long text, the bar of a shape and a message: none lies over another (${[c, p, t].map(r => [r.left, r.top, r.right, r.bottom].map(Math.round).join(' '))})`);
  await shot(`${tag}-chip-bars`); app.tools.cancelPending({ discard: true });
});

// ---- deleting what others have replied to ------------------------------------------------------------------------------
const A = 'A. Colleague', B = 'B. Builder', me = 'M. Tester';
const del = async () => { if (pc) await hand.key('Delete'); else await press([...document.querySelectorAll('#ctxbar button, #props button, #panel button, .stage-ui button')].find(b => b.offsetParent && /^Delete/.test(b.getAttribute('aria-label') || b.title || b.textContent.trim()))); await T.wait(120); };
await part('deleting', async () => {
  clear(); put([rect('R1', 150, 150, { talk: [reply(A, 'Move it left'), reply(B, 'Agreed')] }), rect('R2', 300, 150, { talk: [reply(me, 'My own words')] }), rect('R3', 450, 150), rect('R4', 150, 260, { talk: [reply(A, 'One word')] }), rect('R5', 300, 260, { talk: [reply(me, 'Done'), reply(A, 'Thanks')] })]);
  const n = app.undoStack.length;
  app.select('R1'); await del(); ok(box() === 'Delete a markup with 2 replies? By A. Colleague and B. Builder. They are deleted with it. Delete Keep it' && has('R1'), `others have replied: it asks, and says who ("${box()}")`); await shot(`${tag}-delete`);
  await press(button('Keep it')); ok(has('R1') && app.sel === 'R1' && app.undoStack.length === n && !box(), 'Keep it: it is there, and still picked');
  await del(); await press($('sheet').querySelector('[aria-label="Close"]')); ok(has('R1'), 'closed with the cross: it is there');
  await del(); await press(button('Delete')); ok(!has('R1') && !app.picked().length && app.undoStack.length === n + 1, 'Delete: it is gone'); app.undo(); ok(has('R1') && app.getMarkup('R1').talk.length === 2, 'Undo brings it back, with what was said');
  app.select('R4'); await del(); ok(/^Delete a markup with 1 reply\? By A\. Colleague\. It is deleted with it\./.test(box()), `one reply: "${box()}"`); await press(button('Keep it'));
  app.select('R5'); await del(); ok(/^Delete a markup with 2 replies\? By A\. Colleague and you\./.test(box()), `one's own among them: "${box()}"`); await press(button('Keep it'));
  app.select('R2'); await del(); ok(!box() && !has('R2'), 'nobody but oneself: nothing is asked'); app.undo();
  app.select('R3'); app.deleteSelected(); ok(!box() && !has('R3'), 'nothing was said about it: gone at once, as ever'); app.undo();
  app.selectMany(['R1', 'R3', 'R4']); await del(); ok(/^Delete 3 markups\? 2 of them have replies, by A\. Colleague and B\. Builder\. Delete Keep them$/.test(box()), `several: "${box()}"`); await shot(`${tag}-delete-many`); await press(button('Delete')); ok(!has('R1') && !has('R3') && !has('R4') && has('R5'), 'all of them go'); app.undo(); ok(app.markups.length === 5, 'and come back in one step');
  app.selectMany(['R3', 'R4']); await del(); ok(/1 of them has a reply, by A\. Colleague\./.test(box()), `one of several: "${box()}"`); await press(button('Keep them'));
  app.selectMany(['R1', 'R4']); app.deleteSelected(); await T.wait(80); ok(/Both of them have replies, by A\. Colleague and B\. Builder\./.test(box()), `both: "${box()}"`); await press(button('Keep them'));
  ok(await app.mayDelete([app.getMarkup('R3')]) === true && !box(), 'asked for one without replies it says yes at once');
  // Names nobody has, and many of them.
  put([rect('R6', 450, 260, { talk: ['C. One', 'D. Two', 'E. Three', 'F. Four', 'G. Five', 'c.  ONE'].map((by, i) => reply(by, `Word ${i}`)) }), rect('R7', 450, 340, { talk: [reply('', 'Nobody', 'X1')] })]);
  app.getMarkup('R7').talk = []; app.doc.revu = { ...(app.doc.revu || {}), R7: { notes: [{ by: '', at: '2026-12-24T10:00:00.000Z', text: 'From the file', ref: '9R' }] } };
  app.select('R6'); app.deleteSelected(); await T.wait(80); ok(/with 6 replies\? By C\. One, D\. Two, E\. Three and 2 others\./.test(box()), `many: "${box()}"`); await press(button('Keep it'));
  app.select('R7'); app.deleteSelected(); await T.wait(80); ok(/with 1 reply\? By somebody who gave no name\./.test(box()), `out of the file, without a name: "${box()}"`); await press(button('Keep it')); delete app.doc.revu.R7;
  // The other ways to delete.
  app.select('R1'); app.cutSelected(); await T.wait(80); ok(/2 replies/.test(box()) && has('R1'), 'Cut asks as well'); await press(button('Keep it'));
  if (pc) {
    app.table.toggle(true); await T.wait(300); const row = [...document.querySelectorAll('#table .tl-row')].find(r => r.offsetParent); await hand.click(row.querySelector('.tl-cell'));          // (in its middle there may be the cell of the replies, which opens them)
    await T.wait(200); const first = app.sel; await hand.key('Delete'); await T.wait(150);
    ok(/2 replies/.test(box()) && first === 'R1', `Delete in the table asks (${first}, "${box()}")`); await press(button('Delete')); ok(!has('R1'), 'and deletes'); await hand.key('Down'); await T.wait(150); ok(app.sel && $('table').contains(document.activeElement), `the keys go on in the table (${app.sel}, ${document.activeElement && document.activeElement.className})`); app.undo(); app.table.toggle(false); await T.wait(100); app.viewer.fit();
    app.select('R1'); const [x, y] = at(180, 170); app.el.stage.querySelector('[data-id="R1"]').firstChild.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 })); await T.wait(150); const item = [...document.querySelectorAll('[role="menuitem"], .mn-row, #menu button')].find(e => e.offsetParent && /^Delete/.test(e.textContent.trim())); if (item) await hand.click(item); await T.wait(150); ok(item && /2 replies/.test(box()), 'the menu on it asks'); if (box()) await press(button('Keep it'));
  }
  clear(); put([pin('P1', 200, 200, 1, { note: 'Exit sign missing', talk: [reply(A, 'On its way')] })]); app.pins.open(app.getMarkup('P1')); await T.wait(200); await press([...$('sheet').querySelectorAll('button')].find(b => /^Delete/.test(b.textContent.trim()))); await T.wait(120);
  ok(/with 1 reply\? By A\. Colleague/.test(box()) && has('P1'), `the box of a pin asks ("${box()}")`); await press(button('Delete')); ok(!has('P1') && !box(), 'and deletes'); app.undo(); ok(has('P1'), 'and it can be undone');
  // While it asks the drawing may be another one, or the markup gone.
  app.select('P1'); const p = app.deleteSelected(); await T.wait(80); app.markups = []; app.changed(); const steps = app.undoStack.length; await press(button('Delete')); await p; ok(app.undoStack.length === steps, 'gone by itself meanwhile: no empty step');
});
await part('rubbing out', async () => {
  const line = (id, y, more) => pen(id, 100, y, { pts: Array.from({ length: 21 }, (_, i) => [100 + i * 40, y]), ...more });          // long: on a phone the eraser is a large one
  clear(); put([line('S1', 200, { talk: [reply(A, 'Why')] }), line('S2', 260), line('S3', 320, { talk: [reply(me, 'My note')] }), line('S4', 380, { talk: [reply(A, 'Why too')] })]); quiet();
  app.setTool('eraser'); const times = []; const seen = new MutationObserver(() => { if (said()) times.push(said()); }); seen.observe($('toast'), { childList: true, characterData: true, subtree: true });
  { const [x, y] = at(490, 170), way = [[490, 420], [510, 420], [510, 170]].map(q => at(...q)); T.ev('pointerdown', x, y); let [a, b] = [x, y]; for (const [c, d] of way) { for (let i = 1; i <= 8; i++) { T.ev('pointermove', a + ((c - a) * i) / 8, b + ((d - b) * i) / 8); await T.wait(5); } [a, b] = [c, d]; } T.ev('pointerup', a, b); await T.wait(80); }
  ok(has('S1') && has('S4') && app.getMarkup('S1').pts.length === 21 && !has('S2') && !has('S3'), 'a stroke with somebody else\'s reply is left alone, the others are rubbed out');
  ok(times.length === 1 && times[0] === 'This stroke has a reply. Pick it and delete it.', `that is said once (${JSON.stringify(times)})`); seen.disconnect(); await shot(`${tag}-eraser`);
  const s3 = app.markups.filter(m => m.talk && m.talk.length && m.talk[0].by === me); ok(app.markups.length === 6 && s3.length === 1, `one's own words are there once, on one of the two pieces (${app.markups.length}, ${s3.length})`);
  ok(app.markups.filter(m => m.pts[0][1] === 260).every(m => !('talk' in m)), 'and the pieces of one without words are as in 0.7'); app.undo(); ok(['S1', 'S2', 'S3', 'S4'].every(has), 'one step back');
  // Words that are typed and not sent stand by the stroke as well: a piece of it would not have them.
  clear(); put([line('S5', 260), line('S6', 320)]); app.drafts.set('reply:S5', 'Agreed, but 200 to the left'); quiet(); app.setTool('eraser'); T.drag(490, 230, 490, 360, 12); await T.wait(80);
  ok(has('S5') && !has('S6') && app.drafts.list().length === 1, `a stroke with a reply that is not sent is left alone too (${app.markups.length}, ${app.drafts.list().length})`); ok(said() === 'This stroke has an unfinished reply. Pick it and delete it.', `and why is said: "${said()}"`); app.drafts.drop('reply:S5');
});
await part('emptied words', async () => {
  const text = (id, y, more) => ({ id, type: 'text', page: page(), k: K(), color: '#e11d2a', textColor: '#e11d2a', width: K(), fontSize: 12 * K(), border: false, fill: null, opacity: 1, box: { ax: 200, ay: y, align: 'l' }, text: 'See detail 4', ...more });
  clear(); put([text('T1', 200, { talk: [reply(A, 'Which one')] }), text('T2', 260)]);
  for (const id of ['T1', 'T2']) { app.select(id); app.edit ? app.edit(app.getMarkup(id)) : app.startEdit(app.getMarkup(id)); await T.wait(80); app.el.editor.value = ''; app.el.editor.dispatchEvent(new Event('input', { bubbles: true })); app.commitEdit(); await T.wait(60); }
  ok(has('T1') && app.getMarkup('T1').text === 'See detail 4' && !has('T2'), `a note somebody replied to is not deleted by emptying it (${has('T1') && app.getMarkup('T1').text}, ${has('T2')})`);
});

// ---- Undo on a sheet that is not in view -------------------------------------------------------------------------------
await part('undo elsewhere', async () => {
  clear(); app.undoStack.length = 0; const nm = i => { const s = app.sheets.short(i); return s === String(i + 1) ? `page ${s}` : s; };
  put([rect('H1', 150, 150)]); await app.goPage(1); await ready(); put([rect('H2', 150, 150)]); await app.goPage(0); await ready(); quiet();
  app.undo(); ok(said() === `Undone on ${nm(1)}Show` && !has('H2') && page() === 0, `it says where ("${said()}")`); await shot(`${tag}-undone`);
  const b = $('toast').querySelector('button'), r = b.getBoundingClientRect(); ok(r.height >= (pc ? 24 : 44), `its button can be pressed (${Math.round(r.height)})`); await press(b); await ready(); ok(page() === 1 && !said(), `Show: the sheet comes up (${page()})`);
  await app.goPage(0); await ready(); quiet(); app.redo(); ok(said() === `Done again on ${nm(1)}Show` && has('H2'), `and again ("${said()}")`); quiet();
  await app.goPage(1); await ready(); quiet(); app.undo(); ok(!said() && !has('H2'), `on the sheet in view nothing is said ("${said()}")`); app.redo();
  put([rect('H3', 300, 150), { ...rect('H4', 300, 150), page: 2 }]); quiet(); app.undo(); ok(!said(), 'nor if one of several is in view'); app.redo();
  await app.goPage(0); await ready(); quiet(); app.undo(); ok(said() === `Undone on ${nm(1)} and ${nm(2)}Show`, `two of them ("${said()}")`); app.redo();
  // What Redline looked up by itself is no change of that step.
  put([{ ...rect('H5', 150, 300), type: 'rect' }]); quiet(); app.undo(); ok(!said(), 'a change here is seen');
  const sc = app.scaleOf(1); await app.goPage(1); await ready(); app.setScale(0.05, false); await app.goPage(0); await ready(); quiet(); app.undo(); ok(/^Scale /.test(said()), `another scale is said in its own words ("${said()}", ${sc})`);
});

// ---- files, passwords --------------------------------------------------------------------------------------------------
await part('a file for the device', async () => {
  const click = HTMLAnchorElement.prototype.click, got = []; HTMLAnchorElement.prototype.click = function () { if (this.download) got.push({ name: this.download, url: this.href }); else click.call(this); };
  try {
    const back = await app.ui.saveFile({ bytes: new TextEncoder().encode('one two'), name: 'List of A.xlsx', mime: 'text/plain' }), b = got[0] && await (await fetch(got[0].url)).blob();
    ok(back === true && got.length === 1 && got[0].name === 'List of A.xlsx' && b.type === 'text/plain' && await b.text() === 'one two' && !box(), `it is put there without a box (${JSON.stringify(got.map(g => g.name))})`);
    const had = app.desktop, calls = []; app.desktop = { save: (file, onDone, wrong, onNot) => calls.push({ file, onDone, onNot }) };
    try { const a = app.ui.saveFile({ bytes: new Uint8Array(3), name: 'A.pdf', mime: 'application/pdf' }), c = app.ui.saveFile({ bytes: new Uint8Array(3), name: 'B.pdf', mime: 'application/pdf' }); calls[0].onDone(); calls[1].onNot(); ok(await a === true && await c === false && calls[0].file.name === 'A.pdf' && got.length === 1, 'in the Windows program it asks where to, and says whether it came to that'); } finally { app.desktop = had; }
  } finally { HTMLAnchorElement.prototype.click = click; }
});
await part('a password nobody is asked for', async () => {
  const d = await L.PDFDocument.create(); d.addPage([400, 300]); d.encrypt({ algorithm: 'AES-128', ownerPassword: 'owner-example', userPassword: 'open-example' }); const lock = await d.save(), prompt = window.prompt; let asked = 0; window.prompt = () => { asked++; return null; };
  try {
    const e = await app.loadPdfjs(lock, { ask: false }).then(() => null, x => x); ok(e && e.name === 'PasswordException' && !asked, `given up without a question (${e && e.name}, ${asked})`);
    const f = await app.loadPdfjs(lock, { ask: false, password: 'wrong' }).then(() => null, x => x); ok(f && f.name === 'PasswordException' && !asked, 'nor with a password that is not the right one');
    const p = await app.loadPdfjs(lock, { ask: false, password: 'open-example' }); ok(p.numPages === 1 && !asked, 'with the right one it opens'); app.closePdf(p);
    const g = await app.loadPdfjs(lock, {}).then(() => null, x => x || true); ok(g && asked === 1, 'any other still asks');
  } finally { window.prompt = prompt; }
});

// ---- looked at in passing ----------------------------------------------------------------------------------------------
const made = async (word, n = 1, more) => { const d = await L.PDFDocument.create({ updateMetadata: false }), f = await d.embedFont(L.StandardFonts.Helvetica); d.setTitle(word); for (let i = 0; i < n; i++) d.addPage([842, 595]).drawText(`${word} ${i + 1}`, { x: 60, y: 500, size: 40, font: f }); if (more) more(d); return d.save(); };
const names = async () => (await store.listDocs()).map(d => d.name).sort().join(), tabs = () => app.tabs.list.map(t => t.name).join(), idOf = name => (app.tabs.list.find(t => t.name === name) || {}).id, marks = async () => (await store.listDocs()).filter(d => 'passing' in d).map(d => d.name).join();
const pass = async (name, bytes, how) => { const back = await app.openBytes(name, bytes, { passing: true, ...how }); await ready(); return back; };
const HOME = 'Level 1 power.pdf';
const start = async () => { for (const d of await store.listDocs()) await app.removeStored(d.id); await app.openBytes(HOME, new Uint8Array(await (await fetch('/tests/test-features.pdf')).arrayBuffer())); await ready(); put([rect('OWN', 150, 150)]); await app.saveNow(); };
const files = async () => (await store.fileKeys()).length;
await part('twelve of a folder', async () => {
  await start(); const home = app.doc.id, set = []; for (let i = 1; i <= 12; i++) set.push([`E${100 + i}.pdf`, await made(`Sheet ${i}`)]);
  const most = []; for (const [n, b] of set) { await pass(n, b); most.push(app.tabs.list.length); if (app.doc.name !== n) ok(false, `${n} did not come into view`); }
  ok(most.every(n => n === 2) && tabs() === `${HOME},E112.pdf` && await names() === `E112.pdf,${HOME}` && await files() === 2, `one tab for all of them (${tabs()} | ${await names()} | ${await files()} files)`);
  ok(app.isPassing(app.doc.id) && !app.isPassing(home) && await marks() === 'E112.pdf', 'which it is, is known'); await shot(`${tag}-passing`);
  await app.dropPassing(); await ready(); ok(app.doc.id === home && tabs() === HOME && await names() === HOME && await files() === 1 && !app.isPassing(home), `over: nothing of them is left (${tabs()} | ${await names()})`);
  ok(app.undoStack.length === 1 && has('OWN'), 'the drawing that was open has its tab, its markups and its Undo'); app.undo(); ok(!has('OWN'), 'which works'); app.redo();
  await app.dropPassing(); ok(tabs() === HOME && app.doc.id === home, 'once more is nothing');
});
await part('its place in the row', async () => {
  await start(); await pass('E201.pdf', await made('A')); await app.openBytes('Own.pdf', await made('Own')); await ready(); ok(tabs() === `${HOME},E201.pdf,Own.pdf`, `one opened by hand comes beside it (${tabs()})`);
  await pass('E202.pdf', await made('B')); ok(tabs() === `${HOME},E202.pdf,Own.pdf` && await names() === `E202.pdf,${HOME},Own.pdf`, `the next one takes the tab where it stands (${tabs()})`);
  await app.dropPassing(); await ready(); ok(app.doc.name === 'Own.pdf' && tabs() === `${HOME},Own.pdf`, `and the one that was in view last is back (${app.doc.name})`);
  // Gone to by its tab in between.
  await pass('E203.pdf', await made('C')); await app.tabs.show(idOf(HOME)); await ready(); await app.tabs.show(idOf('E203.pdf')); await ready(); await app.tabs.show(idOf(HOME)); await ready(); ok(app.isPassing(idOf('E203.pdf')), 'looked at through its tab it is one still'); await app.dropPassing(); ok(app.doc.name === HOME && await names() === `${HOME},Own.pdf`, `and goes from behind (${await names()})`);
  // From the start page.
  await app.tabs.closeOthers(idOf(HOME)); await app.leaveDoc(); await app.tabs.close(idOf(HOME)); await until(() => !app.tabs.list.length); await pass('E204.pdf', await made('D')); await app.dropPassing(); await until(() => !$('home').hidden); ok(!app.doc && !$('home').hidden && !tabs() && await names() === `${HOME},Own.pdf`, `begun with none open it ends with none (${app.doc && app.doc.name}, "${tabs()}")`);
});
await part('what must stay', async () => {
  const stays = async (what, name, fn, more = {}) => {
    await start(); if (more.before) await more.before(); const bytes = more.bytes || await made(name); await pass(name, bytes); const id = app.doc.id; await fn(id, bytes); await ready();
    await pass('E999.pdf', await made('Next')); await pass('E998.pdf', await made('After next')); await app.dropPassing(); await ready();
    const d = await store.getDoc(id), f = await store.hasFile(id); ok(d && f && d.name === (more.name || name) && !('passing' in d && app.isPassing(id)), `${what}: it stays (${await names()} | ${tabs()})`); return { d, id, tab: app.tabs.list.some(t => t.id === id) };
  };
  let r = await stays('a markup drawn in it', 'E301.pdf', async () => { put([rect('NEW', 200, 200)]); }); ok(r.tab && r.d.markups.length === 1 && !('passing' in r.d), `with its markup and its tab (${r.d.markups.length}, ${r.tab})`);
  r = await stays('drawn and taken back', 'E302.pdf', async () => { put([rect('NEW', 200, 200)]); app.undo(); }); ok(r.tab, 'what was undone can be done again');
  r = await stays('another scale', 'E303.pdf', async () => { app.setScale(0.02, true); }); ok(r.d.scale && r.d.scale.def === 0.02, 'with the scale');
  await stays('a layer or a setting of its own', 'E304.pdf', async () => { app.doc.layers = { Power: false }; app.saveSoon(); });
  await stays('an overlay on it', 'E305.pdf', async () => { app.doc.over = { layers: [{ id: 'L1', name: 'x', key: 'self', pages: {}, color: '#e11d2a' }], show: false }; await app.saveNow(); });
  await stays('its sheet turned', 'E306.pdf', async () => { await app.pagesTool.turn(1); await ready(); }, { bytes: await made('Turn', 2) });
  await stays('drawn on, and gone behind another', 'E307.pdf', async () => { put([rect('NEW', 200, 200)]); await app.tabs.show(idOf(HOME)); await ready(); });
  r = await stays('its tab closed with the cross', 'E308.pdf', async id => { await app.tabs.close(id); }); ok(!('passing' in r.d) && !r.tab, 'as the button says it would');
  await stays('opened again from its file by hand', 'E309.pdf', async (id, b) => { await app.openBytes('E309.pdf', b); await ready(); });
  await stays('opened from its file by hand, from behind', 'E310.pdf', async (id, b) => { await app.tabs.show(idOf(HOME)); await ready(); await app.openBytes('E310.pdf', b); await ready(); });
  await stays('one of several opened by hand', 'E311.pdf', async (id, b) => { await app.tabs.show(idOf(HOME)); await ready(); await app.openBytes('E311.pdf', b, { behind: true }); await ready(); });
  await stays('opened from Files', 'E312.pdf', async id => { await app.openStored(id); await ready(); });
  await stays('changed in the store by somebody else', 'E313.pdf', async id => { await app.tabs.show(idOf(HOME)); await ready(); await store.saveDoc({ ...await store.getDoc(id), synced: [5] }); });
  await stays('markups are being brought over from it', 'E314.pdf', async id => { const d = (await store.listDocs()).find(x => x.name === HOME); await app.tabs.show(d.id); await ready(); app.doc.carried = { fromId: id, items: [] }; await app.saveNow(); });

  // It was there before: neither the copy nor what is in it is touched.
  for (const open of [true, false]) {
    await start(); const bytes = await made('Old', 1); await app.openBytes('E401.pdf', bytes); await ready(); put([rect('OLD', 200, 200)]); app.markSaved(); await app.saveNow(); const id = app.doc.id; await app.tabs.show(idOf(HOME)); await ready(); if (!open) await app.tabs.close(id, { quiet: true });
    await pass('E401.pdf', bytes); ok(app.doc.id === id && has('OLD'), `the very file is here, ${open ? 'open' : 'not open'}: it carries on with that`); const first = app.tabs.list.length;
    await pass('E402.pdf', await made('Other')); await app.dropPassing(); await ready(); const d = await store.getDoc(id);
    ok(d && d.markups.length === 1 && await store.hasFile(id) && !('passing' in d) && await names() === `E401.pdf,${HOME}`, `gone past it is still there (${await names()})`); ok(app.tabs.list.some(t => t.id === id) === open && first === 2, `and its tab is ${open ? 'where it was' : 'gone again'} (${tabs()})`);
  }
  // It was there before, and something is done in it while it is looked at: then its tab stays as well.
  await start(); { const b = await made('Old', 1); await app.openBytes('E403.pdf', b); await ready(); const id = app.doc.id; await app.saveNow(); await app.tabs.show(idOf(HOME)); await ready(); await app.tabs.close(id, { quiet: true }); await pass('E403.pdf', b); put([rect('NEW', 200, 200)]); await pass('E404.pdf', await made('Other')); await app.dropPassing(); await ready(); const d = await store.getDoc(id);
    ok(d && d.markups.length === 1 && await store.hasFile(id) && tabs() === `${HOME},E403.pdf`, `drawn in while it was gone past: it has the markup and its tab (${tabs()})`); }
  // The same file twice, one after the other and with another in between, and a third time by hand.
  await start(); { const b = await made('Twice'), c = await made('Between'); await pass('E405.pdf', b); await pass('E405.pdf', b); ok(tabs() === `${HOME},E405.pdf`, `twice running: one tab (${tabs()})`); await pass('E406.pdf', c); await pass('E405.pdf', b); ok(await names() === `E405.pdf,${HOME}`, `and again after another (${await names()})`); await app.dropPassing(); await ready(); ok(await names() === HOME, 'nothing of it is left');
    await pass('E405.pdf', b); await app.openBytes('Copy of E405.pdf', b); await ready(); await app.dropPassing(); ok((await store.listDocs()).length === 2 && tabs().split(',').length === 2, `its copy opened by hand is the same drawing: it stays (${await names()} | ${tabs()})`); }
  // An older copy of the file that comes: beside it, not in its place.
  await start(); const v = async n => { const d = await L.PDFDocument.load(await made('Rev'), { updateMetadata: false }); for (let i = 0; i < n; i++) d.addPage([842, 595]); d.context.trailerInfo.ID = d.context.obj([L.PDFHexString.of('AB12AB12AB12AB12AB12AB12AB12AB12'), L.PDFHexString.of(`AB12AB12AB12AB12AB12AB12AB12AB1${n}`)]); return d.save(); };
  await app.openBytes('E501.pdf', await v(1), { modified: 1000 }); await ready(); const older = app.doc.id; app.doc.changedAt = 1000; app.doc.dirty = false; await app.saveNow(); await app.tabs.show(idOf(HOME)); await ready();
  await pass('E501.pdf', await v(2), { modified: Date.now() }); const newer = app.doc.id; ok(newer !== older && app.doc.pageCount === 3 && await store.getDoc(older) && await store.hasFile(older), `a newer file of a drawing that is here: that one stays (${app.doc.pageCount} pages, ${await names()})`);
  await app.dropPassing(); ok(await store.getDoc(older) && !(await store.getDoc(newer)) && await names() === `E501.pdf,${HOME}`, `and the newer one is gone again (${await names()})`);
});
await part('sheets of every kind', async () => {
  // Whatever a file has in it, looking at it is no change: Redline's own markups, those out of Revu, forms, layers, a legend.
  await start(); const own = await (async () => { put([rect('X1', 200, 200), pin('X2', 300, 300, 1, { note: 'Exit sign' }), { ...pen('X3', 100, 400), more: undefined }]); app.setScale(0.02, true); return app.buildPdf(); })();
  const kinds = [['Own.pdf', own], ...await Promise.all(['revu-like.pdf', 'test-form.pdf', 'test-a1.pdf', 'test-a1-secured.pdf', 'test-2page.pdf', 'test-features-b.pdf'].map(async n => [n, new Uint8Array(await (await fetch(`/tests/${n}`)).arrayBuffer())]))];
  for (const [n, b] of kinds) { await pass(n, b); app.ui.closeSheet(); await T.wait(500); for (let i = 0; i < Math.min(3, app.doc.pageCount); i++) { await app.goPage(i); await T.wait(80); } app.viewer.zoomAt(1.5, innerWidth / 2, innerHeight / 2); await app.saveNow(); const id = app.doc.id, count = app.markups.length; await pass('E999.pdf', await made('Next')); ok(!(await store.getDoc(id)) && !(await store.hasFile(id)), `${n}, with ${count} markups: looked through and gone (${await names()})`); }
  await app.dropPassing(); const keys = await store.assetKeys(); await T.wait(300); ok(await names() === HOME, `nothing is left (${await names()}, ${keys.length} pictures)`);
  const loud = console.error; console.error = () => {};          // the page says it there as well
  ok(await pass('Broken.pdf', new Uint8Array([1, 2, 3])) === false && box(), 'one that does not open says so'); app.ui.closeSheet(); ok(tabs() === HOME, `and changes nothing (${tabs()})`); await pass('E601.pdf', await made('Good')); await pass('Broken.pdf', new Uint8Array([1, 2, 3]), { quiet: true }); ok(app.doc.name === 'E601.pdf' && app.isPassing(app.doc.id), 'the one before stays until the next is there'); console.error = loud; await app.dropPassing();
  // One after another without waiting.
  const all = []; for (let i = 0; i < 5; i++) all.push(app.openBytes(`Q${i}.pdf`, await made(`Q${i}`), { passing: true })); all.push(app.dropPassing()); await Promise.all(all); await ready(); ok(tabs() === HOME && await names() === HOME && app.doc.name === HOME, `asked for all at once: the same end (${tabs()} | ${await names()})`);
});

ok(app.crashed === false, 'nothing has crashed');
ok(!window.__errs.length, `no errors (${window.__errs})`);
await T.fresh('/tests/test-2page.pdf');
