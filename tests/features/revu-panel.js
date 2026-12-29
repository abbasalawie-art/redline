// Markups that came with the file: who made them, their status and replies, putting them back, and the pictures of those
// Redline has no tool for.   node tests/drive.mjs tests/features/revu-panel.js [--phone] [--dark]
const look = innerWidth < 721 ? 'phone' : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'ipad';
const wired = !!app.revuPanel;
if (!app.extPics) (await import('/js/ext-pics.js')).initExtPics(app);
if (!wired) {
  // Not called from the options bar yet: put the buttons there by way of its event.
  (await import('/js/revu-panel.js')).initRevuPanel(app);
  app.on('props', ({ m, actions }) => { if (m) actions.unshift(...app.revuPanel.actions(m)); });
  log('the options bar does not call revu-panel.js yet');
}
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const get = id => app.getMarkup(id), name = app.prefs.author;
app.prefs.author = 'B. Checker';
const button = text => $$('#props .prop').find(b => b.textContent === text || (b.getAttribute('aria-label') || '').startsWith(text));
const inPop = text => $$('#pop button').find(b => b.textContent === text);
// On the phone the status button of one markup brings up the Replies panel, which has the status and the way back as well (0.8).
const phone = app.look.phone, inPanel = text => $$('.rp button').find(b => b.textContent.trim() === text), choice = async name => { const e = $('#rp-status'); e.value = name; e.dispatchEvent(new Event('change', { bubbles: true })); await T.wait(60); };
const press = async b => { if (!b) return ok(false, 'a button is missing'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.click(); await T.wait(60); };

/** How far the picture of a markup is from what the page shows there: 0 = the same, 255 = nothing alike. */
async function off(id) {
  const m = get(id), a = await app.extPics.pictureOf(id);
  if (!a) return 'no picture';
  const shown = r => app.viewer.renderRegion(m.page, r, a.w / r.w, { background: '#ffffff' });
  const at = m.rect, page = await shown(at);
  // The same place with the original hidden, and the picture laid over it.
  m.rect = { ...at, x: at.x + 1 }; app.revu.sync(false);
  const mine = await shown(at);
  m.rect = at; app.revu.sync(false);
  const g = mine.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = m.subj === 'Highlight' ? 'multiply' : 'source-over';
  g.drawImage(await createImageBitmap(new Blob([a.bytes], { type: a.mime })), 0, 0, mine.width, mine.height);
  const x = page.getContext('2d').getImageData(0, 0, page.width, page.height).data, y = g.getImageData(0, 0, page.width, page.height).data;
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
  return Math.round((sum / x.length) * 10) / 10;
}

// ---- pictures, on a drawing with awkward annotations --------------------------------
const L = app.PDFLib, N = L.PDFName, S = L.PDFString;
const pdf = await L.PDFDocument.create(), p1 = pdf.addPage([842, 595]), p2 = pdf.addPage([595, 842]), ctx = pdf.context;
p2.setRotation(L.degrees(90));
const form = (box, ops, more = {}) => ctx.register(ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: box, Resources: {}, ...more }));
const flag = (w, h) => `1 0 0 rg 0 0 ${w / 2} ${h} re f 0 0 1 rg ${w / 2} 0 ${w / 2} ${h} re f 0 .6 0 rg 0 ${h * 0.75} ${w} ${h / 4} re f`;      // red, blue, a green strip on top
const add = (page, id, rect, d) => { const r = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Stamp', F: 4, Rect: rect, NM: S.of(id), T: S.of('A. Colleague'), Subj: S.of('Stamp'), ...d })); page.node.addAnnot(r); return r; };
const flate = L.PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 50], Filter: 'FlateDecode' }), new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
add(p1, 'PLAIN', [50, 450, 170, 510], { AP: { N: form([0, 0, 120, 60], flag(120, 60)) } });
add(p1, 'TURNED', [220, 420, 280, 540], { AP: { N: form([0, 0, 120, 60], flag(120, 60), { Matrix: [0, 1, -1, 0, 7, 3] }) } });
add(p1, 'STATES', [320, 450, 440, 510], { AS: 'On', AP: { N: { On: form([0, 0, 120, 60], flag(120, 60)), Off: form([0, 0, 120, 60], '0 g 0 0 120 60 re f') } } });
add(p1, 'LOST', [480, 450, 580, 500], { AP: { N: L.PDFRef.of(9000) } });
add(p1, 'BROKEN', [600, 450, 700, 500], { AP: { N: ctx.register(flate) } });
add(p1, 'NONE', [720, 450, 820, 500], {});
add(p1, 'LINELESS', [480, 400, 580, 400], { AP: { N: form([0, 0, 100, 0], '') } });
add(p1, 'WHOLE', [0, 0, 842, 380], { AP: { N: form([0, 0, 842, 380], '0 0 1 RG 3 w 20 20 m 800 360 l S') } });
add(p2, 'SIDEWAYS', [200, 300, 320, 360], { AP: { N: form([0, 0, 120, 60], flag(120, 60)) } });
await app.openBytes('awkward.pdf', await pdf.save()); await T.wait(900);
const exts = app.markups.filter(m => m.type === 'ext').map(m => m.id);
if (!exts.length) return ok(false, 'the markups in the file are not read yet');
log('special markups:', exts.join(' '));

const t0 = performance.now();
app.extPics.want(app.markups);
app.extPics.want(app.markups);                                          // asked twice: made once
await app.extPics.ready(app.markups);
log('pictures made in', Math.round(performance.now() - t0), 'ms');
for (const id of ['PLAIN', 'TURNED', 'STATES', 'WHOLE', 'SIDEWAYS']) { const d = await off(id); ok(typeof d === 'number' && d < 3, `${id}: the picture is what the page shows (${d})`); }
for (const id of ['LOST', 'BROKEN', 'NONE', 'LINELESS']) if (get(id)) ok((await app.extPics.pictureOf(id)) === null, `${id}: no picture, and nothing breaks`);
const whole = await app.extPics.pictureOf('WHOLE');
ok(whole.w * whole.h <= 3.1e6 && whole.w > 1500, `a large one is kept to a sensible size (${whole.w} x ${whole.h})`);
ok(app.markups.every(m => app.revu.isGhost(m)), 'having a picture does not make a markup count as changed');
ok(!app.undoStack.length && !app.doc.dirty, 'no undo step, no unsaved change');
ok((await app.extPics.pictureOf('nobody')) === null, 'no picture of a markup that is not there');

app.select('BROKEN'); T.drag(650, 120, 650, 145); await T.wait(500);
ok(!!$('#marks [data-id="BROKEN"] path') && !$('#marks [data-id="BROKEN"] image'), 'a damaged one moves as an outline');
app.undo(); await T.wait(300);

// Changed without ever being picked, then turned with its page.
get('STATES').rect.y += 100; app.changed(); await T.wait(700);
ok(!!$('#marks [data-id="STATES"] image[href]'), 'found changed without a picture: the picture comes by itself');
app.pushUndo(); get('STATES').rect.y += 5; delete get('STATES').pic; app.changed();
ok(!!$('#marks [data-id="STATES"] image[href]'), 'a picture already made is back at once');
const pic = get('STATES').pic;
await app.pagesTool.turn(1); await T.wait(900);
ok(get('STATES').rot === 90 && get('STATES').pic === pic, 'a moved one turns with its page');
for (const id of ['PLAIN', 'TURNED']) { const d = await off(id); ok(typeof d === 'number' && d < 3, `${id}: right way up after the page was turned (${d})`); }
await shot(`panel-turned-${look}`);
if (get('STATES')) {
  const e = app.revu.entryOf(get('STATES'));
  app.select('STATES'); app.revuPanel.putBack([get('STATES')]); await T.wait(700);
  ok(!!e && app.revu.isGhost(get('STATES')), 'put back after the page was turned: unchanged again');
}

// ---- one that cannot be copied does not spoil another that leans on the same things ---
for (let deep = 700, seen = false; !seen && deep < 9000; deep = Math.round(deep * 1.25)) {
  const doc = await L.PDFDocument.create(), pg = doc.addPage([842, 595]), c = doc.context;
  const put = (id, x, n) => pg.node.addAnnot(c.register(c.obj({ Type: 'Annot', Subtype: 'Stamp', F: 4, Rect: [x, 400, x + 100, 450], NM: S.of(id), Subj: S.of('Stamp'), AP: { N: n } })));
  let inner, last;
  for (let i = 0; i < deep; i++) {
    last = c.register(c.stream(flag(100, 50), { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 50], Resources: last ? { XObject: { X: last } } : {} }));
    if (i === Math.round(deep * 0.6)) inner = last;
  }
  put('DEEP', 50, last); put('INNER', 200, inner);
  await app.openBytes('deep.pdf', await doc.save()); await T.wait(200);
  await app.extPics.ready(app.markups);
  seen = !app.assets.get(get('DEEP').pic);
  if (seen) ok(!!app.assets.get(get('INNER').pic), `one that goes too deep to copy (${deep}) has no picture, the other has its own`);
}

// ---- a box with its cloud -------------------------------------------------------------
{
  const doc = await L.PDFDocument.create(), pg = doc.addPage([842, 595]), c = doc.context;
  const f = (box, ops) => c.register(c.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: box, Resources: {} }));
  const put = d => { const r = c.register(c.obj({ Type: 'Annot', F: 4, T: S.of('A. Colleague'), ...d })); pg.node.addAnnot(r); return r; };
  const box = put({ Subtype: 'FreeText', IT: 'FreeTextCallout', NM: S.of('BOX'), Subj: S.of('Cloud+'), Rotation: 90, Contents: S.of('Turned'), DA: S.of('1 0 0 rg /Helv 12 Tf'), Rect: [100, 400, 160, 500], AP: { N: f([0, 0, 60, 100], '1 .8 .8 rg 0 0 60 100 re f') } });
  put({ Subtype: 'Polygon', NM: S.of('CLOUD'), IRT: box, RT: 'Group', ITEx: 'PolyText', BE: { S: 'C', I: 1 }, C: [1, 0, 0], Vertices: [200, 300, 300, 300, 300, 350, 200, 350], Rect: [195, 295, 305, 355], AP: { N: f([195, 295, 305, 355], '1 0 0 RG 2 w 200 300 100 50 re S') } });
  await app.openBytes('cloud.pdf', await doc.save()); await T.wait(700);
  const m = get('BOX'), e = m && app.revu.entryOf(m);
  if (m && m.type === 'ext' && e && e.also) {
    log('box and cloud:', m.rect, 'with', e.also.join(' '));
    const d = await off('BOX');
    if (m.rect.w > 100) ok(d < 3, `the picture takes in both (${d})`); else log('the reader gives the box only: its cloud is lost when it is moved (see the wiring notes)', d);
  } else log('no box with a cloud was read', m);
}

// ---- the invented drawing in Revu's own manner --------------------------------------------
await T.fresh('/tests/revu-like.pdf'); await T.wait(700);
app.prefs.author = 'B. Checker';
const all = app.markups.filter(m => m.type === 'ext' && m.page === 0).map(m => m.id), wrong = [];
for (const id of all) { const d = await off(id); if (!(d < 4)) wrong.push(`${id} ${d}`); }
ok(all.length > 10 && !wrong.length, `${all.length} special markups: every picture is what the page shows${wrong.length ? `, but not ${wrong.join(', ')}` : ''}`);

const stamp = 'STAMPTURNEDXXXXX', r0 = { ...get(stamp).rect }, mid = [r0.x + r0.w / 2, r0.y + r0.h / 2];
T.tap(...mid); await T.wait(500);
ok(app.sel === stamp && app.revu.isGhost(get(stamp)), 'a tap picks the stamp');
if (wired) ok($('.prop-title').textContent === app.revuPanel.title(get(stamp)), `the bar says whose it is: ${$('.prop-title').textContent}`);
ok(!button('Put it back'), 'nothing to put back yet');
await shot(`panel-picked-${look}`);
// Halfway through a drag the picture is already what moves.
const [ax, ay] = T.c(...mid), [bx, by] = T.c(mid[0], mid[1] - 120);
T.ev('pointerdown', ax, ay, document.elementFromPoint(ax, ay)); for (let i = 1; i <= 5; i++) T.ev('pointermove', ax + ((bx - ax) * i) / 5, ay + ((by - ay) * i) / 5);
ok(!!$(`#marks [data-id="${stamp}"] image[href]`), 'the picture is there while it is being dragged');
T.ev('pointerup', bx, by); await T.wait(900);
ok(get(stamp).rect.y < r0.y - 100 && !app.revu.isGhost(get(stamp)), 'the stamp has moved');
await shot(`panel-moved-${look}`);
app.undo(); await T.wait(300); ok(app.revu.isGhost(get(stamp)), 'undo: unchanged again');
app.redo(); ok(!!$(`#marks [data-id="${stamp}"] image[href]`), 'redo: moved, with its picture at once');
await T.wait(300);

// Put it back.
app.select(stamp); await T.wait(100);
const steps = app.undoStack.length;
if (innerWidth <= 1000) { await press(button('Status')); await shot(`panel-status-changed-${look}`); await press(phone ? inPanel('Put it back as it was in the file') : inPop('Put it back')); if (phone) app.ui.closeSheet(); } else await press(button('Put back'));
ok(app.revu.isGhost(get(stamp)) && get(stamp).rect.y === r0.y && app.undoStack.length === steps + 1, 'Put it back: as it was in the file, in one undo step');
app.undo(); ok(!app.revu.isGhost(get(stamp)), 'undo brings the change back'); app.redo(); await T.wait(700);

// ---- status ----------------------------------------------------------------------------------
const plain = app.markups.find(m => m.page === 0 && m.type === 'rect' && !m.review).id;
app.select(plain); await T.wait(60);
const made = app.undoStack.length;
await press(button('Status')); await shot(`panel-status-${look}`);
if (phone) {
  ok([...$('#rp-status').options].map(o => o.textContent).join() === 'No status,Accepted,Rejected,Cancelled,Completed' && $('#rp-status').value === 'None', 'the five statuses of Revu, none to begin with');
  await choice('Accepted'); app.ui.closeSheet(); app.select(plain); await T.wait(60);
} else {
  ok($$('#pop .chip').map(b => b.textContent).join() === 'None,Accepted,Rejected,Cancelled,Completed', 'the five statuses of Revu');
  ok(inPop('None').getAttribute('aria-pressed') === 'true', 'None to begin with');
  ok($$('#pop button').filter(b => b.getClientRects().length).every(b => b.offsetHeight >= 40 && b.offsetWidth >= 40), 'large enough to tap');
  await press(inPop('Accepted'));
}
const rv = get(plain).review;
ok(rv && rv.state === 'Accepted' && rv.by === 'B. Checker' && Math.abs(Date.now() - Date.parse(rv.at)) < 5000 && app.undoStack.length === made + 1, 'Accepted: with name, time and one undo step');
ok(app.revu.isGhost(get(plain)), 'a status leaves the original as it is');
ok(!!button('Status: Accepted'), 'the button says so'); await shot(`panel-accepted-${look}`);
if (phone) { await press(button('Status: Accepted')); ok(/B\. Checker \(you\)/.test($('.rp').textContent), 'the panel says who set it'); app.ui.closeSheet(); }
else { await press(button('Status: Accepted')); ok(/B\. Checker/.test($('#pop').textContent), 'the panel says who set it'); await press(button('Status: Accepted')); ok($('#pop').hidden, 'a second tap on the button closes it'); }
app.undo(); ok(!get(plain).review, 'undo takes it off'); app.redo(); app.select(plain); await T.wait(60);
await press(button('Status')); if (phone) await choice('None'); else await press(inPop('None')); ok(!('review' in get(plain)), 'None takes it off');
const before = app.undoStack.length; if (phone) { await choice('None'); app.ui.closeSheet(); } else { await press(button('Status')); await press(inPop('None')); } ok(app.undoStack.length === before, 'no undo step when nothing changes');

// Several at once, one of them a pin; and one of our own.
app.pushUndo();
app.markups.push({ id: 'ours', page: 0, type: 'rect', k: 1, color: '#e11d2a', width: 2, opacity: 1, fill: null, rect: { x: 40, y: 560, w: 60, h: 25 } }, { id: 'pin1', page: 0, type: 'pin', k: 1, n: 1, p: { x: 130, y: 570 }, color: '#2563eb', note: '' });
app.changed();
const has = id => app.revuPanel.actions(get(id)).map(b => b.textContent.trim() || b.getAttribute('aria-label')).join();
ok(app.revuPanel.title(get('ours')) === '' && has('ours') === 'Status,Reply', `our own: a status and Reply, no author, nothing to put back (${has('ours')})`);
ok(has('pin1') === 'Reply', `a pin keeps its own status, and can be answered (${has('pin1')})`);
app.revuPanel.setStatus([get(plain), get('ours'), get('pin1')], 'Rejected');
ok(get(plain).review.state === 'Rejected' && get('ours').review.state === 'Rejected' && !get('pin1').review, 'a status for all that are picked');
app.selectMany([plain, 'ours', 'pin1']); await T.wait(80);
if (wired) { ok(!!button('Status: Rejected'), 'the bar for several has the button too'); await press(button('Status: Rejected')); await shot(`panel-many-${look}`); await press(inPop('Completed')); ok(get('ours').review.state === 'Completed', 'and it works'); }
else app.revuPanel.setStatus([get(plain)], 'Completed');
get(plain).rect.x += 10; get(stamp).rect.x += 10; app.changed();
ok(app.revuPanel.actions([get(plain), get(stamp)]).length === 2, 'several changed: Put them back');
app.revuPanel.putBack([get(plain), get(stamp), get('ours')]);
ok(app.revu.isGhost(get(plain)) && app.revu.isGhost(get(stamp)) && get(plain).review.state === 'Completed', 'both are back, and keep their status');

// ---- while its words are open -----------------------------------------------------------------
{
  const type = (id, words) => { app.select(id); app.startEdit(get(id)); app.el.editor.value = words; app.el.editor.dispatchEvent(new Event('input')); };
  const id = 'CALLOUTCLOSEDXXX', was = get(id).text, n = app.undoStack.length, many = app.markups.length;
  type(id, 'Typed over it'); app.revuPanel.putBack([get(id)]); if (app.editing) app.commitEdit();
  ok(!app.editing && get(id).text === was && app.revu.isGhost(get(id)), 'put back while typing: the first words, not the typed ones');
  app.undo(); ok(get(id).text === 'Typed over it', 'undo brings the typed ones back');
  app.undo(); ok(get(id).text === was && app.undoStack.length === n, 'and undo again takes them off');
  type(id, ''); app.revuPanel.putBack([get(id)]);
  ok(get(id) && get(id).text === was && app.markups.length === many, 'put back after all its words were rubbed out');
  while (app.undoStack.length > n) app.undo();
  type(id, was); app.revuPanel.setStatus([get(id)], 'Accepted'); if (app.editing) app.commitEdit();
  ok(app.undoStack.length === n + 1 && get(id).review.state === 'Accepted', 'a status while typing is a step of its own');
  app.undo(); ok(!get(id).review && app.undoStack.length === n, 'and undo takes it off');
  app.pushUndo();
  app.markups.push({ id: 'empty', page: 0, type: 'text', k: 1, color: '#e11d2a', textColor: '#e11d2a', fontSize: 12, width: 1, border: false, fill: null, opacity: 1, box: { ax: 60, ay: 60, align: 'l', w: null }, text: '' });
  app.changed(); app.select('empty'); app.startEdit(get('empty'), true);
  app.revuPanel.setStatus([get('empty')], 'Accepted');
  ok(!get('empty') && app.undoStack.length === n, 'an empty new note is gone, and leaves no step behind');
  app.select(null);
}
// The number of a count is in its title: the bar shows it nowhere else.
ok(app.revuPanel.title({ id: 'x', type: 'count', by: 'A. Colleague', label: 'Downlights', pts: [[1, 1], [2, 2]] }) === 'Downlights: 2 \u00b7 A. Colleague', 'a count says how many');
// Taken off again: the history does not end with a status it no longer has.
{
  const id = 'CIRCLESTATUSXXXX', had = get(id).review.state;
  const last = async () => { await app.revuPanel.showReplies(get(id)); const t = $$('.rp .rv-note').pop().textContent; app.ui.closeSheet(); return t; };
  const first = await last(); app.revuPanel.setStatus([get(id)], 'None');
  ok(first.endsWith(had) && (await last()).endsWith('None'), `the history of one whose status was taken off: ${had}, then None`);
  app.undo();
}
// Every option can be brought clear of the buttons on the right, whatever the width.
if (wired && look !== 'phone') {
  const id = 'CALLOUTCLOSEDXXX', E = app.revu.entryOf(get(id)), notes = E.notes;
  E.notes = [{ by: 'A. Colleague', at: '2026-01-01T00:00:00Z', text: 'One' }, { by: 'A. Colleague', at: '2026-01-02T00:00:00Z', text: 'Two' }];
  app.pushUndo(); get(id).box.ax += 5; app.changed(); app.revuPanel.setStatus([get(id)], 'Completed'); app.select(id); await T.wait(80);
  const left = $('#props .actions').getBoundingClientRect().left - $('#props').getBoundingClientRect().left, widest = Math.max(...$$('#props > .prop').map(b => b.offsetWidth));
  ok(left > widest, `room for the options beside the buttons (${Math.round(left)} for ${widest})`);
  E.notes = notes; app.undo(); app.undo();
}

// ---- replies ----------------------------------------------------------------------------------
const talked = app.markups.find(m => ((app.revu.entryOf(m) || {}).notes || []).some(n => n.text && !n.state));
ok(!!talked, 'the drawing has a markup with a reply');
const e = app.revu.entryOf(talked);
log('notes in the file:', e.notes);
e.notes = [...e.notes,
  { by: 'C. <b>Reviewer</b>', at: '2026-10-20T03:15:00.000Z', text: '<img src=x onerror="window.__hit=1">\nSecond line' },
  { by: '', at: 'not a date', text: 'Undated' }, { by: 'D. Ticker', at: '2026-10-21T00:00:00.000Z', state: 'Marked', model: 'Marked' },
  null, 7, { by: 5, at: {}, text: ['x'] },
  { by: 'A. Colleague', at: '2026-11-02T01:00:00.000Z', text: `A long one. ${'Lights in the corridor to be moved clear of the bulkhead. '.repeat(8)}` }];
app.select(talked.id); app.ui.refresh(); await T.wait(60);
if (innerWidth <= 1000) { await press(button('Status')); await shot(`panel-talked-${look}`); if (!phone) await press(inPop('4 replies')); } else await press(button('4 replies'));
await T.wait(150);
const said = $$('.rv-note .rv-text').map(x => x.textContent);
ok($('.sheet-head h2').textContent === 'Replies' && said.length === 4 && said[3].startsWith('A long one') && !/Write new ones in Revu/.test($('#sheet').textContent), `the replies, newest last (${said.length})`);
ok(!$('#sheet img') && !$('#sheet .rv-note b b') && !window.__hit, 'words out of the PDF stay words');
ok(!/D\. Ticker/.test($('#sheet').textContent), 'a tick in Revu\'s list is not a reply');
ok($('#sheet .sheet-body').scrollWidth <= $('#sheet .sheet-body').clientWidth + 1, 'nothing runs off the side');
await shot(`panel-replies-${look}`);
app.ui.closeSheet();
const chip = app.revuPanel.chip(talked);
ok(chip && /4/.test(chip.textContent) && app.revuPanel.chip(get(stamp)) === null, 'the list shows how many');
get(plain).review = { state: '<b>Odd</b> state from another program', by: 3, at: 'x' };
const odd = app.revuPanel.actions(get(plain))[0];
ok(!odd.querySelector('b') && odd.textContent.startsWith('<b>Odd'), 'an unknown state is shown as plain words');
for (const state of ['__proto__', 'constructor', 'toString']) {
  get(plain).review = { state };
  let said = ''; try { said = app.revuPanel.actions(get(plain))[0].textContent; } catch (x) { said = `stopped: ${x.message}`; }
  ok(said === state, `a status called ${state} does no harm (${said})`);
}
delete get(plain).review;

app.report.open(); await T.wait(200); if ($('.rv-chip')) $('.rv-chip').scrollIntoView({ block: 'center' }); await shot(`panel-list-${look}`); app.ui.closeSheet();
app.select(talked.id); await T.wait(60); await shot(`panel-callout-${look}`);
app.prefs.author = name;
