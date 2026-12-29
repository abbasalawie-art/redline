// Review stamps: what is asked for once, one put down by hand, the date that stays, a stamp of one's own, one on every sheet, and the way through
// the PDF and back. The set of eight sheets is made up (make-set.mjs): E106 is full up to its corners.
//   node tests/drive.mjs tests/features/review-stamp.js [--size 1680x950 | --size 1180x820 | --ipad | --phone] [--dark]
const $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)], { dayText, today, addDays } = await import('/js/days.js');
const { pc, phone } = app.look, dark = matchMedia('(prefers-color-scheme: dark)').matches, tag = `stamps-${app.look.name}${app.look.tall && !phone ? '-tall' : ''}${pc && innerWidth > 1500 ? '-wide' : ''}${dark ? '-dark' : ''}`, Click = pc ? 'Click' : 'Tap';
const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (await f()) return true; await T.wait(20); } return false; };
const ready = async () => { await until(() => app.doc && app.doc.pageInfo && $('busy').hidden && !app.opening() && !app.el.layer.classList.contains('loading')); await T.wait(80); };
const seen = e => !!e && e.getClientRects().length > 0, box = () => $('sheet'), title = () => { const h = box().querySelector('.sheet-head h2'); return app.ui.boxOpen() && h ? h.textContent : ''; }, words = (e = box()) => (seen(e) ? e.innerText.replace(/\s+/g, ' ').trim() : '');
const press = async e => { if (!e) throw new Error('nothing there to press'); e.scrollIntoView({ block: 'nearest' }); if (pc) await hand.click(e); else await hand.tap(e); await T.wait(120); };
const button = (text, at = box()) => [...at.querySelectorAll('button')].find(b => seen(b) && [b.textContent.trim(), b.getAttribute('aria-label')].includes(text));
const type = async (id, text) => { const e = $(id); if (!e) throw new Error(`no field ${id}`); e.focus(); e.value = text; e.dispatchEvent(new Event('input', { bubbles: true })); await T.wait(40); };
const toast = () => ($('toast').hidden ? '' : $('toast').innerText.replace(/\s+/g, ' ').trim()), stamps = () => app.markups.filter(m => m.rs), last = () => app.markups[app.markups.length - 1], says = m => app.assets.get(m.sym).items.filter(i => i.t === 'text').map(i => i.s), live = () => document.querySelector('.rs-live').textContent;
const close = async () => { app.ui.closeSheet(); app.ui.closePop(); app.menu.close(); app.setTool('select'); app.select(null); $('toast').hidden = true; await T.wait(60); };
const part = async (what, fn) => { log(`--- ${what}`); try { await fn(); } catch (e) { ok(false, `${what}: ${e.stack || e.message}`); } finally { await close(); } };
const small = [], measure = () => { const least = pc ? 24 : 44; for (const e of box().querySelectorAll('button, input:not([type=checkbox]), textarea, label.switch')) { const r = e.getBoundingClientRect(); if (r.width && (r.height < least - 0.5 || r.width < least - 0.5)) small.push(`${e.id || e.textContent || e.className} ${Math.round(r.width)}x${Math.round(r.height)}`); } if (box().querySelector('.sheet-body').scrollWidth > box().querySelector('.sheet-body').clientWidth + 1) small.push(`${title()} is wider than its box`); };
const open = async name => { await T.fresh('/tests/test-set.pdf', name); await ready(); app.job.set({ number: '', address: '', rev: '' }); };
const me = () => { app.me.set({ name: 'M. Tester', firm: 'Example Engineers' }); }, day = dayText(today()), step = () => app.undoStack.length;
const place = async (x, y) => { T.tap(x, y); await T.wait(120); }, drawn = m => !!app.assets.get(m.sym) && [...app.el.layer.ownerDocument.querySelectorAll(`[data-id="${m.id}"]`)].some(g => g.textContent.includes('REVIEWED'));
/** What the bar can do with the markup that is picked. On the phone it is behind "More options". */
const inBar = async name => { await T.wait(80); const find = () => [...document.querySelectorAll('#props .act')].find(b => b.offsetWidth > 0 && b.dataset.act === name); if (phone && !document.getElementById('props').classList.contains('open')) { const more = document.querySelector('#props [aria-label="More options"]'); if (more) await press(more); } return find(); };
const oneRow = () => { const b = [...document.querySelectorAll('#sheet .sheet-body > .row:last-child button')]; ok(b.length === 3 && new Set(b.map(x => Math.round(x.getBoundingClientRect().top))).size === 1, `the three buttons stand in one row: ${b.map(x => x.textContent).join(', ')}`); };
const pick = async name => { await app.reviewStamp.open(); await T.wait(120); await press($$('.rs-tile').find(t => t.getAttribute('aria-label') === name)); };
const was = JSON.parse(JSON.stringify({ a: app.prefs.author || '', r: app.prefs.report || {}, g: app.prefs.signature || null }));
app.prefs.tabClosed = true;
ok(app.reviewStamp.ready === true, 'they are there');

await part('The first one: who, and which job', async () => {
  await open('first.pdf'); app.prefs.author = ''; (app.prefs.report ||= {}).company = ''; app.prefs.signature = null; app.savePrefs();
  app.reviewStamp.open(); await T.wait(150);
  ok(title() === 'Review stamps' && $$('.rs-tile[aria-label]').map(t => t.getAttribute('aria-label')).join() === 'REVIEWED,REVIEWED WITH COMMENTS,REVISE AND RESUBMIT,APPROVED FOR CONSTRUCTION,NOT APPROVED,FOR INFORMATION ONLY' && button('New stamp'), 'six to choose from, and one to make');
  ok(words(document.querySelector('.rs-who')) === 'It gets the date of the day you place it.' && button('Place it') && button('Put on all 8 sheets') && button('Change the stamp'), 'and what can be done with it'); measure();
  await press(button('Place it')); ok(title() === 'Your name and firm' && $('me-name') && $('me-firm'), 'name and firm are asked for the first time'); await type('me-name', 'M. Tester'); await type('me-firm', 'Example Engineers'); await press(button('Done'));
  await until(() => title() === 'Which job'); ok($('rs-job') && !$('rs-rev'), 'then the job, as the drawing has none'); measure(); await type('rs-job', 'EX1001'); await press(button('Done')); await until(() => app.tool === 'stamp');
  ok(app.tool === 'stamp' && toast() === `${Click} where the stamp goes` && app.job.now.number === 'EX1001' && app.me.firm === 'Example Engineers', `kept, and the stamp is in the hand: ${toast()}`);
  const steps = step(); await place(320, 110); const one = last(); ok(drawn(one), 'and drawn at once');
  ok(one.rs && says(one).join('|') === `Example Engineers|REVIEWED|By|M. Tester|Date|${day}|Job|EX1001`, `it says ${says(one).join(', ')}`);
  ok(app.tool === 'select' && app.picked().length === 1 && app.picked()[0].id === one.id && step() === steps + 1, 'back to Select with the stamp picked, one step of Undo'); ok(one.tint === null && Math.abs(one.rect.w - 200) < 1, `in its own colour and its own size: ${Math.round(one.rect.w)}`); await T.wait(200); await shot(`${tag}-placed`);
  app.reviewStamp.open(); await T.wait(150); ok(words(document.querySelector('.rs-who')) === 'M. Tester, Example Engineers. It gets the date of the day you place it.', 'who, and which date'); oneRow(); await shot(`${tag}-list`);
  await press(button('Place it')); await until(() => app.tool === 'stamp'); ok(app.tool === 'stamp', 'the second time nothing is asked');
});

await part('The Symbols tool is as it was before', async () => {
  await open('tool.pdf'); me(); app.job.set({ number: 'EX1001' }); await app.kit.ready; Object.assign(app.prefs.tools.stamp, { lib: 'text:APPROVED', scale: 2, rot: 90 });
  await pick('REVIEWED'); await press(button('Place it')); await until(() => app.tool === 'stamp'); await place(320, 110); const one = last(), d = app.prefs.tools.stamp;
  ok(one.rs && !one.rot && Math.abs(one.rect.w - 200) < 1, 'the turn and the size of the last symbol are not the stamp\'s'); ok(d.lib === 'text:APPROVED' && d.scale === 2 && d.rot === 90, `and are there again afterwards: ${d.lib} ${d.scale} ${d.rot}`);
  await pick('REVIEWED'); await press(button('Place it')); await until(() => app.tool === 'stamp'); app.setTool('select'); await T.wait(60); ok(d.lib === 'text:APPROVED' && stamps().length === 1, 'also if the stamp is not put down'); Object.assign(d, { lib: null, scale: 1, rot: 0 });
  await app.kit.open(); await T.wait(200); const row = [...$$('.kit-review button')][0]; ok(seen(row) && row.textContent.trim() === 'Review stamps', 'the Symbols panel has them'); if (row) { row.scrollIntoView({ block: 'nearest' }); await shot(`${tag}-symbols`); await press(row); ok(title() === 'Review stamps', 'and opens them'); }
});

await part('Every way to them', async () => {
  await open('ways.pdf'); me(); const there = async what => { ok(await until(() => title() === 'Review stamps', 2500), what); await close(); };
  if (pc) { await press($$('#menus [role="menubar"] > [role="menuitem"]').find(b => b.textContent === 'Markup')); await press($$('[role="menuitem"]').find(b => seen(b) && b.textContent.trim().startsWith('Review stamps'))); await there('Markup > Review stamps'); return; }
  await press($('btn-more')); await T.wait(150); await press($$('#sheet button').find(b => seen(b) && b.textContent.trim().startsWith('Review stamps'))); await there('the menu');
  if (phone) { await press(document.querySelector('[data-rail="all"]')); await T.wait(150); await press($$('.all-tools .tool').find(b => b.textContent.trim() === 'Symbols')); } else await press($$('#side button').find(b => (b.getAttribute('aria-label') || b.textContent).trim().startsWith('Symbols')));
  await until(() => seen(document.querySelector('.kit-review button'))); await press(document.querySelector('.kit-review button')); await there('Symbols');
});

await part('Tomorrow it still says today', async () => {
  await open('days.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED'); await press(button('Place it')); await until(() => app.tool === 'stamp'); await place(320, 110); const one = last(), D = Date, late = D.now() + 7 * 864e5;
  window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [late])); } static now() { return late; } };
  try {
    const next = app.reviewStamp.entry('review:reviewed'); app.changed(); await T.wait(60);
    ok(next.more.rs.date === addDays(one.rs.date, 7) && says(one).includes(day) && one.rs.date !== next.more.rs.date, `one placed a week later says ${next.more.rs.date}, this one still ${day}`);
    app.reviewStamp.reword(one); await T.wait(100); ok(words().includes(`Placed ${day}. The date stays.`), 'and says so when its words are changed'); await type('rs-note', 'See the clouded items.'); await press(button('Save')); await until(() => says(app.getMarkup(one.id)).includes('See the clouded items.'));
    ok(says(app.getMarkup(one.id)).includes(day) && app.getMarkup(one.id).rs.date === one.rs.date, 'also when they are changed a week later');
  } finally { window.Date = D; }
});

await part('A stamp of one\'s own', async () => {
  await open('own.pdf'); me(); await app.reviewStamp.open(); await T.wait(120); await press(button('New stamp'));
  ok(title() === 'New review stamp' && $('rs-title').value === 'REVIEWED' && $$('.rs-colours button').length === 7 && $$('.rs-ticks label').map(l => l.textContent.trim()).join() === 'Name,Date,Firm,Job number,Revision,Drawn signature', 'what it says, seven colours, what stands on it');
  { const seen = b => { const r = b.getBoundingClientRect(), x = document.elementFromPoint(r.x + r.width / 2, r.bottom - 3); return r.height > 20 && b.contains(x); }; ok(seen(button('Save')) && seen(button('Cancel')), 'Save and Cancel are in sight, however long the box is');
    $('rs-note').focus(); await T.wait(60); const n = $('rs-note').getBoundingClientRect(), f = document.querySelector('#sheet .box-foot').getBoundingClientRect(); ok(n.bottom <= f.top + 1, `a field that is gone to by the keys does not lie under them (${Math.round(n.bottom)}, ${Math.round(f.top)})`); $('rs-title').focus(); await T.wait(60); }
  await type('rs-title', 'Checked on site'); await type('rs-job', 'EX1001'); await type('rs-note', 'Heights to be confirmed.'); ok(/CHECKED ON SITE/.test(live()) && /EX1001/.test(live()) && /Heights to be/.test(live()) && live().includes(day), `the picture follows what is typed: ${live()}`);
  await press($('rs-rev-on')); ok($('rs-rev') && /Revision/.test(live()), 'a tick brings its field'); await type('rs-rev', 'C'); await press($$('.rs-colours button').find(b => b.getAttribute('aria-label') === 'Green')); ok(document.querySelector('.rs-live rect, .rs-live path').getAttribute('stroke') === '#15803d', 'and its colour'); measure(); await shot(`${tag}-edit`);
  // The picture is always in view.
  const body = box().querySelector('.sheet-body'); body.scrollTop = body.scrollHeight; await T.wait(60); const a = document.querySelector('.rs-live').getBoundingClientRect(), b = body.getBoundingClientRect(); ok(a.top >= b.top - 1 && a.bottom <= b.bottom + 1, 'the stamp stays in view down to the last field'); await shot(`${tag}-edit-end`);
  // Signing it: there and back, and nothing that was typed is lost.
  await press($('rs-sign-on')); await press(button('Add your signature')); await until(() => document.querySelector('.sigpad')); await press(button('Close')); await until(() => $('rs-title')); ok($('rs-title') && $('rs-title').value === 'Checked on site' && $('rs-rev').value === 'C' && $('rs-sign-on').checked, 'not signed after all: back where one was, with all that was typed');
  await press(button('Add your signature')); await until(() => document.querySelector('.sigpad')); const p = document.querySelector('.sigpad').getBoundingClientRect(), pad = document.querySelector('.sigpad'), at = (kind, x, y) => pad.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'pen', clientX: p.left + x * p.width, clientY: p.top + y * p.height, buttons: 1 }));
  at('pointerdown', 0.1, 0.6); for (let i = 1; i <= 20; i++) at('pointermove', 0.1 + i * 0.04, 0.5 + 0.3 * Math.sin(i)); at('pointerup', 0.9, 0.5); await press(button('Save')); await until(() => $('rs-title'));
  ok(app.prefs.signature && /Signed/.test(live()) && app.tool === 'select' && $('rs-note').value === 'Heights to be confirmed.', 'signed: it stands on the stamp, and one is back here');
  await press(button('Save')); ok(title() === 'Review stamps' && $$('.rs-tile[aria-label]').length === 7 && button('CHECKED ON SITE').getAttribute('aria-pressed') === 'true' && app.job.now.number === 'EX1001' && app.job.now.rev === 'C', 'kept beside the others and picked; job and revision are the drawing\'s');
  await press(button('Change the stamp')); ok(title() === 'Change the stamp' && $('rs-title').value === 'CHECKED ON SITE'); await type('rs-title', 'Something else'); await press(button('Cancel')); ok(button('CHECKED ON SITE'), 'Cancel leaves it');
  await press(button('Change the stamp')); await press(button('Remove')); ok(!button('CHECKED ON SITE') && $$('.rs-tile[aria-label]').length === 6 && /CHECKED ON SITE is removed/.test(toast()), 'removed'); await press(button('Undo', $('toast'))); ok(app.prefs.reviewStamps.length === 7 && button('CHECKED ON SITE'), 'and back with Undo');
  // What was made in the seconds before Undo stays as well.
  await press(button('CHECKED ON SITE')); await press(button('Change the stamp')); await press(button('Remove')); await press(button('New stamp')); await type('rs-title', 'Seen on site'); await press(button('Save')); await press(button('Undo', $('toast'))); ok(button('CHECKED ON SITE') && button('SEEN ON SITE') && app.prefs.reviewStamps.length === 8, `another one made in between is not lost: ${app.prefs.reviewStamps.map(x => x.title)}`); app.prefs.reviewStamps = app.prefs.reviewStamps.filter(x => x.title !== 'SEEN ON SITE'); app.savePrefs();
});

await part('Job and revision, and a job of another drawing with one tap', async () => {
  await open('old.pdf'); me(); app.job.set({ number: '2411', address: '45 Example Street' }); await app.openBytes('next.pdf', new Uint8Array(await (await fetch('/tests/test-set.pdf')).arrayBuffer())); await ready(); app.job.set({ number: '', address: '', rev: '' });
  app.prefs.reviewStamps = [...['reviewed'].map(id => ({ id, title: 'REVIEWED', color: '#1d4ed8', name: true, date: true, firm: true, job: true, rev: true, sign: false, note: '' }))]; app.savePrefs();
  await app.reviewStamp.open(); await T.wait(120); await press(button('Place it')); await until(() => title() === 'Job and revision');
  ok($('rs-rev') && $('rs-job') && /Recent jobs/.test(words()) && button('2411 · 45 Example Street'), `the revision and the job are asked for: ${words()}`); measure(); await shot(`${tag}-job`);
  await press(button('2411 · 45 Example Street')); ok($('rs-job').value === '2411' && app.job.now.address === '45 Example Street', 'one tap brings the number and the site'); await type('rs-rev', 'B'); await press(button('Done')); await until(() => app.tool === 'stamp'); await place(320, 110);
  ok(says(last()).join('|') === `Example Engineers|REVIEWED|By|M. Tester|Date|${day}|Job|2411|Revision|B`, `it says ${says(last()).join(', ')}`);
  // Left empty, they are not asked for again on this drawing, and do not stand on the stamp.
  await app.openBytes('third.pdf', new Uint8Array(await (await fetch('/tests/test-set.pdf')).arrayBuffer())); await ready(); app.job.set({ number: '', address: '', rev: '' }); await app.reviewStamp.open(); await T.wait(120); await press(button('Place it')); await until(() => title() === 'Job and revision'); await press(button('Close')); await T.wait(80); ok(app.tool === 'select', 'closed: nothing is in the hand');
  await app.reviewStamp.open(); await T.wait(120); await press(button('Place it')); await until(() => title() === 'Job and revision'); await press(button('Done')); await until(() => app.tool === 'stamp'); await place(320, 110); ok(!says(last()).includes('Job') && !says(last()).includes('Revision'), 'left empty they do not stand on it');
  await app.reviewStamp.open(); await T.wait(120); await press(button('Place it')); await T.wait(150); ok(app.tool === 'stamp', 'and are not asked for again');
});

await part('Only one of the two is missing', async () => {
  for (const [has, head] of [[{ number: 'EX1001', rev: '' }, 'Which revision'], [{ number: '', rev: 'B' }, 'Which job']]) { await open('one.pdf'); me(); app.job.set(has); app.prefs.reviewStamps = [{ id: 'reviewed', title: 'REVIEWED', color: '#1d4ed8', name: true, date: true, firm: true, job: true, rev: true, sign: false, note: '' }]; app.savePrefs(); await app.reviewStamp.open(); await T.wait(120); await press(button('Place it')); await until(() => /^(Which|Job)/.test(title())); ok(title() === head && !!$('rs-rev') === !has.rev && !!$('rs-job') === !has.number, `asked: ${title()}`); await press(button('Close')); await T.wait(80); }
});

await part('On every sheet', async () => {
  await open('set.pdf'); me(); app.job.set({ number: 'EX1001' }); let steps = step(); await pick('REVIEWED'); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on);
  ok(stamps().length === 8 && new Set(stamps().map(m => m.page)).size === 8 && step() === steps + 1, 'one on each of the eight, nothing asked, one step of Undo'); ok(toast() === 'On 8 sheets, moved aside on E106', `and it says: ${toast()}`);
  const by = {}; for (const m of stamps()) { const k = `${Math.round(m.rect.x)},${Math.round(m.rect.y)}`; by[k] = (by[k] || 0) + 1; } ok(Math.max(...Object.values(by)) === 7, `in the same place on the seven others: ${JSON.stringify(by)}`); ok(!stamps().some(m => m.rect.x + m.rect.w > 1040), 'none in the title block');
  await app.goPage(2); await ready(); await T.wait(300); await shot(`${tag}-all`); if (true) { await app.goPage(6); await ready(); await T.wait(300); await shot(`${tag}-aside`); }
  // Changed on all, on one, taken off all: each one step.
  const third = () => stamps().find(m => m.page === 3); app.select(null); await app.goPage(3); await ready(); steps = step(); app.reviewStamp.reword(third()); await T.wait(120); ok(button('Save on all 8 sheets') && button('Only this one') && button('Cancel') && words().includes(`Placed ${day}. The date stays.`), 'its words can be changed on all or on one'); oneRow(); measure(); await shot(`${tag}-words`);
  const lay = stamps().map(m => m.rect); await type('rs-note', 'See the clouded items.'); await press(button('Save on all 8 sheets')); await until(() => step() > steps); ok(stamps().every(m => m.rs.note === 'See the clouded items.' && says(m).includes('See the clouded items.') && says(m).includes(day)) && step() === steps + 1, 'on all of them, the date as it was, in one step');
  ok(stamps().every((m, i) => Math.abs(m.rect.w - lay[i].w) < 0.01 && Math.abs(m.rect.x - lay[i].x) < 0.01 && m.rect.y >= 0 && m.rect.y + m.rect.h <= 842), 'as wide as before, and still on the sheet'); app.undo(); ok(stamps().every(m => !m.rs.note), 'Undo');
  app.reviewStamp.reword(third()); await T.wait(120); await type('rs-title', 'Revise'); await press(button('Only this one')); await until(() => third().rs.title === 'REVISE'); ok(stamps().filter(m => m.rs.title === 'REVISE').length === 1 && !third().rs.set && app.reviewStamp.setOf(stamps()[0]).length === 7 && step() === steps + 1, 'only this one: it stands on its own from then on'); app.undo();
  app.select(third().id); const on = await inBar('On 8 sheets'); ok(!!on && !(await inBar('Put on all 8 sheets')), 'the bar says On 8 sheets'); await shot(`${tag}-bar`);
  if (on) { await press(on); await until(() => title() === 'On 8 sheets'); ok(title() === 'On 8 sheets' && button('Change the stamp') && button('Take off all 8 sheets'), `and what can be done: ${words()}`); measure(); await press(button('Take off all 8 sheets')); ok(!stamps().length && step() === steps + 1, 'taken off all in one step'); app.undo(); ok(stamps().length === 8, 'and back'); }
  app.select(stamps()[1].id); app.duplicateSelected(); ok(!last().rs.set && app.reviewStamp.setOf(stamps()[1]).length === 8, 'a copy stands on its own'); app.undo();
});

await part('Asked once more', async () => {
  await open('asked.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('APPROVED FOR CONSTRUCTION'); await press(button('Put on all 8 sheets')); await until(() => /^Put /.test(title()));
  ok(title() === 'Put APPROVED FOR CONSTRUCTION on 8 sheets?' && words().includes(`M. Tester, ${day}.`) && button('Put on all 8 sheets') && button('Only on this sheet') && button('Cancel'), `with name and date: ${words()}`); { const e = box().querySelector('h2'); ok(e.scrollWidth <= e.clientWidth + 1, 'the whole question can be read'); } measure(); await shot(`${tag}-sure`);
  await press(button('Cancel')); await T.wait(200); ok(!stamps().length, 'Cancel puts none'); await pick('APPROVED FOR CONSTRUCTION'); await press(button('Put on all 8 sheets')); await until(() => /^Put /.test(title())); let steps = step(); await press(button('Only on this sheet')); await until(() => stamps().length && !app.work.on);
  ok(stamps().length === 1 && stamps()[0].page === app.doc.pageIndex && !stamps()[0].rs.set && step() === steps + 1 && app.picked().length === 1, 'only on this sheet, in a clear place, and picked'); app.undo();
  await pick('NOT APPROVED'); await press(button('Put on all 8 sheets')); await until(() => /^Put /.test(title())); ok(title() === 'Put NOT APPROVED on 8 sheets?', 'no is asked about as well as yes'); steps = step(); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on); ok(stamps().length === 8 && step() === steps + 1, 'and put on all'); app.undo();
  app.prefs.signature = { aspect: 3, strokes: [[[0, 0.5], [0.5, 0], [1, 1]]] }; app.prefs.reviewStamps = [{ id: 'reviewed', title: 'REVIEWED', color: '#1d4ed8', name: true, date: true, firm: true, job: false, rev: false, sign: true, note: '' }]; app.savePrefs();
  app.prefs.reviewStamps[0] = { ...app.prefs.reviewStamps[0], title: 'APPROVED', name: false, date: false, sign: false }; await app.reviewStamp.open(); await T.wait(120); ok(words(document.querySelector('.rs-who')) === 'M. Tester, Example Engineers.', `one without a date: nothing is said of a date (${words(document.querySelector('.rs-who'))})`); await press(button('Put on all 8 sheets')); await until(() => /^Put /.test(title())); ok(words(box().querySelector('p')) === '', 'with neither name nor date on it there is nothing more to say'); await press(button('Cancel')); Object.assign(app.prefs.reviewStamps[0], { title: 'REVIEWED', name: true, date: true, sign: true });
  await app.reviewStamp.open(); await T.wait(120); await press(button('Put on all 8 sheets')); await until(() => /^Put /.test(title())); ok(words().includes(`With your signature, M. Tester, ${day}.`), `a signature is asked about too: ${words()}`);
});

await part('By hand first, then on every sheet', async () => {
  await open('hand.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED'); await press(button('Place it')); await until(() => app.tool === 'stamp'); await place(800, 90); const one = last(), on = await inBar('Put on all 8 sheets');
  ok(!!on && !!(await inBar('Change the stamp')), 'the bar has Change the stamp and Put on all 8 sheets'); const steps = step(); await press(await inBar('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on);
  const spot = m => `${Math.round(m.rect.x)},${Math.round(m.rect.y)}`; ok(stamps().length === 8 && step() === steps + 1 && stamps().filter(m => spot(m) === spot(one)).length === 7, `it keeps its place on the others: ${stamps().map(spot).join(' ')}`); ok(app.reviewStamp.setOf(app.getMarkup(one.id)).length === 8, 'and is one of the eight');
  app.undo(); ok(stamps().length === 1 && !stamps()[0].rs.set, 'one step back: on its own again');
  // Somebody else's: his words are his.
  app.changed(); const his = stamps()[0]; his.rs = { ...his.rs, name: 'B. Builder' }; app.select(null); app.select(his.id); ok(!(await inBar('Put on all 8 sheets')) && !(await inBar('Change the stamp')), 'one with another name on it cannot be changed or put elsewhere'); app.reviewStamp.reword(his); ok(!title(), 'by no way');
});

/** As if it were `days` later, or earlier, while `fn` runs. */
const later = async (days, fn) => { const D = Date, off = days * 864e5; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }; try { return await fn(); } finally { window.Date = D; } };

await part('With the padlock on, and the day turns', async () => {
  await open('night.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED'); await press(button('Place it')); await until(() => app.tool === 'stamp'); app.lock = true; const shows = m => { const g = document.querySelector(`[data-id="${m.id}"]`); return g ? g.textContent : ''; };
  try { await place(320, 110); const one = last(); ok(app.tool === 'stamp' && shows(one).includes(day), 'the padlock keeps it in the hand'); await later(1, async () => { app.ui.refresh(); await place(320, 330); await T.wait(150); const two = last(), next = dayText(today()); ok(two.id !== one.id && two.rs.date === addDays(one.rs.date, 1) && shows(two).includes(next), `the next one says ${next}, and is drawn: ${shows(two).slice(0, 60)}`); }); ok(shows(one).includes(day), 'the first one stays as it is'); } finally { app.lock = false; }
});

await part('One more of it is put down today', async () => {
  const week = addDays(today(), -7), old = async () => later(-7, async () => { await pick('APPROVED FOR CONSTRUCTION'); await press(button('Place it')); await until(() => app.tool === 'stamp'); await place(800, 90); return last(); });
  await open('again.pdf'); me(); app.job.set({ number: 'EX1001' }); const one = await old(), at = () => stamps().filter(m => m.id !== one.id); ok(one.rs.date === week && says(one).includes(dayText(week)), `placed a week ago: ${one.rs.date}`);
  // On every sheet: the question names the date they get, and they get it. The first one keeps its own.
  await press(await inBar('Put on all 8 sheets')); await until(() => /^Put /.test(title())); ok(words().includes(`M. Tester, ${day}.`), `asked with the date of today: ${words()}`); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on);
  ok(at().every(m => m.rs.date === today() && says(m).includes(day) && m.says.includes(day)) && app.getMarkup(one.id).rs.date === week && says(app.getMarkup(one.id)).includes(dayText(week)), `the seven new ones say ${day}, the first still ${dayText(week)}`);
  app.reviewStamp.reword(app.getMarkup(at()[0].id)); await T.wait(120); await type('rs-note', 'See E501.'); const steps = step(); await press(button('Save on all 8 sheets')); await until(() => step() > steps); ok(at().every(m => says(m).includes(day) && says(m).includes('See E501.')) && says(app.getMarkup(one.id)).includes(dayText(week)), 'and each keeps its date when the words are changed on all'); app.undo(); app.undo();
  // A copy is one more, put down today; so is one that was cut out and put back.
  const only = app.getMarkup(one.id); app.select(only.id); app.duplicateSelected(); const two = last(); ok(two.id !== one.id && two.rs.date === today() && says(two).includes(day) && Math.abs(two.rect.w - only.rect.w) < 0.01 && !two.rs.set, `a copy says ${two.rs.date}`); await T.wait(80); ok(!!document.querySelector(`[data-id="${two.id}"]`) && document.querySelector(`[data-id="${two.id}"]`).textContent.includes(day), 'and is drawn so'); app.undo();
  app.select(one.id); app.copySelected(); await app.goPage(2); await ready(); app.paste(true); ok(last().page === 2 && last().rs.date === today() && last().rs.name === 'M. Tester', 'pasted on another sheet as well'); app.undo();
  // On another drawing it says which job and which revision that one is. What is not known there is left off.
  await open('other-job.pdf'); app.job.set({ number: 'EX2002' }); app.paste(false); await T.wait(80); ok(stamps().length === 1 && last().rs.job === 'EX2002' && says(last()).includes('EX2002') && !says(last()).includes('EX1001'), `pasted in a drawing of another job: ${says(last()).join(', ')}`);
  await open('no-job.pdf'); app.paste(false); await T.wait(80); ok(stamps().length === 1 && !last().rs.job && !says(last()).includes('Job'), `and of none: ${says(last()).join(', ')}`);
});

await part('Nobody stamps for somebody else', async () => {
  await open('theirs.pdf'); app.me.set({ name: 'A. Colleague', firm: 'Other Engineers' }); app.job.set({ number: 'EX1001' }); await pick('APPROVED FOR CONSTRUCTION'); await press(button('Place it')); await until(() => app.tool === 'stamp'); await place(800, 90); const bytes = await app.buildPdf({});
  me(); app.prefs.me = {}; await app.openBytes('from-a-colleague.pdf', bytes); await ready(); const his = stamps()[0], n = app.markups.length, steps = step(); ok(his && his.by === 'A. Colleague' && his.rs.name === 'A. Colleague', 'the stamp of a colleague, out of his PDF');
  const told = 'The stamp of A. Colleague cannot be copied. Place one of your own.'; app.select(his.id); app.duplicateSelected(); ok(app.markups.length === n && step() === steps && toast() === told, `it cannot be doubled: ${toast()}`); $('toast').hidden = true;
  app.copySelected(); await app.goPage(3); await ready(); app.paste(false); ok(app.markups.length === n && step() === steps && toast() === told, 'nor put on another sheet: he never looked at that one'); $('toast').hidden = true;
  await app.goPage(0); await ready(); app.select(his.id); app.cutSelected(); ok(app.markups.length === n && step() === steps && toast() === told, 'nor cut out to be put elsewhere');
  // With something else picked as well, that is copied.
  app.pushUndo(); app.markups.push({ id: 'BESIDETHESTAMPXX', page: 0, type: 'rect', k: 1, color: '#e11d2a', width: 1, opacity: 1, rect: { x: 60, y: 60, w: 50, h: 40 } }); app.changed(); app.selectMany([his.id, 'BESIDETHESTAMPXX']); app.duplicateSelected(); ok(app.markups.length === n + 2 && last().type === 'rect' && stamps().length === 1, 'what else is picked is copied');
});

await part('Taken off all, and somebody has answered on one of them', async () => {
  await open('said.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED'); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on); const two = stamps()[1]; two.talk = [{ id: 'ANSWERBYSOMEBODY', by: 'A. Colleague', at: new Date().toISOString(), text: 'Which revision?' }]; app.changed(); app.select(stamps()[0].id); const steps = step();
  await press(await inBar('On 8 sheets')); await until(() => title() === 'On 8 sheets'); await press(button('Take off all 8 sheets')); await until(() => /^Delete 8 markups/.test(title()), 1500); ok(title() === 'Delete 8 markups?' && stamps().length === 8 && /1 of them has a reply, by A\. Colleague\./.test(words()), `asked first: ${words()}`);
  if (button('Keep them')) { await press(button('Keep them')); ok(stamps().length === 8 && step() === steps, 'kept'); await press(await inBar('On 8 sheets')); await until(() => title() === 'On 8 sheets'); await press(button('Take off all 8 sheets')); await until(() => /^Delete/.test(title())); await press(button('Delete')); await until(() => !stamps().length); } ok(!stamps().length && step() === steps + 1, 'or taken off, in one step');
});

await part('Reviewed on all of them, and now approved', async () => {
  await open('later.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED'); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on); const id = stamps()[2].id, titles = () => stamps().map(m => m.rs.title).join(), all = t => Array(8).fill(t).join(), steps = step();
  const change = async () => { app.reviewStamp.reword(app.getMarkup(id)); await T.wait(120); await type('rs-title', 'Approved for construction'); await type('rs-note', 'As marked.'); await press(button('Save on all 8 sheets')); await until(() => /^Put /.test(title()), 1500); };
  await change(); ok(title() === 'Put APPROVED FOR CONSTRUCTION on 8 sheets?' && words().includes(`M. Tester, ${day}.`) && titles() === all('REVIEWED'), `asked once more, as when it is put there: ${title()}`);
  if (button('Cancel')) await press(button('Cancel')); await T.wait(120); ok(title() === 'Change the stamp' && $('rs-title').value === 'APPROVED FOR CONSTRUCTION' && $('rs-note').value === 'As marked.' && titles() === all('REVIEWED') && step() === steps, 'Cancel goes back to what was typed, and nothing is changed'); await close();
  await change(); if (button('Only on this sheet')) await press(button('Only on this sheet')); await until(() => step() > steps); ok(stamps().filter(m => m.rs.title === 'REVIEWED').length === 7 && app.getMarkup(id).rs.title === 'APPROVED FOR CONSTRUCTION', 'only this one'); app.undo(); await T.wait(60);
  await change(); if (button('Put on all 8 sheets')) await press(button('Put on all 8 sheets')); await until(() => step() > steps); ok(titles() === all('APPROVED FOR CONSTRUCTION') && stamps().every(m => m.rs.date === today()) && step() === steps + 1, 'or all of them, in one step');
  // Other words under one that says so already are no new promise.
  app.reviewStamp.reword(app.getMarkup(id)); await T.wait(120); await type('rs-note', 'Seen.'); await press(button('Save on all 8 sheets')); await until(() => step() > steps + 1); ok(stamps().every(m => m.rs.note === 'Seen.') && !app.ui.boxOpen(), 'not asked for other words under it');
});

await part('A new revision was not looked at yet', async () => {
  const next = async () => { const d = await app.PDFLib.PDFDocument.load(await (await fetch('/tests/test-set.pdf')).arrayBuffer()); d.setTitle('Revision B'); return d.save({ useObjectStreams: false }); };
  const choose = async bytes => { const dt = new DataTransfer(), input = $('carry-file'); dt.items.add(new File([bytes], 'set-b.pdf', { type: 'application/pdf' })); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
  await open('set-a.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED'); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on); await choose(await next()); await until(() => title() && $('busy').hidden, 20000);
  ok(title() === 'Nothing to bring over' && words().includes('The only markups here are review stamps. They are about this revision and stay with it.'), `with nothing but stamps there is nothing to bring: ${words()}`); await close();
  app.markups.push({ id: 'BESIDETHESTAMPXX', page: 1, type: 'rect', k: 1, color: '#e11d2a', width: 1, opacity: 1, rect: { x: 60, y: 60, w: 50, h: 40 } }); app.changed(); await choose(await next()); await until(() => document.querySelector('.carry-rows'), 20000);
  ok(words().includes('8 review stamps not brought over: only on the old drawing.') && $$('.carry-row').length === 1 && button('Bring over 1 markup'), `it says so before: ${words()}`); await shot(`${tag}-revision`); await press(button('Bring over 1 markup')); await until(() => app.doc && app.doc.name === 'set-b.pdf' && app.markups.length && $('busy').hidden, 20000);
  ok(!stamps().length && app.markups.length === 1 && last().type === 'rect', 'the markup is there, and nobody has reviewed the new revision');
});

await part('No clear place, and Stop', async () => {
  await open('full.pdf'); me(); app.job.set({ number: 'EX1001' }); app.pushUndo(); app.markups.push({ id: 'BLOCKEROFTHESHEET'.slice(0, 16), page: 4, type: 'rect', k: 1, color: '#e11d2a', fill: '#ffffff', width: 1, opacity: 1, rect: { x: 0, y: 0, w: 1190, h: 841 } }); app.changed();
  await pick('REVIEWED'); await press(button('Put on all 8 sheets')); await until(() => title() === 'On 8 sheets'); ok(/There was no clear place on E104\. The stamp lies over something there\. It was moved aside on E106\./.test(words()), `it says where: ${words()}`); await shot(`${tag}-over`); await close(); app.undo(); ok(!stamps().length, 'one step');
  const steps = step(); await pick('REVIEWED'); const b = button('Put on all 8 sheets'); b.click(); await until(() => /sheet \d of 8/.test($('busy').innerText)); ok(/Looking for a clear place: sheet \d of 8/.test($('busy').innerText), `it says how far it is: ${$('busy').innerText.replace(/\s+/g, ' ')}`); const halt = [...$('busy').querySelectorAll('button')].find(x => x.textContent === 'Stop'); halt.click(); await until(() => !app.work.on); await T.wait(100); ok(!stamps().length && step() === steps, 'Stop leaves the drawing as it was');
});

await part('Beside what was marked up in Revu', async () => {
  // A sheet full of markups: with the two lowest rows of them taken off there is room, and only there.
  await open('x.pdf'); await app.openBytes('marked.pdf', new Uint8Array(await (await fetch('/tests/revu-reply.pdf')).arrayBuffer())); await ready(); me(); app.job.set({ number: 'EX1001' }); const at = m => app.shapesOf(m).bbox, over = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  app.pushUndo(); app.markups = app.markups.filter(m => m.page || at(m).y < 360); app.changed(); await T.wait(200); const theirs = app.markups.slice(); ok(theirs.length > 15, `${theirs.length} markups from Revu`);
  await pick('REVIEWED'); await press(button('Put on both sheets')); const made = () => stamps().filter(m => !theirs.includes(m)); await until(() => made().length === 2 && !app.work.on); const hit = made().flatMap(m => theirs.filter(x => x.page === m.page && over(m.rect, at(x))).map(x => x.id)); ok(made().length === 2 && !hit.length && !title(), `in a clear place, over none of them, nor over the review stamp that is there: ${hit} ${made().map(m => Math.round(m.rect.y))}`); await shot(`${tag}-beside`);
  await app.goPage(1); await ready(); app.reviewStamp.reword(theirs.find(m => m.rs)); await T.wait(120); ok(words().includes('Placed Dec 24, 2026. The date stays.'), 'a date written in another way stands as it is');
});

await part('Through the PDF and back', async () => {
  await open('file.pdf'); me(); app.job.set({ number: 'EX1001' }); await pick('REVIEWED WITH COMMENTS'); await press(button('Put on all 8 sheets')); await until(() => stamps().length === 8 && !app.work.on); const out = await app.buildPdf({}), look = await app.loadPdfjs(out.slice());
  const a = (await (await look.getPage(3)).getAnnotations()).filter(x => x.subtype === 'Stamp'); ok(a.length === 1 && /REVIEWED WITH COMMENTS\s+Example Engineers\s+M\. Tester, .*\s+Job EX1001/.test(a[0].contentsObj.str), `one stamp a sheet, with its words in the comments column: ${a.map(x => x.contentsObj && x.contentsObj.str)}`);
  await app.openBytes('stamped.pdf', out); await ready(); ok(stamps().length === 8 && says(stamps()[2]).includes(day) && app.reviewStamp.setOf(stamps()[2]).length === 8, 'opened again: still stamps, and still a set');
  const steps = step(); app.reviewStamp.reword(stamps()[2]); await T.wait(120); await type('rs-note', 'Second look.'); await press(button('Save on all 8 sheets')); await until(() => step() > steps); ok(stamps().every(m => says(m).includes('Second look.')), 'that can be changed on all'); await app.goPage(0);
  app.report.open(); await T.wait(200); ok(!/All symbols placed/.test(words()) && /REVIEWED WITH COMMENTS/.test(words()), 'in the list, and not among the symbols that are counted'); await close();
  // What stands in the file can be anything: it is never read as part of the page.
  const bad = '#1d4ed8"/><image href="x" onerror="window.__in=1"/><path d="', other = JSON.parse(JSON.stringify(stamps()[0])); app.markups = [Object.assign(other, { rs: { ...other.rs, color: bad, note: 7, rev: null, set: undefined } })]; app.changed(); app.reviewStamp.reword(stamps()[0]); await T.wait(250);
  ok(title() === 'Change the stamp' && !!document.querySelector('.rs-pic svg') && !document.querySelector('.rs-pic image') && !window.__in, `a colour that is none, words that are none: ${title()}, ${window.__in ? 'it ran' : 'nothing ran'}`); await press(button('Save')); await until(() => !app.ui.boxOpen()); ok(stamps()[0].rs.note === '7' && !window.__in, 'and it can be changed');
});

ok(!small.length, `all of it large enough to press, and nothing too wide: ${[...new Set(small)].join('; ')}`);
app.prefs.author = was.a; app.prefs.report = was.r; app.prefs.signature = was.g; for (const k of ['reviewStamps', 'reviewStamp']) delete app.prefs[k]; app.savePrefs();
